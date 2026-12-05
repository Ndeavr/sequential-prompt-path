import { describe, expect, it } from "vitest";
import {
  claimKey, contactHistory, decideEmailClaim, isDesignatedSender, type AgentLead, type ClaimDeps,
} from "../../supabase/functions/_shared/outreachAgent";

const OPEN = new Date("2026-12-01T15:00:00Z"); // Tue 10:00 Toronto

describe("single designated sender", () => {
  it("only the configured account may reserve or settle", () => {
    expect(isDesignatedSender("Ventes@Unpro.ca", "ventes@unpro.ca")).toBe(true);
    expect(isDesignatedSender("autre-admin@unpro.ca", "ventes@unpro.ca")).toBe(false);
  });
  it("fails closed when not configured or unknown caller", () => {
    expect(isDesignatedSender("ventes@unpro.ca", undefined)).toBe(false);
    expect(isDesignatedSender("ventes@unpro.ca", "")).toBe(false);
    expect(isDesignatedSender(null, "ventes@unpro.ca")).toBe(false);
  });
});

describe("fictional prospect full chain (no send)", () => {
  // In-memory store mirroring claim_outreach_email: shared cap, idempotency, cooldown.
  function store(cap = 25) {
    const claims = new Map<string, { email: string; status: string }>();
    const leads = new Map<string, AgentLead>();
    const suppressed = new Set<string>();
    const claim = async (key: string, email: string) => {
      const used = [...claims.values()].length;
      if (used >= cap) return "daily_cap_reached";
      const r = claims.get(key);
      if (r) return r.status === "sent" ? "duplicate_sent" : "duplicate_in_flight";
      if ([...claims.values()].some((c) => c.email === email)) return "recipient_cooldown";
      claims.set(key, { email, status: "sending" });
      return "claimed";
    };
    const deps = (o: Partial<ClaimDeps> = {}): ClaimDeps => ({
      now: OPEN,
      loadLead: async (id) => leads.get(id) ?? null,
      outreachAllowed: async () => ({ allowed: true }),
      isSuppressed: async (e) => suppressed.has(e),
      caslBasis: async () => ({ ok: true, basis: "human_reviewed" }),
      claim,
      ...o,
    });
    return { claims, leads, suppressed, deps };
  }
  const id = "22222222-2222-4222-8222-222222222222";
  const fake: AgentLead = { id, company_name: "Peinture Fictive Test", city: "Laval", trade: "Peintre", email: "fictif@example.test" };

  it("add → check history → reserve → settle → duplicate refused", async () => {
    const s = store();
    s.leads.set(id, fake);
    expect(contactHistory(s.leads.get(id)!, null)).toMatchObject({ emailed_at: null, unsubscribed: false, campaign_claim_status: null });
    const r = await decideEmailClaim(id, "test_campaign", s.deps());
    expect(r).toMatchObject({ ok: true, status: "claimed", key: claimKey(id, "test_campaign") });
    s.claims.get(claimKey(id, "test_campaign"))!.status = "sent"; // settle
    expect(await decideEmailClaim(id, "test_campaign", s.deps())).toEqual({ ok: false, reason: "duplicate_sent" });
  });

  it("opt-out, missing CASL review and closed outreach are refused before any reservation", async () => {
    const s = store();
    s.leads.set(id, { ...fake, unsubscribed_at: "2026-11-01T00:00:00Z" });
    expect(await decideEmailClaim(id, "c_x", s.deps())).toEqual({ ok: false, reason: "unsubscribed" });
    s.leads.set(id, fake); s.suppressed.add("fictif@example.test");
    expect(await decideEmailClaim(id, "c_x", s.deps())).toEqual({ ok: false, reason: "suppressed" });
    s.suppressed.clear();
    expect(await decideEmailClaim(id, "c_x", s.deps({ caslBasis: async () => ({ ok: false, reason: "human_review_required" }) })))
      .toEqual({ ok: false, reason: "casl_human_review_required" });
    expect(await decideEmailClaim(id, "c_x", s.deps({ outreachAllowed: async () => ({ allowed: false, reason: "disabled" }) })))
      .toEqual({ ok: false, reason: "outreach_closed:disabled" });
    expect(s.claims.size).toBe(0);
  });

  it("the 26th company of the day is refused", async () => {
    const s = store();
    for (let i = 0; i < 26; i++) {
      const lid = `33333333-3333-4333-8333-${String(i).padStart(12, "0")}`;
      s.leads.set(lid, { id: lid, email: `p${i}@example.test` });
    }
    const results = await Promise.all([...s.leads.keys()].map((lid) => decideEmailClaim(lid, "cap_test", s.deps())));
    expect(results.filter((r) => r.ok).length).toBe(25);
    expect(results.filter((r) => !r.ok && "reason" in r && r.reason === "daily_cap_reached").length).toBe(1);
  });
});
