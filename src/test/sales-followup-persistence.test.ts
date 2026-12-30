import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SalesRecord } from "@/lib/salesFollowup/model";
const m = vi.hoisted(() => ({
  getUser: vi.fn(), rpc: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(), is: vi.fn(), maybeSingle: vi.fn(), update: vi.fn(), insert: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: m.getUser }, rpc: m.rpc, from: m.from } }));
import { addNote, saveFollowup, loadSalesFollowup } from "@/services/salesFollowupService";
const record = { source: { table: "contractor_leads", id: "synthetic-lead" }, editable: true, verifiedProspectIds: ["synthetic-verified"] } as SalesRecord;
const edit = { ownerId: "synthetic-admin", nextAction: "verify_data", dueAt: null };
beforeEach(() => {
  vi.resetAllMocks();
  m.getUser.mockResolvedValue({ data: { user: { id: "synthetic-admin" } } });
  m.rpc.mockResolvedValue({ data: true, error: null });
  m.from.mockReturnValue(m); m.eq.mockReturnValue(m); m.is.mockReturnValue(m);
  m.update.mockReturnValue(m); m.insert.mockReturnValue(m);
  m.select.mockReturnValue(m);
  m.maybeSingle.mockResolvedValue({ data: { id: record.source.id, metadata_json: { campaign: "preserve" } }, error: null });
});
describe("persistance sans envoi", () => {
  it("refuse tout accès avant lecture si le rôle admin n'est pas confirmé", async () => {
    m.rpc.mockResolvedValue({ data: false, error: null });
    await expect(loadSalesFollowup()).rejects.toThrow("admin_only");
    await expect(saveFollowup(record, edit)).rejects.toThrow("admin_only");
    await expect(addNote(record, "note")).rejects.toThrow("admin_only");
    expect(m.from).not.toHaveBeenCalled();
  });
  it("préserve les métadonnées et refuse une modification concurrente sans ligne retournée", async () => {
    m.select.mockReturnValueOnce(m).mockResolvedValueOnce({ data: [], error: null });
    await expect(saveFollowup(record, edit)).rejects.toThrow("update_not_applied");
    expect(m.eq).toHaveBeenCalledWith("metadata_json", JSON.stringify({ campaign: "preserve" }));
    const patch = m.update.mock.calls[0][0];
    expect(Object.keys(patch).sort()).toEqual(["assigned_admin_id", "metadata_json", "next_follow_up_at"]);
    expect(patch.metadata_json.campaign).toBe("preserve");
    expect(m.rpc.mock.calls.map(c => c[0])).toEqual(["has_role"]);
  });
  it("ne modifie jamais une fiche en file de sollicitation (aucun enrôlement possible)", async () => {
    m.maybeSingle.mockResolvedValue({ data: { id: record.source.id, metadata_json: null, pipeline_status: " Ready_For_Outreach " }, error: null });
    await expect(saveFollowup(record, edit)).rejects.toThrow("automation_queue_locked");
    expect(m.update).not.toHaveBeenCalled();
    expect(m.insert).not.toHaveBeenCalled();
  });
  it("n'écrit jamais pipeline_status et refuse une fiche entrée en file depuis la lecture", async () => {
    m.maybeSingle.mockResolvedValue({ data: { id: record.source.id, metadata_json: null, pipeline_status: "new" }, error: null });
    m.select.mockReturnValueOnce(m).mockResolvedValueOnce({ data: [], error: null });
    await expect(saveFollowup(record, edit)).rejects.toThrow("update_not_applied");
    expect(m.select.mock.calls[0][0]).toContain("pipeline_status");
    expect(m.eq).toHaveBeenCalledWith("pipeline_status", "new");
    const patch = m.update.mock.calls[0][0];
    for (const k of ["pipeline_status", "lead_status", "contact_status", "funnel_type", "phone", "mobile_phone", "email", "phone_validation_status"]) expect(patch).not.toHaveProperty(k);
  });
  it("rapporte une erreur RLS et non un succès", async () => {
    m.select.mockReturnValueOnce(m).mockResolvedValueOnce({ data: null, error: { message: "permission denied" } });
    await expect(saveFollowup(record, edit)).rejects.toThrow("permission denied");
  });
  it("confirme seulement la ligne de suivi effectivement retournée", async () => {
    m.select.mockReturnValueOnce(m).mockResolvedValueOnce({ data: [{ id: record.source.id }], error: null });
    await expect(saveFollowup(record, edit)).resolves.toBeUndefined();
    expect(m.insert).not.toHaveBeenCalled();
  });
  it("réutilise la cible de note du CRM canonique et vérifie le résultat", async () => {
    m.select.mockResolvedValue({ data: [{ id: "synthetic-note" }], error: null });
    await addNote(record, "  Vérifier les données  ");
    expect(m.from).toHaveBeenCalledWith("crm_prospect_notes");
    expect(m.insert).toHaveBeenCalledWith({ prospect_id: "synthetic-verified", note: "Vérifier les données", author_id: "synthetic-admin" });
    expect(m.update).not.toHaveBeenCalled();
  });
  it("une note sans ligne retournée n'est jamais déclarée sauvegardée", async () => {
    m.select.mockResolvedValue({ data: [], error: null });
    await expect(addNote(record, "note")).rejects.toThrow("note_not_saved");
  });
});
