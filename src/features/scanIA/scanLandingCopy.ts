/** UNPRO — Textes FR/EN de l'analyse gratuite /scan-ia (page, FAQ visible, données structurées, instantané SEO). */
import { ACTIVATION_DAILY_COPY } from "@/lib/copy/activationDaily";
import { COMPLETENESS_CRITERIA } from "./companyPreview";

const pts = COMPLETENESS_CRITERIA.map((c) => c.points);

export const SCAN_URL = "https://unpro.ca/scan-ia";

export const SCAN_COPY = {
  fr: {
    title: "Analyse gratuite : comment Clara présenterait votre entreprise | UNPRO",
    description: "Entrez le nom de votre entreprise ou votre licence RBQ. Aperçu personnalisé gratuit et sans compte : spécialités, territoire, renseignements à compléter et score de complétude.",
    eyebrow: "Analyse gratuite · sans compte",
    h1: "Comment Clara présenterait-elle votre entreprise ?",
    sub: "Entrez le nom de votre entreprise ou votre numéro de licence RBQ. Votre aperçu s'affiche aussitôt : ce que Clara sait déjà, ce qu'il vous reste à préciser.",
    label: "Nom de l'entreprise ou licence RBQ",
    placeholder: "Ex. Toitures Tremblay ou 5834-9101-01",
    submit: "Voir mon aperçu",
    hint: "Licence RBQ : 10 chiffres, avec ou sans tirets.",
    numericHint: "Une licence RBQ compte 10 chiffres. Recherche par nom en attendant.",
    tooShort: "Entrez au moins 3 caractères.",
    searching: "Recherche en cours…",
    resultsTitle: "Choisissez votre entreprise",
    resultsCount: (n: number) => (n === 1 ? "1 entreprise correspond à votre recherche." : `${n} entreprises correspondent à votre recherche.`),
    none: "Aucune entreprise trouvée dans nos sources publiques pour cette recherche.",
    unavailable: "La recherche est momentanément indisponible. Vous pouvez saisir vos renseignements.",
    manual: "Saisir mes renseignements moi-même",
    manualNote: "Les renseignements saisis seront identifiés « Déclaré par vous ».",
    sources: { unpro_profile: "Fiche publique UNPRO", rbq_registry: "Liste publique des licences RBQ", novoclimat_registry: "Liste publique Novoclimat", manual: "Saisie manuelle" },
    sourceDate: (d: string) => `relevé du ${d}`,
    previewTitle: "Votre aperçu",
    confirmationNotice: { unconfirmed: "L’entreprise n’a pas encore confirmé ces renseignements.", unknown: "Aperçu à valider" },
    previewLead: "Complétez ce qui manque : le score et l'exemple se mettent à jour à chaque modification.",
    sourceNote: {
      unpro_profile: "Renseignements repris de la fiche publique UNPRO de cette entreprise.",
      rbq_registry: "Nom, ville et numéro repris de la liste publique des licences de la Régie du bâtiment du Québec, à la date du relevé. UNPRO n'a pas revérifié l'état actuel de la licence.",
      novoclimat_registry: "Nom et région repris de la liste publique des entrepreneurs Novoclimat, à la date du relevé.",
      manual: "Aucune source publique utilisée : tout ce qui suit est déclaré par vous.",
    },
    viewProfile: "Voir la fiche publique",
    change: "Chercher une autre entreprise",
    fields: {
      name: "Nom de l'entreprise", city: "Ville de l'entreprise", rbq: "Licence RBQ (si votre métier l'exige)",
      specialties: "Spécialités", territory: "Territoire desservi", projects: "Projets que vous recherchez",
    },
    help: {
      specialties: "Séparez par des virgules. Ex. toiture, réfection de bardeaux",
      territory: "Séparez par des virgules. Ex. Laval, Rive-Nord",
      projects: "Ex. réfections complètes plutôt que réparations",
    },
    tags: { public: "Source publique", declared: "Déclaré par vous", missing: "À compléter" },
    scoreTitle: "Score de complétude de l'aperçu",
    scoreNote: "Barème : six éléments, 100 points. Ce score mesure seulement si l'aperçu est complet. Il n'évalue ni la qualité ni la réputation de l'entreprise.",
    points: (n: number) => `${n} points`,
    simTitle: "Exemple de présentation",
    simBadge: "Simulation",
    simNote: "Exemple illustratif bâti avec les renseignements ci-dessus. Ce n'est pas une recommandation réelle : Clara recommande seulement des profils activés, selon la compatibilité avec chaque projet et les licences requises vérifiées.",
    simOwner: "Un propriétaire",
    simMissing: "Clara ne peut pas encore préciser :",
    next: {
      title: "Votre prochaine étape",
      listed: { title: "Cette entreprise est déjà répertoriée sur UNPRO.", text: "Réclamez sa fiche. La propriété de l'entreprise est vérifiée avant tout changement.", cta: "Réclamer ma fiche" },
      absent: { title: "Aucune fiche UNPRO publiée ne correspond à cette entreprise.", text: "Créez votre profil : le nom de votre entreprise vous suit à l'étape suivante.", cta: "Créer mon profil" },
      member: "Déjà membre ? Accéder à mon espace entrepreneur",
    },
    offerTitle: "Faites travailler ce profil pour vous",
    offerLines: [
      "350 $ CA + taxes, paiement unique",
      "Votre profil entrepreneur + 12 mois de Présence IA sur UNPRO",
      "Aucun rendez-vous inclus (0). Les rendez-vous sont une option distincte, avec prix et volume affichés avant tout paiement.",
      "Sans abonnement ni renouvellement automatique",
    ],
    offerResume: "Le nom de votre entreprise vous suit à l'étape suivante. Le total exact, taxes comprises, est affiché avant le paiement.",
    cta: "Activer mon profil — 350 $ + taxes",
    wizard: "Analyser plutôt mon site Web",
    faqTitle: "Questions fréquentes",
    other: "English",
  },
  en: {
    title: "Free analysis: how Clara would present your business | UNPRO",
    description: "Enter your business name or RBQ licence number. Free personalized preview, no account: specialties, service area, details to complete and a completeness score.",
    eyebrow: "Free analysis · no account",
    h1: "How would Clara present your business?",
    sub: "Enter your business name or your RBQ licence number. Your preview appears right away: what Clara already knows and what is left for you to add.",
    label: "Business name or RBQ licence",
    placeholder: "E.g. Tremblay Roofing or 5834-9101-01",
    submit: "See my preview",
    hint: "RBQ licence: 10 digits, with or without dashes.",
    numericHint: "An RBQ licence has 10 digits. Searching by name in the meantime.",
    tooShort: "Enter at least 3 characters.",
    searching: "Searching…",
    resultsTitle: "Choose your business",
    resultsCount: (n: number) => (n === 1 ? "1 business matches your search." : `${n} businesses match your search.`),
    none: "No business found in our public sources for this search.",
    unavailable: "Search is temporarily unavailable. You can enter your details yourself.",
    manual: "Enter my details myself",
    manualNote: "Details you enter will be labelled “Declared by you”.",
    sources: { unpro_profile: "UNPRO public profile", rbq_registry: "Public RBQ licence list", novoclimat_registry: "Public Novoclimat list", manual: "Manual entry" },
    sourceDate: (d: string) => `retrieved ${d}`,
    previewTitle: "Your preview",
    confirmationNotice: { unconfirmed: "This business has not yet confirmed these details.", unknown: "Preview to validate" },
    previewLead: "Fill in what is missing: the score and the example update with every change.",
    sourceNote: {
      unpro_profile: "Details taken from this business's public UNPRO profile.",
      rbq_registry: "Name, city and number taken from the public licence list of the Régie du bâtiment du Québec, as of the retrieval date. UNPRO has not rechecked the current state of the licence.",
      novoclimat_registry: "Name and region taken from the public list of Novoclimat contractors, as of the retrieval date.",
      manual: "No public source used: everything below is declared by you.",
    },
    viewProfile: "View the public profile",
    change: "Search for another business",
    fields: {
      name: "Business name", city: "Business city", rbq: "RBQ licence (if your trade requires one)",
      specialties: "Specialties", territory: "Service area", projects: "Projects you want",
    },
    help: {
      specialties: "Separate with commas. E.g. roofing, shingle replacement",
      territory: "Separate with commas. E.g. Laval, North Shore",
      projects: "E.g. full replacements rather than repairs",
    },
    tags: { public: "Public source", declared: "Declared by you", missing: "To complete" },
    scoreTitle: "Preview completeness score",
    scoreNote: "Scale: six items, 100 points. This score only measures whether the preview is complete. It does not rate the quality or reputation of the business.",
    points: (n: number) => `${n} points`,
    simTitle: "Sample presentation",
    simBadge: "Simulation",
    simNote: "Illustrative example built from the details above. It is not a real recommendation: Clara only recommends activated profiles, based on compatibility with each project and verified required licences.",
    simOwner: "A homeowner",
    simMissing: "Clara cannot yet specify:",
    next: {
      title: "Your next step",
      listed: { title: "This business is already listed on UNPRO.", text: "Claim its profile. Ownership of the business is verified before any change.", cta: "Claim my profile" },
      absent: { title: "No published UNPRO profile matches this business.", text: "Create your profile: your business name follows you to the next step.", cta: "Create my profile" },
      member: "Already a member? Go to my contractor space",
    },
    offerTitle: "Put this profile to work for you",
    offerLines: [
      "CA$350 plus tax, one-time payment",
      "Your contractor profile + 12 months of AI Presence on UNPRO",
      "No appointments included (0). Appointments are a separate option, with price and volume shown before any payment.",
      "No subscription and no automatic renewal",
    ],
    offerResume: "Your business name follows you to the next step. The exact total, tax included, is shown before payment.",
    cta: "Activate my profile — $350 plus tax",
    wizard: "Analyze my website instead",
    faqTitle: "Frequently asked questions",
    other: "Français",
  },
} as const;

export type ScanLang = keyof typeof SCAN_COPY;

export const SCAN_FAQ: Record<ScanLang, { question: string; answer: string }[]> = {
  fr: [
    { question: "L'analyse est-elle vraiment gratuite ?", answer: "Oui. L'aperçu est gratuit, sans compte et sans carte de crédit. Vous pouvez le refaire autant de fois que vous le souhaitez." },
    { question: "Puis-je chercher avec mon numéro de licence RBQ ?", answer: "Oui. Entrez les 10 chiffres de votre licence, avec ou sans tirets. La recherche par nom d'entreprise fonctionne aussi." },
    { question: "D'où viennent les renseignements affichés ?", answer: "Des fiches publiques UNPRO et de listes publiques officielles déjà consultées par UNPRO, comme la liste des licences de la Régie du bâtiment du Québec. La source et la date du relevé sont indiquées. Tout ce que vous ajoutez est identifié « Déclaré par vous »." },
    { question: "Mon entreprise n'apparaît pas. Que faire ?", answer: "Choisissez « Saisir mes renseignements moi-même ». Vous obtenez le même aperçu, et chaque renseignement est identifié comme déclaré par vous." },
    { question: "Comment le score de complétude est-il calculé ?", answer: `Sur 100 points : nom (${pts[0]}), ville (${pts[1]}), spécialités (${pts[2]}), territoire desservi (${pts[3]}), projets recherchés (${pts[4]}) et licence RBQ si votre métier l'exige (${pts[5]}). Il mesure seulement si l'aperçu est complet, pas la qualité de l'entreprise.` },
    { question: "L'exemple affiché est-il une recommandation de Clara ?", answer: "Non. C'est une simulation bâtie avec les renseignements de l'aperçu. Clara recommande seulement des profils activés, selon la compatibilité avec chaque projet et les licences requises vérifiées." },
    { question: "Mes renseignements sont-ils enregistrés ?", answer: "Non. L'aperçu reste dans votre navigateur. Seul le texte de votre recherche est envoyé pour trouver l'entreprise, sans création de dossier ni prise de contact." },
    { question: "Combien coûte l'activation du profil ?", answer: `${ACTIVATION_DAILY_COPY.fr.faqAnswer} L'activation comprend votre profil et 12 mois de Présence IA sur UNPRO. Aucun rendez-vous n'est inclus.` },
    { question: "UNPRO garantit-il ma présence dans ChatGPT ou Google ?", answer: "Non. La Présence IA porte sur UNPRO et sur Clara. Les autres assistants sont des outils indépendants." },
  ],
  en: [
    { question: "Is the analysis really free?", answer: "Yes. The preview is free, with no account and no credit card. You can run it as often as you like." },
    { question: "Can I search with my RBQ licence number?", answer: "Yes. Enter the 10 digits of your licence, with or without dashes. Searching by business name works too." },
    { question: "Where do the displayed details come from?", answer: "From UNPRO public profiles and official public lists already consulted by UNPRO, such as the licence list of the Régie du bâtiment du Québec. The source and retrieval date are shown. Everything you add is labelled “Declared by you”." },
    { question: "My business does not appear. What should I do?", answer: "Choose “Enter my details myself”. You get the same preview, and every detail is labelled as declared by you." },
    { question: "How is the completeness score calculated?", answer: `Out of 100 points: name (${pts[0]}), city (${pts[1]}), specialties (${pts[2]}), service area (${pts[3]}), preferred projects (${pts[4]}) and RBQ licence if your trade requires one (${pts[5]}). It only measures whether the preview is complete, not the quality of the business.` },
    { question: "Is the example shown a recommendation from Clara?", answer: "No. It is a simulation built from the preview details. Clara only recommends activated profiles, based on compatibility with each project and verified required licences." },
    { question: "Are my details saved?", answer: "No. The preview stays in your browser. Only your search text is sent to find the business, with no record created and no contact made." },
    { question: "How much does activating the profile cost?", answer: `${ACTIVATION_DAILY_COPY.en.faqAnswer} Activation includes your profile and 12 months of AI Presence on UNPRO. No appointments are included.` },
    { question: "Does UNPRO guarantee my presence in ChatGPT or Google?", answer: "No. AI Presence applies to UNPRO and Clara. Other assistants are independent tools." },
  ],
};

export function scanJsonLd(lang: ScanLang) {
  const c = SCAN_COPY[lang];
  return [
    {
      "@context": "https://schema.org", "@type": "WebApplication", name: c.h1, url: SCAN_URL, description: c.description,
      applicationCategory: "BusinessApplication", operatingSystem: "Web", inLanguage: ["fr-CA", "en-CA"], isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "CAD" },
      provider: { "@type": "Organization", name: "UNPRO", url: "https://unpro.ca/" },
    },
    {
      "@context": "https://schema.org", "@type": "FAQPage",
      mainEntity: SCAN_FAQ[lang].map((q) => ({ "@type": "Question", name: q.question, acceptedAnswer: { "@type": "Answer", text: q.answer } })),
    },
  ];
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Instantané lisible avant JavaScript : contenu générique seulement, jamais un résultat d'entreprise. */
export function scanSeoSnapshot(index: string): string {
  const c = SCAN_COPY.fr;
  let html = index.replace(/<title>[^<]*<\/title>/, `<title>${esc(c.title)}</title>`);
  for (const [attribute, name, value] of [["name", "description", c.description], ["property", "og:title", c.title], ["property", "og:description", c.description], ["property", "og:url", SCAN_URL]] as const) {
    html = html.replace(new RegExp(`<meta[^>]*${attribute}="${name}"[^>]*>`, "g"), "").replace("</head>", `<meta ${attribute}="${name}" content="${esc(value)}" /></head>`);
  }
  const ld = scanJsonLd("fr").map((s) => `<script type="application/ld+json">${JSON.stringify(s).replace(/</g, "\\u003c")}</script>`).join("");
  html = html.replace(/<link[^>]*rel="canonical"[^>]*>/g, "").replace("</head>", `<link rel="canonical" href="${SCAN_URL}" />${ld}</head>`);
  const faq = SCAN_FAQ.fr.map((f) => `<section><h3>${esc(f.question)}</h3><p>${esc(f.answer)}</p></section>`).join("");
  return html.replace('<div id="root"></div>', `<div id="root"><main><header><p>${esc(c.eyebrow)}</p><h1>${esc(c.h1)}</h1><p>${esc(c.sub)}</p></header><section><h2>${esc(c.offerTitle)}</h2><ul>${c.offerLines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><a href="/entrepreneurs/activation-350">${esc(c.cta)}</a></section><section><h2>${esc(c.faqTitle)}</h2>${faq}</section></main></div>`);
}
