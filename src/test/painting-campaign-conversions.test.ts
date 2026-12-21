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
  it("lead_created requires an accepted SMS on the follow-up route", async () => {
    const { mod, measures } = await load();
    expect(mod.measurePaintingRequest({ request_id: ID, status: "pending", route: "unpro", is_test: false, ad_measurable: true, notification: "not_sent" }, true)).toBe(false);
    expect(measures()).toEqual([]);
    expect(mod.measurePaintingRequest({ request_id: ID, status: "pending", route: "unpro", is_test: false, ad_measurable: true, notification: "provider_accepted", provider_status: "sent" }, true)).toBe(true);
    expect(measures()).toEqual([["measure", "lead_created", { type: "customer_action" }, { event_id: "painting-request:" + ID }]]);
  });
  it("lead_created is deduplicated across resubmissions and reloads", async () => {
    const first = await load();
    const saved = { request_id: ID, status: "pending", is_test: false, ad_measurable: true, notification: "provider_accepted", provider_status: "queued" };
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
    expect(mod.measurePaintingRequest({ request_id: "abc", status: "pending", ad_measurable: true }, true)).toBe(false);
    expect(mod.measurePaintingRequest({ error: "not_saved" }, true)).toBe(false);
    expect(mod.measurePaintingRequest({ request_id: ID, status: "draft", ad_measurable: true }, true)).toBe(false);
    expect(mod.measurePaintingRequest({ request_id: ID, status: "pending", is_test: false, ad_measurable: true }, false)).toBe(false);
    expect(measures()).toHaveLength(0);
  });
  it("appointment_scheduled fires only for a confirmed booking, once", async () => {
    const { mod, measures } = await load();
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "pending" }, true)).toBe(false);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "requested" }, true)).toBe(false);
    expect(mod.measurePaintingAppointment({ request_id: ID, status: "pending" }, true)).toBe(false);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "confirmed", ad_measurable: true }, false)).toBe(false);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "confirmed", ad_measurable: true }, true)).toBe(true);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "confirmed", ad_measurable: true }, true)).toBe(false);
    expect(measures()).toEqual([["measure", "appointment_scheduled", { type: "customer_action" }, { event_id: "appointment:" + ID }]]);
  });
  it("keeps only allowlisted UTM labels: an unknown parameter is never a click identifier, with or without consent", async () => {
    const { mod } = await load();
    const params = new URLSearchParams(AD + "&adclick=Zx9-1&click_id=abc&gclid=G1&q=secret%20text&returnTo=%2Fadmin");
    const utm = { utm_source: "chatgpt", utm_medium: "paid", utm_campaign: "peinture_interieure" };
    expect(mod.paintingAttributionParams(params)).toEqual(Object.entries(utm));
    expect(mod.paintingAttribution(params)).toEqual(utm);
    expect(mod.paintingAttribution(new URLSearchParams("utm_source=other&adclick=Zx9-1"))).toEqual({ utm_source: "other" });
    expect(mod.paintingAttribution(new URLSearchParams(AD + "&utm_term=%3Cscript%3E"))).toEqual(utm);
    const back = mod.paintingReturnQuery(params);
    expect(back.toString()).toBe("ab=clara&service=peinture+int%C3%A9rieure&lang=fr&q=secret+text&utm_source=chatgpt&utm_medium=paid&utm_campaign=peinture_interieure");
    for (const key of ["adclick", "click_id", "gclid", "returnTo"]) expect(back.get(key)).toBeNull();
  });
  it("never counts an administrator, a test or an answer the server did not mark measurable", async () => {
    const { mod, measures } = await load();
    const saved = { request_id: ID, status: "pending", is_test: false };
    expect(mod.measurePaintingRequest(saved, true)).toBe(false);
    expect(mod.measurePaintingRequest({ ...saved, ad_measurable: false }, true)).toBe(false);
    expect(mod.measurePaintingRequest({ ...saved, ad_measurable: "true" }, true)).toBe(false);
    expect(mod.measurePaintingRequest({ ...saved, is_test: true, ad_measurable: true }, true)).toBe(false);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "confirmed" }, true)).toBe(false);
    expect(mod.measurePaintingAppointment({ booking_id: ID, status: "confirmed", ad_measurable: false }, true)).toBe(false);
    expect(measures()).toHaveLength(0);
  });
});

describe("Réno-Bulles shares the same conversion rule", () => {
  it("requires the server's measurable statement and never forwards a click identifier", async () => {
    const { readFileSync } = await import("node:fs");
    const gate = readFileSync("public/reno-bulles/address-gate.js", "utf8");
    expect(gate).toContain("r.is_test!==true&&r.ad_measurable===true&&r.status==='pending'");
    expect(gate).toContain("ad_measurable:data.ad_measurable===true");
    expect(gate).not.toMatch(/click_id|clickId/);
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
    expect(cleanAttribution({ utm_source: "chatgpt", click_id: "abc-123", adclick: "Zx9-1", other: "x", utm_campaign: "a b" })).toEqual({ utm_source: "chatgpt" });
  });
});
