// @vitest-environment node
import { describe, expect, it } from "vitest";
import { fillImportedAnchorTrade } from "../../supabase/functions/enrich-official-website/qualifyImportedProspects";
const imported = { id: "synthetic-import", category: "Nettoyage de conduits de ventilation" };
function db() {
  const writes: any[] = [];
  const sb = { from(table: string) {
    const q: any = { update(value: any) { writes.push({ table, value, guards: [] }); return q; }, eq(field: string, value: any) { writes.at(-1).guards.push([field, value]); return q; }, is(field: string, value: any) { writes.at(-1).guards.push([field, value]); return q; }, then(resolve: any) { return Promise.resolve({ error: null }).then(resolve); } };
    return q;
  } };
  return { sb, writes };
}
describe("traced import fill-only trade repair", () => {
  it("fills missing trade while preserving a populated category", async () => {
    const d = db(); await fillImportedAnchorTrade(d.sb, { id: "anchor", source_record_id: imported.id, trade: null, category_slug: "nettoyage-conduits" }, imported, "nettoyage-conduits");
    expect(d.writes).toEqual([{ table: "contractor_prospects", value: { trade: imported.category }, guards: [["id", "anchor"], ["source_record_id", imported.id], ["trade", null]] }]);
  });
  it("fills missing category without overwriting a declared trade", async () => {
    const d = db(); await fillImportedAnchorTrade(d.sb, { id: "anchor", source_record_id: imported.id, trade: "Declared trade", category_slug: null }, imported, "nettoyage-conduits");
    expect(d.writes[0].value).toEqual({ category_slug: "nettoyage-conduits" }); expect(d.writes).toHaveLength(1);
  });
  it("never repairs from an unlinked import", async () => {
    const d = db(); await fillImportedAnchorTrade(d.sb, { id: "anchor", source_record_id: "other", trade: null, category_slug: null }, imported, "nettoyage-conduits"); expect(d.writes).toHaveLength(0);
  });
});