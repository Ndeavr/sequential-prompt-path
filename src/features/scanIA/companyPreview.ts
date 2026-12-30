/**
 * UNPRO — Aperçu gratuit /scan-ia : profil d'aperçu, score de complétude
 * transparent et simulation. Tout reste dans le navigateur : rien n'est
 * enregistré côté serveur et aucun renseignement n'est placé dans une URL.
 */
import { buildPreviewActivation350Url, normalizeRef } from "@/lib/activation350Links";
import { contractorProfileEntryPath } from "@/lib/contractorProfileEntry";
import type { ScanCompanyResult as PublicScanCompanyResult, ScanCompanySource } from "../../../supabase/functions/_shared/scanIaCompany";

export { classifyScanQuery, parseRbqNumber } from "../../../supabase/functions/_shared/scanIaCompany";
export type { ScanCompanySource };
/** Optional explicit server evidence; publication/licence status is NOT business confirmation. */
export type BusinessConfirmation = "confirmed" | "unconfirmed" | "unknown";
export type ScanCompanyResult = PublicScanCompanyResult & { confirmation_status?: BusinessConfirmation };

export type PreviewField = "name" | "city" | "rbq" | "specialties" | "territory" | "projects";
/** « public » = repris d'une source publique nommée; « declared » = saisi par le visiteur. */
export type PreviewProvenance = "public" | "declared";

export interface PreviewProfile {
  name: string;
  city: string;
  rbq: string;
  specialties: string[];
  territory: string[];
  projects: string;
  provenance: Partial<Record<PreviewField, PreviewProvenance>>;
  source: ScanCompanySource | "manual";
  sourceDate: string | null;
  profilePath: string | null;
  confirmationStatus: BusinessConfirmation;
}

export function profileFromResult(r: ScanCompanyResult): PreviewProfile {
  const provenance: PreviewProfile["provenance"] = { name: "public" };
  if (r.city) provenance.city = "public";
  if (r.rbq) provenance.rbq = "public";
  if (r.specialties.length) provenance.specialties = "public";
  if (r.territory.length) provenance.territory = "public";
  return {
    name: r.name, city: r.city ?? "", rbq: r.rbq ?? "", specialties: r.specialties, territory: r.territory, projects: "",
    provenance, source: r.source, sourceDate: r.source_date, profilePath: r.profile_path,
    confirmationStatus: r.confirmation_status === "confirmed" || r.confirmation_status === "unconfirmed" ? r.confirmation_status : "unknown",
  };
}

export function manualProfile(typed: string, rbq = ""): PreviewProfile {
  const name = rbq ? "" : typed.trim().slice(0, 160);
  return {
    name, city: "", rbq, specialties: [], territory: [], projects: "",
    provenance: { ...(name ? { name: "declared" as const } : {}), ...(rbq ? { rbq: "declared" as const } : {}) },
    source: "manual", sourceDate: null, profilePath: null,
    confirmationStatus: "unknown",
  };
}

/** Red only for an existing public UNPRO profile with explicit non-confirmation. */
export function previewConfirmationNotice(p: PreviewProfile): "unconfirmed" | "unknown" | null {
  if (p.source === "manual" || p.confirmationStatus === "confirmed") return null;
  if (p.source === "unpro_profile" && p.profilePath && p.confirmationStatus === "unconfirmed") return "unconfirmed";
  return "unknown";
}

export function parseList(text: string, max = 8): string[] {
  const parts = text.split(/[,;\n]/).map((p) => p.trim()).filter((p) => p.length > 1).map((p) => p.slice(0, 60));
  return [...new Set(parts)].slice(0, max);
}

/** Barème public du score : six éléments, 100 points. Mesure la complétude de l'aperçu, rien d'autre. */
export const COMPLETENESS_CRITERIA: ReadonlyArray<{ id: PreviewField; points: number }> = [
  { id: "name", points: 15 },
  { id: "city", points: 10 },
  { id: "specialties", points: 25 },
  { id: "territory", points: 25 },
  { id: "projects", points: 15 },
  { id: "rbq", points: 10 },
];

export function isFilled(p: PreviewProfile, field: PreviewField): boolean {
  const v = p[field];
  return Array.isArray(v) ? v.length > 0 : v.trim().length > 1;
}

export function computeCompleteness(p: PreviewProfile) {
  const items = COMPLETENESS_CRITERIA.map((c) => {
    const filled = isFilled(p, c.id);
    return { ...c, filled, earned: filled ? c.points : 0 };
  });
  return { score: items.reduce((s, i) => s + i.earned, 0), max: 100, items };
}

const join = (list: string[], and: string) =>
  list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} ${and} ${list[list.length - 1]}`;

/** Exemple illustratif bâti uniquement avec les renseignements de l'aperçu. Jamais un statut ni une promesse. */
export function buildSimulation(p: PreviewProfile, lang: "fr" | "en") {
  const fr = lang === "fr";
  const name = p.name.trim() || (fr ? "Votre entreprise" : "Your business");
  const where = p.territory[0] || p.city.trim();
  const what = p.specialties[0];
  const question = fr
    ? `Je cherche une entreprise${what ? ` en ${what.toLowerCase()}` : " pour mon projet"}${where ? ` à ${where}` : ""}.`
    : `I'm looking for a business${what ? ` for ${what.toLowerCase()}` : " for my project"}${where ? ` in ${where}` : ""}.`;
  const lines: string[] = [];
  if (fr) {
    lines.push(`${name}${p.city.trim() ? ` est une entreprise de ${p.city.trim()}` : " est une entreprise du Québec"}.`);
    if (p.specialties.length) lines.push(`Spécialités : ${join(p.specialties, "et")}.`);
    if (p.territory.length) lines.push(`Territoire desservi : ${join(p.territory, "et")}.`);
    if (p.projects.trim()) lines.push(`Projets recherchés : ${p.projects.trim()}.`);
    if (p.rbq.trim()) lines.push(`Licence RBQ indiquée : ${p.rbq.trim()}.`);
  } else {
    lines.push(`${name}${p.city.trim() ? ` is a business based in ${p.city.trim()}` : " is a Quebec business"}.`);
    if (p.specialties.length) lines.push(`Specialties: ${join(p.specialties, "and")}.`);
    if (p.territory.length) lines.push(`Service area: ${join(p.territory, "and")}.`);
    if (p.projects.trim()) lines.push(`Preferred projects: ${p.projects.trim()}.`);
    if (p.rbq.trim()) lines.push(`RBQ licence stated: ${p.rbq.trim()}.`);
  }
  const missing = COMPLETENESS_CRITERIA.map((c) => c.id).filter((id) => !isFilled(p, id));
  return { question, answer: lines.join(" "), missing };
}

const DRAFT_KEY = "unpro_scan_ia_preview_draft";
/** Clé déjà lue par le récapitulatif d'activation existant (nom d'entreprise déclaré). */
const DECLARED_NAME_KEY = "unpro_entry350_declared_name";

export function savePreviewDraft(p: PreviewProfile | null) {
  try {
    if (p) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(p));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch { /* stockage refusé : l'aperçu reste affiché */ }
}

export function readPreviewDraft(): PreviewProfile | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
    if (!raw || typeof raw.name !== "string" || !Array.isArray(raw.specialties) || !Array.isArray(raw.territory)) return null;
    // A browser draft is not fresh server evidence of business confirmation.
    return { ...manualProfile(""), ...raw, confirmationStatus: "unknown" };
  } catch { return null; }
}

/** Reprise par l'activation existante : nom en mémoire de session, jamais dans l'adresse. */
export function rememberForActivation(p: PreviewProfile) {
  savePreviewDraft(p);
  try { if (p.name.trim()) sessionStorage.setItem(DECLARED_NAME_KEY, p.name.trim()); } catch { /* le nom sera redemandé */ }
}

/** Lien vers l'activation canonique : seules l'attribution (ref, utm) et la langue voyagent. */
export function activationHref(search: URLSearchParams, lang: "fr" | "en"): string {
  const url = buildPreviewActivation350Url(search);
  return lang === "en" ? `${url}&lang=en` : url;
}

/** Espace entrepreneur existant : la connexion est demandée par la route protégée elle-même. */
export const MEMBER_SPACE_PATH = "/pro";

/**
 * Orientation après la recherche, vers des parcours existants seulement :
 *  - fiche UNPRO publiée → réclamation, où la propriété est vérifiée (jamais présumée ici) ;
 *  - aucune fiche publiée (liste officielle ou saisie manuelle) → création de profil.
 * Seules la langue et l'attribution voyagent dans l'adresse; le nom reste en mémoire de session.
 */
export function nextStepFor(p: Pick<PreviewProfile, "source" | "profilePath">, search: URLSearchParams, lang: "fr" | "en"): { kind: "listed" | "absent"; href: string } {
  if (p.source === "unpro_profile" && p.profilePath && /^\/entrepreneur\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.profilePath)) return { kind: "listed", href: p.profilePath + "/reclamer" };
  const carry = new URLSearchParams();
  const ref = normalizeRef(search.get("ref"));
  if (ref) carry.set("ref", ref);
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const) {
    const value = search.get(key);
    if (value) carry.set(key, value);
  }
  return { kind: "absent", href: contractorProfileEntryPath(carry.toString(), lang) };
}

/** Nom déclaré à l'aperçu, repris comme simple point de départ par la création de profil. */
export function readDeclaredName(): string {
  try { return (sessionStorage.getItem(DECLARED_NAME_KEY) || "").trim().slice(0, 160); } catch { return ""; }
}
