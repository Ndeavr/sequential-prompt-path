import { describe, expect, it } from "vitest";
import { AREA_STEPS, ATTIC_MATERIALS, DEFAULT_ATTIC_DRAFT, buildAtticContext, estimateAttic, estimateCurrentR, nonnegative, type AtticDraft } from "@/lib/atticIntelligence";
import { atticMaterialSupported, atticServiceSupported, atticQueryLogText, validateAtticPreview } from "../../supabase/functions/_shared/atticMatchPreview";
const draft = (patch: Partial<AtticDraft> = {}) => ({ ...DEFAULT_ATTIC_DRAFT, ...patch });
describe("attic grant rules", () => {
  it("uses 1.75 per square foot: 1000/R20/R60 = 1750", () => expect(estimateAttic(draft()).grant).toBe(1750));
  it("requires at least 300 square feet", () => { expect(estimateAttic(draft({ area: "299" })).grant).toBeNull(); expect(estimateAttic(draft({ area: "300" })).grant).toBe(525); });
  it("requires final R60", () => { expect(estimateAttic(draft({ targetR: "59" })).grant).toBeNull(); expect(estimateAttic(draft({ targetR: "60" })).eligible).toBe(true); });
  it("requires increment R20", () => { expect(estimateAttic(draft({ currentR: "41" })).grant).toBeNull(); expect(estimateAttic(draft({ currentR: "40" })).grant).toBe(1750); });
  it("caps houses at 2000, near 1143 whole square feet", () => { expect(estimateAttic(draft({ area: "1142" })).grant).toBe(1998.5); expect(estimateAttic(draft({ area: "1143" })).grant).toBe(2000); });
  it("caps multi-unit at 5000, near 2858 whole square feet", () => { expect(estimateAttic(draft({ area: "2857", dwelling: "multi" })).grant).toBe(4999.75); expect(estimateAttic(draft({ area: "2858", dwelling: "multi" })).grant).toBe(5000); });
  it("does not treat blank optional cost as zero", () => { expect(estimateAttic(draft({ cost: "" })).grant).toBe(1750); expect(estimateAttic(draft({ cost: "0" })).grant).toBe(0); });
  it("limits grant to supplied eligible pretax cost", () => expect(estimateAttic(draft({ cost: "999,50" })).grant).toBe(999.5));
  it("R51 to R60 adds 9 and is ineligible", () => expect(estimateAttic(draft({ currentR: "51" }))).toMatchObject({ addedR: 9, eligible: false, grant: null }));
  it("R45 stays entered, recommends R65 without mutating target", () => { const d = draft({ currentR: "45" }); expect(estimateAttic(d)).toMatchObject({ requiredTarget: 65, addedR: 15 }); expect(d.targetR).toBe("60"); });
  it("manual area2858 and precise R values are retained", () => expect(buildAtticContext(draft({ area: "2858", currentR: "45.25", targetR: "65.25" }), "en", "/en/renoclimat")).toMatchObject({ area: 2858, current_r: 45.25, target_r: 65.25, added_r: 20 }));
  it("extra R alone never raises the grant cap", () => expect(estimateAttic(draft({ area: "2000", targetR: "100" })).grant).toBe(2000));
  it.each(["", " ", "Infinity", "NaN", "-1", "1e999", "oops"])("missing/invalid number %s is not zero", value => { expect(nonnegative(value)).toBeNull(); expect(estimateAttic(draft({ currentR: value })).grant).toBeNull(); });
  it("rejects final R below existing", () => expect(estimateAttic(draft({ currentR: "70" })).valid).toBe(false));
  it("invalid nonblank cost blocks result", () => expect(estimateAttic(draft({ cost: "-3" })).grant).toBeNull());
  it("maps area600–1500 step50 then1600–2000 step100", () => { expect(AREA_STEPS).toEqual([600,650,700,750,800,850,900,950,1000,1050,1100,1150,1200,1250,1300,1350,1400,1450,1500,1600,1700,1800,1900,2000]); });
});
describe("official representative R/inch coefficients", () => {
  it.each([
    ["fiberglass-blown",2.9,2.7,3.6], ["fiberglass-batt",3.2,3.1,4.3], ["cellulose",3.6,3,3.8],
    ["mineral-wool-batt",3.4,3,4], ["mineral-wool-blown",3,3,3.8], ["closed-cell",6,5.2,6.5],
    ["open-cell",3.6,3.6,3.8], ["xps",5,5,5], ["eps-i",3.8,3.8,3.8], ["eps-ii",4,4,4.4],
  ])("%s matches Table3-1", (id, average, min, max) => expect(ATTIC_MATERIALS.find(m => m.id === id)).toMatchObject({ average, min, max }));
  it("converts 25.4cm to10in before estimating cellulose", () => expect(estimateCurrentR("cellulose", "25.4", "cm")).toEqual({ average: 36, min: 30, max: 38 }));
  it("added inches divide increment by coefficient and reverse range endpoints", () => { const e = estimateAttic(draft({ preferredMaterial: "cellulose" })); expect(e.addedThickness?.average).toBeCloseTo(40/3.6); expect(e.addedThickness?.min).toBeCloseTo(40/3.8); expect(e.addedThickness?.max).toBeCloseTo(40/3); });
  it.each(["unknown", "mixed", "vermiculite", "foil", "other"] as const)("%s receives no invented coefficient", m => expect(estimateCurrentR(m, "10", "in")).toBeNull());
  it("does not default to any new material", () => { expect(DEFAULT_ATTIC_DRAFT.preferredMaterial).toBe("unknown"); expect(estimateAttic(draft()).addedThickness).toBeNull(); });
});
describe("context and server material support", () => {
  const context = buildAtticContext(draft({ illustration: false, currentMaterial: "cellulose", thickness: "10", currentR: "36", currentRSource: "estimated", preferredMaterial: "fiberglass-blown", cost: "1200" }), "en", "/en/renoclimat");
  it("keeps existing/NEW materials distinct, including provenance, range and grant", () => expect(context).toMatchObject({ language: "en", service: "isolation", current_material: "cellulose", preferred_material: "fiberglass-blown", current_r_source: "estimated", current_r_range: { average: 36, min: 30, max: 38 }, target_r: 60, added_r: 24, conditional_grant: 1200, grant_confirmed: false }));
  const body = { action: "attic_preview", address: { address: "100 Synthetic Street, Testville", city: "Testville", confirmed: true }, project_context: context };
  it("rejects unconfirmed address", () => expect(() => validateAtticPreview({ ...body, address: { ...body.address, confirmed: false } })).toThrow());
  it("rejects forged equation", () => expect(() => validateAtticPreview({ ...body, project_context: { ...context, added_r: 99 } })).toThrow());
  it("rejects infinite or negative numeric payload", () => { expect(() => validateAtticPreview({ ...body, project_context: { ...context, area: Infinity } })).toThrow(); expect(() => validateAtticPreview({ ...body, project_context: { ...context, area: -1 } })).toThrow(); });
  it("unknown material allows broad eligible attic matching", () => expect(atticMaterialSupported("unknown", [])).toBe(true));
  it("broad insulation alone is not evidence of attic capability", () => { expect(atticServiceSupported([])).toBe(false); expect(atticServiceSupported([{ rule_type: "priority", source: "declared", confirmed_by_contractor: true, payload: { service_slug: "inspection_entretoit" } }])).toBe(true); });
  it("illustrative default cannot be matched as a real project", () => expect(() => validateAtticPreview({ ...body, project_context: { ...context, illustration: true } })).toThrow("illustration_requires_confirmation"));
  it("chosen material needs positive confirmed declared support", () => { const rule = { rule_type: "priority", source: "declared", confirmed_by_contractor: true, payload: { material_id: "cellulose", insulation_zone: "attic" } }; expect(atticMaterialSupported("cellulose", [rule])).toBe(true); expect(atticMaterialSupported("fiberglass-blown", [rule])).toBe(false); expect(atticMaterialSupported("cellulose", [{ ...rule, confirmed_by_contractor: false }])).toBe(false); expect(atticMaterialSupported("cellulose", [{ ...rule, source: "inferred" }])).toBe(false); });
  it("confirmed refusal overrides positive material support", () => { const base = { source: "declared", confirmed_by_contractor: true, payload: { material_id: "cellulose", insulation_zone: "attic" } }; expect(atticMaterialSupported("cellulose", [{ ...base, rule_type: "priority" }, { ...base, rule_type: "hard_exclusion" }])).toBe(false); });
  it("suspected vermiculite is carried to the existing specialist gate", () => expect(validateAtticPreview({ ...body, project_context: { ...context, current_material: "vermiculite" } }).project).toHaveProperty("contamination_suspected", "vermiculite"));
  it("attic telemetry never stores the project address or contact text", () => { expect(atticQueryLogText(context, "100 Synthetic Street; synthetic@example.invalid")).toBe("attic_insulation_contextual_turn"); expect(atticQueryLogText(null, "general question")).toBe("general question"); });
});