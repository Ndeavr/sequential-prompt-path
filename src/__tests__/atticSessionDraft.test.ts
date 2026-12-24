import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ logout: null as null | ((event: string) => void) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { onAuthStateChange: (fn: (event: string) => void) => { mocks.logout = fn; return {}; } } } }));
import { atticScope, clearAtticSessions, readAtticSession, writeAtticSession } from "@/lib/atticSessionDraft";
import { readAtticBooking, writeAtticBooking } from "@/services/atticProjectHandoff";
beforeEach(() => sessionStorage.clear());
describe("private tab draft lifecycle", () => {
  it("keeps manual values and confirmed address across local navigation/reload", () => {
    const scope = atticScope("synthetic-owner"), state = readAtticSession(scope);
    state.draft.area = "2858"; state.draft.currentR = "45"; state.address = { verified: false, raw: "100 Synthetic Street, Testville", declared: { street: "100 Synthetic Street", city: "Testville", province: "QC", postalCode: "" } }; state.confirmed = true;
    writeAtticSession(scope, state); expect(readAtticSession(scope)).toMatchObject({ draft: { area: "2858", currentR: "45" }, address: state.address, confirmed: true });
  });
  it("never reads another account's scoped address", () => { const a = readAtticSession(atticScope("synthetic-a")); a.address = { verified: false, raw: "100 Synthetic A Street" }; writeAtticSession(atticScope("synthetic-a"), a); expect(readAtticSession(atticScope("synthetic-b")).address).toBeNull(); });
  it("Clara token creation cannot rotate the guest tab draft", () => { const scope = atticScope(); const s = readAtticSession(scope); s.draft.area = "2858"; writeAtticSession(scope, s); localStorage.setItem("unpro_clara_session_token", "synthetic-not-a-real-session"); expect(atticScope()).toBe(scope); expect(readAtticSession(atticScope()).draft.area).toBe("2858"); localStorage.removeItem("unpro_clara_session_token"); });
  it("logout clears all attic drafts and selections", () => { writeAtticSession(atticScope("synthetic-owner"), readAtticSession("new")); sessionStorage.setItem("unpro:clara:attic:user:synthetic-owner:booking", "synthetic"); mocks.logout?.("SIGNED_OUT"); expect(Object.keys(sessionStorage).filter(k => k.startsWith("unpro:clara:attic:"))).toHaveLength(0); });
  it("rejects corrupted private address data", () => { const scope = atticScope("synthetic-owner"), data = { ...readAtticSession(scope), address: { verified: false, raw: "Synthetic", declared: {} }, savedAt: Date.now() }; sessionStorage.setItem(`unpro:clara:attic:${scope}`, JSON.stringify(data)); expect(readAtticSession(scope).address).toBeNull(); });
  it("clear removes only attic data, not unrelated conversation state", () => { sessionStorage.setItem("other-project-state", "retained"); writeAtticSession(atticScope(), readAtticSession("new")); clearAtticSessions(); expect(sessionStorage.getItem("other-project-state")).toBe("retained"); });
  it("booking consumes the confirmed summary only for the selected contractor", () => {
    const scope = atticScope("synthetic-owner"), s = readAtticSession(scope); s.draft.illustration = false; s.draft.area = "2858"; s.confirmed = true; s.address = { verified: false, raw: "100 Synthetic Street, Testville", declared: { street: "100 Synthetic Street", city: "Testville", province: "QC", postalCode: "" } };
    s.draft.areaMethod = "satellite";
    writeAtticSession(scope, s); writeAtticBooking("synthetic-pro", scope);
    expect(readAtticBooking("another-pro", "synthetic-owner", "fr")).toBeNull();
    const resumed = readAtticBooking("synthetic-pro", "synthetic-owner", "fr"); expect(resumed?.address).toBe(s.address.raw); expect(JSON.parse(resumed?.notes.split("\n")[1] ?? "{}").area).toBe(2858);
    expect(resumed?.notes).toContain('"area_method":"satellite"');
    s.draft.preferredMaterial = "cellulose"; writeAtticSession(scope, s); expect(readAtticBooking("synthetic-pro", "synthetic-owner", "fr")).toBeNull();
  });
});