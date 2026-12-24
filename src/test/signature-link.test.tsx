import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { buildSignatureIcs, captureSignatureLinkToken, readSignatureLinkToken, signatureGoogleCalendarUrl } from "@/lib/signatureLink";

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));
import Page from "@/pages/PageSignatureAppointmentLink";

const TOKEN = "Abcdefghij_-12345678";
const visit = { start: "2099-07-14T17:00:00.000Z", end: "2099-07-14T18:30:00.000Z", uid: "rdv-0123456789abcdef0123456789abcdef@unpro.ca",
  issued_at: "2099-07-01T12:00:00.000Z", company: "La Boîte à Outils", language: "fr" as const };
const open = (path: string, hash = "") => { window.sessionStorage.clear(); window.history.replaceState(null, "", path + hash); captureSignatureLinkToken(); };
const show = () => render(<HelmetProvider><Page /></HelmetProvider>);

describe("private Signature appointment links", () => {
  beforeEach(() => { invoke.mockReset(); Object.defineProperty(window.navigator, "language", { value: "fr-CA", configurable: true }); });

  it("takes the token out of the address before anything can record it", () => {
    open("/rdv/confirmation", "#" + TOKEN);
    expect(window.location.href.includes(TOKEN)).toBe(false);
    expect(window.location.hash).toBe("");
    expect(readSignatureLinkToken("confirmation")).toBe(TOKEN);
    open("/rdv/agenda", "#" + TOKEN);
    captureSignatureLinkToken();
    expect(window.location.hash).toBe("#" + TOKEN); // retired path: nothing captured
    open("/book/la-boite-a-outils", "#" + TOKEN);
    expect(window.location.hash).toBe("#" + TOKEN);
  });

  it("builds an .ics with the real UTC start and end, a stable UID and no personal data", () => {
    const ics = buildSignatureIcs(visit);
    expect(ics).toBe(buildSignatureIcs(visit));
    expect(ics.split("\r\n")).toEqual(expect.arrayContaining(["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", "UID:" + visit.uid,
      "DTSTAMP:20990701T120000Z", "DTSTART:20990714T170000Z", "DTEND:20990714T183000Z", "STATUS:CONFIRMED", "END:VEVENT", "END:VCALENDAR"]));
    expect(ics).toContain("SUMMARY:Soumission gratuite\\, peinture intérieure — La Boîte à Outils");
    expect(/ATTENDEE|ORGANIZER|LOCATION|@(?!unpro\.ca)/.test(ics)).toBe(false);
    const g = new URL(signatureGoogleCalendarUrl(visit));
    expect([g.origin + g.pathname, g.searchParams.get("dates"), g.searchParams.get("ctz")])
      .toEqual(["https://calendar.google.com/calendar/render", "20990714T170000Z/20990714T183000Z", "America/Toronto"]);
  });

  it("shows the confirmed visit, then the blue calendar button opens Google and .ics choices", async () => {
    open("/rdv/confirmation", "#" + TOKEN);
    invoke.mockResolvedValue({ data: { valid: true, kind: "confirmation", status: "confirmed", company: visit.company, language: "fr", start: visit.start, end: visit.end, timezone: "America/Toronto", uid: visit.uid, issued_at: visit.issued_at }, error: null });
    show();
    await waitFor(() => expect(screen.getByTestId("signature-visit-status").textContent).toContain("Rendez-vous confirmé"));
    expect(invoke).toHaveBeenCalledWith("painting-appointment-request", { body: { action: "signature_link", kind: "confirmation", token: TOKEN } });
    expect(screen.getByTestId("signature-visit-date").textContent).toBe("mardi 14 juillet 2099");
    expect(screen.getByTestId("signature-visit-time").textContent).toMatch(/13 h 00\s–\s14 h 30 \(heure du Québec\)/);
    expect(screen.getByText("La Boîte à Outils")).toBeTruthy();
    expect(screen.queryByText("Google Agenda")).toBeNull();
    const add = screen.getByRole("button", { name: "Ajouter à mon agenda" });
    expect(add.className).toContain("bg-blue-600");
    expect(add.compareDocumentPosition(screen.getByText("Soumission gratuite — peinture intérieure")) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    fireEvent.click(add);
    expect(screen.getByRole("link", { name: "Google Agenda" }).getAttribute("href")).toContain("dates=20990714T170000Z%2F20990714T183000Z");
    const ics = screen.getByRole("link", { name: "Apple ou Outlook (.ics)" });
    expect(decodeURIComponent(ics.getAttribute("href")!)).toContain("UID:" + visit.uid);
    expect(ics.getAttribute("download")).toBe("rendez-vous-unpro.ics");
    expect(document.body.textContent?.includes(TOKEN)).toBe(false);
  });

  it("offers the same button and choices in English when known", async () => {
    open("/rdv/confirmation", "#" + TOKEN);
    invoke.mockResolvedValue({ data: { valid: true, kind: "confirmation", status: "confirmed", company: visit.company, language: "en", start: visit.start, end: visit.end, timezone: "America/Toronto", uid: visit.uid, issued_at: visit.issued_at }, error: null });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Add to my calendar" }));
    expect(screen.getByRole("link", { name: "Google Calendar" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Apple or Outlook (.ics)" })).toBeTruthy();
    expect(screen.getByText("Appointment confirmed")).toBeTruthy();
  });

  it.each([["expired", "Ce lien a expiré."], ["cancelled", "Ce rendez-vous a été annulé. Ce lien n'est plus valide."],
    ["changed", "Ce rendez-vous a été modifié. Ce lien n'est plus valide."], ["invalid", "Ce lien n'est pas valide."]])("refuses a %s link", async (reason, text) => {
    open("/rdv/confirmation", "#" + TOKEN);
    invoke.mockResolvedValue({ data: { valid: false, reason }, error: null });
    show();
    expect((await screen.findByRole("alert")).textContent).toBe(text);
    expect(screen.queryByRole("button", { name: "Ajouter à mon agenda" })).toBeNull();
  });

  it("refuses without calling the server when there is no token, and reports a failed read honestly", async () => {
    open("/rdv/confirmation");
    const first = show();
    expect((await screen.findByRole("alert")).textContent).toBe("Ce lien n'est pas valide.");
    expect(invoke).not.toHaveBeenCalled();
    first.unmount();
    open("/rdv/confirmation", "#" + TOKEN);
    invoke.mockResolvedValue({ data: null, error: new Error("down") });
    show();
    expect(await screen.findByText("Impossible de vérifier le rendez-vous pour le moment.")).toBeTruthy();
  });
});
