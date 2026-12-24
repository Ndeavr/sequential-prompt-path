import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";

const invoke = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: (...a: unknown[]) => invoke(...a) } } }));
import Page from "@/pages/PageSignatureProAppointment";

const ID = "c7c7c7c7-c7c7-4c7c-8c7c-c7c7c7c7c7c7";
const base = { can_confirm: true, is_test: false, company: "La Boîte à Outils", service: "interior_painting_estimate", start: "2099-07-14T17:00:00.000Z",
  end: "2099-07-14T18:30:00.000Z", timezone: "America/Toronto", uid: "rdv-0123456789abcdef0123456789abcdef@unpro.ca", issued_at: "2099-07-01T12:00:00.000Z" };
let server: { status: string; is_test: boolean };
const refuse = (code: string, status: number) => ({ data: null, error: { context: new Response(JSON.stringify({ error: code }), { status }) } });
const calls = (action: string) => invoke.mock.calls.filter(c => (c[1] as { body: { action: string } }).body.action === action);
const show = (search: string) => render(<HelmetProvider><MemoryRouter initialEntries={["/rdv/entrepreneur" + search]}><Page /></MemoryRouter></HelmetProvider>);
const setLang = (v: string) => Object.defineProperty(window.navigator, "language", { value: v, configurable: true });

describe("entrepreneur Signature link", () => {
  beforeEach(() => {
    setLang("fr-CA"); server = { status: "pending", is_test: false }; invoke.mockReset();
    invoke.mockImplementation(async (_fn: string, { body }: { body: { action: string; simulate?: boolean } }) => {
      if (body.action === "signature_pro_view") return { data: { ...base, status: server.status, is_test: server.is_test, can_confirm: server.status === "pending" }, error: null };
      if (server.status !== "pending") return refuse("not_pending", 409);
      if (body.simulate || server.is_test) return { data: { status: "pending", simulated: true, would_confirm: true }, error: null };
      server.status = "confirmed";
      return { data: { status: "confirmed", simulated: false, client_sms: { status: "provider_accepted" } }, error: null };
    });
  });

  it("opening the link only reads; confirming needs an explicit second step, then the calendar sits under the details", async () => {
    show("?visite=" + ID);
    await waitFor(() => expect(screen.getByTestId("signature-pro-status").textContent).toContain("Visite à confirmer"));
    expect(screen.getByTestId("signature-pro-date").textContent).toBe("mardi 14 juillet 2099");
    expect(screen.getByTestId("signature-pro-time").textContent).toMatch(/13 h 00\s–\s14 h 30 \(heure du Québec\)/);
    expect(calls("signature_confirm")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Ajouter à mon agenda" })).toBeNull();
    const confirm = screen.getByRole("button", { name: "Confirmer le rendez-vous" });
    expect(confirm.className).toContain("bg-blue-600");
    fireEvent.click(confirm);
    expect(calls("signature_confirm")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(calls("signature_confirm")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le rendez-vous" }));
    fireEvent.click(screen.getByRole("button", { name: "Oui, confirmer" }));
    await waitFor(() => expect(screen.getByTestId("signature-pro-status").textContent).toContain("Rendez-vous confirmé"));
    expect(calls("signature_confirm").map(c => c[1])).toEqual([{ body: { action: "signature_confirm", id: ID, confirm: true } }]);
    expect(screen.getByRole("status").textContent).toBe("Le client a été avisé par texto.");
    expect(screen.queryByRole("button", { name: "Confirmer le rendez-vous" })).toBeNull();
    const add = screen.getByRole("button", { name: "Ajouter à mon agenda" });
    expect(add.compareDocumentPosition(screen.getByText("Soumission gratuite — peinture intérieure")) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    fireEvent.click(add);
    expect(screen.getByRole("link", { name: "Google Agenda" }).getAttribute("href")).toContain("dates=20990714T170000Z%2F20990714T183000Z");
    const ics = decodeURIComponent(screen.getByRole("link", { name: "Apple ou Outlook (.ics)" }).getAttribute("href")!);
    expect(ics).toContain("UID:" + base.uid);
    expect(ics).toContain("DTSTART:20990714T170000Z");
    expect(ics).toContain("DTEND:20990714T183000Z");
    expect(ics.includes(ID) || /ATTENDEE|ORGANIZER|LOCATION/.test(ics)).toBe(false);
  });

  it("the same link reopened after confirmation still shows the confirmed visit and the calendar, without a confirm button", async () => {
    server.status = "confirmed";
    show("?visite=" + ID);
    await waitFor(() => expect(screen.getByTestId("signature-pro-status").textContent).toContain("Rendez-vous confirmé"));
    expect(screen.getByRole("button", { name: "Ajouter à mon agenda" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Confirmer le rendez-vous" })).toBeNull();
    expect(calls("signature_confirm")).toHaveLength(0);
  });

  it("a visit confirmed elsewhere in the meantime is shown as confirmed, never confirmed twice", async () => {
    show("?visite=" + ID);
    fireEvent.click(await screen.findByRole("button", { name: "Confirmer le rendez-vous" }));
    server.status = "confirmed";
    fireEvent.click(screen.getByRole("button", { name: "Oui, confirmer" }));
    await waitFor(() => expect(screen.getByTestId("signature-pro-status").textContent).toContain("Rendez-vous confirmé"));
    expect(screen.getByRole("alert").textContent).toBe("Cette visite n'est plus en attente.");
    expect(screen.getByRole("button", { name: "Ajouter à mon agenda" })).toBeTruthy();
  });

  it("a cancelled visit shows no confirm and no calendar", async () => {
    server.status = "cancelled";
    show("?visite=" + ID);
    await waitFor(() => expect(screen.getByTestId("signature-pro-status").textContent).toContain("Rendez-vous annulé"));
    expect(screen.queryByRole("button", { name: "Confirmer le rendez-vous" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ajouter à mon agenda" })).toBeNull();
  });

  it("simulation (test visit) lets the calendar be tried, sends simulate, and the visit stays pending", async () => {
    server.is_test = true;
    show("?visite=" + ID + "&simulation=1");
    await waitFor(() => expect(screen.getByTestId("signature-pro-test")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le rendez-vous" }));
    fireEvent.click(screen.getByRole("button", { name: "Oui, confirmer" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Simulation réussie"));
    expect(calls("signature_confirm").map(c => c[1])).toEqual([{ body: { action: "signature_confirm", id: ID, confirm: true, simulate: true } }]);
    expect([server.status, screen.getByTestId("signature-pro-status").textContent]).toEqual(["pending", "Visite à confirmer"]);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter à mon agenda" }));
    expect(decodeURIComponent(screen.getByRole("link", { name: "Apple ou Outlook (.ics)" }).getAttribute("href")!)).toContain("SUMMARY:TEST — ");
    expect(screen.getByRole("link", { name: "Google Agenda" }).getAttribute("href")).toContain("TEST");
  });

  it("an account that does not own the company sees nothing about the visit", async () => {
    invoke.mockImplementation(async () => refuse("not_authorized", 403));
    show("?visite=" + ID);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Cette visite n'est pas associée à votre compte."));
    expect(screen.queryByTestId("signature-pro-date")).toBeNull();
    expect(screen.queryByRole("button", { name: "Confirmer le rendez-vous" })).toBeNull();
  });

  it("a malformed link asks the server nothing; English devices get the English page", async () => {
    show("?visite=nope");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Ce lien n'est pas valide."));
    expect(invoke).not.toHaveBeenCalled();
    document.body.innerHTML = ""; setLang("en-CA"); server.status = "confirmed";
    show("?visite=" + ID);
    await waitFor(() => expect(screen.getByTestId("signature-pro-status").textContent).toContain("Appointment confirmed"));
    expect(screen.getByTestId("signature-pro-time").textContent).toMatch(/1:00\s?p\.m\.\s–\s2:30\s?p\.m\. \(Québec time\)/);
    expect(screen.getByRole("button", { name: "Add to my calendar" })).toBeTruthy();
  });
});
