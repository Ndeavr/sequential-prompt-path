import { normalizePhone } from "../_shared/normalizePhone.ts";

export type Preference = {
  notification_type: string;
  is_enabled: boolean;
  phone_number: string | null;
};
export type Recipient = { ok: true; phone: string } | { ok: false; reason: string };
export type SmsNotice = {
  id: string;
  status: string;
  provider_ref: string | null;
  error_message: string | null;
};
export type SmsOutcome = { event_id: string; status: string; twilio_sid: string | null };

export function selectRecipient(
  preferences: Preference[],
  verifiedPhone: string | null | undefined,
): Recipient {
  const specific = preferences.find((p) => p.notification_type === "appointment_request");
  const pref = specific ?? preferences.find((p) => p.notification_type === "all");
  if (!pref?.is_enabled) return { ok: false, reason: "recipient_sms_disabled" };
  const phone = normalizePhone(pref.phone_number);
  const verified = normalizePhone(verifiedPhone);
  if (!phone.valid || !phone.normalized) return { ok: false, reason: "recipient_phone_missing" };
  if (!verified.valid || verified.normalized !== phone.normalized) {
    return { ok: false, reason: "recipient_phone_unverified" };
  }
  return { ok: true, phone: phone.normalized };
}

export function mayRetryNotice(notice: SmsNotice): boolean {
  return notice.status === "failed" && !notice.provider_ref &&
    !!notice.error_message?.startsWith("recipient_");
}

// The DB enforces uniqueness by appointment + contractor + channel. Reserve
// before calling the provider, and never resend an indeterminate attempt.
export async function dispatchNotice(
  recipient: Recipient,
  retry: boolean,
  deps: {
    claim: () => Promise<SmsNotice | null>;
    read: () => Promise<SmsNotice>;
    reclaim: (previous: SmsNotice) => Promise<SmsNotice | null>;
    finish: (notice: SmsNotice, patch: Partial<SmsNotice> & { sent_at?: string }) => Promise<SmsNotice>;
    send: (phone: string, noticeId: string) => Promise<SmsOutcome>;
  },
): Promise<SmsNotice> {
  let notice = await deps.claim();
  if (!notice) {
    const existing = await deps.read();
    if (!retry || !recipient.ok || !mayRetryNotice(existing)) return existing;
    notice = await deps.reclaim(existing);
    if (!notice) return await deps.read();
  }
  if (!recipient.ok) {
    return await deps.finish(notice, { status: "failed", error_message: recipient.reason });
  }
  let result: SmsOutcome;
  try {
    result = await deps.send(recipient.phone, notice.id);
  } catch {
    // No provider acknowledgement; deliberate manual reconciliation required.
    return await deps.finish(notice, { status: "pending", error_message: "provider_indeterminate" });
  }
  if (result.twilio_sid) {
    return await deps.finish(notice, {
      status: "sent", provider_ref: result.event_id || null,
      error_message: null, sent_at: new Date().toISOString(),
    });
  }
  // A non-success outcome may still be ambiguous (e.g. a network interruption).
  // Keep the canonical SMS audit ref, never auto-retry.
  return await deps.finish(notice, {
    status: "failed", provider_ref: result.event_id || null,
    error_message: `provider_${result.status.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 50)}`,
  });
}
