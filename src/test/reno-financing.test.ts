import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { financingPreference, reliableFinancing, resolveRenoCandidates, validateRenoPreview } from "../../supabase/functions/_shared/renoMatchPreview";
const candidates = [{ id: "no", score: 90 }, { id: "unknown", score: 85 }, { id: "yes", score: 80 }];
const rules = [false, true].map((value) => ({ contractor_id: value ? "yes" : "no", rule_key: "financing", source: "declared", confirmed_by_contractor: true, payload: { has_financing: value } }));
describe("real-candidate financing discrimination", () => {
  it("asks only when remaining eligible candidates have reliable different attributes", () => {
    expect(resolveRenoCandidates(candidates, rules, null)).toMatchObject({ question: "financing", winner: null });
    expect(resolveRenoCandidates(candidates.slice(1), rules, null).question).toBeNull();
    expect(resolveRenoCandidates(candidates, [], null).question).toBeNull();
  });
  it("unknown is never false and scraped/inferred flags never establish an offer", () => {
    expect(reliableFinancing("unknown", rules)).toBeNull();
    expect(reliableFinancing("yes", [{ ...rules[1], source: "inferred" }])).toBeNull();
    expect(reliableFinancing("yes", [{ ...rules[1], confirmed_by_contractor: false }])).toBeNull();
  });
  it("conflicting attestations are unknown", () => { expect(reliableFinancing("yes", [...rules, { ...rules[1], payload: { has_financing: false } }])).toBeNull(); });
  it("Oui promotes a reliably financed eligible contractor without manufacturing scores", () => {
    const result = resolveRenoCandidates(candidates, rules, "Oui"); expect(result.winner).toEqual({ id: "yes", score: 80 }); expect(result.question).toBeNull(); expect(candidates[0].score).toBe(90);
  });
  it.each(["Non", "Pas nécessaire", "Peu importe"])("%s preserves canonical ranking without excluding unknowns", preference => { expect(resolveRenoCandidates(candidates, rules, preference).winner?.id).toBe("no"); });
  it("no eligible contractor yields no winner and a single candidate needs no question", () => {
    expect(resolveRenoCandidates([], rules, "Oui").winner).toBeNull();
    expect(resolveRenoCandidates([candidates[2]], rules, null)).toMatchObject({ question: null, winner: candidates[2] });
  });
  it("persists only the declared preference, rejecting arbitrary financial payloads", () => {
    expect(financingPreference("Peu importe")).toBe("indifferent");
    const result = validateRenoPreview({ action: "reno_preview", propertyId: "00000000-0000-4000-8000-000000000001", category: "peinture", project_context: { financingPreference: "Oui", bank_account: "synthetic" } });
    expect(result?.project).toEqual({ financingPreference: "yes" });
  });
  it("voice and written replies use the native dispatcher with the same exact financing answers", () => {
    const source = readFileSync("public/reno-bulles/clara-engine.js", "utf8");
    const dispatcher = source.slice(source.indexOf("function dispatchClaraAnswer("), source.indexOf("submitClaraAnswer=function"));
    const runClaraTurn = vi.fn();
    const context = { dialogue: { choices: ["Oui", "Pas nécessaire", "Peu importe"].map(label => ({ label, value: label })) }, normalize: (s: string) => s.toLowerCase(), runClaraTurn, get: () => ({ hidden: true }) };
    vm.runInNewContext(dispatcher + ';dispatchClaraAnswer("Oui");dispatchClaraAnswer("Pas nécessaire");dispatchClaraAnswer("Peu importe");', context);
    expect(runClaraTurn.mock.calls).toEqual([["Oui"], ["Pas nécessaire"], ["Peu importe"]]);
  });
});