/**
 * Acquisition cost calculator shared by the /alternatives pages.
 * Pure functions: every figure covers the same period and is typed by the
 * visitor. Nothing here is stored, sent or put in a URL.
 */
export type CalcLang = 'fr' | 'en';
export type CalcChannel = 'google-ads' | 'meta-ads' | 'agency' | 'lead-buying' | 'sales-rep';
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

type CostLine = 'adSpend' | 'fees' | 'hours' | 'other';
export interface ChannelCopy {
  /** How the channel reads after « avec » / "with" in Clara's draft. */
  name: string;
  /** Names of the cost lines for this channel, on the form and in the draft. */
  labels: Record<'adSpend' | 'fees' | 'hours', string>;
  /** Help under each field; says what belongs on the line so nothing is counted twice. */
  hints?: Partial<Record<CostLine, string>>;
}
const ADS_FR = { adSpend: 'Dépenses publicitaires', fees: 'Honoraires', hours: 'Temps commercial' };
const ADS_EN = { adSpend: 'Ad spend', fees: 'Fees', hours: 'Sales time' };
const CHANNEL_COPY: Record<CalcLang, Record<CalcChannel, ChannelCopy>> = {
  fr: {
    'google-ads': { name: 'Google Ads', labels: ADS_FR },
    'meta-ads': { name: 'Meta Ads (Facebook, Instagram)', labels: ADS_FR },
    agency: {
      name: 'une agence marketing',
      labels: { adSpend: 'Budget publicitaire', fees: 'Honoraires de l’agence', hours: 'Temps commercial' },
      hints: {
        adSpend: 'Ce qui est payé aux plateformes. Laissez à 0 si ce budget est déjà compris dans la facture de l’agence.',
        fees: 'Mensualités et frais de démarrage, sans le budget publicitaire inscrit à côté.',
        hours: 'Appels, visites, soumissions, rencontres avec l’agence.',
      },
    },
    'lead-buying': {
      name: 'l’achat de leads',
      labels: { adSpend: 'Achat de leads', fees: 'Abonnements et frais d’adhésion', hours: 'Temps commercial' },
      hints: {
        adSpend: 'Le total payé pour les contacts, une fois les crédits déduits.',
        fees: 'Forfait de la plateforme. N’inscrivez pas les leads déjà comptés à côté.',
        hours: 'Rappels, essais sans réponse, déplacements, soumissions.',
      },
    },
    'sales-rep': {
      name: 'un représentant commercial',
      labels: { adSpend: 'Salaire et commissions', fees: 'Charges, véhicule et outils', hours: 'Vos heures à vous' },
      hints: {
        adSpend: 'Ce qui est versé au représentant pour la période.',
        fees: 'Charges d’employeur, véhicule, cellulaire. Rien de déjà compté dans le salaire.',
        hours: 'Encadrement, formation, visites que vous faites vous-même. Pas les heures du représentant.',
      },
    },
  },
  en: {
    'google-ads': { name: 'Google Ads', labels: ADS_EN },
    'meta-ads': { name: 'Meta Ads (Facebook, Instagram)', labels: ADS_EN },
    agency: {
      name: 'a marketing agency',
      labels: { adSpend: 'Ad budget', fees: 'Agency fees', hours: 'Sales time' },
      hints: {
        adSpend: 'What is paid to the platforms. Leave at 0 if that budget is already on the agency invoice.',
        fees: 'Retainer and setup fees, without the ad budget entered beside it.',
        hours: 'Calls, visits, quotes, meetings with the agency.',
      },
    },
    'lead-buying': {
      name: 'bought leads',
      labels: { adSpend: 'Leads purchased', fees: 'Subscriptions and membership fees', hours: 'Sales time' },
      hints: {
        adSpend: 'The total paid for contacts, after credits.',
        fees: 'The platform plan. Leave out leads already counted beside it.',
        hours: 'Callbacks, unanswered attempts, driving, quotes.',
      },
    },
    'sales-rep': {
      name: 'a sales rep',
      labels: { adSpend: 'Salary and commission', fees: 'Payroll costs, vehicle and tools', hours: 'Your own hours' },
      hints: {
        adSpend: 'What the rep is paid for the period.',
        fees: 'Employer contributions, vehicle, phone. Nothing already in the salary.',
        hours: 'Coaching, training, visits you do yourself. Not the rep’s hours.',
      },
    },
  },
};
export const channelCopy = (channel: CalcChannel, lang: CalcLang): ChannelCopy => CHANNEL_COPY[lang][channel];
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
  const { name, labels } = channelCopy(channel, lang);
  if (lang === 'fr') return [
    `Je suis entrepreneur. Voici mon calcul de coût d’acquisition avec ${name} sur ${periodLabel(period, lang)} (chiffres que j’ai saisis moi-même) :`,
    `- ${labels.adSpend} : ${m(i.adSpend)}`,
    `- ${labels.fees} : ${m(i.fees)}`,
    `- ${labels.hours} : ${n(i.hours)} h × ${m(i.hourlyRate)} = ${m(r.salesTime)}`,
    `- Autres frais : ${m(i.other)}`,
    `- Total : ${m(r.total)}`,
    `- Rendez-vous tenus : ${n(i.appointments)}${r.costPerAppointment === null ? '' : ` → ${m(r.costPerAppointment)} par rendez-vous`}`,
    `- Nouveaux clients : ${n(i.clients)}${r.costPerClient === null ? '' : ` → ${m(r.costPerClient)} par client`}`,
    'J’aimerais voir comment UNPRO pourrait s’ajouter à mes sources de clients.',
  ].join('\n');
  return [
    `I’m a contractor. Here is my acquisition cost with ${name} over ${periodLabel(period, lang)} (figures I entered myself):`,
    `- ${labels.adSpend}: ${m(i.adSpend)}`,
    `- ${labels.fees}: ${m(i.fees)}`,
    `- ${labels.hours}: ${n(i.hours)} h × ${m(i.hourlyRate)} = ${m(r.salesTime)}`,
    `- Other costs: ${m(i.other)}`,
    `- Total: ${m(r.total)}`,
    `- Appointments held: ${n(i.appointments)}${r.costPerAppointment === null ? '' : ` → ${m(r.costPerAppointment)} per appointment`}`,
    `- New clients: ${n(i.clients)}${r.costPerClient === null ? '' : ` → ${m(r.costPerClient)} per client`}`,
    'I’d like to see how UNPRO could add to my sources of clients.',
  ].join('\n');
}
