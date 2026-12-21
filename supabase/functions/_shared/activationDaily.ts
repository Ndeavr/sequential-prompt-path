/**
 * UNPRO — Présentation « par jour » de l'activation Présence IA — Lancement (FR/EN).
 * SOURCE UNIQUE (navigateur et serveur) : l'équivalent quotidien est calculé depuis
 * PRESENCE_OFFERS.launch_12m (avant taxes) réparti sur 365 jours, arrondi au cent.
 * C'est un équivalent d'affichage : le paiement reste unique, jamais quotidien.
 * Pur : importable par Deno et Vite. `sms` évite « ¢ » (hors GSM-7).
 */
import { PRESENCE_OFFERS } from "./presenceOffers.ts";

const offer = PRESENCE_OFFERS.launch_12m;
export const ACTIVATION_DAILY_DAYS = 365;
/** Équivalent arrondi, en cents par jour (350 $ ÷ 365 = 95,89 → 96). */
export const ACTIVATION_DAILY_CENTS = Math.round(offer.subtotal / ACTIVATION_DAILY_DAYS);
const dollars = Math.round(offer.subtotal / 100);
const c = ACTIVATION_DAILY_CENTS, d = ACTIVATION_DAILY_DAYS, m = offer.months;

export const ACTIVATION_DAILY_COPY = {
  fr: {
    headline: "Votre profil travaille pour vous",
    daily: `${c} ¢ par jour`,
    payment: `Paiement unique de ${dollars} $ plus taxes pour ${m} mois.`,
    note: `Équivalent arrondi : ${dollars} $ avant taxes répartis sur ${d} jours. Aucune facturation quotidienne.`,
    inline: `${c} ¢ par jour · paiement unique de ${dollars} $ plus taxes pour ${m} mois (équivalent arrondi sur ${d} jours, jamais facturé au jour).`,
    short: `${c} ¢ par jour · paiement unique de ${dollars} $ plus taxes pour ${m} mois`,
    sms: `Équivalent de 0,${c} $ par jour : paiement unique de ${dollars} $ plus taxes pour ${m} mois.`,
    clara: `Votre profil travaille pour vous : l'équivalent de ${c} ¢ par jour, soit un paiement unique de ${dollars} $ plus taxes pour ${m} mois, jamais facturé au jour.`,
    faqQuestion: "Combien coûte l'activation de mon profil?",
    faqAnswer: `Un paiement unique de ${dollars} $ plus taxes pour ${m} mois, soit l'équivalent arrondi de ${c} ¢ par jour sur ${d} jours. Rien n'est facturé au jour : le total exact, taxes comprises, est affiché avant le paiement. Aucun abonnement ni renouvellement automatique.`,
    seo: `Votre profil travaille pour vous : ${c} ¢ par jour, soit un paiement unique de ${dollars} $ plus taxes pour ${m} mois.`,
  },
  en: {
    headline: "Your profile works for you",
    daily: `${c}¢ a day`,
    payment: `One-time payment of $${dollars} plus tax for ${m} months.`,
    note: `Rounded equivalent: $${dollars} before tax spread over ${d} days. Never billed daily.`,
    inline: `${c}¢ a day · one-time payment of $${dollars} plus tax for ${m} months (rounded equivalent over ${d} days, never billed daily).`,
    short: `${c}¢ a day · one-time payment of $${dollars} plus tax for ${m} months`,
    sms: `Equivalent to $0.${c} a day: one-time payment of $${dollars} plus tax for ${m} months.`,
    clara: `Your profile works for you: the equivalent of ${c}¢ a day, as a one-time payment of $${dollars} plus tax for ${m} months, never billed daily.`,
    faqQuestion: "How much does activating my profile cost?",
    faqAnswer: `A one-time payment of $${dollars} plus tax for ${m} months, the rounded equivalent of ${c}¢ a day over ${d} days. Nothing is billed daily: the exact total, tax included, is shown before payment. No subscription and no automatic renewal.`,
    seo: `Your profile works for you: ${c}¢ a day, as a one-time payment of $${dollars} plus tax for ${m} months.`,
  },
} as const;

export type ActivationDailyLang = keyof typeof ACTIVATION_DAILY_COPY;
export const activationDailyCopy = (lang?: string | null) => ACTIVATION_DAILY_COPY[lang === "en" ? "en" : "fr"];
