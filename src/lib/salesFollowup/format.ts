import type { Lang } from "./i18n";

/** Date-only values (YYYY-MM-DD) are shown as that calendar day, never shifted. */
export const fmtDate = (v: string | null | undefined, lang: Lang, time = false) => {
  if (!v) return null;
  const d = new Date(v.length === 10 ? `${v}T12:00:00` : v);
  if (Number.isNaN(d.getTime())) return null;
  const locale = lang === "fr" ? "fr-CA" : "en-CA";
  return time && v.length > 10
    ? d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })
    : d.toLocaleDateString(locale, { dateStyle: "medium" });
};
