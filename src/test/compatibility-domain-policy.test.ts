import { describe, expect, it } from "vitest";
import { resolveCompatibilityPack, validateCompatibilityPack } from "../../supabase/functions/_shared/compatibilityPackPolicy";
import { scopeCompatibilityAnswers, hasOutOfDomainAnswers } from "../../supabase/functions/_shared/compatibilityAnswerScope";
import { getCompatPack } from "../config/compatibilityPacks";
describe("questionnaires métier", () => {
  it.each([["Peinture intérieure","peinture_interieure"],["Interior painting","peinture_interieure"],["Isolation d’entretoit","isolation_entretoit"],["Excavation","excavation_fondation"],["Plomberie","plomberie"],["Toiture","toiture"],["Électricien","electricite"],["Paysagement","metier_specifique"],["","metier_specifique"]])("résout %s sans hériter d'un mauvais pack", (specialty, pack) => {
    expect(resolveCompatibilityPack("excavation_fondation", specialty)).toBe(pack);
  });
  it("refuse un pack étranger, même si demandé par l'admin", () => {
    expect(() => validateCompatibilityPack("excavation_fondation","excavation_fondation","Peinture intérieure",[],true)).toThrow("trade_pack_not_authorized");
  });
  it("ne présente aucun service d'excavation au peintre", () => {
    const pack = getCompatPack("peinture_interieure");
    expect(pack.services.map(s=>s.slug)).toContain("peinture_murs");
    expect(pack.services.map(s=>s.slug)).not.toContain("drain_francais");
    expect(pack.projectQuestions.some(q=>q.dimension==="foundation")).toBe(false);
  });
  it("préserve données communes et isole les réponses d'un autre domaine", () => {
    const original = {services:{drain_francais:{stance:"not_wanted"},peinture_murs:{stance:"priority"}}, projects:{"foundation:poured_concrete":{answer:"no"},"project_type:residential_single":{answer:"yes"}}, prequal:{foundation_type:"required",address:"important"}, money:{floor_project_cents:50000}, territories:[{city_name:"Ville exemple"}], capacity:{lead_time_weeks:1}};
    const scoped = scopeCompatibilityAnswers(original,"peinture_interieure","Peinture intérieure");
    expect(scoped.services).toEqual({peinture_murs:{stance:"priority"}});
    expect(scoped.projects).toEqual({"project_type:residential_single":{answer:"yes"}});
    expect(scoped.prequal).toEqual({address:"important"});
    expect(scoped.money).toEqual(original.money);
    expect(scoped.territories).toEqual(original.territories);
    expect(scoped.capacity).toEqual(original.capacity);
    expect(hasOutOfDomainAnswers(original,scoped)).toBe(true);
  });
  it("se limite aux services établis pour un autre métier", () => {
    const pack = getCompatPack("metier_specifique","Paysagement",["Tonte de gazon"]);
    expect(pack.services.map(s=>s.slug)).toEqual(["paysagement","tonte_de_gazon"]);
    expect(getCompatPack(null).services).toEqual([]);
  });
});
