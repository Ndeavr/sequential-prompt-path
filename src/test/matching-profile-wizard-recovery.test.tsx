import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ invoke: vi.fn(), getSession: vi.fn(), open: vi.fn(), onAuth: vi.fn(), unsubscribe: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: mocks.invoke }, auth: { getSession: mocks.getSession, onAuthStateChange: mocks.onAuth } } }));
vi.mock("@/hooks/useAuthOverlay", () => ({ openAuthOverlay: mocks.open }));
vi.mock("@/components/ui/LanguageToggle", () => ({ useLanguage: () => ({ lang: "fr" }) }));
vi.mock("@/lib/analytics/logFunnelEvent", () => ({ logFunnelEvent: vi.fn() }));
import PageMatchingProfileWizard from "@/pages/entrepreneur/PageMatchingProfileWizard";
let authCallback: (event: string) => void;
beforeEach(() => {
  vi.clearAllMocks();
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.onAuth.mockImplementation((callback) => { authCallback = callback; return { data: { subscription: { unsubscribe: mocks.unsubscribe } } }; });
});
function mount(query = "?audit=synthetic-audit&ref=qa") {
  return render(<HelmetProvider><MemoryRouter initialEntries={[`/entrepreneurs/profil${query}`]}><PageMatchingProfileWizard /></MemoryRouter></HelmetProvider>);
}
describe("wizard authentication recovery", () => {
  it("does not probe a private profile while signed out and opens sign-in only on click", async () => {
    mount();
    const button = await screen.findByRole("button", { name: "Se connecter pour continuer" });
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(mocks.open).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(mocks.open).toHaveBeenCalledWith(expect.objectContaining({ returnPath: window.location.pathname + window.location.search }));
  });
  it("resumes saved answers after sign-in and unsubscribes on leaving", async () => {
    const page = mount("?entry=profile&entreprise=Entreprise+QA");
    await screen.findByRole("button", { name: "Se connecter pour continuer" });
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "synthetic-owner" } } }, error: null });
    mocks.invoke.mockResolvedValue({ data: { ok: true, profile: { business_name: "Entreprise QA", answers: { services_wanted: ["Peinture"], company_description: "Description QA" } } }, error: null });
    await act(async () => authCallback("SIGNED_IN"));
    await screen.findByTestId("profile-draft-review");
    expect(screen.getByLabelText("Description de l'entreprise")).toHaveValue("Description QA");
    expect(screen.getByText("Peinture · Déclaré")).toBeInTheDocument();
    expect(mocks.invoke).toHaveBeenCalledWith("matching-profile", expect.objectContaining({ body: expect.objectContaining({ action: "get" }) }));
    page.unmount();
    expect(mocks.unsubscribe).toHaveBeenCalled();
  });
  it("handles an expired session without an automatic overlay or a blank page", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "synthetic-owner" } } }, error: null });
    mocks.invoke.mockResolvedValue({ data: null, error: { context: new Response(JSON.stringify({ ok: false, error: "authentication_required" }), { status: 401 }) } });
    mount("?lang=en");
    await screen.findByRole("button", { name: "Sign in to continue" });
    await waitFor(() => expect(mocks.open).not.toHaveBeenCalled());
  });
});
