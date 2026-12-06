import { describe, expect, it, vi } from "vitest";
import {
  businessHoursOpen, candidatePage, duplicateLeadBlock, claimKey, decideEmailClaim, evaluateGmailAgentGate, leadEmailBlock, priorityTier, sharedUsage, type ClaimDeps,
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
  it("does not reject the 26th admissible company with an invented ceiling", async () => {
    const claim = vi.fn(async () => "claimed");
    const results = await Promise.all(Array.from({ length: 26 }, (_, i) => decideEmailClaim(`l${i}`, "camp_1", deps({ claim }))));
    expect(results.filter((r) => r.ok)).toHaveLength(26);
    expect(claim).toHaveBeenCalledTimes(26);
  });
  it("uses a deterministic idempotency key per lead and campaign", () => {
    expect(claimKey("abc", "camp_1")).toBe("gmail-agent:abc:camp_1");
  });
});

describe("shared usage", () => {
  it("counts Toronto email/SMS usage without inventing daily or monthly caps", () => {
    const u = sharedUsage([
      { created_at: "2026-12-01T14:00:00Z", updated_at: "2026-12-01T14:00:00Z", status: "sent" },
      { created_at: "2026-11-30T14:00:00Z", updated_at: "2026-11-30T14:00:00Z", status: "sent" },
      { created_at: "2026-11-29T14:00:00Z", updated_at: "2026-11-29T14:00:00Z", status: "sending" },
    ], 3, OPEN);
    expect(u).toMatchObject({ cap: null, monthly_cap: null, used_email: 2, used_sms: 3, used: 5, remaining: null, provider_limits_verified: false });
  });
});

describe("candidate scan and deduplication", () => {
  it("does not hide an admissible company behind 25 no-basis rows", async () => {
    const leads = Array.from({ length: 26 }, (_, i) => lead({ id: String(i), email: `e${i}@example.test` }));
    const page = await candidatePage(leads, 0, 1, async (l) => ({ ok: l.id === "25", reason: l.id === "25" ? "casl_human" : "no_basis" }));
    expect(page.candidates.map(l => l.lead_id)).toEqual(["25"]);
    expect(page.blockers.no_basis).toBe(25);
    expect(page.admissible).toBe(1);
  });
  it("preserves a next offset on an entirely blocked full page", async () => {
    const rows = Array.from({ length: 101 }, (_, i) => lead({ id: String(i), email: `e${i}@example.test` }));
    const page = await candidatePage(rows, 500, 10, async () => ({ ok: false, reason: "no_basis" }));
    expect(page.candidates).toEqual([]);
    expect(page.next_offset).toBe(600);
    expect(page.queue_exhausted).toBe(false);
  });
  it("deduplicates recipient rows and preserves opt-outs from any sibling", async () => {
    const a = lead({ id: "a" }); const b = lead({ id: "b" });
    expect(duplicateLeadBlock(b, [a, b])).toBe("duplicate_recipient");
    expect(duplicateLeadBlock(a, [a, { ...b, unsubscribed_at: "2026-12-06" }])).toBe("unsubscribed");
    const page = await candidatePage([a, b], 0, 10, async () => ({ ok: true, reason: "casl_human" }));
    expect(page.candidates).toHaveLength(1);
    expect(page.blockers.duplicate_recipient).toBe(1);
  });
  it("an archived duplicate does not hide the active admissible recipient", () => {
    const active = lead({ id: "b" });
    expect(duplicateLeadBlock(active, [lead({ id: "a", archived_at: "2026-12-06" }), active])).toBeNull();
    expect(duplicateLeadBlock(active, [lead({ id: "a", archived_at: "2026-12-06", last_email_at: "2026-12-05" }), active])).toBe("already_contacted");
  });
});
