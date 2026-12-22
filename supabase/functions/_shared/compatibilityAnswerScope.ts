import { DOMAIN_OPTIONS } from "./compatibilityDomainOptions.ts";
import { normalizeCompatibilityTerm, resolveCompatibilityPack } from "./compatibilityPackPolicy.ts";
const EXISTING = {
  "excavation_fondation": {
    "services": [
      "excavation",
      "fondations",
      "reparation_fissures",
      "injection_fissures",
      "fissures_structurales",
      "drain_francais",
      "remplacement_drain_francais",
      "inspection_drain",
      "impermeabilisation",
      "membranes",
      "impermeabilisation_interieure",
      "infiltration_eau",
      "puisard_pompe",
      "drainage",
      "nivellement"
    ],
    "projects": [
      "project_type:residential_single",
      "project_type:plex_multi",
      "project_type:condo_syndicate",
      "project_type:commercial",
      "project_type:new_construction",
      "foundation:poured_concrete",
      "foundation:concrete_block",
      "foundation:stone_rubble",
      "foundation:crawlspace",
      "foundation:slab_on_grade",
      "crack:structural_crack",
      "crack:injection_epoxy",
      "crack:carbon_stitching",
      "water:active_infiltration",
      "water:finished_basement",
      "water:mold_present",
      "drainage:full_perimeter",
      "drainage:interior_drain",
      "drainage:camera_inspection",
      "access:narrow_access",
      "access:no_machinery_access",
      "access:urban_dense",
      "access:shared_wall",
      "access:pool_or_landscaping",
      "access:winter_work"
    ],
    "prequal": [
      "photos",
      "address",
      "foundation_type",
      "budget_range",
      "water_active",
      "basement_finished",
      "access_description",
      "camera_report",
      "owner_decision",
      "timeline"
    ]
  },
  "isolation_entretoit": {
    "services": [
      "isolation_entretoit",
      "ajout_isolant_souffle",
      "fibre_verre_soufflee",
      "retrait_isolant",
      "decontamination_moisissure",
      "amiante",
      "vermiculite",
      "etancheite_air",
      "pare_vapeur_scellage",
      "ventilation_entretoit",
      "soffites_deflecteurs",
      "sorties_ventilation",
      "event_toit",
      "inspection_entretoit",
      "pertes_chaleur",
      "toit_plat",
      "plafond_cathedrale",
      "urethane"
    ],
    "projects": [
      "project_type:residential_single",
      "project_type:plex_multi",
      "project_type:condo_syndicate",
      "project_type:commercial",
      "project_type:new_construction",
      "project_type:mobile_or_chalet",
      "attic:hatch_access_only",
      "attic:no_attic_access",
      "attic:low_clearance",
      "attic:trusses_or_obstructed",
      "attic:top_up_only",
      "attic:removal_before_install",
      "attic:remediation_assessment",
      "attic:occupied_home",
      "size:small_under_500",
      "size:standard_500_1500",
      "size:large_over_3000",
      "contamination:mold_present",
      "contamination:vermiculite_suspected",
      "contamination:asbestos_test_required",
      "contamination:animal_contamination",
      "ventilation:blocked_soffits",
      "ventilation:bath_vent_in_attic",
      "ventilation:dryer_vent",
      "ventilation:roof_vent_install",
      "envelope:air_sealing_full",
      "envelope:vapor_barrier_repair",
      "envelope:heat_loss_diagnosis",
      "envelope:ice_dam_condensation",
      "roof_special:flat_roof",
      "roof_special:cathedral_ceiling",
      "roof_special:spray_urethane",
      "availability:emergency_24_48",
      "availability:weekday_daytime",
      "availability:evenings",
      "availability:saturday",
      "availability:winter_work"
    ],
    "prequal": [
      "photos",
      "address",
      "attic_access",
      "current_insulation",
      "approx_surface",
      "building_age",
      "contamination_known",
      "ventilation_issue",
      "budget_range",
      "owner_decision",
      "timeline"
    ]
  }
} as const;
const common = { projects: EXISTING.excavation_fondation.projects.filter(k => k.startsWith("project_type:") || k === "access:winter_work"), prequal: ["photos","address","budget_range","owner_decision","timeline"] };
function domainKeys(pack: string) {
  if (pack === "excavation_fondation" || pack === "isolation_entretoit") return EXISTING[pack];
  const d = DOMAIN_OPTIONS[pack as keyof typeof DOMAIN_OPTIONS];
  return {
    services: d ? d.services.map(s => s[0]) : [],
    projects: [...common.projects, ...(d ? d.projects.map(p => p[0]+":"+p[1]) : [])],
    prequal: [...common.prequal, ...(d ? d.prequal.map(p => p[0]) : [])],
  };
}
type DomainAnswers = { services?: Record<string, unknown>; projects?: Record<string, unknown>; prequal?: Record<string, unknown> };
function selectKeys<T extends Record<string, unknown>>(values: T | undefined, allowed: readonly string[]): T {
  const allowedSet = new Set(allowed.map(normalizeCompatibilityTerm));
  return Object.fromEntries(Object.entries(values ?? {}).filter(([k]) => allowedSet.has(normalizeCompatibilityTerm(k)))) as T;
}
/** Only values allowed for this domain participate. Other sections stay intact. */
export function scopeCompatibilityAnswers<T extends DomainAnswers>(answers: T, pack: string, specialty?: unknown, services: string[] = []): T {
  const keys = domainKeys(pack);
  const actual = [typeof specialty === "string" ? specialty : "", ...services].filter(Boolean)
    .filter(label => pack === "metier_specifique" || resolveCompatibilityPack(null, label) === pack || keys.services.some(slug => normalizeCompatibilityTerm(slug) === normalizeCompatibilityTerm(label)));
  return { ...answers,
    services: selectKeys(answers.services, [...keys.services, ...actual]),
    projects: selectKeys(answers.projects, keys.projects),
    prequal: selectKeys(answers.prequal, keys.prequal),
  };
}
export function hasOutOfDomainAnswers(answers: DomainAnswers, scoped: DomainAnswers): boolean {
  return (["services","projects","prequal"] as const).some(k => Object.keys(answers[k] ?? {}).some(key => !(key in (scoped[k] ?? {}))));
}
