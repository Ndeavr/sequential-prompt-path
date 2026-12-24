import { describe, expect, it } from "vitest";
import { commercialChannelStatus, type ChannelEvidence } from "../lib/commercialChannels";
const row: ChannelEvidence = { email: "office@example.test", phone: "synthetic", mobile_phone: null, email_suppressed: false, phone_suppressed: true, valid_email_evidence_count: 1, valid_phone_evidence_count: 0, compliance_review_required: false, last_sms_at: new Date().toISOString() };
describe("independent commercial channels", () => {
  it("SMS suppression and missing mobile do not exclude valid email", () => expect(commercialChannelStatus(row, "email").status).toBe("admissible"));
  it("email unsubscribe excludes email", () => expect(commercialChannelStatus({ ...row, email_suppressed: true }, "email").status).toBe("exclu"));
  it("unverified phone is never a mobile proof", () => expect(commercialChannelStatus({ ...row, phone_suppressed: false }, "sms").status).toBe("a_revoir"));
  it("no payment link is needed for email evidence classification", () => expect(commercialChannelStatus(row, "email").status).toBe("admissible"));
});