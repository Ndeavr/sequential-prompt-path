import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BrokerAnswers } from "@/lib/clara/brokerIntake";

const mocks = vi.hoisted(() => ({
  user: null as { id: string } | null,
  profile: null as Record<string, unknown> | null,
  language: "fr" as "fr" | "en",
  onAnswer: null as ((answer: string) => void) | null,
  saveResult: { data: { broker_id: "synthetic-broker", status: "saved" }, error: null } as { data: unknown; error: { message: string } | null },
  promoResult: { data: { status: "pending_verification", amount_cents: 0, auto_renew: false }, error: null } as { data: unknown; error: { message: string } | null },
  rpc: vi.fn(), openAuth: vi.fn(), request: vi.fn(), speak: vi.fn(async () => {}), preparing: vi.fn(), fail: vi.fn(), activate: vi.fn(), clearTranscript: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mocks.user, isLoading: false }) }));
vi.mock("@/hooks/useAuthOverlay", () => ({ openAuthOverlay: mocks.openAuth }));
vi.mock("@/components/ui/LanguageToggle", () => ({ default: () => null, useLanguage: () => ({ lang: mocks.language, setLang: vi.fn() }) }));
vi.mock("@/hooks/useGrowthVoice", () => ({ growthRequest: mocks.request, useGrowthVoice: (_lang: string, answer: (text: string) => void) => { mocks.onAnswer = answer; return { state: "idle", enabled: false, blocked: false, transcript: "", notice: "", speak: mocks.speak, preparing: mocks.preparing, fail: mocks.fail, activate: mocks.activate, clearTranscript: mocks.clearTranscript }; } }));
import BrokerClaraIntake from "@/pages/courtiers/BrokerClaraIntake";

const complete: BrokerAnswers = { identity: "Courtier Exemple, Agence Exemple", brokerageTypes: "résidentiel", territories: "Ville Exemple", clientFocus: "les deux", propertyTypes: "Condo", yearsExperience: "12", annualTransactions: "20", contractorNetwork: "Oui", followup: "Chaque année", goals: "Accompagner mes clients", license: "J12345", contact: "courtier@example.test, lundi au vendredi" };
const store = (scope: string, answers: BrokerAnswers) => sessionStorage.setItem(`unpro:broker-intake:v1:${scope}`, JSON.stringify({ answers, draft: "", editing: null, code: "AGENT01", updatedAt: Date.now() }));
const mount = () => render(<MemoryRouter><BrokerClaraIntake /></MemoryRouter>);
beforeEach(() => {
  sessionStorage.clear(); vi.clearAllMocks(); mocks.user = null; mocks.profile = null; mocks.language = "fr";
  mocks.saveResult = { data: { broker_id: "synthetic-broker", status: "saved" }, error: null };
  mocks.promoResult = { data: { status: "pending_verification", amount_cents: 0, auto_renew: false }, error: null };
  mocks.rpc.mockImplementation(async (name: string) => name === "broker_get_my_profile" ? { data: mocks.profile, error: null } : name === "broker_save_intake" ? mocks.saveResult : mocks.promoResult);
  mocks.request.mockImplementation(async (_route: string, body: { field: string }) => new Response(JSON.stringify({ reply: `Question ${body.field}`, audioTicket: { payload: "synthetic", signature: "synthetic" } })));
});

describe("broker Clara registration", () => {
  it.each(["fr", "en"] as const)("asks one question, accepts text and uses the same dispatcher for voice (%s)", async language => {
    mocks.language = language; mount();
    const identity = language === "fr" ? "Quel est votre nom professionnel et votre agence immobilière ?" : "What is your professional name and real estate agency?";
    fireEvent.change(await screen.findByLabelText(identity), { target: { value: complete.identity } });
    fireEvent.click(screen.getByRole("button", { name: language === "fr" ? "Continuer" : "Continue" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledWith("broker-intake-prompt", expect.objectContaining({ field: "brokerageTypes", lang: language }), expect.any(AbortSignal)));
    act(() => mocks.onAnswer?.("commercial"));
    expect(await screen.findByLabelText(language === "fr" ? "Quels territoires desservez-vous ?" : "Which areas do you serve?")).toBeVisible();
    const requests = mocks.request.mock.calls.map(call => call[1]);
    expect(requests.every(body => Object.keys(body).every(key => ["field", "lang", "intro"].includes(key)))).toBe(true);
  });
  it("preserves a guest draft across sign-in and binds it to the authenticated account", async () => {
    store("guest", complete); const page = mount();
    fireEvent.click(await screen.findByRole("button", { name: "Me connecter pour enregistrer ma fiche" }));
    expect(mocks.openAuth).toHaveBeenCalledWith(expect.objectContaining({ returnPath: "/courtiers/onboarding" }));
    mocks.user = { id: "owner-a" }; page.rerender(<MemoryRouter><BrokerClaraIntake /></MemoryRouter>);
    expect(await screen.findByRole("button", { name: "Créer ma fiche" })).toBeEnabled();
    expect(screen.getByRole("heading", { name: "Courtier Exemple" })).toBeVisible();
    await waitFor(() => expect(sessionStorage.getItem("unpro:broker-intake:v1:guest")).toBeNull());
    expect(JSON.parse(sessionStorage.getItem("unpro:broker-intake:v1:owner-a")!).answers.identity).toBe(complete.identity);
  });
  it("restores known answers from the owned profile without asking them again", async () => {
    mocks.user = { id: "owner-a" }; mocks.profile = { id: "synthetic-broker", intake_answers: { identity: complete.identity, brokerageTypes: "commercial", territories: "Ville Exemple" } };
    mount(); expect(await screen.findByLabelText("Quels types de propriétés et quelles spécialités ?")).toBeVisible();
    expect(screen.queryByLabelText("Quel est votre nom professionnel et votre agence immobilière ?")).toBeNull();
    expect(mocks.rpc).toHaveBeenCalledWith("broker_get_my_profile", undefined);
  });
  it("never carries another signed-in account's answers into a new account", async () => {
    mocks.user = { id: "owner-a" }; store("owner-a", complete); const page = mount();
    await screen.findByRole("heading", { name: "Courtier Exemple" });
    mocks.user = { id: "owner-b" }; page.rerender(<MemoryRouter><BrokerClaraIntake /></MemoryRouter>);
    expect(await screen.findByLabelText("Quel est votre nom professionnel et votre agence immobilière ?")).toHaveValue("");
    expect(screen.queryByRole("heading", { name: "Courtier Exemple" })).toBeNull();
    expect(mocks.clearTranscript).toHaveBeenCalled();
  });
  it("does not claim save or activation when saving fails", async () => {
    mocks.user = { id: "owner-a" }; store("owner-a", complete); mocks.saveResult = { data: null, error: { message: "save_failed" } };
    mount(); fireEvent.click(await screen.findByRole("button", { name: "Créer ma fiche" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Je n'ai pas pu enregistrer votre fiche");
    expect(mocks.rpc.mock.calls.some(call => call[0] === "broker_activate_promo")).toBe(false);
    expect(screen.queryByText("Fiche enregistrée.")).toBeNull();
  });
  it("offers a sign-in return when a save discovers an expired session", async () => {
    mocks.user = { id: "owner-a" }; store("owner-a", complete); mocks.saveResult = { data: null, error: { message: "auth_required" } };
    mount(); fireEvent.click(await screen.findByRole("button", { name: "Créer ma fiche" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Votre session a expiré");
    fireEvent.click(screen.getByRole("button", { name: "Me connecter pour enregistrer ma fiche" }));
    expect(mocks.openAuth).toHaveBeenCalledWith(expect.objectContaining({ returnPath: "/courtiers/onboarding" }));
    expect(JSON.parse(sessionStorage.getItem("unpro:broker-intake:v1:owner-a")!).answers).toEqual(complete);
  });
  it("explains a licence promotion conflict without claiming activation", async () => {
    mocks.user = { id: "owner-a" }; store("owner-a", complete); mocks.promoResult = { data: null, error: { message: "promotion_already_used" } };
    mount(); fireEvent.click(await screen.findByRole("button", { name: "Créer ma fiche" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Ce permis est déjà lié à une activation");
    expect(screen.queryByText(/Vos 12 mois gratuits sont activés/)).toBeNull();
  });
  it("keeps successful saving separate from failed activation and retries only the promo", async () => {
    mocks.user = { id: "owner-a" }; store("owner-a", complete); mocks.promoResult = { data: null, error: { message: "provider_unavailable" } };
    mount(); fireEvent.click(await screen.findByRole("button", { name: "Créer ma fiche" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Votre fiche est enregistrée, mais l'activation gratuite n'a pas abouti");
    expect(screen.queryByText("Vos 12 mois gratuits sont activés.")).toBeNull();
    mocks.promoResult = { data: { status: "pending_verification", amount_cents: 0, auto_renew: false }, error: null };
    fireEvent.click(screen.getByRole("button", { name: "Réessayer l'activation gratuite" }));
    expect(await screen.findByText(/Vos 12 mois gratuits commencent dès la vérification/)).toBeVisible();
    expect(mocks.rpc.mock.calls.filter(call => call[0] === "broker_save_intake")).toHaveLength(1);
    expect(mocks.rpc.mock.calls.filter(call => call[0] === "broker_activate_promo")).toHaveLength(2);
  });
  it("refuses an incomplete activation receipt instead of showing success", async () => {
    mocks.user = { id: "owner-a" }; store("owner-a", complete); mocks.promoResult = { data: { status: "activated" }, error: null };
    mount(); fireEvent.click(await screen.findByRole("button", { name: "Créer ma fiche" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("l'activation gratuite n'a pas abouti");
    expect(screen.queryByText("Vos 12 mois gratuits sont activés.")).toBeNull();
  });
  it("shows activation only from an active server receipt with an unexpired period", async () => {
    mocks.user = { id: "owner-a" }; store("owner-a", complete);
    mocks.promoResult = { data: { status: "activated", active: true, expires_at: "2099-12-01T00:00:00Z", amount_cents: 0, auto_renew: false }, error: null };
    mount(); fireEvent.click(await screen.findByRole("button", { name: "Créer ma fiche" }));
    expect(await screen.findByText(/Vos 12 mois gratuits sont activés/)).toBeVisible();
  });
  it("does not carry a verified badge to an edited professional identity", async () => {
    mocks.user = { id: "owner-a" };
    mocks.profile = { intake_answers: complete, professional_name: "Courtier Exemple", agency_name: "Agence Exemple", license_number: "J12345", license_verification_status: "verified", license_verified_at: "2026-01-01T00:00:00Z" };
    mount(); expect(await screen.findByText(/Permis vérifié/)).toBeVisible();
    fireEvent.click(screen.getByText("Vérifiez vos réponses"));
    fireEvent.click(screen.getByRole("button", { name: "Modifier : Quel est votre nom professionnel et votre agence immobilière ?" }));
    fireEvent.change(screen.getByLabelText("Quel est votre nom professionnel et votre agence immobilière ?"), { target: { value: "Autre Courtier, Agence Exemple" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer la réponse" }));
    expect(await screen.findByText(/Déclaré, vérification en attente/)).toBeVisible();
    expect(screen.queryByText(/Permis vérifié/)).toBeNull();
  });
  it("does not present a revoked or expired historical activation as active", async () => {
    mocks.user = { id: "owner-a" };
    mocks.profile = { intake_answers: complete, promo_activated_at: "2025-01-01T00:00:00Z", promo_expires_at: "2099-12-01T00:00:00Z", promo_active: false, license_verification_status: "revoked" };
    mount(); expect(await screen.findByText(/Cette activation gratuite a déjà été utilisée/)).toBeVisible();
    expect(screen.queryByText(/Vos 12 mois gratuits sont activés/)).toBeNull();
    expect(screen.getByText(/Déclaré, vérification en attente/)).toBeVisible();
  });
});
