import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { saveConsent } from "@/lib/cookieConsent";
import { prepareReceipt, checkReceipts } from "@/lib/directPaintingReceipt";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getSession: async () => ({ data: { session: null } }) }, functions: { invoke },
} }));
const pixel = vi.fn();
const id = "00000000-0000-4000-8000-000000000001";
const valid = { booking_id: id, status: "confirmed", ad_measurable: true };
const measures = () => pixel.mock.calls.filter(c => c[0] === "measure");
beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("oaiq", pixel);
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  localStorage.clear();
  history.replaceState(null, "", "/book/demo?utm_source=chatgpt&utm_medium=paid&utm_campaign=peinture_interieure");
  saveConsent({ marketing: true, analytics: false });
  invoke.mockReset();
  pixel.mockClear();
});
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("direct painting confirmations", () => {
  it("ignores organic requests and visitors without consent", async () => {
    saveConsent({ marketing: false, analytics: true });
    expect(await prepareReceipt(id, "guest")).toBeUndefined();
    saveConsent({ marketing: true, analytics: true });
    history.replaceState(null,"","/book/demo");
    expect(await prepareReceipt(id, "guest")).toBeUndefined();
  });
  it("only measures the matching confirmed booking once", async () => {
    invoke.mockResolvedValueOnce({ data: { ad_measurable: false } });
    const proof = await prepareReceipt(id, "guest");
    expect(proof?.fields.source_detail).toMatch(/^chatgpt-paid-v1:[a-f0-9]{64}$/);
    proof?.saved();
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    for (const extra of [{ status: "pending" }, { is_test: true }, { ad_measurable: false }, { duplicate: true }, { booking_id: "other" }]) {
      invoke.mockResolvedValueOnce({ data: { ...valid, ...extra } });
      await checkReceipts();
    }
    expect(measures()).toHaveLength(0);
    invoke.mockResolvedValue({ data: valid });
    await checkReceipts();
    await checkReceipts();
    expect(measures()).toEqual([["measure","appointment_scheduled",{type:"customer_action"},{event_id:"appointment:"+id}]]);
  });
  it("stops after withdrawal during an in-flight check", async () => {
    invoke.mockImplementation(async () => {
      saveConsent({ marketing: false, analytics: true });
      return { data: valid };
    });
    (await prepareReceipt(id, "guest"))?.saved();
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    await checkReceipts();
    expect(measures()).toHaveLength(0);
    expect(localStorage.getItem("unpro:direct-painting:v1")).toBeNull();
  });
});
