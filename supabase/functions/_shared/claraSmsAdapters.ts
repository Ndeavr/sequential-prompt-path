import { isrSimulationPort } from "./claraSmsIsr.ts";
/**
 * CLARA SMS V1 — adapters over existing services for the signed twilio-inbound webhook.
 * No Deno API here: the database client, fetch and secrets are injected (testable with fakes).
 *
 * Ports that cannot be proven yet fail safe instead of inventing a result:
 * - identity: no record proves a phone verified on exactly one account → always unverified,
 *   so booking, cancellation, private context and "already active" are never reached by SMS;
 *   the sender is sent to unpro.ca sign-in and the human queue.
 * - reply transport: TwiML in the webhook response (one reply per inbound SID, never a second API call).
 */
import { MMS_MAX_BYTES, type ClaraSmsDeps, type Lang, type SmsConversation } from "./claraSmsRouter.ts";

/** The only line Clara SMS answers on. Other numbers and services are untouched. */
export const CLARA_SMS_LINE = "+14503286776";
export const CLARA_SMS_BUCKET = "clara-sms-media";
const INTERNAL_TEST_TAILS = ["5144470101"];
const tail10 = (p: string) => String(p ?? "").replace(/\D/g, "").slice(-10);

/**
 * Simulation isolation: while dry-run is on, only owner-authorised test senders reach Clara.
 * Sources are existing owner-set lists plus CLARA_SMS_TEST_SENDERS; an empty list admits nobody.
 */
export function isClaraSmsTestSender(from: string, env: (name: string) => string | undefined): boolean {
  const t = tail10(from);
  if (t.length !== 10) return false;
  return ["CLARA_SMS_TEST_SENDERS", "ADMIN_SMS_ALLOWLIST", "ADMIN_TEST_PHONE"]
    .flatMap((n) => String(env(n) ?? "").split(/[,;\n]+/)).some((v) => tail10(v) === t);
}

/** Real file signature only; the declared Content-Type is never trusted. */
export function sniffImage(b: Uint8Array): string | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const a = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  if (a(0, 4) === "RIFF" && a(8, 4) === "WEBP") return "image/webp";
  if (a(4, 4) === "ftyp" && ["heic", "heix", "mif1", "heim", "heis"].includes(a(8, 4))) return "image/heic";
  return null;
}

export function isTwilioMediaUrl(raw: string, accountSid: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname === "api.twilio.com" && !u.username && !u.port &&
      /^AC[0-9a-f]{32}$/i.test(accountSid) && u.pathname.startsWith(`/2010-04-01/Accounts/${accountSid}/Messages/`) && u.pathname.includes("/Media/");
  } catch { return false; }
}
export function isTwilioMediaRedirect(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.port) return false;
    return u.hostname.endsWith(".twiliocdn.com") || u.hostname.endsWith(".twilio.com") ||
      (u.hostname.endsWith(".amazonaws.com") && /twiliocdn|twilio/.test(u.hostname + u.pathname));
  } catch { return false; }
}

type Fetch = (url: string, init?: Record<string, unknown>) => Promise<Response>;

/** Authenticated, allow-listed, size- and type-checked read of one Twilio media item. */
export async function readTwilioMedia(url: string, accountSid: string, authToken: string, fetchImpl: Fetch): Promise<{ contentType: string; bytes: Uint8Array } | null> {
  if (!isTwilioMediaUrl(url, accountSid) || !authToken) return null;
  const signal = AbortSignal.timeout(6000);
  let res = await fetchImpl(url, { redirect: "manual", signal, headers: { Authorization: `Basic ${btoa(`${accountSid}:${authToken}`)}` } });
  if (res.status >= 300 && res.status < 400) {
    const next = res.headers.get("location") ?? "";
    if (!isTwilioMediaRedirect(next)) return null;
    // The provider credential never leaves api.twilio.com.
    res = await fetchImpl(next, { redirect: "error", signal });
  }
  if (!res.ok || !res.body) return null;
  if (Number(res.headers.get("content-length") ?? 0) > MMS_MAX_BYTES) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MMS_MAX_BYTES) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { bytes.set(c, o); o += c.length; }
  const contentType = sniffImage(bytes);
  return contentType ? { contentType, bytes } : null;
}

export interface ClaraSmsWiring {
  // deno-lint-ignore no-explicit-any
  sb: any;
  flags: { enabled: boolean; dryRun: boolean };
  params: Record<string, string>;
  /** The webhook already matched this sender to a prospect or lead. */
  knownProspect: boolean;
  /** Owner-allowlisted test sender while dry-run is on: may converse in simulation even if the number also exists in the CRM. */
  qaSimulation?: boolean;
  isrLive?: ClaraSmsDeps["isr"];
  authToken: string;
  functionsUrl: string;
  anonKey: string;
  fetchImpl: Fetch;
}

/** Returns the router ports plus the reply to place in TwiML (null in dry-run or when nothing is sent). */
export function buildClaraSmsDeps(w: ClaraSmsWiring): { deps: ClaraSmsDeps; twimlReply: () => string | null } {
  const { sb } = w;
  let reply: string | null = null;
  let conversationId: string | null = null;
  const sid = w.params.MessageSid ?? w.params.SmsSid ?? "";
  const accountSid = w.params.AccountSid ?? "";
  let media: { contentType: string; bytes: Uint8Array } | null = null;
  const token = async (key: string) => {
    const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    return Array.from(new Uint8Array(h)).map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 40);
  };

  const deps: ClaraSmsDeps = {
    flags: w.flags,
    now: () => new Date(),
    store: {
      // The webhook's unique sms_messages.message_sid insert already is the atomic inbound claim.
      claimInbound: () => Promise.resolve(true),
      async isSuppressed(phone) {
        const { data: a, error: e1 } = await sb.from("sms_opt_outs").select("normalized_phone").eq("normalized_phone", tail10(phone)).limit(1);
        const { data: b, error: e2 } = await sb.from("outreach_suppressions").select("id").eq("contact_type", "phone").eq("contact_value", phone).limit(1);
        if (e1 || e2) return true; // fail closed
        return !!(a?.length || b?.length);
      },
      suppressEverywhere: () => Promise.resolve(), // handled by the webhook before Clara
      queueStartReview: () => Promise.resolve(),
      // The webhook already opened a human notification for this inbound message.
      queueHuman: () => Promise.resolve(),
      async loadConversation(key) {
        const [line, phone] = key.split("|");
        const { data, error } = await sb.from("clara_sms_conversations").select("id, state").eq("line_e164", line).eq("phone_e164", phone).maybeSingle();
        if (error) throw new Error("conversation_read_failed");
        conversationId = data?.id ?? null;
        const s = data?.state as SmsConversation | undefined;
        return s && Array.isArray(s.turns) ? { ...s, key, phone, line } : null;
      },
      async saveConversation(c) {
        const { data, error } = await sb.from("clara_sms_conversations").upsert({
          line_e164: c.line, phone_e164: c.phone, linked_user_id: c.linkedUserId, lang: c.lang, audience: c.audience,
          state: c, updated_at: new Date().toISOString(),
        }, { onConflict: "line_e164,phone_e164" }).select("id").maybeSingle();
        if (error) throw new Error("conversation_write_failed");
        conversationId = data?.id ?? conversationId;
      },
      async claimOutbound(key) {
        const { error } = await sb.from("clara_sms_outbound_claims").insert({ idempotency_key: key, conversation_id: conversationId });
        return !error;
      },
      async settleOutbound(key, status, preview) {
        await sb.from("clara_sms_outbound_claims").update({ status, preview: preview.slice(0, 400), settled_at: new Date().toISOString() }).eq("idempotency_key", key);
      },
    },
    crm: {
      async isInternalTest(phone) {
        const t = tail10(phone);
        if (INTERNAL_TEST_TAILS.includes(t)) return true;
        const { data, error } = await sb.from("funnel_internal_actors").select("phone").eq("is_active", true).not("phone", "is", null).limit(1000);
        if (error) return true; // fail closed
        return (data ?? []).some((r: { phone: string }) => tail10(r.phone) === t);
      },
      async hasOutreachThread(phone) {
        if (w.qaSimulation && w.flags.dryRun) return false; // simulation only: nothing is sent, nothing commercial is written
        if (w.knownProspect) return true;
        const { data, error } = await sb.from("sms_messages").select("id").eq("direction", "outbound").ilike("phone_number", `%${tail10(phone)}`).limit(1);
        return !!error || !!data?.length;
      },
    },
    identity: {
      verifiedLink: () => Promise.resolve(null),
      handoffLink: () => Promise.resolve(null),
      linkedContext: () => Promise.resolve(null),
    },
    ai: {
      /** Canonical homeowner Clara turn (same engine as the web conversation). Contractors never enter it. */
      async reply({ lang, audience, history }) {
        if (audience !== "homeowner") throw new Error("no_contractor_turn");
        // Simulation never opens a real Clara session: the approved opening is recorded as evidence instead.
        if (w.flags.dryRun) return lang === "en"
          ? "Hello! What would you like to improve, renovate or repair?"
          : "Bonjour ! Que voulez-vous améliorer, rénover ou réparer ?";
        const last = [...history].reverse().find((x) => x.role === "user")?.text ?? "";
        const res = await w.fetchImpl(`${w.functionsUrl}/alex-qualify-turn`, {
          method: "POST", signal: AbortSignal.timeout(9000),
          headers: { "Content-Type": "application/json", apikey: w.anonKey, Authorization: `Bearer ${w.anonKey}` },
          body: JSON.stringify({ session_token: `sms-${await token(`${w.params.To}|${w.params.From}`)}`, user_message: last, language: lang }),
        });
        if (!res.ok) throw new Error("clara_turn_failed");
        const j = await res.json();
        if (j?.status === "qualifying" && typeof j?.next_question?.q === "string") return j.next_question.q;
        if (j?.status === "qualified") return lang === "en"
          ? "I have what I need. Please sign in on unpro.ca so I can create your file and start the search."
          : "J’ai tout ce qu’il me faut. Connectez-vous sur unpro.ca pour que je crée votre dossier et lance la recherche.";
        throw new Error("clara_turn_unusable");
      },
    },
    isr: w.flags.dryRun ? (w.qaSimulation ? isrSimulationPort(() => new Date()) : undefined) : w.isrLive,
    calendar: { slots: () => Promise.resolve([]), confirm: () => Promise.resolve(false), cancel: () => Promise.resolve(false) },
    activation: {
      link: (lang: Lang) => `https://unpro.ca/entrepreneurs/activation-350${lang === "en" ? "?lang=en" : ""}`,
      liveVerified: () => Promise.resolve(false),
    },
    media: {
      async inspect(index) {
        media = await readTwilioMedia(w.params[`MediaUrl${index}`] ?? "", accountSid, w.authToken, w.fetchImpl).catch(() => null);
        return media ? { contentType: media.contentType, bytes: media.bytes.length } : null;
      },
      async keep(index, key) {
        if (!media) return false;
        const ext = media.contentType.split("/")[1];
        const { error } = await sb.storage.from(CLARA_SMS_BUCKET).upload(`${await token(key)}/${sid}-${index}.${ext}`, media.bytes, { contentType: media.contentType, upsert: false });
        return !error;
      },
    },
    transport: { send: (_to, body) => { reply = body; return Promise.resolve("sent"); } },
  };
  return { deps, twimlReply: () => reply };
}

