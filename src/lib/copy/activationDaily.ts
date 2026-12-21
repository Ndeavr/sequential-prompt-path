/**
 * UNPRO — Présentation « par jour » de l'activation Présence IA — Lancement (FR/EN).
 * SOURCE UNIQUE : l'équivalent quotidien est calculé depuis le montant serveur
 * (PRESENCE_OFFERS.launch_12m, avant taxes) réparti sur 365 jours et arrondi au cent.
 * C'est un équivalent d'affichage : le paiement reste unique, jamais quotidien.
 */
import { PRESENCE_OFFERS } from "../../../supabase/functions/_shared/presenceOffers";

const offer = PRESENCE_OFFERS.launch_12m;
export const ACTIVATION_DAILY_DAYS = 365;
/** Équivalent arrondi, en cents par jour (350 $ ÷ 365 = 95,89 → 96). */
export const ACTIVATION_DAILY_CENTS = Math.round(offer.subtotal / ACTIVATION_DAILY_DAYS);
const dollars = Math.round(offer.subtotal / 100);

export const ACTIVATION_DAILY_COPY = {
  fr: {
    headline: "Votre profil travaille pour vous",
    daily: `${ACTIVATION_DAILY_CENTS} ¢ par jour`,
    payment: `Paiement unique de ${dollars} $ plus taxes pour ${offer.months} mois.`,
    note: `Équivalent arrondi : ${dollars} $ avant taxes répartis sur ${ACTIVATION_DAILY_DAYS} jours. Aucune facturation quotidienne.`,
    clara: `Votre profil travaille pour vous : l'équivalent de ${ACTIVATION_DAILY_CENTS} ¢ par jour, soit un paiement unique de ${dollars} $ plus taxes pour ${offer.months} mois, jamais facturé au jour.`,
    faqQuestion: "Combien coûte l'activation de mon profil?",
    faqAnswer: `Un paiement unique de ${dollars} $ plus taxes pour ${offer.months} mois, soit l'équivalent arrondi de ${ACTIVATION_DAILY_CENTS} ¢ par jour sur ${ACTIVATION_DAILY_DAYS} jours. Rien n'est facturé au jour : le total exact, taxes comprises, est affiché avant le paiement. Aucun abonnement ni renouvellement automatique.`,
    seo: `Votre profil travaille pour vous : ${ACTIVATION_DAILY_CENTS} ¢ par jour, soit un paiement unique de ${dollars} $ plus taxes pour ${offer.months} mois.`,
  },
  en: {
    headline: "Your profile works for you",
    daily: `${ACTIVATION_DAILY_CENTS}¢ a day`,
    payment: `One-time payment of $${dollars} plus tax for ${offer.months} months.`,
    note: `Rounded equivalent: $${dollars} before tax spread over ${ACTIVATION_DAILY_DAYS} days. Never billed daily.`,
    clara: `Your profile works for you: the equivalent of ${ACTIVATION_DAILY_CENTS}¢ a day, as a one-time payment of $${dollars} plus tax for ${offer.months} months, never billed daily.`,
    faqQuestion: "How much does activating my profile cost?",
    faqAnswer: `A one-time payment of $${dollars} plus tax for ${offer.months} months, the rounded equivalent of ${ACTIVATION_DAILY_CENTS}¢ a day over ${ACTIVATION_DAILY_DAYS} days. Nothing is billed daily: the exact total, tax included, is shown before payment. No subscription and no automatic renewal.`,
    seo: `Your profile works for you: ${ACTIVATION_DAILY_CENTS}¢ a day, as a one-time payment of $${dollars} plus tax for ${offer.months} months.`,
  },
} as const;

export type ActivationDailyLang = keyof typeof ACTIVATION_DAILY_COPY;
export const activationDailyCopy = (lang?: string | null) => ACTIVATION_DAILY_COPY[lang === "en" ? "en" : "fr"];
