import { beforeEach, describe, expect, it, vi } from "vitest";
import { paintingSmsDecision, cleanAttribution, paintingInternalSms } from "../../supabase/functions/_shared/paintingRequest";

const ID = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed";
const AD = "ab=clara&service=peinture%20int%C3%A9rieure&lang=fr&utm_source=chatgpt&utm_medium=paid&utm_campaign=peinture_interieure";
type Call = unknown[];
async function load() {
  vi.resetModules();
  const calls: Call[] = [];
  const pixel = Object.assign((...args: unknown[]) => { calls.push(args); }, { q: [] as unknown[][] });
  (window as unknown as { oaiq: unknown }).oaiq = pixel;
  const mod = await import("@/lib/paintingCampaign");
  return { mod, measures: () => calls.filter(c => c[0] === "measure") };
}
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); delete (window as unknown as { oaiq?: unknown }).oaiq; });

describe("ChatGPT pixel conversions for the painting campaign", () => {
  it("lead_created fires for a real saved request on any follow-up route, even while the internal SMS is pending", async () => {
    const { mod, measures } = await load();
    expect(mod.measurePaintingRequest({ request_id: ID, status: "pending", route: "unpro", is_test: false, notification: "not_sent" }, true)).toBe(true);
    expect(measures()).toEqual([["measure", "lead_created", { type: "customer_action" }, { event_id: "painting-request:" + ID }]]);
  });
  it("lead_created is deduplicated across resubmissions and reloads", async () => {
    const first = await load();
    const saved = { request_id: ID, status: "pending", is_test: false };
    expect(first.mod.measurePaintingRequest(saved, true)).toBe(true);
    expect(first.mod.measurePaintingRequest({ ...saved, duplicate: true }, true)).toBe(false);
    const reloaded = await load();
    expect(reloaded.mod.measurePaintingRequest(saved, true)).toBe(false);
    expect(first.measures()).toHaveLength(1);
    expect(reloaded.measures()).toHaveLength(0);
  });
  it("lead_created never fires for QA, unsaved or failed requests, nor without marketing consent", async () => {
    const { mod, measures } = await load();
    expect(mod.measurePaintingRequest({ request_id: ID, status: "pending", is_test: true }, true)).toBe(false);
    expect(mod.measurePaintingRequest({ request_id: "abc", status: "pending" }, true)).toBe(false);
    expect(mod.measurePaintingRequest({ error: "not_saved" }, true)).toBe(false);
    expect(mod.measurePaintingRequest({ request_id: ID, status: "draft" }, true)).toBe(false);
    expect(mod.measurePaintingRequest({ request_id: ID, status: "pending", is_test: false }, false)).toBe(false);
    expect(measures()).toHaveLength(0);
  });
  it("appointment_scheduled fires only for a confirmed booking, once", async () => {
    const { mod, measures } = await load();
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "pending" }, true)).toBe(false);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "requested" }, true)).toBe(false);
    expect(mod.measurePaintingAppointment({ request_id: ID, status: "pending" }, true)).toBe(false);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "confirmed" }, false)).toBe(false);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "confirmed" }, true)).toBe(true);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "confirmed" }, true)).toBe(false);
    expect(measures()).toEqual([["measure", "appointment_scheduled", { type: "customer_action" }, { event_id: "appointment:" + ID }]]);
  });
  it("keeps UTM labels through sign-in and the click identifier only with consent", async () => {
    const { mod } = await load();
    const params = new URLSearchParams(AD + "&adclick=Zx9-1&q=secret%20text&returnTo=%2Fadmin");
    expect(mod.paintingAttributionParams(params, false)).toEqual([["utm_source", "chatgpt"], ["utm_medium", "paid"], ["utm_campaign", "peinture_interieure"]]);
    expect(mod.paintingAttribution(params, true)).toEqual({ utm_source: "chatgpt", utm_medium: "paid", utm_campaign: "peinture_interieure", click_id: "Zx9-1" });
    expect(mod.paintingAttribution(new URLSearchParams("utm_source=other&adclick=Zx9-1"), true)).toEqual({ utm_source: "other" });
    expect(mod.paintingAttribution(new URLSearchParams(AD + "&x=%3Cscript%3E"), true).click_id).toBeUndefined();
    expect(mod.paintingReturnQuery(params, false).toString()).toBe("ab=clara&service=peinture+int%C3%A9rieure&lang=fr&q=secret+text&utm_source=chatgpt&utm_medium=paid&utm_campaign=peinture_interieure");
    expect(mod.paintingReturnQuery(params, true).get("adclick")).toBe("Zx9-1");
    expect(mod.paintingReturnQuery(params, true).get("returnTo")).toBeNull();
  });
});

describe("internal SMS for a saved painting request", () => {
  const fresh = { retry: false, ageMs: 0 };
  it("sends once, never resends an accepted or uncertain message, resumes a definitive refusal up to three attempts", () => {
    expect(paintingSmsDecision([], fresh).send).toBe(true);
    expect(paintingSmsDecision(null, fresh)).toMatchObject({ send: false, provider_status: "history_unreadable" });
    expect(paintingSmsDecision([{ status: "delivered", twilio_sid: "SM1", error_code: null }], fresh)).toMatchObject({ send: false, notification: "provider_accepted", provider_status: "delivered" });
    expect(paintingSmsDecision([{ status: "queued", twilio_sid: null, error_code: null }], fresh)).toMatchObject({ send: false, notification: "unconfirmed" });
    expect(paintingSmsDecision([{ status: "failed", twilio_sid: null, error_code: "network" }], fresh)).toMatchObject({ send: false, provider_status: "network_unknown" });
    const refused = { status: "failed", twilio_sid: null, error_code: "21610" };
    expect(paintingSmsDecision([refused], { retry: true, ageMs: 0 }).send).toBe(true);
    expect(paintingSmsDecision([refused, refused, refused], { retry: true, ageMs: 9e6 })).toMatchObject({ send: false, provider_status: "retry_limit" });
    expect(paintingSmsDecision([], { retry: true, ageMs: 5000 })).toMatchObject({ send: false, provider_status: "first_attempt_in_progress" });
    expect(paintingSmsDecision([], { retry: true, ageMs: 130000 }).send).toBe(true);
  });
  it("carries no client detail and accepts only bounded attribution", () => {
    const text = paintingInternalSms("coordonnées à vérifier", ID);
    expect(text).toContain("Ref. 1b9d6bcd");
    expect(text.length).toBeLessThanOrEqual(160);
    expect(/^[\x20-\x7e]+$/.test(text)).toBe(true);
    expect(cleanAttribution({ utm_source: "chatgpt", click_id: "a".repeat(201), other: "x", utm_campaign: "a b" })).toEqual({ utm_source: "chatgpt" });
  });
});
