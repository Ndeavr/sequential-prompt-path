/** Editorial dates represent content changes, never builds or generic row updates. */
export const EDITORIAL_REVISIONS: Record<string, string> = {
  "/mcp": "2026-12-29",
  "/en/mcp": "2026-12-29",
  "/articles/comment-apparaitre-resultats-recherche-ia-2026-entrepreneur": "2026-12-29",
  "/articles/badges-choix-consommateur-2026": "2026-12-29",
  "/articles/moins-de-soumissions-plus-de-factures": "2026-12-29",
  "/subventions/renoclimat": "2026-12-29",
  "/en/renoclimat": "2026-12-29",
  "/calculateur-subventions": "2026-12-29",
  "/subventions/isolation-entretoit": "2026-12-29",
  "/subventions/fenetres-portes-patio": "2026-12-29",
  "/subventions/murs-exterieurs": "2026-12-29",
  "/subventions/isolation-fondations": "2026-12-29",
  "/subventions/thermopompes-logisvert": "2026-12-29",
  "/subventions/calfeutrage-logisvert": "2026-12-29",
};

export function validEditorialDate(value: unknown, now = new Date()): string | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value)) return undefined;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getTime() > now.getTime()) return undefined;
  return value;
}

export function editorialModifiedDate(published: unknown, reviewed: unknown, now = new Date()): string | undefined {
  const original = validEditorialDate(published, now);
  const revision = validEditorialDate(reviewed, now);
  if (!original) return undefined;
  return revision && new Date(revision) >= new Date(original) ? revision : original;
}

export function formatEditorialDate(value: string, locale = "fr-CA"): string {
  // Calendar-only dates must not shift to yesterday at Quebec's UTC offset.
  return new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "long", year: "numeric",
    timeZone: value.length === 10 ? "UTC" : "America/Toronto",
  }).format(new Date(value));
}