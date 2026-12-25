/**
 * UNPRO — Formatting Utilities
 */

export const formatCurrency = (amount: number, locale = "en-CA"): string => {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "CAD",
  }).format(amount).replace(/\s/g, "\u00A0");
};

/** Pure dollars/percentage points: no conversion to cents or ratios. */
export function parseQuebecNumber(raw: string): number | null {
  const clean = raw.replace(/[\s\u00A0\u202F]/g, "").replace(/[$%]$/, "").replace(",", ".");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(clean)) return null;
  const number = Number(clean);
  return Number.isFinite(number) ? number : null;
}

export function formatQuebecNumber(value: number, unit: "$" | "%"): string {
  const number = new Intl.NumberFormat("fr-CA", {
    maximumFractionDigits: 20,
    minimumFractionDigits: unit === "$" && !Number.isInteger(value) ? 2 : 0,
  }).format(value).replace(/\s/g, "\u00A0");
  return `${number}\u00A0${unit}`;
}

export const formatDate = (dateStr: string, locale = "en-CA"): string => {
  return new Date(dateStr).toLocaleDateString(locale, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

export const formatScore = (score: number): string => {
  return `${Math.round(score)}/100`;
};

/** Group digits while preserving a trailing decimal separator and cents in progress. */
export function moneyDraft(raw: string, english = false): string {
  let value = raw.trim().replace(/^\$\s*|\s*\$$/g, "").replace(/\s/g, "");
  if ((english || value.includes(".") || value.split(",").length > 2) && /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) value = value.replace(/,/g, "");
  if (!/^[-+]?\d*([.,]\d*)?$/.test(value)) return raw;
  const [whole, fraction] = value.split(/[.,]/);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, english ? "," : "\u00a0");
  return grouped + (fraction === undefined ? "" : (english ? "." : ",") + fraction);
}

/** Restore the caret by significant character count after React updates the field. */
export function editMoney(input: HTMLInputElement, english = false): string {
  const raw = input.value;
  const end = input.selectionStart ?? raw.length;
  // An existing thousands separator is no longer at a group boundary
  // as soon as the next digit is typed (e.g. "5,0000").
  const next = moneyDraft(english ? raw.replace(/,/g, "") : raw, english);
  if (next === raw) return next;
  const separator = english ? /[\s,$]/ : /[\s$]/;
  let remaining = [...raw.slice(0, end)].filter(c => !separator.test(c)).length;
  let caret = 0;
  while (caret < next.length && remaining > 0) {
    if (!separator.test(next[caret++])) remaining--;
  }
  if (end === raw.length) caret = next.length;
  input.value = next;
  input.setSelectionRange(caret, caret);
  return next;
}
