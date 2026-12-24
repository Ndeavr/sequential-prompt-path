// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("../../supabase/functions/_shared/caslFirstParty.ts", () => ({ machineCaptureEmail: vi.fn(async (_sb, id) => ({ decision: "auto_validated", evidence_id: id, sent: 0 })) }));
import { machineCaptureEmail } from "../../supabase/functions/_shared/caslFirstParty";
import { qualifyEmailBatch } from "../../supabase/functions/enrich-official-website/qualifyEmailBatch";
function db(recent: string[] = [], failLog = false, size = 10, anchored = true) {
  const writes: any[] = [];
  const rows = Array.from({ length: size }, (_, i) => ({ id: `e${i}`, destination_normalized: `e${i}@example.test`, contractor_prospect_id: anchored ? `p${i}` : null }));
  const sb = { from(table: string) {
    const data = table === "casl_campaign_policies" ? [{ campaign_key: "real-policy", channel_scope: ["email"], season_services: ["nettoyage-conduits"], offer_code: "free_small_service" }] : table === "contractor_prospects" ? { category_slug: "nettoyage-conduits", trade: "Nettoyage de conduits" } : table === "agent_logs" ? [{ metadata: { results: recent.map(id => ({ id })) } }] : table === "casl_consent_evidence" ? rows : table === "acquisition_manual_import_batches" ? { id: "batch" } : [{ id: "import", email: "e9@example.test" }];
    let page = data;
    const q: any = { then: (resolve: any) => Promise.resolve({ data: page, count: rows.length, error: null }).then(resolve), maybeSingle: async () => ({ data, error: null }), insert: async (r: any) => { writes.push(r); return { error: failLog ? {} : null }; } };
    for (const name of ["select", "eq", "is", "gte", "order", "limit", "in"]) q[name] = () => q;
    q.range = (a: number, b: number) => { page = rows.slice(a, b + 1); return q; };
    return q;
  } };
  return { sb, writes };
}
beforeEach(() => vi.clearAllMocks());
describe("one bounded qualification worker", () => {
  it("processes at most five and prioritizes APCHQ without assuming consent", async () => {
    const d = db(); const r = await qualifyEmailBatch(d.sb, {} as any);
    expect(r.checked).toBe(5); expect(r.results[0].id).toBe("e9"); expect(r.sent).toBe(0);
    expect(machineCaptureEmail).toHaveBeenCalledTimes(5); expect(d.writes[0].metadata.sent).toBe(0);
  });
  it("resumes without repeating recent recorded attempts", async () => {
    const d = db(["e9", "e0", "e1", "e2", "e3"]); const r = await qualifyEmailBatch(d.sb, {} as any);
    expect(r.checked).toBe(5); expect(r.remaining).toBe(0); expect(r.results.map((e: any) => e.id)).not.toContain("e9");
  });
  it("does not report success if the resume ledger write fails", async () => {
    await expect(qualifyEmailBatch(db([], true).sb, {} as any)).rejects.toThrow("qualification_log_failed");
  });
  it("reports missing anchors as blocked, not an exhausted queue or consent", async () => {
    const d = db([], false, 10, false);
    const r = await qualifyEmailBatch(d.sb, {} as any);
    expect(r.checked).toBe(0);
    expect(r.queue_exhausted).toBe(false);
    expect(r.reason).toBe("verified_evidence_anchor_missing");
    expect(r.blockers.unanchored).toBe(10);
    expect(machineCaptureEmail).not.toHaveBeenCalled();
  });
  it("advances past 500 blocked rows instead of hiding later work", async () => {
    const d = db([], false, 501, false);
    const r = await qualifyEmailBatch(d.sb, {} as any);
    expect(r.next_offset).toBe(500);
    expect(r.reason).toBe("continue_scan");
    expect(d.writes[0].metadata.next_offset).toBe(500);
  });
  it("read-only inspection makes no capture or ledger write", async () => {
    const d = db();
    const r = await qualifyEmailBatch(d.sb, {} as any, { readOnly: true });
    expect(r.checked).toBe(0);
    expect(r.reason).toBe("qualification_available");
    expect(machineCaptureEmail).not.toHaveBeenCalled();
    expect(d.writes).toHaveLength(0);
  });
});