import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ComplimentaryActivationCard from "@/components/admin/contractor/ComplimentaryActivationCard";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), success: vi.fn(), error: vi.fn(), invalidateQueries: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }) }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
function fill() {
  render(<ComplimentaryActivationCard contractorId="synthetic-contractor" />);
  fireEvent.change(screen.getByLabelText("Nom légal du titulaire de la licence"), { target: { value: "Entreprise synthétique" } });
  fireEvent.change(screen.getByLabelText("Licence RBQ vérifiée"), { target: { value: "1234-5678-90" } });
  fireEvent.change(screen.getByLabelText("Lien de la source officielle RBQ ou Données Québec"), { target: { value: "https://www.rbq.gouv.qc.ca/registre" } });
  fireEvent.change(screen.getByLabelText("Motif de gratuité et constat de vérification"), { target: { value: "Offre gratuite approuvée et vérification documentée." } });
}
describe("complimentary admin activation", () => {
  beforeEach(() => vi.clearAllMocks());
  it("requires explicit professional review before submission", () => {
    fill();
    expect(screen.getByRole("button", { name: /Valider et activer/ })).toBeDisabled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("does not claim activation when the server rejects it", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "admin_required" } });
    fill(); fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /Valider et activer/ }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("admin_required"));
    expect(mocks.success).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).toBeNull();
  });
  it("uses the server expiry and never invokes payment provisioning", async () => {
    mocks.rpc.mockResolvedValue({ data: { ok: true, expires_at: "2027-12-04T12:00:00Z" }, error: null });
    fill(); fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: /Valider et activer/ }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("2027-12-04"));
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc.mock.calls[0][0]).toBe("admin_activate_free_year");
  });
});
