import { describe, expect, it, vi } from "vitest";
import {
  dispatchNotice, selectRecipient, type SmsNotice,
} from "../../supabase/functions/notify-appointment-created/appointmentSms";

const pref = { notification_type: "all", is_enabled: true, phone_number: "+15145550101" };
const recipient = selectRecipient([pref], pref.phone_number);
function mockStore(initial: SmsNotice | null = null) {
  let row = initial;
  const send = vi.fn(async (_phone: string, _id: string) => ({ event_id: "event", status: "sending", twilio_sid: "sid" }));
  return {
    claim: async () => {
      if (row) return null;
      row = { id: "test", status: "pending", provider_ref: null, error_message: null };
      return row;
    },
    read: async () => row!,
    reclaim: async (previous: SmsNotice) => {
      if (row !== previous || row?.status !== "failed") return null;
      row = { ...row, status: "pending", error_message: null };
      return row;
    },
    finish: async (_notice: SmsNotice, patch: Partial<SmsNotice>) => (row = { ...row!, ...patch }),
    send,
  };
}

describe("appointment notifications: transaction only, no real SMS", () => {
  it("requires the explicit preference and verified matching number", () => {
    expect(recipient.ok).toBe(true);
    expect(selectRecipient([], pref.phone_number)).toEqual({ ok: false, reason: "recipient_sms_disabled" });
    expect(selectRecipient([pref], null)).toEqual({ ok: false, reason: "recipient_phone_unverified" });
    expect(selectRecipient([pref], "+15145550102").ok).toBe(false);
    expect(selectRecipient([pref, { ...pref, notification_type: "appointment_request", is_enabled: false }], pref.phone_number).ok).toBe(false);
  });
  it("claims once despite concurrent calls", async () => {
    const d = mockStore();
    await Promise.all([dispatchNotice(recipient, false, d), dispatchNotice(recipient, false, d)]);
    expect(d.send).toHaveBeenCalledTimes(1);
    expect(await d.read()).toMatchObject({ status: "sent", provider_ref: "event" });
    await dispatchNotice(recipient, true, d);
    expect(d.send).toHaveBeenCalledTimes(1);
  });
  it("logs a missing preference without sending; only explicit recovery retries", async () => {
    const d = mockStore();
    await dispatchNotice({ ok: false, reason: "recipient_sms_disabled" }, false, d);
    expect(await d.read()).toMatchObject({ status: "failed", error_message: "recipient_sms_disabled" });
    expect(d.send).not.toHaveBeenCalled();
    await dispatchNotice(recipient, false, d);
    expect(d.send).not.toHaveBeenCalled();
    await Promise.all([dispatchNotice(recipient, true, d), dispatchNotice(recipient, true, d)]);
    expect(d.send).toHaveBeenCalledTimes(1);
  });
  it("does not report provider rejection as sent or retry it", async () => {
    const d = mockStore();
    d.send.mockResolvedValueOnce({ event_id: "audit", status: "blocked", twilio_sid: null } as any);
    await dispatchNotice(recipient, false, d);
    expect(await d.read()).toMatchObject({ status: "failed", provider_ref: "audit" });
    await dispatchNotice(recipient, true, d);
    expect(d.send).toHaveBeenCalledTimes(1);
  });
  it("does not retry an unknown provider result", async () => {
    const d = mockStore();
    d.send.mockRejectedValueOnce(new Error("connection lost"));
    await dispatchNotice(recipient, false, d);
    expect(await d.read()).toMatchObject({ status: "pending", error_message: "provider_indeterminate" });
    await dispatchNotice(recipient, true, d);
    expect(d.send).toHaveBeenCalledTimes(1);
  });
});
