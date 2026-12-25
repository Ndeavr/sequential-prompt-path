import { render, fireEvent, screen, cleanup } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { afterEach, expect, it, vi } from "vitest";
import { Decision } from "@/pages/ReferredProject";
import { referralPath } from "@/lib/reciprocal";
import { ReferralReview } from "@/pages/admin/ReferralReview";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({}) }));
const ref = "LR-AB123456";
const data = (stage: string) => ({
  data: {
    stage,
    service: "Peinture",
    city: "Laval",
    description: "private detail",
  },
});
afterEach(() => {
  cleanup();
  rpc.mockReset();
  vi.restoreAllMocks();
});
function show(en = false) {
  render(
    <HelmetProvider>
      <Decision en={en} reference={ref} />
    </HelmetProvider>,
  );
}
it("requires affirmative consent and a fresh server decision before Clara", async () => {
  expect(referralPath(ref, false)).toBe("/projet-refere?lang=fr#" + ref);
  rpc
    .mockResolvedValueOnce(data("pending"))
    .mockResolvedValueOnce(data("consented"))
    .mockResolvedValueOnce(data("consented"));
  show();
  const button = await screen.findByText("Continuer avec Clara");
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(document.querySelector("iframe")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(button);
  const frame = await screen.findByTitle(/Réno-Bulles/);
  expect(frame.getAttribute("data-entry")).toContain("Peinture à Laval");
  expect(frame.getAttribute("data-entry")).not.toContain("private detail");
  expect(rpc.mock.calls.map((c) => c[1].p_action)).toEqual([
    "inspect",
    "consent",
    "inspect",
  ]);
});
it.each([
  ["pending", "Decline", "declined"],
  ["consented", "Withdraw consent", "withdrawn"],
  ["booked", "Withdraw consent", "withdrawn"],
])("stops after %s decision", async (stage, label, end) => {
  rpc.mockResolvedValueOnce(data(stage)).mockResolvedValue(data(end));
  show(true);
  fireEvent.click(await screen.findByText(label));
  await screen.findByText(
    end === "declined" ? "Declined" : "Consent withdrawn",
  );
  expect(document.querySelector("iframe")).toBeNull();
});
it("does not disclose the project after an identity error", async () => {
  rpc.mockResolvedValue({ error: { message: "forbidden" } });
  show();
  await screen.findByRole("alert");
  expect(screen.queryByRole("checkbox")).toBeNull();
});
it("only offers a credit for a signed uncredited contract", () => {
  const row = { reference: ref, credit_status: "to_evaluate" };
  const card = (
    stage: "booked" | "signed",
    credit_status = row.credit_status,
  ) => (
    <ReferralReview
      record={{ ...row, stage, credit_status }}
      refresh={() => {}}
    />
  );
  const { rerender } = render(card("booked"));
  expect(screen.queryByText(/Accorder/)).toBeNull();
  rerender(card("signed"));
  expect(screen.getByText(/Accorder/)).toBeTruthy();
  rerender(card("signed", "granted"));
  expect(screen.queryByText(/Accorder/)).toBeNull();
});
