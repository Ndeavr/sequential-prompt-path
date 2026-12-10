/**
 * UNPRO — Présence IA UNPRO — Lancement 350 $ + taxes, paiement unique (profil + 12 mois).
 *
 * SOURCE UNIQUE de la formulation publique : profil + 12 mois de Présence IA
 * sur UNPRO, 0 rendez-vous inclus par défaut, aucune visibilité IA externe promise.
 */

export const OFFER_350 = {
  price_cents: 35000,
  price_label: "350 $",
  /** Aucun rendez-vous inclus par défaut; seul un devis serveur peut en garantir. */
  max_appointments: 0,
  duration_months: 12,
  duration_label: "12 mois",

  title: "Activer mon profil UNPRO — 350 $ + taxes",
  subtitle:
    "350 $ + taxes, paiement unique : votre profil entrepreneur et 12 mois de Présence IA sur UNPRO. Aucun rendez-vous inclus par défaut.",
  ctaPrimary: "Activer mon profil — 350 $ + taxes",
  ctaCalculate: "Voir mon activation",
  ctaActivate: "Activer mon profil — 350 $ + taxes",
  disclaimer:
    "Aucun rendez-vous ni résultat n'est promis. Des rendez-vous ne sont offerts que si un devis les confirme avant le paiement.",
  paymentNote: "350 $ CA avant taxes, paiement unique. Si les taxes du Québec s'appliquent : TPS 17,50 $ + TVQ 34,91 $ = 402,41 $ CA. Couvre 12 mois; aucun abonnement ni renouvellement automatique.",

  card: {
    eyebrow: "Présence IA — Lancement · 350 $",
    title: "Profil + 12 mois de Présence IA sur UNPRO",
    bullets: [
      "Profil entrepreneur UNPRO",
      "12 mois de Présence IA sur UNPRO",
      "Aucun rendez-vous inclus par défaut",
      "Publication après vérification (RBQ si requise)",
      "350 $ + taxes, paiement unique, sans abonnement automatique",
    ],
  },

  resultTitle: "Votre offre UNPRO",
  resultMaxLabel: "Rendez-vous inclus",
  resultMaxValue: "aucun par défaut",
  resultGuaranteeLabel: "Rendez-vous confirmés par votre devis",
  analysisRequired: "Aucun rendez-vous inclus",
  analysisRequiredHelp:
    "L'activation 350 $ n'inclut aucun rendez-vous. Si vous en voulez, UNPRO calcule un devis séparé, avec prix et volume explicites avant tout paiement.",

  alexBeforeCalculation:
    "La Présence IA — Lancement coûte 350 $ plus taxes, en paiement unique : votre profil et 12 mois de Présence IA sur UNPRO. Aucun rendez-vous n'est inclus par défaut.",
  alexAfterCalculation: (appts: number, priceLabel: string, duration: string) =>
    `Votre devis confirme ${appts} rendez-vous exclusifs pour ${priceLabel}, sur ${duration}. Ce volume est distinct de l'activation 350 $.`,
} as const;

export function guaranteeSentence(appointments: number): string {
  if (appointments <= 0) return OFFER_350.analysisRequired;
  return `${appointments} rendez-vous exclusif${appointments > 1 ? "s" : ""} garanti${appointments > 1 ? "s" : ""}`;
}

/**
 * Présence IA 350 $ + taxes, paiement unique (profil + 12 mois) pour un nouvel entrepreneur.
 * Le nombre de rendez-vous n'est affiché que s'il est confirmé par le devis
 * contractuel serveur avant le paiement; les droits historiques sont conservés.
 */
export const ENTRY_350 = {
  eyebrow: "Présence IA — Lancement · 350 $",
  title: "Activer mon profil — 350 $ + taxes",
  cta: "Activer mon profil — 350 $ + taxes",
  ctaMore: "J'aimerais plus de rendez-vous dès maintenant",
  profile: "Votre profil entrepreneur UNPRO",
  presence: "12 mois de Présence IA sur UNPRO",
  appointments: (n: number) =>
    `${n} rendez-vous qualifié${n > 1 ? "s" : ""} exclusif${n > 1 ? "s" : ""}, jamais partagé${n > 1 ? "s" : ""}`,
  appointmentsPending:
    "Aucun rendez-vous inclus, sauf droit contractuel calculé et confirmé avant le paiement.",
  paymentNote: "350 $ CA avant taxes, paiement unique. Si les taxes du Québec s'appliquent : TPS 17,50 $ + TVQ 34,91 $ = 402,41 $ CA. Couvre 12 mois; aucun abonnement ni renouvellement automatique.",
  errorRetry: "Le paiement n'a pas pu démarrer. Rien n'a été facturé. Vous pouvez réessayer.",
  /** Récapitulatif court avant paiement : bénéfices d'abord, prix et RDV ensuite, sans avalanche de réserves. */
  checkout: {
    eyebrow: "Votre activation UNPRO",
    title: "Votre profil entreprise + 12 mois de Présence IA UNPRO",
    benefits: [
      "Un profil entreprise UNPRO complet, tenu à jour",
      "Vos services, spécialités et territoire présentés aux propriétaires dont le projet correspond (licence vérifiée lorsque requise)",
      "12 mois de Présence IA sur UNPRO",
    ],
    price: "350 $ + taxes · 12 mois",
    appointments: "Rendez-vous : offerts selon un devis distinct, avec prix et volume affichés avant paiement. Aucun n'est inclus dans l'activation.",
    promoToggle: "J'ai un code promo",
    returnPending: "Confirmation de votre activation en cours",
    returnPendingHelp: "Votre profil s'active dès que le paiement nous est confirmé. Inutile de payer à nouveau.",
    returnLink: "Voir mon espace entrepreneur",
  },
  /** Libellé exact approuvé (2026-11-18) pour les deux offres de Présence IA. */
  paymentLabel: "Paiement unique · sans abonnement automatique · taxes en sus",
  fallback: {
    title: "Commencez par votre présence IA — 350 $ + taxes",
    headline: "Votre expertise mérite d’être trouvée.",
    body: "Vos clients doivent pouvoir comprendre ce que vous faites, où vous travaillez et pourquoi vous choisir. Donnez à votre entreprise une présence UNPRO claire, structurée et prête à s’enrichir avec vous.",
    price: "350 $ + taxes",
    scope: "Votre profil + 12 mois de présence IA sur UNPRO",
    payment: "Paiement unique · sans abonnement ni renouvellement automatique",
    cta: "Bâtir ma présence — 350 $ + taxes",
    benefits: [
      {
        title: "Votre savoir-faire, au même endroit",
        body: "Services, spécialités, territoires et réalisations : un profil professionnel public pour présenter votre entreprise, publié après vérification.",
      },
      {
        title: "Des informations structurées pour l’IA",
        body: "Clara s’appuie sur vos renseignements et vos préférences pour comprendre votre entreprise et évaluer les projets qui lui correspondent.",
      },
      {
        title: "Une inscription datée, une présence qui évolue",
        body: "Votre date d’inscription UNPRO est conservée. Vos renseignements et vos réalisations enrichissent ensuite votre profil au fil de votre activité.",
      },
    ],
    whyNowTitle: "Pourquoi commencer aujourd’hui plutôt que demain ?",
    whyNow: "Un profil solide se bâtit avec le temps. En commençant aujourd’hui, vous pouvez déjà compléter votre dossier, faire vérifier vos renseignements et documenter votre savoir-faire. Demain, vous poursuivez ce travail au lieu de le commencer.",
    whyNowHighlight: "L’avance se construit avec ce que vous ajoutez à votre présence.",
    aiTitle: "Et ChatGPT, Gemini et les autres IA ?",
    aiBody: "Un profil public clair et cohérent fournit des informations utiles aux moteurs de recherche et aux assistants IA lorsqu’ils consultent le Web. Vos services, votre territoire et vos réalisations donnent du contexte pour comprendre votre entreprise.",
    aiLimit: "Chaque plateforme choisit ses sources : la présence sur UNPRO ne garantit pas un classement ni une recommandation externe.",
    appointments: "Les rendez-vous ne sont pas inclus.",
    appointmentsHelp: "Ajoutez un forfait de rendez-vous séparément, selon vos objectifs. Son prix et son volume sont précisés avant le paiement.",
    nextStep: "Prochaine étape : confirmer votre profil avant le paiement.",
  },
} as const;

/**
 * Option secondaire « Présence IA — Fondateur » (décision 2026-11-18) : 1 995 $ + taxes,
 * paiement unique, 120 mois. Mêmes prestations de Présence IA que l'offre Lancement;
 * aucun rendez-vous, priorité, exclusivité territoriale ni volume. Distincte de
 * l'offre Fondateur gratuite /fondateurs et des anciens produits Fondateur Stripe.
 */
export const PRESENCE_FOUNDER = {
  toggle: "Voir l'option Fondateur — 10 ans",
  name: "Présence IA — Fondateur",
  title: "Votre profil entreprise + 120 mois de Présence IA UNPRO",
  price: "1 995 $ + taxes · 120 mois (10 ans)",
  taxes: "Si les taxes du Québec s'appliquent : 1 995,00 $ + TPS 99,75 $ + TVQ 199,00 $ = 2 293,75 $ CA, payés une fois.",
  scope: [
    "Les mêmes prestations que l'offre Lancement : profil entrepreneur UNPRO et Présence IA sur UNPRO",
    "Durée : 120 mois à compter de la confirmation du paiement par UNPRO",
    "Aucun rendez-vous, aucune priorité, aucune exclusivité territoriale et aucun volume inclus",
  ],
  availability:
    "UNPRO met votre profil et votre Présence IA à disposition sur UNPRO pendant la durée, tant que votre entreprise respecte les conditions d'admissibilité (licence RBQ active lorsque requise). La publication suit la vérification. Les recommandations faites par des IA externes (ChatGPT ou autres) ne sont jamais garanties.",
  illustration:
    "Exemple indicatif : à 50 $ par mois, 12 mois = 600 $ et 120 mois = 6 000 $. Illustration arithmétique, pas un ancien prix UNPRO.",
  consent:
    "J'ai lu ces modalités : paiement unique de 1 995 $ + taxes pour 120 mois de Présence IA sur UNPRO, sans rendez-vous inclus ni abonnement automatique.",
  backToLaunch: "Revenir à l'offre Lancement — 350 $",
} as const;
