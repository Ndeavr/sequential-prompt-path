import { PUBLIC_PHONE } from "@/config/publicContact";

/**
 * Verrou de campagne texto. Reste `false` tant qu'un essai réel consigné (texto entrant → réponse
 * envoyée FR/EN, photo reçue, STOP, aucun doublon) n'existe pas et que la simulation serveur
 * (`CLARA_SMS_DRY_RUN`) est active. À `false`, la page n'affiche ni numéro ni lien texto.
 */
export const CLARA_SMS_PUBLIC_CTA: boolean = false;

export type SmsQuoteLang = "fr" | "en";
export const SMS_QUOTE_PATHS = { fr: "/soumissionxsms", en: "/en/text-a-project" } as const;
export const SMS_QUOTE_ALIAS = "/textez";

/** Lien texto valide sur iOS et Android : numéro E.164 et mot-clé prérempli. */
export const smsHref = (keyword: string) => `sms:${PUBLIC_PHONE.e164}?&body=${encodeURIComponent(keyword)}`;
/** Parcours Clara en ligne existant, avec le projet comme contexte. */
export const claraWebHref = (project: string, lang: SmsQuoteLang) => `/conversation?q=${encodeURIComponent(project)}&lang=${lang}`;

export const SMS_QUOTE_CARDS: { keyword: string; fr: string; en: string }[] = [
  { keyword: "ISO", fr: "Isolation d’entretoit", en: "Attic insulation" },
  { keyword: "PEINTURE", fr: "Peinture", en: "Painting" },
  { keyword: "PLOMBERIE", fr: "Plomberie", en: "Plumbing" },
  { keyword: "ÉLECTRICITÉ", fr: "Électricité", en: "Electrical" },
  { keyword: "TOITURE", fr: "Toiture", en: "Roofing" },
  { keyword: "GOUTTIÈRES", fr: "Gouttières", en: "Gutters" },
  { keyword: "FENÊTRES", fr: "Portes et fenêtres", en: "Doors and windows" },
  { keyword: "THERMOPOMPE", fr: "Thermopompe", en: "Heat pump" },
  { keyword: "SALLE DE BAIN", fr: "Salle de bain", en: "Bathroom" },
  { keyword: "CUISINE", fr: "Cuisine", en: "Kitchen" },
  { keyword: "PAYSAGEMENT", fr: "Paysagement", en: "Landscaping" },
  { keyword: "FONDATION", fr: "Fondation", en: "Foundation" },
];

/** Mots-clés animés en texte HTML sur la carte (ordre éditorial : peinture, isolation, plomberie, puis le reste). */
export const SMS_CARD_KEYWORDS: Record<SmsQuoteLang, readonly string[]> = {
  fr: ["PEINTURE", "ISOLATION", "PLOMBERIE", "ÉLECTRICITÉ", "TOITURE", "GOUTTIÈRES", "FENÊTRES", "THERMOPOMPE", "SALLE DE BAIN", "CUISINE", "PAYSAGEMENT", "FONDATION"],
  en: ["PAINTING", "INSULATION", "PLUMBING", "ELECTRICAL", "ROOFING", "GUTTERS", "WINDOWS", "HEAT PUMP", "BATHROOM", "KITCHEN", "LANDSCAPING", "FOUNDATION"],
};

export const SMS_QUOTE_COPY = {
  fr: {
    title: "Vos rénovations, à un texto près. | UNPRO",
    description: "Clara clarifie vos besoins. UNPRO trouve le bon pro. Décrivez votre projet en quelques mots pour vérifier les disponibilités d’un professionnel compatible.",
    eyebrow: "Soumission X SMS", h1: "Vos rénovations, à un texto près.", alternate: "English",
    lead: "Clara clarifie vos besoins. UNPRO trouve le bon pro. Décrivez votre projet dans vos mots : elle précise votre secteur et vos disponibilités, puis propose une rencontre exclusive selon les disponibilités.",
    soon: "SMS bientôt disponible — pour votre projet, discutez avec Clara en ligne.",
    webCta: "Discuter avec Clara en ligne", textCta: "Texter Clara", numberLabel: "Textez Clara au",
    cardPrefix: "Textez",
    cardAltReady: "Carte Soumission X SMS UNPRO avec numéro 450 328 6776 et code QR",
    cardAltLocked: "Aperçu de la carte Soumission X SMS UNPRO",
    cardClickLabel: (word: string) => `Ouvrir votre messagerie SMS avec le mot-clé ${word}`,
    cardsTitle: "Choisissez votre projet", cardWeb: "Discuter en ligne", cardSms: "Textez", keywordSoon: "Mot-clé texto à venir",
    free: "Écrivez librement : les mots-clés ne sont qu’un point de départ. Le mot ISR reste réservé au rendez-vous ISR.",
    stepsTitle: "Comment ça se passe",
    steps: ["Vous décrivez votre projet.", "Clara précise le besoin, le secteur et vos disponibilités, une question à la fois.", "Si un professionnel compatible est disponible, Clara propose une rencontre exclusive."],
  },
  en: {
    title: "Your renovations, one text away. | UNPRO",
    description: "Clara clarifies your needs. UNPRO finds the right pro. Describe your project in a few words to check availability with a compatible professional.",
    eyebrow: "Soumission X SMS", h1: "Your renovations, one text away.", alternate: "Français",
    lead: "Clara clarifies your needs. UNPRO finds the right pro. Describe your project in your own words: she confirms your area and availability, then offers an exclusive meeting, subject to availability.",
    soon: "Texting is coming soon — for your project, chat with Clara online.",
    webCta: "Chat with Clara online", textCta: "Text Clara", numberLabel: "Text Clara at",
    cardPrefix: "Text",
    cardAltReady: "UNPRO Soumission X SMS card with number 450 328 6776 and QR code",
    cardAltLocked: "Preview of the UNPRO Soumission X SMS card",
    cardClickLabel: (word: string) => `Open your SMS composer with keyword ${word}`,
    cardsTitle: "Choose your project", cardWeb: "Chat online", cardSms: "Text", keywordSoon: "Text keyword coming soon",
    free: "Write freely: keywords are only a starting point. The word ISR stays reserved for the ISR appointment.",
    stepsTitle: "How it works",
    steps: ["You describe your project.", "Clara clarifies the need, the area and your availability, one question at a time.", "If a compatible professional is available, Clara offers an exclusive meeting."],
  },
} as const;
