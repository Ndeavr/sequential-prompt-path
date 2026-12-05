import { describe, expect, it, vi } from "vitest";
import {
  businessHoursOpen, claimKey, decideEmailClaim, evaluateGmailAgentGate, leadEmailBlock, priorityTier, sharedUsage, type ClaimDeps,
} from "../../supabase/functions/_shared/outreachAgent";

const OPEN = new Date("2026-12-01T15:00:00Z"); // Tue 10:00 Toronto
const lead = (o: Record<string, unknown> = {}) => ({ id: "11111111-1111-4111-8111-111111111111", email: "contact@example.test", ...o });

function deps(o: Partial<ClaimDeps> = {}): ClaimDeps {
  return {
    now: OPEN,
    loadLead: async () => lead(),
    outreachAllowed: async () => ({ allowed: true }),
    isSuppressed: async () => false,
    caslBasis: async () => ({ ok: true, basis: "human" }),
    claim: async () => "claimed",
    ...o,
  };
}

describe("sales-agent priority", () => {
  it("ranks warm, institutional partner, Laval painter, then other", () => {
    expect(priorityTier(lead({ source_type: "checkout_abandon" }))).toBe(1);
    expect(priorityTier(lead({ metadata_json: { segment: "institutional_partner" } }))).toBe(2);
    expect(priorityTier(lead({ city: "Laval", trade: "Peintre" }))).toBe(3);
    expect(priorityTier(lead({ city: "Montréal", trade: "Peintre" }))).toBe(4);
  });
});

describe("first-contact blockers", () => {
  it("excludes opt-outs, do-not-contact and any prior contact (one channel per company)", () => {
    expect(leadEmailBlock(lead({ unsubscribed_at: "2026-01-01" }))).toBe("unsubscribed");
    expect(leadEmailBlock(lead({ do_not_contact: true }))).toBe("do_not_contact");
    expect(leadEmailBlock(lead({ last_sms_at: "2026-11-01" }))).toBe("already_contacted");
    expect(leadEmailBlock(lead({ compliance_review_required: true }))).toBe("compliance_review_required");
    expect(leadEmailBlock(null)).toBe("lead_not_found");
    expect(leadEmailBlock(lead())).toBeNull();
  });
  it("Gmail is open 08:00–21:00 Toronto on every day of the week", () => {
    for (let day = 6; day <= 12; day++) {
      expect(businessHoursOpen(new Date(`2026-12-${String(day).padStart(2, "0")}T17:00:00Z`))).toBe(true); // noon Toronto
    }
  });
  it("Gmail refuses 07:59 and 21:00 Toronto, including weekends", () => {
    expect(businessHoursOpen(new Date("2026-12-05T12:59:00Z"))).toBe(false); // Sat 07:59
    expect(businessHoursOpen(new Date("2026-12-05T13:00:00Z"))).toBe(true);  // Sat 08:00
    expect(businessHoursOpen(new Date("2026-12-06T01:59:00Z"))).toBe(true);  // Sat 20:59
    expect(businessHoursOpen(new Date("2026-12-06T02:00:00Z"))).toBe(false); // Sat 21:00
  });
});

describe("dedicated Gmail gate", () => {
  it("is closed by default and never treats an unset sender as authorized", () => {
    expect(evaluateGmailAgentGate(undefined, "ventes@example.test")).toEqual({ allowed: false, reason: "GMAIL_AGENT_OUTREACH_MISSING" });
    expect(evaluateGmailAgentGate("false", "ventes@example.test")).toEqual({ allowed: false, reason: "GMAIL_AGENT_OUTREACH_DISABLED" });
    expect(evaluateGmailAgentGate("true", undefined)).toEqual({ allowed: false, reason: "GMAIL_AGENT_SENDER_NOT_CONFIGURED" });
  });
  it("opens only the explicitly enabled Gmail path with a valid configured sender", () => {
    expect(evaluateGmailAgentGate("true", "ventes@example.test")).toEqual({ allowed: true, reason: "GMAIL_AGENT_OUTREACH_ENABLED" });
  });
});

describe("claim decision (never sends)", () => {
  it("refuses without reserving when outreach is closed, suppressed or lacks a CASL basis", async () => {
    for (const o of [
      { outreachAllowed: async () => ({ allowed: false, reason: "OUTREACH_FLAG_MISSING" }) },
      { isSuppressed: async () => true },
      { caslBasis: async () => ({ ok: false, reason: "no_basis" }) },
      { loadLead: async () => lead({ last_email_at: "2026-11-20" }) },
    ]) {
      const claim = vi.fn(async () => "claimed");
      const r = await decideEmailClaim("x", "camp_1", deps({ ...o, claim }));
      expect(r.ok).toBe(false);
      expect(claim).not.toHaveBeenCalled();
    }
  });
  it("passes through SQL refusals (cap, duplicate, cooldown) and fails closed on errors", async () => {
    for (const s of ["daily_cap_reached", "duplicate_sent", "duplicate_in_flight", "recipient_cooldown"]) {
      expect(await decideEmailClaim("x", "camp_1", deps({ claim: async () => s }))).toEqual({ ok: false, reason: s });
    }
    expect(await decideEmailClaim("x", "camp_1", deps({ claim: async () => { throw new Error("db"); } }))).toEqual({ ok: false, reason: "check_failed" });
  });
  it("concurrent claims never exceed the shared cap when the store serializes", async () => {
    let used = 0;
    const claim = async () => { await Promise.resolve(); if (used >= 25) return "daily_cap_reached"; used++; return "claimed"; };
    const results = await Promise.all(Array.from({ length: 40 }, (_, i) => decideEmailClaim(`l${i}`, "camp_1", deps({ claim }))));
    expect(results.filter((r) => r.ok)).toHaveLength(25);
  });
  it("uses a deterministic idempotency key per lead and campaign", () => {
    expect(claimKey("abc", "camp_1")).toBe("gmail-agent:abc:camp_1");
  });
});

describe("shared usage", () => {
  it("counts today's Toronto email claims plus SMS reservations against 25", () => {
    const u = sharedUsage([
      { created_at: "2026-12-01T14:00:00Z", updated_at: "2026-12-01T14:00:00Z", status: "sent" },
      { created_at: "2026-11-30T14:00:00Z", updated_at: "2026-11-30T14:00:00Z", status: "sent" },
      { created_at: "2026-11-29T14:00:00Z", updated_at: "2026-11-29T14:00:00Z", status: "sending" },
    ], 3, OPEN);
    expect(u).toMatchObject({ cap: 25, used_email: 2, used_sms: 3, used: 5, remaining: 20 });
  });
});
