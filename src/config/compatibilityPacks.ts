/**
 * UNPRO — Registre des packs de compatibilité entrepreneur.
 * Un seul questionnaire, une seule architecture : le pack change uniquement
 * la taxonomie (services, questions conditionnelles, préqualification).
 */
import {
  COMPAT_PREQUAL,
  COMPAT_PROJECT_QUESTIONS,
  COMPAT_SERVICES,
  TRADE_PACK,
  type PrequalDef,
  type ProjectQuestion,
  type ServiceDef,
  type Stance,
} from "./compatibilityExcavation";
import {
  ISOLATION_PREQUAL,
  ISOLATION_PROJECT_QUESTIONS,
  ISOLATION_SERVICES,
  ISOLATION_TRADE_PACK,
} from "./compatibilityIsolation";

import { DOMAIN_OPTIONS } from "../../supabase/functions/_shared/compatibilityDomainOptions";
import { normalizeCompatibilityTerm } from "../../supabase/functions/_shared/compatibilityPackPolicy";

const commonQuestions = COMPAT_PROJECT_QUESTIONS.filter(q => q.dimension === "project_type" || q.key === "winter_work");
const commonPrequal = COMPAT_PREQUAL.filter(q => ["photos","address","budget_range","owner_decision","timeline"].includes(q.criterion));

export interface CompatPack {
  id: string;
  label: string;
  services: readonly ServiceDef[];
  projectQuestions: readonly ProjectQuestion[];
  prequal: readonly PrequalDef[];
}

export const COMPAT_PACKS: Record<string, CompatPack> = {
  [TRADE_PACK]: {
    id: TRADE_PACK,
    label: "Excavation / Fondations / Drainage",
    services: COMPAT_SERVICES,
    projectQuestions: COMPAT_PROJECT_QUESTIONS,
    prequal: COMPAT_PREQUAL,
  },
  [ISOLATION_TRADE_PACK]: {
    id: ISOLATION_TRADE_PACK,
    label: "Isolation / Entretoit / Enveloppe",
    services: ISOLATION_SERVICES,
    projectQuestions: ISOLATION_PROJECT_QUESTIONS,
    prequal: ISOLATION_PREQUAL,
  },
};

for (const [id, def] of Object.entries(DOMAIN_OPTIONS)) {
  COMPAT_PACKS[id] = {
    id, label: def.label,
    services: def.services.map(([slug,label]) => ({ slug,label })),
    projectQuestions: [...commonQuestions, ...def.projects.map(([dimension,key,label]) => ({ dimension,key,label }))],
    prequal: [...commonPrequal, ...def.prequal.map(([criterion,label]) => ({ criterion,label }))],
  };
}

export const DEFAULT_TRADE_PACK = "metier_specifique";

export function getCompatPack(id?: string | null, specialty?: string | null, services: string[] = []): CompatPack {
  if (id && COMPAT_PACKS[id]) return COMPAT_PACKS[id];
  const labels = [specialty, ...services].filter((x): x is string => typeof x === "string" && !!x.trim());
  const unique = new Map(labels.map(label => [normalizeCompatibilityTerm(label).replace(/ /g, "_"), label]));
  return {
    id: DEFAULT_TRADE_PACK,
    label: specialty?.trim() || "Services à confirmer",
    services: [...unique].filter(([slug]) => Boolean(slug)).map(([slug,label]) => ({slug,label})),
    projectQuestions: commonQuestions,
    prequal: commonPrequal,
  };
}

/** Dimensions débloquées par les services retenus (priority ou accepted). */
export function packUnlockedDimensions(pack: CompatPack, prefs: Record<string, Stance>): Set<string> {
  const set = new Set<string>();
  for (const svc of pack.services) {
    const stance = prefs[svc.slug];
    if (stance === "priority" || stance === "accepted") {
      (svc.unlocks ?? []).forEach((d) => set.add(d));
    }
  }
  return set;
}

export function packVisibleProjectQuestions(
  pack: CompatPack,
  prefs: Record<string, Stance>,
): ProjectQuestion[] {
  const unlocked = packUnlockedDimensions(pack, prefs);
  return pack.projectQuestions.filter(
    (q) => !q.requires || q.requires.length === 0 || q.requires.some((d) => unlocked.has(d)),
  );
}

/** Étiquettes tous packs confondus (utilisé par l'admin). */
export function anyServiceLabel(slug: string): string {
  for (const p of Object.values(COMPAT_PACKS)) {
    const s = p.services.find((x) => x.slug === slug);
    if (s) return s.label;
  }
  return slug;
}

export function anyProjectLabel(dimension: string, key: string): string {
  for (const p of Object.values(COMPAT_PACKS)) {
    const q = p.projectQuestions.find((x) => x.dimension === dimension && x.key === key);
    if (q) return q.label;
  }
  return `${dimension}:${key}`;
}

export function anyPrequalLabel(criterion: string): string {
  for (const p of Object.values(COMPAT_PACKS)) {
    const c = p.prequal.find((x) => x.criterion === criterion);
    if (c) return c.label;
  }
  return criterion;
}

export { resolveCompatibilityPack } from "../../supabase/functions/_shared/compatibilityPackPolicy";
