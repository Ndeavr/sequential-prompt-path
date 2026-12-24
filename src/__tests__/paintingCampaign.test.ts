import { classifyMessage } from "../../supabase/functions/_shared/smsMessageClass";
import { paintingRequestSms } from "../../supabase/functions/_shared/paintingRequest";
import { describe, expect, it, vi } from "vitest";
import { confirmedBookingId, isPaintingAdLanding, isPaintingContractor, isPaintingPostalCode, paintingTypeIsEligible } from "@/lib/paintingCampaign";
const id = "11111111-2222-4333-8444-555555555555";
describe("UNPRO painting campaign", () => {
  it("scopes the route to the approved source and campaign", () => {
    expect(isPaintingAdLanding(new URLSearchParams("utm_source=chatgpt&utm_medium=paid&utm_campaign=peinture_interieure"))).toBe(true);
    expect(isPaintingAdLanding(new URLSearchParams("utm_source=google&utm_medium=paid&utm_campaign=peinture_interieure"))).toBe(false);
  });
  it("accepts only the intended contractor and postal zones", () => {
    expect(isPaintingContractor("La Boîte à Outils")).toBe(true);
    expect(isPaintingContractor("La Boîte à Outils Autre")).toBe(false);
    expect(isPaintingPostalCode("H7N 1A1")).toBe(true);
    expect(isPaintingPostalCode("J4Z 1A1")).toBe(false);
    expect(isPaintingPostalCode("H7N")).toBe(false);
  });
  it("accepts only a server-confirmed booking id", () => {
    expect(confirmedBookingId({ status: "confirmed", booking_id: id })).toBe(id);
    for (const value of [null, { status: "pending", booking_id: id }, { status: "confirmed" }, { confirmed: true, booking_id: id }, { status: "confirmed", booking_id: "mock-slot" }]) {
      expect(confirmedBookingId(value)).toBeNull();
    }
  });
  it("excludes paid, manual, prerequisite and disabled appointment types", () => {
    const type = { is_active: true, is_free: true, price_amount: 0, supports_alex_booking: true, requires_manual_approval: false, requires_deposit: false, requires_documents: false, requires_photos: false, requires_prequalification: false };
    expect(paintingTypeIsEligible(type)).toBe(true);
    for (const changed of [{ is_active: false }, { is_free: false }, { price_amount: 50 }, { requires_manual_approval: true }, { requires_photos: true }, { supports_alex_booking: false }]) expect(paintingTypeIsEligible({ ...type, ...changed })).toBe(false);
  });
  it("never measures denies, mock slots, pending or duplicate bookings", async () => {
    vi.resetModules();
    const { measurePaintingAppointment } = await import("@/lib/paintingCampaign");
    const q = vi.fn();
    const w = window as Window & { oaiq?: typeof q };
    w.oaiq = q;
    try {
      expect(measurePaintingAppointment({ status: "confirmed", booking_id: id, ad_measurable: true }, false)).toBe(false);
      expect(measurePaintingAppointment({ status: "pending", booking_id: id, ad_measurable: true }, true)).toBe(false);
      expect(q).not.toHaveBeenCalled();
      expect(measurePaintingAppointment({ status: "confirmed", booking_id: id, ad_measurable: true }, true)).toBe(true);
      expect(measurePaintingAppointment({ status: "confirmed", booking_id: id, ad_measurable: true }, true)).toBe(false);
      expect(q.mock.calls.filter(call => call[0] === "measure")).toEqual([["measure", "appointment_scheduled", { type: "customer_action" }, { event_id: "appointment:" + id }]]);
    } finally { delete w.oaiq; vi.resetModules(); }
  });
});


describe("saved request conversion", () => {
  it("requires provider acceptance for a measurable SMS request", async () => {
    vi.resetModules();
    const { savedPaintingRequestId, measurePaintingRequest } = await import("@/lib/paintingCampaign");
    const id = "11111111-2222-4333-8444-555555555555";
    const success = { request_id: id, status: "pending", ad_measurable: true, is_test: false, notification: "provider_accepted", provider_status: "queued" };
    expect(savedPaintingRequestId(success)).toBe(id);
    expect(savedPaintingRequestId({ ...success, notification: "not_sent" })).toBeNull();
    expect(savedPaintingRequestId({ ...success, provider_status: "failed" })).toBeNull();
    expect(savedPaintingRequestId({ ...success, duplicate: true })).toBeNull();
    expect(savedPaintingRequestId({ ...success, status: "failed" })).toBeNull();
    localStorage.removeItem("unpro:painting:measured:v1");
    const q = vi.fn();
    const w = window as Window & { oaiq?: typeof q };
    w.oaiq = q;
    try {
      expect(measurePaintingRequest(success, false)).toBe(false);
      expect(measurePaintingRequest({ ...success, is_test: true }, true)).toBe(false);
      expect(measurePaintingRequest({ ...success, status: "failed" }, true)).toBe(false);
      expect(measurePaintingRequest(success, true)).toBe(true);
      expect(measurePaintingRequest(success, true)).toBe(false);
      expect(q.mock.calls.filter(call => call[0] === "measure")).toEqual([["measure", "lead_created", { type: "customer_action" }, { event_id: "painting-request:" + id }]]);
    } finally { delete w.oaiq; vi.resetModules(); }
  });
});

describe("painting appointment notifications", () => {
  it("uses the transactional window only for the genuine painting SMS", () => {
    const template = "painting_appointment_request";
    expect(classifyMessage("transactional", template)).toBe("transactional");
    expect(classifyMessage("transactional", "other_template")).toBe("prospection");
    expect(classifyMessage("outreach", template)).toBe("prospection");
    expect(classifyMessage("onboarding", template)).toBe("followup");
  });

  it("labels the QA SMS and omits customer callback details", () => {
    const phone = "+15145550100";
    const postal = "H7N1A1";
    expect(paintingRequestSms(phone, postal, id)).toContain(phone);
    const testSms = paintingRequestSms(phone, postal, id, true);
    expect(testSms).toContain("UNPRO TEST");
    expect(testSms).not.toContain(phone);
    expect(testSms).not.toContain("H7N");
  });
});
