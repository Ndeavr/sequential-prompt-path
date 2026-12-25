/**
 * UNPRO — Analyse gratuite /scan-ia : règles pures de recherche d'entreprise
 * (nom ou licence RBQ). Importable par Deno (edge) et Vite (page + tests).
 * Aucune donnée privée ici : la fonction serveur ne renvoie que des champs
 * déjà publics (fiche UNPRO vérifiée, listes officielles ouvertes).
 */
export type ScanCompanySource = "unpro_profile" | "rbq_registry" | "novoclimat_registry";

export interface ScanCompanyResult {
  /** Clé opaque d'affichage : jamais un identifiant interne. */
  key: string;
  name: string;
  city: string | null;
  region: string | null;
  /** Numéro de licence tel que publié (format ####-####-##). */
  rbq: string | null;
  specialties: string[];
  territory: string[];
  source: ScanCompanySource;
  /** Date (AAAA-MM-JJ) du relevé de la liste officielle, s'il y a lieu. */
  source_date: string | null;
  /** Fiche publique UNPRO existante, s'il y a lieu. */
  profile_path: string | null;
}

const SUFFIXES = new Set(["inc", "incorporee", "incorporated", "ltee", "ltd", "limitee", "limited", "enr", "senc", "cie", "corp"]);

export function normalizeCompanyName(value: string): string {
  return (value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Mots utiles à la recherche : sans forme juridique, 6 au plus. */
export function searchTokens(value: string): string[] {
  const all = normalizeCompanyName(value).split(" ").filter(Boolean);
  const useful = all.filter((t) => !SUFFIXES.has(t) && t.length >= 2);
  return [...new Set(useful)].slice(0, 6);
}

/** Licence RBQ : 10 chiffres, avec ou sans tirets, espaces ou points. */
export function parseRbqNumber(input: string): { digits: string; formatted: string } | null {
  const raw = (input ?? "").trim();
  if (!/^[\d\s.\-–—]+$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 10) return null;
  return { digits, formatted: `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}` };
}

export type ScanQuery =
  | { kind: "rbq"; digits: string; formatted: string }
  | { kind: "name"; tokens: string[]; numericOnly: boolean }
  | { kind: "invalid"; reason: "too_short" };

export function classifyScanQuery(input: string): ScanQuery {
  const rbq = parseRbqNumber(input);
  if (rbq) return { kind: "rbq", ...rbq };
  const tokens = searchTokens(input);
  if (tokens.join("").length < 3) return { kind: "invalid", reason: "too_short" };
  return { kind: "name", tokens, numericOnly: /^[\d\s.\-–—]+$/.test((input ?? "").trim()) };
}

export function matchesTokens(name: string, tokens: string[]): boolean {
  const norm = normalizeCompanyName(name);
  return tokens.length > 0 && tokens.every((t) => norm.includes(t));
}

/** « {Électricien} », « {"Rénovation générale",Cuisine} » ou texte simple → liste propre. */
export function cleanList(value: unknown, max = 6): string[] {
  const parts = Array.isArray(value)
    ? value.map(String)
    : String(value ?? "").replace(/^\{|\}$/g, "").split(/[,;]/);
  const out = parts.map((p) => p.replace(/^"|"$/g, "").trim()).filter((p) => p.length > 1 && p.length <= 80);
  return [...new Set(out)].slice(0, max);
}

/** Exclut les comptes d'essai et les noms qui sont en fait des adresses courriel. */
export function isPresentableBusinessName(name: unknown): name is string {
  if (typeof name !== "string") return false;
  const v = name.trim();
  if (v.length < 2 || v.length > 160 || v.includes("@")) return false;
  return !/\b(e2e|test|demo|démo)\b/i.test(v);
}

export const SCAN_MAX_RESULTS = 6;
