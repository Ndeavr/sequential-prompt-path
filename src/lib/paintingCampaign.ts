// ChatGPT Ads: deliberately scoped to the approved UNPRO painting flight.
export const PAINTING_PIXEL_ID = "BjpJ6LA3yYfmXwms1R78La";
export function isPaintingAdLanding(params: URLSearchParams): boolean {
  return params.get("utm_source") === "chatgpt" &&
    params.get("utm_medium") === "paid" &&
    params.get("utm_campaign") === "peinture_interieure";
}
// Resolve explicit homeowner intent before mounting Clara's saved contractor session.
export function isPaintingHomeownerLanding(params: URLSearchParams): boolean {
  if (isPaintingAdLanding(params)) return true;
  const query = (params.get("q") ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[\s-]+/g, " ");
  return /^(peinture interieure|peintre interieur|interior painting|interior painter)s?$/.test(query);
}
export function isPaintingContractor(name: string): boolean {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
  return /^(la )?boite a outils?$/.test(normalized);
}
const PAINTING_FSAS = new Set("H1B H1G H1H H2Y H2Z H3A H3B H3G H3H H3X H3Y H3Z H4W H4X H7N H7R J4G J4H J4J J4K J4L J4M J4N".split(" "));
export function isPaintingPostalCode(value: string): boolean {
  const normalized = value.trim().toUpperCase().replace(/\s+/g, "");
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(normalized) && PAINTING_FSAS.has(normalized.slice(0, 3));
}
export function confirmedBookingId(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const value = result as Record<string, unknown>;
  return value.status === "confirmed" && typeof value.booking_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.booking_id)
    ? value.booking_id : null;
}
export function paintingTypeIsEligible(type: {
  is_active: boolean; is_free: boolean; price_amount: number; supports_alex_booking: boolean;
  requires_manual_approval: boolean; requires_deposit: boolean; requires_documents: boolean;
  requires_photos: boolean; requires_prequalification: boolean;
}): boolean {
  return type.is_active && type.is_free && type.price_amount === 0 && type.supports_alex_booking &&
    !type.requires_manual_approval && !type.requires_deposit && !type.requires_documents &&
    !type.requires_photos && !type.requires_prequalification;
}
type Pixel = ((...args: unknown[]) => void) & { q?: unknown[][] };
type PixelWindow = Window & { oaiq?: Pixel };
const measured = new Set<string>();
let initialized = false;

// Do not request the third-party SDK before explicit marketing consent.
export function syncPaintingPixelConsent(allowed: boolean): void {
  if (typeof window === "undefined") return;
  const w = window as PixelWindow;
  if (!allowed) {
    if (initialized) w.oaiq?.("consent", false);
    return;
  }
  if (!initialized) {
    if (!w.oaiq) {
      const q: Pixel = (...args) => { q.q!.push(args); };
      q.q = [];
      w.oaiq = q;
      const script = document.createElement("script");
      script.async = true;
      script.dataset.pending = "true";
      script.addEventListener("load", () => { delete script.dataset.pending; });
      script.src = "https://bzrcdn.openai.com/sdk/oaiq.min.js";
      document.head.appendChild(script);
    }
    w.oaiq("consent", false);
    w.oaiq("init", { pixelId: PAINTING_PIXEL_ID });
    initialized = true;
  }
  w.oaiq?.("consent", true);
}
// Advertising conversions count real customers only: the server must state the request or booking
// is measurable. Administrators, QA accounts and any answer without that statement never count.
export function isAdMeasurable(result: unknown): boolean {
  return !!result && typeof result === "object" && (result as Record<string, unknown>).ad_measurable === true;
}
// Only call with a server confirmation of a booking attached to this campaign, in the homeowner's
// own consenting session; never from a chat confirmation or a booking that is still pending.
// Direct bookings require an independent receipt from the server.
export function measurePaintingAppointment(result: unknown, allowed: boolean): boolean {
  const id = confirmedBookingId(result);
  const flags = result as Record<string, unknown> | null;
  if (flags?.is_test === true || flags?.duplicate === true || flags?.already_confirmed === true) return false;
  if (!allowed || !isAdMeasurable(result) || !id || alreadyMeasured("appointment:" + id) || typeof window === "undefined") return false;
  try {
    syncPaintingPixelConsent(true);
    const q = (window as PixelWindow).oaiq;
    if (!q) return false;
    q("measure", "appointment_scheduled", { type: "customer_action" }, { event_id: "appointment:" + id });
    rememberMeasured("appointment:" + id);
    return true;
  } catch {
    return false;
  }
}

// A tel: activation is an intent only. Do not send a phone number or count a lead.
export function measurePaintingCall(target: EventTarget | null, allowed: boolean) {
  if (!allowed || !(target instanceof Element) || !target.closest('a[href^="tel:"]')) return;
  try {
    syncPaintingPixelConsent(true);
    (window as PixelWindow).oaiq?.("measure", "custom", { type: "custom" }, { custom_event_name: "phone_help_call" });
  } catch { /* Dialing must remain possible even if the SDK is blocked. */ }
}

// A saved request alone does not prove that an SMS was accepted.
// It does not depend on the internal SMS: the request exists even when the notice is still pending.
export function savedPaintingRequestId(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const v = result as Record<string, unknown>;
  if (v.notification !== "provider_accepted" || v.duplicate === true ||
      !["accepted", "queued", "sending", "sent", "delivered"].includes(String(v.provider_status).toLowerCase())) return null;
  return v.is_test === false && v.ad_measurable === true && v.status === "pending" && typeof v.request_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.request_id) ? v.request_id : null;
}
const MEASURED_KEY = "unpro:painting:measured:v1";
function alreadyMeasured(eventId: string): boolean {
  if (measured.has(eventId)) return true;
  try { return (JSON.parse(localStorage.getItem(MEASURED_KEY) || "[]") as string[]).includes(eventId); } catch { return false; }
}
function rememberMeasured(eventId: string): void {
  measured.add(eventId);
  try {
    const list = (JSON.parse(localStorage.getItem(MEASURED_KEY) || "[]") as string[]).filter(x => typeof x === "string");
    localStorage.setItem(MEASURED_KEY, JSON.stringify([...list, eventId].slice(-50)));
  } catch { /* in-memory dedupe still applies; the provider dedupes on event_id */ }
}
export function measurePaintingRequest(result: unknown, allowed: boolean): boolean {
  const id = savedPaintingRequestId(result);
  const eventId = id ? "painting-request:" + id : "";
  if (!allowed || !id || alreadyMeasured(eventId) || typeof window === "undefined") return false;
  try {
    syncPaintingPixelConsent(true);
    const q = (window as PixelWindow).oaiq;
    if (!q) return false;
    q("measure", "lead_created", { type: "customer_action" }, { event_id: eventId });
    rememberMeasured(eventId);
    return true;
  } catch { return false; }
}

// Campaign attribution kept through sign-in: an allowlist of UTM labels, nothing else.
// An unknown landing parameter is never treated as a click identifier, stored or propagated;
// the official pixel reads its own identifier from the landing address when consent allows it.
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const FLOW_KEYS = new Set(["ab", "lang", "service", "ville", "city", "scope", "q", "intent", "label"]);
const SAFE_VALUE = /^[\w.~:-]{1,200}$/;
export function paintingAttributionParams(params: URLSearchParams): [string, string][] {
  const kept: [string, string][] = [];
  for (const key of UTM_KEYS) {
    const value = params.get(key);
    if (value && SAFE_VALUE.test(value)) kept.push([key, value]);
  }
  return kept;
}
// Body sent with a saved request: UTM labels only.
export function paintingAttribution(params: URLSearchParams): Record<string, string> {
  return Object.fromEntries(paintingAttributionParams(params));
}
// Return address after sign-in: flow parameters and UTM labels only.
export function paintingReturnQuery(params: URLSearchParams): URLSearchParams {
  const query = new URLSearchParams();
  for (const [key, value] of params) if (FLOW_KEYS.has(key)) query.append(key, value);
  for (const [key, value] of paintingAttributionParams(params)) query.set(key, value);
  return query;
}
