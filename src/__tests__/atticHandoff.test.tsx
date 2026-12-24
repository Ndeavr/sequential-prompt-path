import AtticMeasure from "@/components/calculators/AtticMeasure";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import AtticCalculator from "@/components/calculators/AtticCalculator";
import { DEFAULT_ATTIC_DRAFT, type AtticDraft } from "@/lib/atticIntelligence";
import type { AtticSessionDraft } from "@/lib/atticSessionDraft";

const mocks = vi.hoisted(() => ({ user: { id: "synthetic-user" }, known: vi.fn(), preview: vi.fn(), clara: vi.fn(), booking: vi.fn() }));
vi.mock("@/stores/authSessionStore", () => ({ useAuthSession: () => ({ session: { user: mocks.user }, loading: false }) }));
vi.mock("@/services/atticProjectHandoff", async () => {
  const { getCompleteDeclaredAddress, isVerified } = await import("@/types/address");
  return { readKnownAtticAddress: mocks.known, previewAtticMatches: mocks.preview, writeAtticBooking: mocks.booking,
    atticAddress: (a: import("@/types/address").VerifiedAddress | null) => a && (isVerified(a) ? { address: a.fullAddress, city: a.city } : getCompleteDeclaredAddress(a) ? { address: a.raw, city: a.declared?.city } : null) };
});
vi.mock("@/hooks/useAddressAutocomplete", () => ({ useAddressAutocomplete: () => ({ predictions: [], enabled: false, search: vi.fn(), reset: vi.fn() }) }));
vi.mock("@/components/home-light/ClaraConversationBox", () => ({ default: (props: unknown) => { mocks.clara(props); return null; } }));
vi.mock("@/components/auth/PhoneOtpForm", () => ({ default: () => null }));
import AtticMatchingDialog from "@/components/calculators/AtticMatchingDialog";
const address = { verified: false as const, raw: "100 Synthetic Street, Testville, QC", declared: { street: "100 Synthetic Street", city: "Testville", province: "QC", postalCode: "" } };
function CalculatorHarness() { const [d, set] = useState<AtticDraft>({ ...DEFAULT_ATTIC_DRAFT }); return <AtticCalculator draft={d} onChange={set} lang="fr" onFind={vi.fn()} onReset={vi.fn()} />; }
function DialogHarness({ known = false }: { known?: boolean }) {
  const [state, set] = useState<AtticSessionDraft>({ draft: { ...DEFAULT_ATTIC_DRAFT, illustration: false, area: "2858", currentR: "45", targetR: "65" }, address: known ? address : null, confirmed: false, view: "list", searching: true, handoffId: "synthetic-handoff" });
  return <MemoryRouter><AtticMatchingDialog open onOpenChange={vi.fn()} state={state} onChange={set} lang="fr" sourcePage="/subventions/renoclimat" scope="user:synthetic-user" /></MemoryRouter>;
}
beforeEach(() => { mocks.known.mockReset().mockResolvedValue(null); mocks.preview.mockReset().mockResolvedValue({ matches: [{ id: "synthetic-pro", business_name: "Synthetic Insulation", slug: "synthetic-pro", reasons: [] }], reason: null }); mocks.clara.mockReset(); });
afterEach(cleanup);
describe("explicit calculator operations", () => {
  it("keeps precise and out-of-range fields while using slider quick picks", () => {
    render(<CalculatorHarness />); fireEvent.change(screen.getByLabelText("Surface à isoler (pi²)", { exact: true }), { target: { value: "2858" } });
    fireEvent.change(screen.getByLabelText("Valeur R actuelle", { exact: true }), { target: { value: "45" } });
    expect((screen.getByLabelText("Surface à isoler (pi²)", { exact: true }) as HTMLInputElement).value).toBe("2858");
    expect((screen.getByLabelText("Valeur R finale prévue", { exact: true }) as HTMLInputElement).value).toBe("60");
    fireEvent.click(screen.getByRole("button", { name: "Appliquer cette cible" }));
    expect((screen.getByLabelText("Valeur R finale prévue", { exact: true }) as HTMLInputElement).value).toBe("65");
  });
  it("measurement does not overwrite current R until apply and keeps NEW material separate", () => {
    render(<CalculatorHarness />); fireEvent.click(screen.getByRole("button", { name: "Estimer mon R actuel" }));
    fireEvent.change(screen.getByLabelText("Matériau existant"), { target: { value: "cellulose" } });
    fireEvent.change(screen.getByLabelText("Épaisseur mesurée (tassée)"), { target: { value: "10" } });
    expect((screen.getByLabelText("Valeur R actuelle", { exact: true }) as HTMLInputElement).value).toBe("20");
    fireEvent.click(screen.getByRole("button", { name: "Appliquer ce R estimé" }));
    expect((screen.getByLabelText("Valeur R actuelle", { exact: true }) as HTMLInputElement).value).toBe("36");
    expect((screen.getByLabelText("Nouvel isolant préféré") as HTMLSelectElement).value).toBe("unknown");
  });
});
describe("private address and consumed handoff", () => {
  it("known address requires explicit Yes before matching", async () => {
    render(<DialogHarness known />); expect(mocks.preview).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole("button", { name: /^Oui$/ }));
    await waitFor(() => expect(mocks.preview).toHaveBeenCalledWith(expect.objectContaining({ area: "2858", currentR: "45", targetR: "65" }), "fr", "/subventions/renoclimat", address));
  });
  it("new address is reviewed then confirmed, and edits invalidate previous confirmation", async () => {
    render(<DialogHarness />); fireEvent.change(screen.getByLabelText("Numéro et rue"), { target: { value: "100 Synthetic Street" } });
    fireEvent.change(screen.getByLabelText("Ville"), { target: { value: "Testville" } });
    expect(mocks.preview).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole("button", { name: "Vérifier cette adresse" }));
    expect(mocks.preview).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole("button", { name: /^Oui$/ }));
    await waitFor(() => expect(mocks.preview).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Modifier l’adresse" }));
    fireEvent.change(screen.getByLabelText("Ville"), { target: { value: "Other Testville" } });
    expect(mocks.preview).toHaveBeenCalledTimes(1);
  });
  it("same shortlist toggles view without refetch and Clara receives the structured project/address", async () => {
    render(<DialogHarness known />); fireEvent.click(screen.getByRole("button", { name: /^Oui$/ }));
    await waitFor(() => expect(mocks.preview).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: /^Réno-Bulles$/ }));
    expect(mocks.preview).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Poursuivre avec Clara" }));
    await waitFor(() => expect(mocks.clara).toHaveBeenCalled());
    expect(mocks.clara.mock.lastCall?.[0]).toMatchObject({ grantHandoff: { projectContext: { area: 2858, current_r: 45, target_r: 65, added_r: 20, preferred_material: "unknown", address_confirmed: true, homeowner_property_address: { address: address.raw, city: "Testville" } } } });
  });
  it("reads known address using only the current authenticated user", async () => { mocks.known.mockResolvedValue(address); render(<DialogHarness />); await waitFor(() => expect(mocks.known).toHaveBeenCalledWith("synthetic-user")); expect(mocks.preview).not.toHaveBeenCalled(); });
});
it("applies a pasted assessment with exclusions only after explicit confirmation", () => {
  const apply = vi.fn();
  render(<AtticMeasure fr apply={apply} />);
  fireEvent.click(screen.getByText("Utiliser mon rôle d’évaluation"));
  fireEvent.paste(screen.getByPlaceholderText(/Coller ici/), {
    clipboardData: { getData: () => "Aire d’étages : 200 m²\nNombre d’étages : 2" },
  });
  fireEvent.change(screen.getByLabelText(/Garage, débords/), {target:{value:"100"}});
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Utiliser 976 pi²"));
  expect(apply).toHaveBeenCalledWith(976, "roll");
});
