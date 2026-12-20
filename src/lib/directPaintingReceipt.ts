import { CONSENT_CHANGED_EVENT, hasConsent, readConsent } from "./cookieConsent";
import { isPaintingAdLanding, measurePaintingAppointment, syncPaintingPixelConsent } from "./paintingCampaign";

const key = "unpro:direct-painting:v1";
const lifetime = 30 * 86400000;
type Ticket = { id: string; nonce: string; until: number; choice: string; account: string };
const uuid = /^[0-9a-f-]{36}$/i;
function tickets(): Ticket[] {
  try {
    const choice = readConsent();
    if (!choice?.marketing) { localStorage.removeItem(key); return []; }
    const parsed: Ticket[] = JSON.parse(localStorage.getItem(key) || "[]");
    const valid = parsed.filter(t => uuid.test(t.id) && uuid.test(t.nonce) && t.until > Date.now() && t.choice === choice.decidedAt);
    if (valid.length !== parsed.length) localStorage.setItem(key, JSON.stringify(valid));
    return valid;
  } catch { return []; }
}

export async function prepareReceipt(id: string, account: string) {
  try {
    const consent = readConsent();
    if (!consent?.marketing || !isPaintingAdLanding(new URLSearchParams(location.search))) return;
    const nonce = crypto.randomUUID();
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode([id,nonce,account].join(":")));
    const hash = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
    if (readConsent()?.decidedAt !== consent.decidedAt || !hasConsent("marketing")) return;
    return {
      fields: { source_campaign: "peinture_interieure", source_detail: "chatgpt-paid-v1:" + hash },
      saved() {
        try {
          if (!hasConsent("marketing") || readConsent()?.decidedAt !== consent.decidedAt) return;
          const ticket = { id, nonce, account, until: Date.now() + lifetime, choice: consent.decidedAt };
          localStorage.setItem(key, JSON.stringify([...tickets(), ticket].slice(-8)));
          void checkReceipts();
        } catch { /* A storage failure must never resubmit the booking. */ }
      },
    };
  } catch { return; }
}

let busy = false;
let timer: number | undefined;
let delay = 15000;
export async function checkReceipts() {
  const pending = tickets();
  if (busy || !pending.length || document.hidden) return;
  busy = true;
  window.clearTimeout(timer);
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data: { session } } = await supabase.auth.getSession();
    for (const ticket of pending) {
      const current = () => tickets().some(t => t.nonce === ticket.nonce);
      if (!current() || (session?.user.id ?? "guest") !== ticket.account) continue;
      const { data, error } = await supabase.functions.invoke("painting-appointment-request", {
        body: { action: "direct_receipt", id: ticket.id, nonce: ticket.nonce, guest: ticket.account === "guest" },
      });
      if (error || !current() || data?.booking_id !== ticket.id || data.status !== "confirmed" ||
          data.ad_measurable !== true || data.is_test === true || data.duplicate === true) continue;
      const send = async () => {
        if (!current() || !hasConsent("marketing")) return;
        syncPaintingPixelConsent(true);
        // A queued stub is not proof that the SDK loaded. Retry on the next check.
        if (document.querySelector('script[src*="bzrcdn.openai.com"][data-pending]')) return;
        if (measurePaintingAppointment(data, hasConsent("marketing"))) {
          localStorage.setItem(key, JSON.stringify(tickets().filter(t => t.nonce !== ticket.nonce)));
        }
      };
      if (navigator.locks) await navigator.locks.request("unpro-painting-receipt", send);
      else await send();
    }
  } catch { /* Retry transient errors while consent remains valid. */ }
  finally {
    busy = false;
    if (tickets().length && !document.hidden) {
      timer = window.setTimeout(checkReceipts, delay);
      delay = Math.min(delay * 2, 900000);
    }
  }
}

export function watchDirectReceipts() {
  const resume = () => { delay = 15000; void checkReceipts(); };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("pageshow", resume);
  window.addEventListener("online", resume);
  window.addEventListener(CONSENT_CHANGED_EVENT, resume);
  window.addEventListener("storage", e => { if (e.key !== key) resume(); });
  resume();
}
