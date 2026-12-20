import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const gate = readFileSync("public/reno-bulles/address-gate.js", "utf8");
const tracking = gate.slice(gate.indexOf("function campaignFrame()"), gate.indexOf("// A saved painting lead"));
const labels = { utm_source: "chatgpt", utm_medium: "paid", utm_campaign: "peinture_interieure" };
const id = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
const result = { request_id: id, status: "pending", is_test: false, ad_measurable: true };

function returned(hash = "#address", path = "/reno-bulles") {
  const top = { location: { pathname: path, hash }, dispatchEvent: vi.fn() };
  const oaiq = vi.fn();
  const frame = { parent: top, top, frameElement: { dataset: {} }, oaiq,
    renoFunnel: vi.fn(), renoPaintingAttribution: vi.fn() };
  const location = { hash };
  runInContext(tracking, createContext({ window: frame, location, sessionStorage, localStorage, CustomEvent }));
  location.hash = "#bubbles";
  top.location.hash = "";
  return frame;
}

function storeCampaign(overrides = {}) {
  sessionStorage.setItem("unpro:painting:campaign:v1", JSON.stringify({
    paid: true, until: Date.now() + 60000,
    attribution: JSON.stringify({ ...labels, q: "private", email: "private", utm_term: "<unsafe>" }),
    ...overrides,
  }));
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  sessionStorage.clear();
  storeCampaign();
  localStorage.setItem("unpro-cookie-consent", JSON.stringify({ version: 1, marketing: true }));
});

describe("Réno-Bulles after sign-in", () => {
  it("preserves only campaign labels and measures one server-saved lead after the hash changes", () => {
    const frame = returned();
    expect(frame.renoPaintingAttribution()).toEqual(labels);
    frame.renoFunnel("lead_saved", { result });
    frame.renoFunnel("lead_saved", { result });
    expect(frame.oaiq.mock.calls.filter(([cmd]) => cmd === "measure")).toEqual([
      ["measure", "lead_created", { type: "customer_action" }, { event_id: "painting-request:" + id }],
    ]);
  });
  it("does not reuse campaign information in another frame or on an organic visit", () => {
    for (const frame of [returned("#address", "/unrelated"), returned("")]) {
      expect(frame.renoPaintingAttribution()).toEqual({});
      frame.renoFunnel("lead_saved", { result });
      expect(frame.oaiq).not.toHaveBeenCalled();
    }
  });
  it("does not measure expired, mismatched, test or unconsented events", () => {
    const frame = returned();
    frame.renoFunnel("lead_saved", { result: { ...result, is_test: true } });
    frame.renoFunnel("lead_saved", { result: { ...result, ad_measurable: false } });
    storeCampaign({ until: Date.now() - 1 });
    expect(frame.renoPaintingAttribution()).toEqual({});
    frame.renoFunnel("lead_saved", { result });
    storeCampaign({ attribution: JSON.stringify({ ...labels, utm_source: "other" }) });
    frame.renoFunnel("lead_saved", { result });
    storeCampaign();
    localStorage.clear();
    frame.renoFunnel("lead_saved", { result });
    expect(frame.oaiq).not.toHaveBeenCalled();
  });
  it("keeps a phone tap distinct from a lead after signing in", () => {
    const frame = returned();
    localStorage.clear();
    frame.renoFunnel("phone_help_call");
    expect(frame.oaiq).not.toHaveBeenCalled();
    localStorage.setItem("unpro-cookie-consent", JSON.stringify({ version: 1, marketing: true }));
    frame.renoFunnel("phone_help_call");
    frame.renoFunnel("phone_help_call");
    expect(frame.oaiq.mock.calls.filter(([cmd]) => cmd === "measure")).toEqual([
      ["measure", "custom", { type: "custom" }, { custom_event_name: "phone_help_call" }],
    ]);
    expect(localStorage.getItem("unpro:painting:measured:v1")).toBeNull();
  });
  it("only forwards the original campaign frame event to its parent", () => {
    const frame = returned("", "/conversation");
    Object.assign(frame.frameElement.dataset, { entry: "painting", attribution: JSON.stringify(labels) });
    expect(frame.renoPaintingAttribution()).toEqual(labels);
    frame.renoFunnel("phone_help_call");
    expect(frame.parent.dispatchEvent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      type: "unpro:reno-funnel", detail: { step: "phone_help_call" },
    }));
    expect(frame.oaiq).not.toHaveBeenCalled();
  });
});

it("counts the paid pop-up tap once, only with consent, without a phone number or a lead", async () => {
  const { measurePaintingPhoneTap } = await import("@/lib/paintingCampaign");
  const pixel = vi.fn();
  const target = window as Window & { oaiq?: typeof pixel };
  target.oaiq = pixel;
  try {
    expect(measurePaintingPhoneTap(false, true)).toBe(false);
    expect(measurePaintingPhoneTap(true, false)).toBe(false);
    expect(pixel).not.toHaveBeenCalled();
    expect(measurePaintingPhoneTap(true, true)).toBe(true);
    expect(measurePaintingPhoneTap(true, true)).toBe(false);
    expect(pixel.mock.calls.filter(([cmd]) => cmd === "measure")).toEqual([
      ["measure", "custom", { type: "custom" }, { custom_event_name: "phone_help_call" }],
    ]);
  } finally { delete target.oaiq; }
});
