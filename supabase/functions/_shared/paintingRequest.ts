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
