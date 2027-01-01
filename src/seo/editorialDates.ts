/** Editorial dates represent content changes, never builds or generic row updates. */
export const EDITORIAL_REVISIONS: Record<string, string> = {
  "/mcp": "2026-12-29",
  "/en/mcp": "2026-12-29",
  "/articles/comment-apparaitre-resultats-recherche-ia-2026-entrepreneur": "2026-12-29",
  "/calculateur-subventions": "2026-12-29",
  "/subventions/isolation-entretoit": "2026-12-29",
  "/subventions/fenetres-portes-patio": "2026-12-29",
  "/subventions/murs-exterieurs": "2026-12-29",
  "/subventions/isolation-fondations": "2026-12-29",
  "/subventions/thermopompes-logisvert": "2026-11-11",
  "/subventions/calfeutrage-logisvert": "2026-11-11",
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
/**
 * Latest year named in a stored guide title when that year is already over.
 * The stored title, slug and publication date are never relabelled: the page
 * only states that its figures are reference values from that year.
 */
export function pastEditionYear(text: string | null | undefined, now = new Date()): number | undefined {
  const years = (text?.match(/\b20[12]\d\b/g) ?? []).map(Number);
  if (!years.length) return undefined;
  const latest = Math.max(...years);
  const current = Number(new Intl.DateTimeFormat("en-CA", { year: "numeric", timeZone: "America/Toronto" }).format(now));
  return latest < current ? latest : undefined;
}

export function pastEditionNotice(year: number, lang: "fr" | "en" = "fr"): string {
  return lang === "en"
    ? `This guide gives ${year} reference figures. Prices and assistance programs may have changed: confirm them before you decide.`
    : `Ce guide présente des repères de ${year}. Les prix et les programmes d’aide ont pu changer\u00a0: confirmez-les avant de décider.`;
}
