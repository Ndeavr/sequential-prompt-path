import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "viewer" } }) }));

import PayItForwardComments from "@/features/payItForward/PayItForwardComments";
import { fetchPifComments, pifErrorCode, sha256Hex } from "@/features/payItForward/payItForwardApi";

const mount = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe("Donnez au suivant", () => {
  beforeEach(() => rpc.mockReset());

  it("shows only the text of at most three comments, with no author or metadata", async () => {
    rpc.mockResolvedValue({ data: ["A4", "A3", "A2", "A1"].map((comment) => ({ comment, author: "x", created_at: "y" })), error: null });
    expect(await fetchPifComments("contractor", "c1")).toEqual(["A4", "A3", "A2"]);
    expect(rpc).toHaveBeenCalledWith("pif_recent_about_contractor", { p_contractor_id: "c1" });
    mount(<PayItForwardComments about="contractor" refId="c1" />);
    await waitFor(() => expect(screen.getByText("A4")).toBeInTheDocument());
    expect(screen.queryByText("A1")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("asks the server with the pending request, never a homeowner identifier", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    mount(<PayItForwardComments about="homeowner" refId="appt1" />);
    await waitFor(() => expect(screen.getByTestId("pay-it-forward-empty")).toBeInTheDocument());
    expect(rpc).toHaveBeenCalledWith("pif_recent_about_homeowner", { p_appointment_id: "appt1" });
  });

  it("renders nothing when the server refuses the context", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "PIF_NO_CONTEXT" } });
    const { container } = mount(<PayItForwardComments about="contractor" refId="c1" />);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("maps refusals and hashes text the way the server does", async () => {
    expect(pifErrorCode("PIF_MODERATION:personal_data")).toBe("personal_data");
    expect(pifErrorCode("PIF_ALREADY_SUBMITTED")).toBe("already_submitted");
    expect(pifErrorCode("boom")).toBe("unknown");
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
