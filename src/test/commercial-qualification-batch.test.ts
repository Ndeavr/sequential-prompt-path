// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("../../supabase/functions/_shared/caslFirstParty.ts", () => ({ machineCaptureEmail: vi.fn(async (_sb, id) => ({ decision: "auto_validated", evidence_id: id, sent: 0 })) }));
import { machineCaptureEmail } from "../../supabase/functions/_shared/caslFirstParty";
import { qualifyEmailBatch } from "../../supabase/functions/enrich-official-website/qualifyEmailBatch";
function db(recent: string[] = [], failLog = false) {
  const writes: any[] = [];
  const rows = Array.from({ length: 10 }, (_, i) => ({ id: `e${i}`, destination_normalized: `e${i}@example.test` }));
  const sb = { from(table: string) {
    const data = table === "casl_campaign_policies" ? [{ campaign_key: "real-policy", channel_scope: ["email"] }] : table === "agent_logs" ? [{ metadata: { results: recent.map(id => ({ id })) } }] : table === "casl_consent_evidence" ? rows : table === "acquisition_manual_import_batches" ? { id: "batch" } : [{ id: "import", email: "e9@example.test" }];
    const q: any = { then: (resolve: any) => Promise.resolve({ data, error: null }).then(resolve), maybeSingle: async () => ({ data, error: null }), insert: async (r: any) => { writes.push(r); return { error: failLog ? {} : null }; } };
    for (const name of ["select", "eq", "is", "gte", "order", "limit"]) q[name] = () => q;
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
});