import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReferenceBrokerCard from "./ReferenceBrokerCard";
import { getMyReferenceBroker, setMyReferenceBroker } from "@/services/referenceBrokerService";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), success: vi.fn(), error: vi.fn(),
  user: { id: "synthetic-owner" } as { id: string } | null,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/components/ui/LanguageToggle", () => ({ useLanguage: () => ({ lang: "fr" }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));

const broker = {
  id: "00000000-0000-4000-8000-000000000001",
  professional_name: "Courtier Exemple",
  agency_name: "Agence Exemple",
  city: "Laval",
  license_number: "TEST01",
  license_verified_at: "2026-12-13T12:00:00Z",
};
const alternative = { ...broker, id: "00000000-0000-4000-8000-000000000002", professional_name: "Courtier Démo" };
const empty = { broker: null, consented_at: null, eligible: false };
const saved = { broker, consented_at: "2026-12-13T13:00:00Z", eligible: true };

function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><ReferenceBrokerCard /></QueryClientProvider>);
}

async function selectBroker() {
  await screen.findByText("Vous n’avez pas encore choisi de courtier de référence.");
  fireEvent.change(screen.getByLabelText("Nom, agence ou numéro de permis"), { target: { value: "Exemple" } });
  fireEvent.click(screen.getByRole("button", { name: "Rechercher" }));
  fireEvent.click(await screen.findByRole("radio", { name: /Courtier Exemple/ }));
}

beforeEach(() => {
  mocks.user = { id: "synthetic-owner" };
  vi.clearAllMocks();
  mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "search_reference_brokers" ? [broker, alternative] : empty, error: null }));
});
afterEach(cleanup);

describe("owner reference broker", () => {
  it("does not fetch or render a private choice for a signed-out visitor", () => {
    mocks.user = null;
    const { container } = mount();
    expect(container).toBeEmptyDOMElement();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("requires a new unchecked consent for each selected broker", async () => {
    mount();
    await selectBroker();
    const consent = screen.getByRole("checkbox");
    expect(consent).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Enregistrer mon choix" })).toBeDisabled();
    fireEvent.click(consent);
    expect(screen.getByRole("button", { name: "Enregistrer mon choix" })).toBeEnabled();
    fireEvent.click(screen.getByRole("radio", { name: /Courtier Démo/ }));
    expect(consent).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Enregistrer mon choix" })).toBeDisabled();
    expect(mocks.rpc.mock.calls.some(([name]) => name === "set_my_reference_broker")).toBe(false);
  });

  it("shows a saved choice only after the server confirms it", async () => {
    let confirm: (value: unknown) => void = () => {};
    mocks.rpc.mockImplementation((name: string) => {
      if (name === "set_my_reference_broker") return new Promise(resolve => { confirm = resolve; });
      return Promise.resolve({ data: name === "search_reference_brokers" ? [broker] : empty, error: null });
    });
    mount();
    await selectBroker();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer mon choix" }));
    await screen.findByRole("button", { name: "Enregistrement…" });
    expect(mocks.success).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith("set_my_reference_broker", { p_broker_id: broker.id, p_consent: true });
    confirm({ data: saved, error: null });
    await screen.findByRole("button", { name: "Retirer mon choix" });
    expect(mocks.success).toHaveBeenCalledWith("Votre courtier de référence a été enregistré.");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("keeps an unavailable state distinct from no selection and allows retry", async () => {
    mocks.rpc.mockResolvedValueOnce({ data: null, error: { message: "offline" } });
    mount();
    await screen.findByRole("alert");
    expect(screen.queryByText("Vous n’avez pas encore choisi de courtier de référence.")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rechercher" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await screen.findByText("Vous n’avez pas encore choisi de courtier de référence.");
  });

  it("can revoke a choice even when the broker is no longer eligible", async () => {
    mocks.rpc.mockImplementation(async (name: string) => ({
      data: name === "set_my_reference_broker" ? empty : { ...saved, eligible: false }, error: null,
    }));
    mount();
    await screen.findByText("Vérification à renouveler");
    fireEvent.click(screen.getByRole("button", { name: "Retirer mon choix" }));
    await screen.findByText("Vous n’avez pas encore choisi de courtier de référence.");
    expect(mocks.rpc).toHaveBeenCalledWith("set_my_reference_broker", { p_broker_id: null, p_consent: false });
    expect(mocks.success).toHaveBeenCalledWith("Votre choix a été retiré.");
  });

  it("keeps the previous choice visible when a revocation fails", async () => {
    mocks.rpc.mockImplementation(async (name: string) => name === "set_my_reference_broker"
      ? { data: null, error: { message: "unavailable" } } : { data: saved, error: null });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Retirer mon choix" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalled());
    expect(screen.getByText("Courtier Exemple")).toBeInTheDocument();
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("copies no contact or account fields from the RPC response", async () => {
    mocks.rpc.mockResolvedValue({ data: { ...saved, broker: { ...broker, email: "private@example.test", profile_id: "private-owner" } }, error: null });
    expect(await getMyReferenceBroker()).toEqual(saved);
  });

  it("rejects unconfirmed mutation responses instead of reporting success", async () => {
    mocks.rpc.mockResolvedValue({ data: empty, error: null });
    await expect(setMyReferenceBroker(broker.id, true)).rejects.toThrow("reference_broker_change_unconfirmed");
    await expect(setMyReferenceBroker(broker.id, false)).rejects.toThrow("reference_broker_explicit_consent_required");
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
});
