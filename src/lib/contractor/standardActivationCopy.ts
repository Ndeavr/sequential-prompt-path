/**
 * Texte de l'activation entrepreneur standard (FR/EN).
 * Montants affichés depuis la source serveur PRESENCE_OFFERS, jamais saisis ici.
 */
import { PRESENCE_OFFERS } from "../../../supabase/functions/_shared/presenceOffers";

const o = PRESENCE_OFFERS.launch_12m;
const fr = (cents: number) => (cents / 100).toLocaleString("fr-CA", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, " ");
const en = (cents: number) => (cents / 100).toLocaleString("en-CA", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

export const STANDARD_ACTIVATION_COPY = {
  fr: {
    eyebrow: "Activation standard",
    title: "Profil + 12 mois de Présence IA UNPRO",
    price: `${fr(o.subtotal)} $ + taxes`,
    priceNote: "Paiement unique · 12 mois · aucun abonnement",
    total: `Au Québec : ${fr(o.total)} $ taxes incluses (TPS ${fr(o.gst)} $, TVQ ${fr(o.qst)} $).`,
    appointments: "Aucun rendez-vous inclus par défaut. Les rendez-vous sont une option distincte : prix, volume et conditions vous sont présentés avant tout paiement.",
    cta: `Activer mon profil — ${fr(o.subtotal)} $ + taxes`,
    more: "Je veux plus de rendez-vous",
    recap: "Le récapitulatif complet s'affiche avant le paiement sécurisé par Stripe.",
    notFound: "Profil entrepreneur introuvable.",
  },
  en: {
    eyebrow: "Standard activation",
    title: "Profile + 12 months of UNPRO AI Presence",
    price: `$${en(o.subtotal)} + taxes`,
    priceNote: "One-time payment · 12 months · no subscription",
    total: `In Quebec: $${en(o.total)} taxes included (GST $${en(o.gst)}, QST $${en(o.qst)}).`,
    appointments: "No appointments included by default. Appointments are a separate option: price, volume and terms are shown to you before any payment.",
    cta: `Activate my profile — $${en(o.subtotal)} + taxes`,
    more: "I want more appointments",
    recap: "The full summary is shown before secure payment by Stripe.",
    notFound: "Contractor profile not found.",
  },
} as const;

export type StandardActivationLang = keyof typeof STANDARD_ACTIVATION_COPY;
