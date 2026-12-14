import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BrokerVerificationDecision } from "@/pages/admin/PageAdminBrokers";
import {
  isOfficialBrokerSource, listBrokerVerifications, normalizeBrokerLicense, verifyBrokerLicense,
  type BrokerVerificationRow,
} from "@/services/brokerVerificationService";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), success: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mocks.rpc } }));
vi.mock("sonner", () => ({ toast: { success: mocks.success } }));

const row: BrokerVerificationRow = {
  broker_id: "11111111-1111-4111-8111-111111111111",
  professional_name: "Courtier synthétique", agency_name: "Agence synthétique",
  license_number: " a-1234 ", license_verified_at: null,
  license_verification_status: "declared", promo_pending: true,
  promo_activated_at: null, promo_expires_at: null,
  updated_at: "2026-12-14T12:00:00.123456+00:00",
};
const source = "https://registre.oaciq.com/fr";
const note = "Dossier synthétique consulté; identité et droit d’exercice confirmés.";

function form() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><BrokerVerificationDecision row={row} /></QueryClientProvider>);
  fireEvent.change(screen.getByLabelText("Lien officiel du dossier consulté"), { target: { value: source } });
  fireEvent.change(screen.getByLabelText("Constat et motif de la décision"), { target: { value: note } });
}

describe("broker admin verification boundary", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("requires an explicit documented review before enabling the decision", () => {
    form();
    expect(screen.getByRole("button", { name: "Confirmer le permis" })).toBeDisabled();
    expect(mocks.rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByRole("button", { name: "Confirmer le permis" })).toBeEnabled();
    fireEvent.change(screen.getByLabelText("Constat et motif de la décision"), { target: { value: "Court" } });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Confirmer le permis" })).toBeDisabled();
  });

  it("rejects lookalike, credential-bearing and non-HTTPS official links", () => {
    expect(isOfficialBrokerSource(source)).toBe(true);
    for (const url of ["http://registre.oaciq.com/fr", "https://registre.oaciq.com.evil.test/fr",
      "https://registre.oaciq.com@evil.test/fr", "https://user@registre.oaciq.com/fr",
      "https://registre.oaciq.com:443/fr", "https://registre.oaciq.com:8443/fr",
      "https://REGISTRE.OACIQ.COM/fr", "https://registre.oaciq.com/" + "x".repeat(1000), "javascript:alert(1)"]) {
      expect(isOfficialBrokerSource(url)).toBe(false);
    }
  });

  it("passes the observed normalized licence and uses the server expiry", async () => {
    mocks.rpc.mockResolvedValue({ data: {
      status: "verified", promotion: { status: "activated", activated_at: "2026-12-14T12:00:00Z", expires_at: "2027-12-14T12:00:00Z" },
    }, error: null });
    form(); fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le permis" }));
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Permis vérifié. AGENT01 activé jusqu’au 2027-12-14."));
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).toHaveBeenCalledWith("admin_verify_broker_license", {
      p_broker_id: row.broker_id, p_license_number: "A1234", p_source_url: source, p_note: note, p_verified: true,
      p_expected_updated_at: "2026-12-14T12:00:00.123456+00:00",
    });
  });

  it("does not claim success when the stored licence changed before the decision", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "broker_license_changed" } });
    form(); fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le permis" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("La décision n’a pas pu être confirmée"));
    expect(mocks.success).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("refuses malformed activation success and mismatched decision results", async () => {
    mocks.rpc.mockResolvedValue({ data: { status: "verified", promotion: { status: "activated" } }, error: null });
    await expect(verifyBrokerLicense(row, { sourceUrl: source, note, verified: true })).rejects.toThrow("broker_verification_unconfirmed");
    mocks.rpc.mockResolvedValue({ data: { status: "verified", promotion: null }, error: null });
    await expect(verifyBrokerLicense(row, { sourceUrl: source, note, verified: false })).rejects.toThrow("broker_verification_unconfirmed");
  });

  it("does not silently normalize punctuation into a valid licence", async () => {
    expect(normalizeBrokerLicense(" a-1234 ")).toBe("A1234");
    expect(normalizeBrokerLicense("a.1234")).toBe("A.1234");
    await expect(verifyBrokerLicense({ ...row, license_number: "a.1234" }, {
      sourceUrl: source, note, verified: true,
    })).rejects.toThrow("broker_verification_evidence_required");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("reports verification separately when the promotion is unavailable", async () => {
    mocks.rpc.mockResolvedValue({ data: {
      status: "verified", promotion: { status: "unavailable", active: false },
    }, error: null });
    form(); fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le permis" }));
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Permis vérifié. AGENT01 est indisponible; aucune activation ajoutée."));
  });

  it("keeps queue errors visible instead of reporting an empty queue", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "admin_required" } });
    await expect(listBrokerVerifications()).rejects.toThrow("admin_required");
    mocks.rpc.mockResolvedValue({ data: { rows: [] }, error: null });
    await expect(listBrokerVerifications()).rejects.toThrow("invalid_broker_verification_response");
  });

  it("rejects a missing row version before any administrative request", async () => {
    await expect(verifyBrokerLicense({ ...row, updated_at: "" }, {
      sourceUrl: source, note, verified: true,
    })).rejects.toThrow("broker_verification_evidence_required");
    expect(mocks.rpc).not.toHaveBeenCalled();
    mocks.rpc.mockResolvedValue({ data: [{ ...row, updated_at: null }], error: null });
    await expect(listBrokerVerifications()).rejects.toThrow("invalid_broker_verification_response");
  });
});
