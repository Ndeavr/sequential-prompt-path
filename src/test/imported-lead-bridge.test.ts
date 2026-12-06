// @vitest-environment node
import { describe, expect, it } from "vitest";
import { bridgeImportedLead } from "../../supabase/functions/enrich-official-website/qualifyImportedProspects";
const v = { id: "vp-1", business_name: "Synthetic Peinture", category: "peintre", city: "Laval", website_url: "https://example.test/" };
function db(leads: any[]) {
  const ops: any[] = [];
  const sb = { from(_t: string) {
    let op: any = null; const filt: [string, any][] = [];
    const q: any = {
      select() { op ??= { kind: "select" }; return q; },
      update(value: any) { op = { kind: "update", value, guards: filt }; ops.push(op); return q; },
      insert(value: any) { op = { kind: "insert", value }; ops.push(op); return q; },
      eq(f: string, val: any) { filt.push([f, val]); return q; }, is(f: string, val: any) { filt.push([f, val]); return q; }, limit() { return q; },
      single() { return Promise.resolve({ data: { id: "new-lead" }, error: null }); },
      then(res: any) {
        if (op?.kind !== "select") return Promise.resolve({ error: null }).then(res);
        const [f, val] = filt[0];
        const rows = leads.filter((l) => f === "metadata_json->>verified_prospect_id" ? l.metadata_json?.verified_prospect_id === val : l[f] === val);
        return Promise.resolve({ data: rows, error: null }).then(res);
      },
    };
    return q;
  } };
  return { sb, ops };
}
describe("verified import → contractor_leads bridge", () => {
  it("creates one lead linked to the verified prospect when none exists", async () => {
    const d = db([]); const r = await bridgeImportedLead(d.sb, v, "anchor", "info@example.test", "example.test", "peinture", null);
    expect(r.lead_id).toBe("new-lead");
    expect(d.ops[0].value.metadata_json.verified_prospect_id).toBe("vp-1");
  });
  it("reuses an existing same-email lead and never touches opt-outs or history", async () => {
    const existing = { id: "L1", email_normalized: "info@example.test", metadata_json: { campaign_key: "x" }, trade: "Déclaré", do_not_contact: true, last_contacted_at: "2026-01-01" };
    const d = db([existing]); const r = await bridgeImportedLead(d.sb, v, "anchor", "info@example.test", "example.test", "peinture", null);
    expect(r.lead_id).toBe("L1");
    expect(d.ops.some((o) => o.kind === "insert")).toBe(false);
    const keys = d.ops.flatMap((o) => Object.keys(o.value));
    expect(keys).not.toContain("trade");
    expect(keys.some((k) => /do_not_contact|unsubscribed|last_|consent/.test(k))).toBe(false);
    expect(d.ops[0].value.metadata_json).toEqual({ campaign_key: "x", verified_prospect_id: "vp-1", contractor_prospect_id: "anchor" });
  });
  it("refuses ambiguous duplicates instead of choosing one", async () => {
    const d = db([{ id: "A", email_normalized: "info@example.test" }, { id: "B", email_normalized: "info@example.test" }]);
    const r = await bridgeImportedLead(d.sb, v, "anchor", "info@example.test", "example.test", null, null);
    expect(r).toEqual({ lead_id: null, reason: "lead_ambiguous" }); expect(d.ops).toHaveLength(0);
  });
});
