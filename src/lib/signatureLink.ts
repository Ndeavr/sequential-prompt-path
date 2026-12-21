// Private client links for a confirmed Signature visit (/rdv/confirmation#token).
// The token travels in the URL fragment only: it is moved to tab memory and removed from the address
// before any page tracking starts, so it never reaches server logs, analytics or referrers.
export type SignatureLinkKind = "confirmation";
const PATHS: Record<string, SignatureLinkKind> = { "/rdv/confirmation": "confirmation" };
const key = (kind: SignatureLinkKind) => "unpro_rdv_link_" + kind;
const valid = (v: string | null): v is string => !!v && /^[A-Za-z0-9_-]{20}$/.test(v);

export function captureSignatureLinkToken(): void {
  try {
    const kind = PATHS[window.location.pathname.replace(/\/$/, "")];
    if (!kind || !window.location.hash) return;
    const token = window.location.hash.slice(1);
    if (valid(token)) window.sessionStorage.setItem(key(kind), token);
    window.history.replaceState(window.history.state, "", window.location.pathname);
  } catch { /* the page shows an invalid-link message */ }
}
export function readSignatureLinkToken(kind: SignatureLinkKind): string | null {
  try { const t = window.sessionStorage.getItem(key(kind)); return valid(t) ? t : null; } catch { return null; }
}

// `test` marks a simulated visit: the calendar entry is labelled TEST and nothing is ever created on a server.
export type SignatureVisit = { start: string; end: string; uid: string; issued_at: string; company: string; language: "fr" | "en"; test?: boolean };
const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
export function signatureVisitTitle(v: Pick<SignatureVisit, "company" | "language" | "test">): string {
  return (v.test ? "TEST — " : "") + (v.language === "en" ? "Free estimate, interior painting — " + v.company : "Soumission gratuite, peinture intérieure — " + v.company);
}
const details = (lang: "fr" | "en") => lang === "en" ? "Appointment confirmed through UNPRO." : "Rendez-vous confirmé avec UNPRO.";
// RFC 5545 event: real start/end in UTC, stable UID, no personal data. Works with Apple Calendar and Outlook.
export function buildSignatureIcs(v: SignatureVisit): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//UNPRO//Rendez-vous Signature//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", "UID:" + v.uid, "DTSTAMP:" + stamp(v.issued_at), "DTSTART:" + stamp(v.start), "DTEND:" + stamp(v.end),
    "SUMMARY:" + esc(signatureVisitTitle(v)), "DESCRIPTION:" + esc(details(v.language)), "STATUS:CONFIRMED", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}
export function signatureGoogleCalendarUrl(v: SignatureVisit): string {
  const q = new URLSearchParams({ action: "TEMPLATE", text: signatureVisitTitle(v), dates: stamp(v.start) + "/" + stamp(v.end), ctz: "America/Toronto", details: details(v.language) });
  return "https://calendar.google.com/calendar/render?" + q.toString();
}
// Date and real start–end hours in Québec time, whatever the device's time zone.
export function formatSignatureVisit(start: string, end: string, lang: "fr" | "en"): { date: string; time: string } {
  const locale = lang === "en" ? "en-CA" : "fr-CA", timeZone = "America/Toronto";
  const hour = (iso: string) => new Date(iso).toLocaleTimeString(locale, { timeZone, hour: "numeric", minute: "2-digit" });
  return { date: new Date(start).toLocaleDateString(locale, { timeZone, weekday: "long", day: "numeric", month: "long", year: "numeric" }), time: hour(start) + " – " + hour(end) };
}
