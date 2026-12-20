/**
 * Acquisition cost calculator shared by the four /alternatives pages.
 * Pure functions: every figure covers the same period and is typed by the
 * visitor. Nothing here is stored, sent or put in a URL.
 */
export type CalcLang = 'fr' | 'en';
export type CalcChannel = 'google-ads' | 'meta-ads';
export type CalcPeriod = 'month' | 'quarter' | 'year';

export type Parsed = { ok: true; value: number } | { ok: false; reason: 'invalid' | 'negative' | 'integer' };

/**
 * Reads an amount typed the local way: « 3 000,50 », "3,000.50", "3000.5", « 750 $ ».
 * Empty counts as 0. In French a lone comma is the decimal mark; in English a
 * comma followed by groups of three digits is a thousands separator.
 */
export function parseAmount(raw: string, lang: CalcLang): Parsed {
  const text = raw.replace(/[\s\u00a0\u202f$]/g, '').replace(/[’']/g, '');
  if (!text) return { ok: true, value: 0 };
  if (/^[-−–]/.test(text)) return /^[-−–][\d.,]+$/.test(text) ? { ok: false, reason: 'negative' } : { ok: false, reason: 'invalid' };
  if (!/^[\d.,]+$/.test(text) || !/\d/.test(text)) return { ok: false, reason: 'invalid' };
  const comma = text.lastIndexOf(','), dot = text.lastIndexOf('.');
  let normalized: string;
  if (comma >= 0 && dot >= 0) {
    const decimal = comma > dot ? ',' : '.', group = decimal === ',' ? '.' : ',';
    normalized = text.split(group).join('').replace(decimal, '.');
  } else if (comma >= 0) {
    normalized = lang === 'en' && /^\d{1,3}(,\d{3})+$/.test(text) ? text.split(',').join('') : text.replace(',', '.');
  } else normalized = text;
  if (!/^\d*\.?\d*$/.test(normalized)) return { ok: false, reason: 'invalid' };
  const value = Number(normalized);
  return Number.isFinite(value) ? { ok: true, value } : { ok: false, reason: 'invalid' };
}

/** Appointments held and new clients are whole numbers. */
export function parseCount(raw: string, lang: CalcLang): Parsed {
  const parsed = parseAmount(raw, lang);
  if (!parsed.ok) return parsed;
  return Number.isInteger(parsed.value) ? parsed : { ok: false, reason: 'integer' };
}

export interface CostInputs { adSpend: number; fees: number; hours: number; hourlyRate: number; other: number; appointments: number; clients: number }
export interface CostResult { salesTime: number; total: number; costPerAppointment: number | null; costPerClient: number | null }

const cents = (value: number) => Math.round(value * 100) / 100;

/** Total = ad spend + fees + sales hours × hourly cost + other costs. A zero divisor gives null, never Infinity. */
export function computeAcquisitionCost(i: CostInputs): CostResult {
  const salesTime = cents(i.hours * i.hourlyRate);
  const total = cents(i.adSpend + i.fees + salesTime + i.other);
  return {
    salesTime, total,
    costPerAppointment: i.appointments > 0 ? cents(total / i.appointments) : null,
    costPerClient: i.clients > 0 ? cents(total / i.clients) : null,
  };
}

/** « 5 000 $ » in French, "$5,000" in English; cents only when there are some. */
export function formatCad(value: number, lang: CalcLang): string {
  const fraction = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat(lang === 'fr' ? 'fr-CA' : 'en-CA', {
    style: 'currency', currency: 'CAD', currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: fraction, maximumFractionDigits: fraction,
  }).format(value);
}

export function formatNumber(value: number, lang: CalcLang): string {
  return new Intl.NumberFormat(lang === 'fr' ? 'fr-CA' : 'en-CA', { maximumFractionDigits: 2 }).format(value);
}

const CHANNEL_NAME: Record<CalcChannel, string> = { 'google-ads': 'Google Ads', 'meta-ads': 'Meta Ads (Facebook, Instagram)' };
const PERIOD_NAME: Record<CalcLang, Record<CalcPeriod, string>> = {
  fr: { month: '1 mois', quarter: '3 mois', year: '12 mois' },
  en: { month: '1 month', quarter: '3 months', year: '12 months' },
};
export const periodLabel = (period: CalcPeriod, lang: CalcLang) => PERIOD_NAME[lang][period];

/**
 * The draft handed to Clara's composer when the contractor asks for it.
 * Declared figures only; the contractor reads it and decides to send it.
 */
export function buildClaraCostSummary(i: CostInputs, channel: CalcChannel, period: CalcPeriod, lang: CalcLang): string {
  const r = computeAcquisitionCost(i), m = (v: number) => formatCad(v, lang), n = (v: number) => formatNumber(v, lang);
  if (lang === 'fr') return [
    `Je suis entrepreneur. Voici mon calcul de coût d’acquisition avec ${CHANNEL_NAME[channel]} sur ${periodLabel(period, lang)} (chiffres que j’ai saisis moi-même) :`,
    `- Dépenses publicitaires : ${m(i.adSpend)}`,
    `- Honoraires : ${m(i.fees)}`,
    `- Temps commercial : ${n(i.hours)} h × ${m(i.hourlyRate)} = ${m(r.salesTime)}`,
    `- Autres frais : ${m(i.other)}`,
    `- Total : ${m(r.total)}`,
    `- Rendez-vous tenus : ${n(i.appointments)}${r.costPerAppointment === null ? '' : ` → ${m(r.costPerAppointment)} par rendez-vous`}`,
    `- Nouveaux clients : ${n(i.clients)}${r.costPerClient === null ? '' : ` → ${m(r.costPerClient)} par client`}`,
    'J’aimerais voir comment UNPRO pourrait s’ajouter à mes sources de clients.',
  ].join('\n');
  return [
    `I’m a contractor. Here is my acquisition cost with ${CHANNEL_NAME[channel]} over ${periodLabel(period, lang)} (figures I entered myself):`,
    `- Ad spend: ${m(i.adSpend)}`,
    `- Fees: ${m(i.fees)}`,
    `- Sales time: ${n(i.hours)} h × ${m(i.hourlyRate)} = ${m(r.salesTime)}`,
    `- Other costs: ${m(i.other)}`,
    `- Total: ${m(r.total)}`,
    `- Appointments held: ${n(i.appointments)}${r.costPerAppointment === null ? '' : ` → ${m(r.costPerAppointment)} per appointment`}`,
    `- New clients: ${n(i.clients)}${r.costPerClient === null ? '' : ` → ${m(r.costPerClient)} per client`}`,
    'I’d like to see how UNPRO could add to my sources of clients.',
  ].join('\n');
}
