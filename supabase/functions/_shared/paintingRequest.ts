// Pure validation / durable daily idempotency for the painting SMS request path.
const fsas = new Set("H1B H1G H1H H2Y H2Z H3A H3B H3G H3H H3X H3Y H3Z H4W H4X H7N H7R J4G J4H J4J J4K J4L J4M J4N".split(" "));
export function cleanText(input: unknown, max: number): string {
  return typeof input === "string" ? input.trim().slice(0, max) : "";
}
export function normalizeCallbackPhone(input: unknown): string | null {
  const p = cleanText(input, 40).replace(/[\s().-]/g, "");
  return /^(?:\+?1)?[2-9]\d{2}[2-9]\d{6}$/.test(p) ? "+1" + p.slice(-10) : null;
}
export function validPaintingPostal(input: unknown): string | null {
  const p = cleanText(input, 12).toUpperCase().replace(/\s+/g, "");
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(p) && fsas.has(p.slice(0, 3)) ? p : null;
}
export function exactPaintingContractor(name: string): boolean {
  return /^(la )?boite a outils?$/.test(name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " "));
}
export async function dailyPaintingRequestId(userId: string, contractorId: string, now = new Date()): Promise<string> {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("painting-request:v1:" + userId + ":" + contractorId + ":" + day))).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const h = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20);
}
export function paintingRequestSms(phone: string, postal: string, id: string, isTest = false): string {
  if (isTest) return `UNPRO TEST - Demande de peinture. Ref. ${id.slice(0, 8)}. Aucune action requise.`;
  return "UNPRO — Nouvelle demande de RDV peinture intérieure. Secteur : " + postal.slice(0,3) + ". Rappel client : " + phone + ". Réf. " + id.slice(0,8) + ". À confirmer.";
}
// Internal notice for requests UNPRO handles itself: no client name, phone, email or address.
export function paintingInternalSms(kind: string, id: string, isTest = false): string {
  const label = cleanText(kind, 60).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w ,'-]/g, "") || "a traiter";
  return "UNPRO" + (isTest ? " TEST" : "") + " - Demande peinture interieure enregistree (" + label + "). Ref. " + id.slice(0, 8) +
    ". Details dans les notifications UNPRO.";
}
export type PaintingSmsRow = { status: string | null; twilio_sid: string | null; error_code: string | null };
export type PaintingSmsDecision = { send: boolean; notification: "provider_accepted" | "unconfirmed" | "not_sent"; provider_status: string };
// One provider acceptance per request. Only a recorded, definitive pre-provider refusal may be retried, at most three attempts.
export function paintingSmsDecision(rows: PaintingSmsRow[] | null, opts: { retry: boolean; ageMs: number }): PaintingSmsDecision {
  if (!rows) return { send: false, notification: "not_sent", provider_status: "history_unreadable" };
  const accepted = rows.find(r => r.twilio_sid);
  if (accepted) return { send: false, notification: "provider_accepted", provider_status: accepted.status || "accepted" };
  const unknown = rows.find(r => r.status === "queued" || r.status === "sending" || r.error_code === "network");
  if (unknown) return { send: false, notification: "unconfirmed", provider_status: unknown.error_code === "network" ? "network_unknown" : String(unknown.status) };
  if (rows.length >= 3) return { send: false, notification: "not_sent", provider_status: "retry_limit" };
  // A resubmission with no audit row may race the first attempt: wait two minutes before taking over.
  if (opts.retry && !rows.length && opts.ageMs < 120000) return { send: false, notification: "unconfirmed", provider_status: "first_attempt_in_progress" };
  return { send: true, notification: "not_sent", provider_status: "attempting" };
}
// Campaign attribution sent by the browser: UTM labels only, bounded URL-safe values. No click identifier is accepted.
export function cleanAttribution(input: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input || typeof input !== "object") return out;
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
    const value = (input as Record<string, unknown>)[key];
    if (typeof value === "string" && /^[\w.~:-]{1,200}$/.test(value)) out[key] = value;
  }
  return out;
}
// Signature booking (La Boîte à Outils free estimate): internal notice with the admin review link only.
// No client name, phone, email or address ever enters the text.
export function isSignatureTestName(name: unknown): boolean {
  return typeof name === "string" && /^joe test$/i.test(name.trim());
}
export function signatureAdminLink(id: string, isTest = false): string {
  return "https://unpro.ca/admin/appointments?signature=" + id + (isTest ? "&simulation=1" : "");
}
// Single link of the request SMS: the signed-in company (or an administrator) sees the visit, confirms it, then adds it to a calendar.
export function signatureProLink(id: string, isTest = false): string {
  return "https://unpro.ca/rdv/entrepreneur?visite=" + id + (isTest ? "&simulation=1" : "");
}
export function signatureBookingSms(id: string, startIso: string, isTest = false): string {
  const when = new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Toronto", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date(startIso)).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w .,:-]/g, " ").replace(/\s+/g, " ").trim();
  return "UNPRO" + (isTest ? " TEST" : "") + " - Visite Signature en attente, La Boite a Outils, " + when +
    ". Voir et confirmer : " + signatureProLink(id, isTest);
}
export type SlotWindow = { start: string | null; end: string | null };
// True when two half-open windows overlap. Unreadable dates count as overlapping (fail closed).
export function windowsOverlap(a: SlotWindow, b: SlotWindow): boolean {
  const [as, ae, bs, be] = [a.start, a.end, b.start, b.end].map(v => Date.parse(v ?? ""));
  if (![as, ae, bs, be].every(Number.isFinite)) return true;
  return as < be && bs < ae;
}

// Client confirmation of a Signature booking: two private links whose tokens are stored only as hashes.
export const SIGNATURE_COMPANY = "La Boîte à Outils";
export function signatureToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}
export const validSignatureToken = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{20}$/.test(v);
export async function sha256Hex(value: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, "0")).join("");
}
// Stable calendar UID that never exposes the booking id.
export async function signatureCalendarUid(bookingId: string): Promise<string> {
  return "rdv-" + (await sha256Hex("signature-calendar-uid:" + bookingId)).slice(0, 32) + "@unpro.ca";
}
export function signatureWhen(startIso: string, lang: "fr" | "en"): string {
  const d = new Date(startIso), tz = "America/Toronto";
  if (lang === "en") {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, weekday: "long", month: "long", day: "numeric" }).format(d) + " at " +
      new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace("AM", "a.m.").replace("PM", "p.m.");
  }
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const hour = Number(parts.find(p => p.type === "hour")?.value), minute = parts.find(p => p.type === "minute")?.value ?? "00";
  return new Intl.DateTimeFormat("fr-CA", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(d) +
    " à " + hour + " h" + (minute === "00" ? "" : " " + minute);
}
export const signatureViewLink = (token: string) => "https://unpro.ca/rdv/confirmation#" + token;
export function signatureClientSms(startIso: string, lang: "fr" | "en", viewToken: string): string {
  return lang === "en"
    ? "UNPRO — Your appointment with " + SIGNATURE_COMPANY + " is confirmed for " + signatureWhen(startIso, "en").replace(/\.$/, "") +
      ". View my appointment: " + signatureViewLink(viewToken)
    : "UNPRO — Votre rendez-vous avec " + SIGNATURE_COMPANY + " est confirmé pour le " + signatureWhen(startIso, "fr") +
      ". Voir mon rendez-vous : " + signatureViewLink(viewToken);
}
