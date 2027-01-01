/**
 * Search-result wording of /entrepreneurs, shared by the page once loaded and by its first HTML response.
 * One URL serves both languages (site language switch), so there is no separate English address or hreflang.
 * The activation includes no appointment: appointment plans stay a separate option.
 */
export const ENTREPRENEURS_SEO = {
  fr: {
    title: "Entrepreneurs en rénovation : rendez-vous exclusifs | UNPRO",
    description: "Vérifiez votre présence sur UNPRO avec Clara. Activation unique de 350 $ + taxes : profil et 12 mois de présence IA UNPRO. Rendez-vous exclusifs en option.",
    cta: "Vérifier ma présence sur UNPRO",
  },
  en: {
    title: "Renovation contractors: exclusive appointments | UNPRO",
    description: "Check your presence on UNPRO with Clara. One-time activation of $350 + tax: profile and 12 months of UNPRO AI presence. Exclusive appointments optional.",
    cta: "Check my presence on UNPRO",
  },
} as const;
