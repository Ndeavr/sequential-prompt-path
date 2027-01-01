/** Bilingual copy for the audience landing pages. One source for React, crawlable snapshots, schema and AI corpus. */
export const AUDIENCE_LANDING_ORDER = ["noLeads", "appointmentModel", "anticipate", "whyProfile", "noSwitch", "recycleLeads"] as const;
export type AudienceLandingId = typeof AUDIENCE_LANDING_ORDER[number];
export type AudienceLang = "fr" | "en";
export const AUDIENCE_LANDING_PATHS: Record<AudienceLandingId, Record<AudienceLang, string>> = {
  noLeads: { fr: "/entrepreneurs/sans-leads", en: "/en/contractors/no-leads" },
  appointmentModel: { fr: "/entrepreneurs/modele-rendez-vous", en: "/en/contractors/appointment-model" },
  anticipate: { fr: "/proprietaires/anticiper-les-besoins", en: "/en/homeowners/anticipate-your-needs" },
  whyProfile: { fr: "/entrepreneurs/pourquoi-un-profil", en: "/en/contractors/why-a-profile" },
  noSwitch: { fr: "/entrepreneurs/sans-changer", en: "/en/contractors/keep-your-tools" },
  recycleLeads: { fr: "/entrepreneurs/recycler-demandes", en: "/en/contractors/redirect-requests" },
};
export const AUDIENCE_LANDING_AUDIENCE: Record<AudienceLandingId, "contractor" | "homeowner"> = { noLeads: "contractor", appointmentModel: "contractor", anticipate: "homeowner", whyProfile: "contractor", noSwitch: "contractor", recycleLeads: "contractor" };
export const AUDIENCE_LANDINGS_PUBLISHED = "2026-12-29";
/** Pages added after the first batch keep their own genuine publication date. */
export const AUDIENCE_LANDING_PUBLISHED: Partial<Record<AudienceLandingId, string>> = { recycleLeads: "2027-01-01" };

export type AudienceCtaTarget = "growth" | "activation" | "clara" | "signup" | "profile" | "scan" | "offer" | "recycle";
type Cta = { label: string; to: AudienceCtaTarget };
type Block = { title: string; paragraphs: string[] };
export type AudienceLandingCopy = {
  title: string; description: string; crumb: string; crumbPath: string; navLabel: string; alternate: string;
  eyebrow: string; h1: string[]; tagline?: string; lead: string; primary: Cta;
  /** Absent when the page has one commercial call to action, repeated at the key places. */
  secondary?: Cta;
  /** What the single call to action costs and commits to; it qualifies that step only, never the paid offer. */
  ctaNote?: string;
  /** Hero illustration labels: a fictitious profile that draws itself. Never a claim of integration or result. */
  showcase?: { label: string; aria: string; profileTag: string; name: string; trade: string; modules: [string, string, string, string]; pending: string; strategies: [string, string, string]; ecosystem: string; signature: string; note: string; replay: string };
  /** Alternative text of the hero photograph (the file is chosen by the page component). */
  imageAlt?: string;
  /** Opening section: the situation the reader already lives, before the mechanism. */
  intro?: { title: string; lead: string; items: string[]; close: string };
  /** Plain contractual reminders shown next to the calls to action, with a link to the existing terms page. */
  terms?: { text: string; linkLabel: string; path: string };
  pillars?: { title: string; items: { abbr: string; name: string; text: string }[] };
  stepsTitle: string; steps: { title: string; text: string }[];
  compare?: { title: string; before: { title: string; items: string[] }; after: { title: string; items: string[] } };
  offers?: { title: string; items: { name: string; amount: string; note: string; text: string }[] };
  blocks: Block[]; closeTitle: string; closeText: string;
  faqTitle: string; faq: [string, string][]; relatedTitle: string; related: { path: string; label: string }[];
};

const fee = "350\u00a0$\u00a0+\u00a0taxes", feeEn = "$350\u00a0+\u00a0tax";

export const AUDIENCE_LANDING_COPY: Record<AudienceLandingId, Record<AudienceLang, AudienceLandingCopy>> = {
  noLeads: {
    fr: {
      title: "Entrepreneurs\u00a0: des rendez-vous qualifiés sans courir après les leads | UNPRO",
      description: "Pub, agence, relances\u00a0: tu fais tout le travail. Avec UNPRO, Clara qualifie la demande du propriétaire et organise un rendez-vous exclusif selon tes disponibilités.",
      crumb: "Entrepreneurs", crumbPath: "/entrepreneurs", navLabel: "Des rendez-vous sans courir après les leads", alternate: "English",
      eyebrow: "Pour les entrepreneurs",
      h1: ["Tu paies encore ta pub?", "Pis ton agence te charge des frais?", "Pis en plus, faut que TU coures après les clients?"],
      lead: "Avec UNPRO, c’est l’inverse. Le propriétaire arrive avec un vrai projet, Clara fait le tri, et toi, tu te présentes au rendez-vous.",
      primary: { label: "Discuter de ma stratégie 2027 avec Clara", to: "growth" },
      secondary: { label: "Activer mon profil — " + fee, to: "activation" },
      stepsTitle: "Comment ça se passe, concrètement",
      steps: [
        { title: "UNPRO trouve les clients", text: "Les propriétaires viennent sur UNPRO avec un besoin précis\u00a0: une toiture à refaire, une salle de bain à rénover, un problème à régler." },
        { title: "Clara qualifie la demande", text: "Elle précise les travaux, le budget, les délais et le secteur avec le propriétaire, une question à la fois." },
        { title: "Clara identifie le bon fit", text: "Métier, territoire, capacité, budget, horaire et façon de travailler\u00a0: le projet va à l’entrepreneur le plus compatible, pas au plus offrant." },
        { title: "Un rendez-vous exclusif", text: "Clara propose un moment selon tes disponibilités. Le rendez-vous est proposé à un seul entrepreneur\u00a0: toi." },
        { title: "Tu rencontres le propriétaire", text: "Tu arrives préparé, devant quelqu’un qui a choisi de te rencontrer. La suite, c’est ton métier." },
      ],
      compare: {
        title: "La différence, en clair",
        before: { title: "Ce que tu fais aujourd’hui", items: ["Tu paies la pub avant de savoir ce qu’elle rapporte.", "Tu paies quelqu’un pour la gérer.", "Tu rappelles des leads envoyés à plusieurs entrepreneurs en même temps.", "Tu passes tes soirées à relancer."] },
        after: { title: "Avec UNPRO", items: ["Les propriétaires arrivent avec un projet à réaliser.", "Clara qualifie chaque demande avant de te la proposer.", "Un seul entrepreneur par rendez-vous.", "Ton temps va aux rencontres et aux chantiers."] },
      },
      blocks: [
        { title: "Ta stratégie 2027 commence par une conversation", paragraphs: [
          "Dis à Clara combien de nouveaux clients tu veux rencontrer, dans quels secteurs et pour quels travaux. Elle calcule avec toi le nombre de rendez-vous qui correspond à ton objectif et à ta capacité.",
          "Tu reçois ensuite une offre personnalisée. Le prix, le volume et les modalités sont affichés avant le paiement.",
        ] },
        { title: "Par où commencer", paragraphs: [
          "L’activation de ton profil coûte " + fee + ", une seule fois. Elle comprend ton profil professionnel et 12\u00a0mois de présence IA sur UNPRO.",
          "Les rendez-vous planifiés font l’objet d’une offre distincte, bâtie selon ton métier, ton territoire et ta capacité.",
        ] },
      ],
      closeTitle: "Arrête de courir. Commence à rencontrer.",
      closeText: "Une courte conversation avec Clara suffit pour chiffrer ton objectif 2027.",
      faqTitle: "Questions fréquentes",
      faq: [
        ["Est-ce que je dois encore payer de la publicité?", "UNPRO ne te facture ni conception publicitaire, ni frais d’agence, ni frais par lead. Tu restes libre de garder tes propres campagnes\u00a0: UNPRO fonctionne sans elles."],
        ["Les rendez-vous sont-ils partagés avec d’autres entrepreneurs?", "Non. UNPRO ne vend pas de leads partagés. Un rendez-vous organisé par Clara est proposé à un seul entrepreneur."],
        ["Combien de rendez-vous vais-je recevoir?", "Le volume dépend de ton métier, de ton territoire, de ta capacité et des demandes réelles des propriétaires. Il est précisé dans ton offre personnalisée, avant le paiement. L’activation à " + fee + " ne comprend pas de rendez-vous par défaut."],
        ["Que fait Clara, exactement?", "Clara est l’assistante d’UNPRO. Elle discute avec le propriétaire pour comprendre son projet, vérifie la compatibilité avec ton profil et propose un moment selon tes disponibilités."],
        ["Comment je commence?", "Parle de ton objectif 2027 à Clara, ou active ton profil directement. Dans les deux cas, tu vois les modalités complètes avant de payer."],
      ],
      relatedTitle: "Pour aller plus loin",
      related: [
        { path: "/entrepreneurs/modele-rendez-vous", label: "Comment UNPRO se rémunère" },
        { path: "/alternatives/achat-de-leads", label: "Trouver des contrats sans acheter de leads" },
        { path: "/entrepreneurs/marketing/cac", label: "Calculer mon coût d’acquisition client" },
        { path: "/entrepreneurs", label: "UNPRO pour les entrepreneurs" },
      ],
    },
    en: {
      title: "Contractors: qualified appointments without chasing leads | UNPRO",
      description: "Ads, agency fees, follow-ups: you do all the work. With UNPRO, Clara qualifies the homeowner’s request and arranges an exclusive appointment around your availability.",
      crumb: "Contractors", crumbPath: "/entrepreneurs", navLabel: "Appointments without chasing leads", alternate: "Français",
      eyebrow: "For contractors",
      h1: ["Still paying for your ads?", "Your agency adding fees on top?", "And YOU still have to chase the clients?"],
      lead: "UNPRO turns it around. The homeowner shows up with a real project, Clara does the sorting, and you show up for the appointment.",
      primary: { label: "Talk 2027 strategy with Clara", to: "growth" },
      secondary: { label: "Activate my profile — " + feeEn, to: "activation" },
      stepsTitle: "How it actually works",
      steps: [
        { title: "UNPRO finds the clients", text: "Homeowners come to UNPRO with a specific need: a roof to replace, a bathroom to renovate, a problem to fix." },
        { title: "Clara qualifies the request", text: "She clarifies the work, budget, timeline and area with the homeowner, one question at a time." },
        { title: "Clara identifies the right fit", text: "Trade, territory, capacity, budget, schedule and working style: the project goes to the most compatible contractor, not the highest bidder." },
        { title: "An exclusive appointment", text: "Clara proposes a time that suits your availability. The appointment is offered to one contractor only: you." },
        { title: "You meet the homeowner", text: "You arrive prepared, in front of someone who chose to meet you. The rest is your trade." },
      ],
      compare: {
        title: "The difference, plainly",
        before: { title: "What you do today", items: ["You pay for ads before knowing what they bring in.", "You pay someone to manage them.", "You call back leads that went to several contractors at once.", "You spend your evenings following up."] },
        after: { title: "With UNPRO", items: ["Homeowners arrive with a project to carry out.", "Clara qualifies every request before offering it to you.", "One contractor per appointment.", "Your time goes to meetings and job sites."] },
      },
      blocks: [
        { title: "Your 2027 strategy starts with a conversation", paragraphs: [
          "Tell Clara how many new clients you want to meet, in which areas and for what kind of work. She works out with you the number of appointments that matches your goal and your capacity.",
          "You then receive a personalized offer. Price, volume and terms are shown before you pay.",
        ] },
        { title: "Where to start", paragraphs: [
          "Activating your profile costs " + feeEn + ", once. It includes your professional profile and 12 months of AI presence on UNPRO.",
          "Scheduled appointments come as a separate offer, built around your trade, territory and capacity.",
        ] },
      ],
      closeTitle: "Stop chasing. Start meeting.",
      closeText: "A short conversation with Clara is enough to put numbers on your 2027 goal.",
      faqTitle: "Frequently asked questions",
      faq: [
        ["Do I still have to pay for advertising?", "UNPRO charges no ad creative fees, no agency fees and no per-lead fees. You remain free to keep your own campaigns: UNPRO works without them."],
        ["Are appointments shared with other contractors?", "No. UNPRO does not sell shared leads. An appointment arranged by Clara is offered to a single contractor."],
        ["How many appointments will I receive?", "Volume depends on your trade, territory, capacity and real homeowner demand. It is stated in your personalized offer, before payment. The " + feeEn + " activation includes no appointments by default."],
        ["What exactly does Clara do?", "Clara is UNPRO’s assistant. She talks with the homeowner to understand the project, checks compatibility with your profile and proposes a time that suits your availability."],
        ["How do I start?", "Tell Clara about your 2027 goal, or activate your profile directly. Either way, you see the full terms before paying."],
      ],
      relatedTitle: "Keep exploring",
      related: [
        { path: "/en/contractors/appointment-model", label: "How UNPRO makes its money" },
        { path: "/en/alternatives/buying-leads", label: "Getting renovation jobs without buying leads" },
        { path: "/en/contractors/marketing/cac", label: "Calculate my customer acquisition cost" },
        { path: "/en/more-contracts", label: "More contracts, fewer lost quotes" },
      ],
    },
  },
  appointmentModel: {
    fr: {
      title: "Comment UNPRO se rémunère\u00a0: activation et rendez-vous planifiés | UNPRO",
      description: "Pas de frais de conception publicitaire, d’agence ni par lead. UNPRO se rémunère par l’activation du profil à " + fee + ", puis par des rendez-vous sur mesure.",
      crumb: "Entrepreneurs", crumbPath: "/entrepreneurs", navLabel: "Comment UNPRO se rémunère", alternate: "English",
      eyebrow: "Le modèle UNPRO, sans détour",
      h1: ["Pas de frais de conception publicitaire.", "Pas de frais d’agence.", "Pas de frais par lead.", "Mais vous faites votre argent où?"],
      lead: "Bonne question. La réponse tient en deux lignes\u00a0: l’activation de votre profil, puis les rendez-vous planifiés que vous choisissez.",
      primary: { label: "Activer mon profil — " + fee, to: "activation" },
      secondary: { label: "Bâtir mon offre sur mesure avec Clara", to: "growth" },
      offers: {
        title: "Les deux sources de revenus d’UNPRO",
        items: [
          { name: "L’activation de votre profil", amount: fee, note: "Paiement unique · sans abonnement automatique · taxes en sus", text: "Comprend votre profil professionnel et 12\u00a0mois de présence IA sur UNPRO." },
          { name: "Les rendez-vous planifiés", amount: "Offre personnalisée", note: "Prix, volume et modalités présentés avant le paiement", text: "Clara bâtit votre offre selon votre métier, votre territoire, votre capacité et la demande réelle. Le profil et les 12\u00a0mois de présence IA y sont inclus, sans supplément." },
        ],
      },
      stepsTitle: "D’où viennent les clients",
      steps: [
        { title: "Des propriétaires déjà membres", text: "Ils utilisent UNPRO pour suivre leur maison, planifier leurs travaux et comprendre leurs options." },
        { title: "Des propriétaires qui arrivent avec un besoin", text: "Un projet à planifier, un problème à régler, une soumission à comprendre\u00a0: ils viennent chercher une réponse." },
        { title: "Clara qualifie et jumelle", text: "Elle précise le projet avec le propriétaire, puis cherche l’entrepreneur le plus compatible selon le métier, le territoire, le budget et l’horaire." },
        { title: "Un rendez-vous qualifié et exclusif", text: "Le rendez-vous est proposé à un seul entrepreneur, selon ses disponibilités." },
      ],
      blocks: [
        { title: "Ce qu’UNPRO n’est pas", paragraphs: [
          "UNPRO n’est pas une agence publicitaire\u00a0: nous ne concevons pas vos annonces et nous ne gérons pas votre budget média.",
          "UNPRO n’est pas un vendeur de leads partagés\u00a0: une même demande n’est pas vendue à plusieurs entrepreneurs.",
        ] },
        { title: "Ce que vous savez avant de payer", paragraphs: [
          "Le montant exact, taxes comprises. La récurrence, s’il y en a une. Le volume de rendez-vous prévu par votre offre. Tout est affiché avant le paiement.",
          "L’activation à " + fee + " ne comprend pas de rendez-vous par défaut\u00a0: ils relèvent de l’offre personnalisée.",
        ] },
      ],
      closeTitle: "Un modèle simple à expliquer, simple à vérifier.",
      closeText: "Activez votre profil, ou demandez à Clara une offre adaptée à vos objectifs.",
      faqTitle: "Questions fréquentes",
      faq: [
        ["L’activation à 350\u00a0$ comprend-elle des rendez-vous?", "Non, pas par défaut. Elle comprend votre profil professionnel et 12\u00a0mois de présence IA sur UNPRO. Les rendez-vous planifiés font l’objet d’une offre personnalisée distincte."],
        ["Combien coûte un rendez-vous?", "Il n’y a pas de tarif unique. Le prix dépend de votre métier, de votre territoire, de votre capacité et de la demande réelle. Clara vous présente un prix et un volume précis avant le paiement."],
        ["Y a-t-il des frais par lead, des frais d’agence ou de conception publicitaire?", "Non. Le modèle UNPRO repose sur deux éléments seulement\u00a0: l’activation du profil et les rendez-vous planifiés."],
        ["Est-ce un abonnement?", "L’activation est un paiement unique, sans abonnement automatique. Si une offre de rendez-vous comporte une récurrence, elle est indiquée avant le paiement."],
        ["Les rendez-vous sont-ils exclusifs?", "Oui. Un rendez-vous organisé par Clara est proposé à un seul entrepreneur. UNPRO ne vend pas la même demande à plusieurs entreprises."],
      ],
      relatedTitle: "Pour aller plus loin",
      related: [
        { path: "/entrepreneurs/sans-leads", label: "Des rendez-vous sans courir après les leads" },
        { path: "/alternatives/agence-marketing", label: "Trouver des clients sans agence" },
        { path: "/entrepreneurs/marketing/roi", label: "Calculer mon ROI marketing" },
        { path: "/entrepreneurs", label: "UNPRO pour les entrepreneurs" },
      ],
    },
    en: {
      title: "How UNPRO makes its money: activation and scheduled appointments | UNPRO",
      description: "No ad creative fees, no agency fees, no per-lead fees. UNPRO earns its revenue from the " + feeEn + " profile activation, then from tailored scheduled appointments.",
      crumb: "Contractors", crumbPath: "/entrepreneurs", navLabel: "How UNPRO makes its money", alternate: "Français",
      eyebrow: "The UNPRO model, straight up",
      h1: ["No ad creative fees.", "No agency fees.", "No per-lead fees.", "So where do you make your money?"],
      lead: "Fair question. The answer fits in two lines: your profile activation, then the scheduled appointments you choose.",
      primary: { label: "Activate my profile — " + feeEn, to: "activation" },
      secondary: { label: "Build my tailored offer with Clara", to: "growth" },
      offers: {
        title: "UNPRO’s two revenue sources",
        items: [
          { name: "Your profile activation", amount: feeEn, note: "One-time payment · no automatic subscription · tax extra", text: "Includes your professional profile and 12 months of AI presence on UNPRO." },
          { name: "Scheduled appointments", amount: "Personalized offer", note: "Price, volume and terms shown before payment", text: "Clara builds your offer around your trade, territory, capacity and real demand. The profile and 12 months of AI presence are included at no extra charge." },
        ],
      },
      stepsTitle: "Where the clients come from",
      steps: [
        { title: "Homeowners who are already members", text: "They use UNPRO to keep track of their home, plan their work and understand their options." },
        { title: "Homeowners who arrive with a need", text: "A project to plan, a problem to fix, a quote to understand: they come looking for an answer." },
        { title: "Clara qualifies and matches", text: "She clarifies the project with the homeowner, then looks for the most compatible contractor by trade, territory, budget and schedule." },
        { title: "A qualified, exclusive appointment", text: "The appointment is offered to a single contractor, around their availability." },
      ],
      blocks: [
        { title: "What UNPRO is not", paragraphs: [
          "UNPRO is not an advertising agency: we do not design your ads and we do not manage your media budget.",
          "UNPRO is not a shared-lead vendor: the same request is not sold to several contractors.",
        ] },
        { title: "What you know before you pay", paragraphs: [
          "The exact amount, tax included. Any recurrence. The appointment volume set out in your offer. Everything is shown before payment.",
          "The " + feeEn + " activation includes no appointments by default: they belong to the personalized offer.",
        ] },
      ],
      closeTitle: "A model that is simple to explain and simple to check.",
      closeText: "Activate your profile, or ask Clara for an offer that fits your goals.",
      faqTitle: "Frequently asked questions",
      faq: [
        ["Does the $350 activation include appointments?", "No, not by default. It includes your professional profile and 12 months of AI presence on UNPRO. Scheduled appointments come as a separate personalized offer."],
        ["How much does an appointment cost?", "There is no single rate. The price depends on your trade, territory, capacity and real demand. Clara shows you a precise price and volume before payment."],
        ["Are there per-lead, agency or ad creative fees?", "No. The UNPRO model rests on two things only: the profile activation and scheduled appointments."],
        ["Is it a subscription?", "The activation is a one-time payment with no automatic subscription. If an appointment offer involves a recurrence, it is stated before payment."],
        ["Are appointments exclusive?", "Yes. An appointment arranged by Clara is offered to a single contractor. UNPRO does not sell the same request to several businesses."],
      ],
      relatedTitle: "Keep exploring",
      related: [
        { path: "/en/contractors/no-leads", label: "Appointments without chasing leads" },
        { path: "/en/alternatives/marketing-agency", label: "Getting clients without an agency" },
        { path: "/en/contractors/marketing/roi", label: "Calculate my marketing ROI" },
        { path: "/en/more-contracts", label: "More contracts, fewer lost quotes" },
      ],
    },
  },
  anticipate: {
    fr: {
      title: "UNPRO anticipe vos besoins\u00a0: entretien et travaux planifiés | UNPRO",
      description: "À partir des renseignements que vous choisissez de partager sur votre maison, UNPRO vous aide à prévoir l’entretien, les travaux et le bon moment pour agir.",
      crumb: "Propriétaires", crumbPath: "/proprietaires", navLabel: "UNPRO anticipe vos besoins", alternate: "English",
      eyebrow: "Pour les propriétaires",
      h1: ["Ah, vous êtes là!", "On vous attendait justement!"],
      tagline: "UNPRO anticipe vos besoins.",
      lead: "Une maison envoie des signaux bien avant la panne ou le dégât. UNPRO vous aide à les voir venir, pour décider au bon moment plutôt que dans l’urgence.",
      primary: { label: "Parler de ma maison avec Clara", to: "clara" },
      secondary: { label: "Créer mon compte gratuit", to: "signup" },
      stepsTitle: "Comment ça fonctionne",
      steps: [
        { title: "Vous partagez ce que vous voulez", text: "Année de construction, travaux déjà faits, photos, factures ou soumissions\u00a0: vous choisissez les renseignements à fournir." },
        { title: "UNPRO met votre maison en contexte", text: "Âge des composantes, saison, climat québécois\u00a0: ces repères situent ce qui mérite votre attention." },
        { title: "Vous recevez des recommandations", text: "Entretien saisonnier à prévoir, travaux à planifier, questions à poser\u00a0: des pistes claires, expliquées simplement." },
        { title: "Clara vous accompagne", text: "Quand un projet se précise, Clara vous aide à le décrire et cherche le professionnel le plus compatible avec votre situation." },
      ],
      blocks: [
        { title: "Planifier plutôt que subir", paragraphs: [
          "Un toit, un chauffe-eau, des fenêtres\u00a0: chaque composante a une durée de vie. En connaissant l’âge et l’état des vôtres, vous prévoyez le budget, comparez les options et choisissez votre moment.",
        ] },
        { title: "Une aide à la décision, pas une boule de cristal", paragraphs: [
          "Les recommandations reposent sur les renseignements que vous fournissez et sur des repères généraux. Elles indiquent ce qu’il vaut la peine de vérifier.",
          "Elles ne remplacent pas l’avis d’un professionnel sur place et n’annoncent pas une défaillance avec certitude. Plus votre dossier est complet, plus les pistes sont pertinentes.",
        ] },
        { title: "Vos renseignements restent les vôtres", paragraphs: [
          "Vous décidez de ce que vous partagez. Les renseignements sur votre propriété et vos documents sont privés par défaut.",
        ] },
      ],
      closeTitle: "Votre maison a des choses à vous dire.",
      closeText: "Racontez-la à Clara\u00a0: elle vous dira par où commencer.",
      faqTitle: "Questions fréquentes",
      faq: [
        ["Comment UNPRO peut-il anticiper mes besoins?", "À partir de ce que vous choisissez de partager sur votre maison, UNPRO repère l’entretien à prévoir et les travaux qui approchent, puis vous propose des pistes pour les planifier."],
        ["Les recommandations sont-elles des prédictions?", "Non. Ce sont des repères pour vous aider à planifier. Ils indiquent ce qu’il vaut la peine de vérifier, sans annoncer une défaillance avec certitude."],
        ["Dois-je fournir beaucoup de renseignements?", "Non. Vous pouvez commencer par une simple conversation avec Clara, puis ajouter des détails à votre rythme."],
        ["Est-ce gratuit?", "La création du compte propriétaire est gratuite. Les services payants sont présentés séparément, avec leurs modalités, avant tout paiement."],
        ["Mes coordonnées seront-elles transmises à plusieurs entrepreneurs?", "Non. UNPRO ne vend pas de leads partagés. Quand vous souhaitez rencontrer un professionnel, Clara cherche le plus compatible avec votre projet et organise le rendez-vous avec votre accord."],
      ],
      relatedTitle: "À découvrir",
      related: [
        { path: "/proprietaires/passeport-maison", label: "Le Passeport Maison" },
        { path: "/entretien-preventif", label: "L’entretien préventif saisonnier" },
        { path: "/calculateur-subventions", label: "Le calculateur de subventions" },
        { path: "/proprietaires", label: "UNPRO pour les propriétaires" },
      ],
    },
    en: {
      title: "UNPRO anticipates your needs: planned upkeep and projects | UNPRO",
      description: "Using the information you choose to share about your home, UNPRO helps you plan maintenance, upcoming work and the right moment to act.",
      crumb: "Homeowners", crumbPath: "/proprietaires", navLabel: "UNPRO anticipates your needs", alternate: "Français",
      eyebrow: "For homeowners",
      h1: ["Oh, there you are!", "We were just expecting you!"],
      tagline: "UNPRO anticipates your needs.",
      lead: "A home sends signals long before the breakdown or the damage. UNPRO helps you see them coming, so you decide at the right time instead of in an emergency.",
      primary: { label: "Talk about my home with Clara", to: "clara" },
      secondary: { label: "Create my free account", to: "signup" },
      stepsTitle: "How it works",
      steps: [
        { title: "You share what you want", text: "Year built, work already done, photos, invoices or quotes: you choose what information to provide." },
        { title: "UNPRO puts your home in context", text: "Age of components, season, Quebec climate: these reference points show what deserves your attention." },
        { title: "You receive recommendations", text: "Seasonal upkeep to plan, work to schedule, questions to ask: clear leads, explained simply." },
        { title: "Clara stays with you", text: "When a project takes shape, Clara helps you describe it and looks for the professional most compatible with your situation." },
      ],
      blocks: [
        { title: "Plan it instead of living through it", paragraphs: [
          "A roof, a water heater, windows: every component has a service life. Knowing the age and condition of yours lets you plan the budget, compare options and pick your moment.",
        ] },
        { title: "A decision aid, not a crystal ball", paragraphs: [
          "Recommendations rely on the information you provide and on general reference points. They show what is worth checking.",
          "They do not replace a professional’s on-site opinion and do not announce a failure with certainty. The more complete your file, the more relevant the leads.",
        ] },
        { title: "Your information stays yours", paragraphs: [
          "You decide what you share. Information about your property and your documents is private by default.",
        ] },
      ],
      closeTitle: "Your home has things to tell you.",
      closeText: "Tell Clara about it: she will show you where to start.",
      faqTitle: "Frequently asked questions",
      faq: [
        ["How can UNPRO anticipate my needs?", "From what you choose to share about your home, UNPRO spots the upkeep to plan and the work that is approaching, then suggests ways to schedule it."],
        ["Are the recommendations predictions?", "No. They are reference points to help you plan. They show what is worth checking, without announcing a failure with certainty."],
        ["Do I have to provide a lot of information?", "No. You can start with a simple conversation with Clara, then add details at your own pace."],
        ["Is it free?", "Creating a homeowner account is free. Paid services are presented separately, with their terms, before any payment."],
        ["Will my contact details be sent to several contractors?", "No. UNPRO does not sell shared leads. When you want to meet a professional, Clara looks for the one most compatible with your project and arranges the appointment with your consent."],
      ],
      relatedTitle: "Explore",
      related: [
        { path: "/en/renoclimat", label: "Rénoclimat grant guide and calculator" },
        { path: "/en/attic-insulation-r-value", label: "Attic insulation R-value guide" },
        { path: "/en/mcp", label: "AI assistants and UNPRO" },
        { path: "/proprietaires", label: "UNPRO for homeowners" },
      ],
    },
  },
  whyProfile: {
    fr: {
      title: "Pourquoi créer ton profil UNPRO\u00a0: SEO, AEO et GEO en clair | UNPRO",
      description: "Les façons de chercher changent. Un profil UNPRO structuré présente ton entreprise pour la recherche, les réponses et les IA génératives. Vérification gratuite.",
      crumb: "Entrepreneurs", crumbPath: "/entrepreneurs", navLabel: "Pourquoi créer ton profil UNPRO", alternate: "English",
      eyebrow: "Pour les entrepreneurs",
      h1: ["Sois prêt à être découvert.", "Pas seulement sur Google."],
      tagline: "Les façons de chercher changent. Ton entreprise est-elle prête?",
      lead: "Hier, les Pages Jaunes. Aujourd’hui, Google. Maintenant, tes clients demandent aussi conseil aux intelligences artificielles. Un profil UNPRO structuré présente ton entreprise clairement, partout où l’on cherche. Commence par vérifier si elle est déjà répertoriée.",
      primary: { label: "Vérifier ma présence sur UNPRO", to: "scan" },
      ctaNote: "Vérification gratuite et sans engagement.",
      showcase: {
        label: "Illustration — exemple fictif",
        aria: "Animation illustrative\u00a0: le profil structuré d’une entreprise fictive se dessine. Il alimente trois stratégies complémentaires, le SEO pour la recherche, l’AEO pour les réponses et le GEO pour les IA génératives, qui rejoignent ensemble un même écosystème de recherche et d’IA.",
        profileTag: "Profil UNPRO · données structurées",
        name: "Entreprise Exemple inc.", trade: "Toiture résidentielle",
        modules: ["Spécialités", "Territoire", "Qualifications", "Réalisations"], pending: "à valider",
        strategies: ["Recherche", "Réponses", "IA génératives"], ecosystem: "Écosystème de recherche et d’IA",
        signature: "Une présence conçue pour être comprise.",
        note: "UNPRO optimise la structure de ton profil sans garantir son référencement ni sa recommandation par des plateformes externes.",
        replay: "Revoir l’animation",
      },
      pillars: {
        title: "SEO\u00a0•\u00a0AEO\u00a0•\u00a0GEO\u00a0: trois stratégies complémentaires",
        items: [
          { abbr: "SEO", name: "La recherche", text: "Quand quelqu’un cherche un couvreur ou un électricien dans son secteur, un moteur de recherche choisit les pages à afficher. Des renseignements clairs et complets l’aident à comprendre ce que tu fais, et où." },
          { abbr: "AEO", name: "Les réponses", text: "De plus en plus de recherches se terminent par une réponse plutôt que par une liste de liens. Un contenu structuré, fait de renseignements précis, se prête mieux à ce format." },
          { abbr: "GEO", name: "Les IA génératives", text: "Les assistants d’intelligence artificielle composent leurs réponses à partir de sources qu’ils arrivent à lire et à recouper. Une présentation cohérente de ton entreprise leur facilite la tâche." },
        ],
      },
      stepsTitle: "À quoi sert ton profil UNPRO?",
      steps: [
        { title: "Une page publique au nom de ton entreprise", text: "Ton entreprise a sa propre page sur UNPRO, accessible à tous, que tu peux partager avec tes clients." },
        { title: "Une présentation structurée", text: "Spécialités, territoires desservis, réalisations et qualifications\u00a0: ton profil présente ce que tu as réellement renseigné, dans un format clair." },
        { title: "Des renseignements lisibles par les moteurs", text: "Ta page est organisée pour que les moteurs de recherche et les outils d’IA puissent la lire. Tu te donnes de meilleures conditions pour être découvert." },
        { title: "La base du jumelage avec Clara", text: "Sur UNPRO, Clara s’appuie sur ton profil pour évaluer la compatibilité entre ton entreprise et le projet d’un propriétaire." },
      ],
      offers: {
        title: "Ce que comprend l’activation",
        items: [
          { name: "L’activation de ton profil", amount: fee, note: "Paiement unique · sans abonnement automatique · taxes en sus", text: "Comprend ton profil professionnel et 12\u00a0mois de présence IA sur UNPRO." },
          { name: "Les rendez-vous planifiés", amount: "Offre personnalisée", note: "Prix, volume et modalités présentés avant le paiement", text: "Les rendez-vous ne font pas partie de l’activation. Si tu en veux, Clara bâtit une offre selon ton métier, ton territoire et ta capacité." },
        ],
      },
      blocks: [
        { title: "Ce que ton profil change, et ce qu’il ne promet pas", paragraphs: [
          "Un profil complet réunit au même endroit une présentation claire, cohérente et à jour de ton entreprise. C’est le point de départ pour être compris, par les gens comme par les machines.",
          "Chaque moteur de recherche et chaque assistant d’IA décide seul de ce qu’il affiche, cite ou recommande. UNPRO ne contrôle pas ces décisions et ne promet ni position, ni citation, ni recommandation dans Google, ChatGPT, Gemini, Claude, Perplexity ou tout autre service externe.",
        ] },
        { title: "Clara et les moteurs externes, deux choses distinctes", paragraphs: [
          "Clara est le moteur de jumelage d’UNPRO. Elle met en relation des propriétaires et des entrepreneurs à l’intérieur d’UNPRO, selon le métier, le territoire, le budget, l’horaire et la façon de travailler.",
          "La visibilité dans les moteurs externes dépend de ces moteurs. UNPRO n’est relié directement à aucun d’entre eux.",
        ] },
        { title: "Un profil à ton image", paragraphs: [
          "Ton profil affiche ce que tu as renseigné. Chaque qualification porte son statut\u00a0: vérifiée, déclarée ou en attente. Plus ton profil est précis, plus il est utile.",
        ] },
      ],
      closeTitle: "Ton entreprise mérite d’être comprise.",
      closeText: "Vérifie d’abord ta présence sur UNPRO, gratuitement. Si tu actives ton profil ensuite, tu vois les modalités complètes avant de payer.",
      faqTitle: "Questions fréquentes",
      faq: [
        ["Mon entreprise va-t-elle apparaître dans ChatGPT ou dans Google?", "Personne ne peut le promettre, et UNPRO ne le promet pas. Chaque moteur décide seul de ce qu’il affiche. Ton profil te donne une présentation structurée et lisible, ce qui améliore tes conditions de découvrabilité."],
        ["Que veulent dire SEO, AEO et GEO?", "Le SEO vise la visibilité dans les résultats de recherche. L’AEO vise les réponses directes données par les moteurs. Le GEO vise la découvrabilité dans les réponses des assistants d’intelligence artificielle."],
        ["Combien coûte le profil?", "L’activation coûte " + fee + ", une seule fois. Elle comprend ton profil professionnel et 12\u00a0mois de présence IA sur UNPRO. Elle ne comprend pas de rendez-vous par défaut."],
        ["Le profil m’apporte-t-il des rendez-vous?", "Les rendez-vous planifiés font l’objet d’une offre personnalisée distincte. Le prix, le volume et les modalités te sont présentés avant le paiement."],
        ["Qu’est-ce qui apparaît sur mon profil?", "Ce que tu as renseigné\u00a0: tes spécialités, tes territoires, tes réalisations et tes qualifications. Aucun renseignement n’est inventé, et aucune qualification n’est affichée comme vérifiée sans l’avoir été."],
      ],
      relatedTitle: "Pour aller plus loin",
      related: [
        { path: "/articles/comment-apparaitre-resultats-recherche-ia-2026-entrepreneur", label: "Le guide\u00a0: apparaître dans la recherche par l’IA en 2027" },
        { path: "/entrepreneurs/sans-leads", label: "Des rendez-vous sans courir après les leads" },
        { path: "/entrepreneurs/modele-rendez-vous", label: "Comment UNPRO se rémunère" },
        { path: "/entrepreneurs", label: "UNPRO pour les entrepreneurs" },
      ],
    },
    en: {
      title: "Why create your UNPRO profile: SEO, AEO and GEO in plain words | UNPRO",
      description: "The way people search is changing. A structured UNPRO profile presents your business for search, answers and generative AI. Free presence check.",
      crumb: "Contractors", crumbPath: "/entrepreneurs", navLabel: "Why create your UNPRO profile", alternate: "Français",
      eyebrow: "For contractors",
      h1: ["Be ready to be discovered.", "Not just on Google."],
      tagline: "The way people search is changing. Is your business ready?",
      lead: "Yesterday, the Yellow Pages. Today, Google. Now, your customers also ask artificial intelligence for advice. A structured UNPRO profile presents your business clearly, wherever people search. Start by checking whether it is already listed.",
      primary: { label: "Check my presence on UNPRO", to: "scan" },
      ctaNote: "The check is free, with no commitment.",
      showcase: {
        label: "Illustration — fictitious example",
        aria: "Illustrative animation: the structured profile of a fictitious business draws itself. It feeds three complementary strategies, SEO for search, AEO for answers and GEO for generative AI, which together reach one search and AI ecosystem.",
        profileTag: "UNPRO profile · structured data",
        name: "Example Company Inc.", trade: "Residential roofing",
        modules: ["Specialties", "Service area", "Qualifications", "Projects"], pending: "to validate",
        strategies: ["Search", "Answers", "Generative AI"], ecosystem: "Search and AI ecosystem",
        signature: "A presence designed to be understood.",
        note: "UNPRO optimizes the structure of your profile without guaranteeing its indexing or its recommendation by external platforms.",
        replay: "Replay the animation",
      },
      pillars: {
        title: "SEO\u00a0•\u00a0AEO\u00a0•\u00a0GEO: three complementary strategies",
        items: [
          { abbr: "SEO", name: "Search", text: "When someone looks for a roofer or an electrician in their area, a search engine chooses which pages to show. Clear, complete information helps it understand what you do, and where." },
          { abbr: "AEO", name: "Answers", text: "More and more searches end with an answer rather than a list of links. Structured content made of precise information suits that format better." },
          { abbr: "GEO", name: "Generative AI", text: "AI assistants build their answers from sources they can read and cross-check. A consistent presentation of your business makes that easier for them." },
        ],
      },
      stepsTitle: "What is your UNPRO profile for?",
      steps: [
        { title: "A public page in your business name", text: "Your business has its own page on UNPRO, open to everyone, that you can share with your clients." },
        { title: "A structured presentation", text: "Specialties, areas served, completed projects and qualifications: your profile presents what you actually entered, in a clear format." },
        { title: "Information search engines can read", text: "Your page is organized so that search engines and AI tools can read it. You give yourself better conditions to be discovered." },
        { title: "The basis for matching with Clara", text: "On UNPRO, Clara relies on your profile to assess the compatibility between your business and a homeowner’s project." },
      ],
      offers: {
        title: "What the activation includes",
        items: [
          { name: "Your profile activation", amount: feeEn, note: "One-time payment · no automatic subscription · tax extra", text: "Includes your professional profile and 12 months of AI presence on UNPRO." },
          { name: "Scheduled appointments", amount: "Personalized offer", note: "Price, volume and terms shown before payment", text: "Appointments are not part of the activation. If you want them, Clara builds an offer around your trade, territory and capacity." },
        ],
      },
      blocks: [
        { title: "What your profile changes, and what it does not promise", paragraphs: [
          "A complete profile gathers a clear, consistent and current presentation of your business in one place. It is the starting point for being understood, by people and by machines alike.",
          "Every search engine and every AI assistant decides on its own what it shows, cites or recommends. UNPRO does not control those decisions and promises no position, citation or recommendation in Google, ChatGPT, Gemini, Claude, Perplexity or any other external service.",
        ] },
        { title: "Clara and external engines are two different things", paragraphs: [
          "Clara is UNPRO’s matching engine. She connects homeowners and contractors inside UNPRO, based on trade, territory, budget, schedule and working style.",
          "Visibility in external engines depends on those engines. UNPRO is not directly connected to any of them.",
        ] },
        { title: "A profile that reflects you", paragraphs: [
          "Your profile shows what you entered. Each qualification carries its status: verified, declared or pending. The more precise your profile, the more useful it is.",
        ] },
      ],
      closeTitle: "Your business deserves to be understood.",
      closeText: "Start by checking your presence on UNPRO, free of charge. If you then activate your profile, you see the full terms before paying.",
      faqTitle: "Frequently asked questions",
      faq: [
        ["Will my business appear in ChatGPT or on Google?", "Nobody can promise that, and UNPRO does not. Each engine decides on its own what it shows. Your profile gives you a structured, readable presentation, which improves your conditions for being discovered."],
        ["What do SEO, AEO and GEO mean?", "SEO is about visibility in search results. AEO is about the direct answers engines give. GEO is about discoverability in the answers of AI assistants."],
        ["How much does the profile cost?", "The activation costs " + feeEn + ", once. It includes your professional profile and 12 months of AI presence on UNPRO. It includes no appointments by default."],
        ["Does the profile bring me appointments?", "Scheduled appointments come as a separate personalized offer. Price, volume and terms are shown to you before payment."],
        ["What appears on my profile?", "What you entered: your specialties, territories, completed projects and qualifications. No information is made up, and no qualification is shown as verified unless it has been."],
      ],
      relatedTitle: "Keep exploring",
      related: [
        { path: "/articles/comment-apparaitre-resultats-recherche-ia-2026-entrepreneur", label: "The 2027 guide to appearing in AI search" },
        { path: "/en/contractors/no-leads", label: "Appointments without chasing leads" },
        { path: "/en/contractors/appointment-model", label: "How UNPRO makes its money" },
        { path: "/en/more-contracts", label: "More contracts, fewer lost quotes" },
      ],
    },
  },
  noSwitch: {
    fr: {
      title: "Gardez vos outils, changez la façon d’être trouvé | UNPRO",
      description: "Aucun logiciel de plus à apprendre. Gardez votre CRM et votre routine\u00a0: Clara qualifie les propriétaires et planifie des rendez-vous exclusifs selon vos disponibilités.",
      crumb: "Entrepreneurs", crumbPath: "/entrepreneurs", navLabel: "Gardez vos outils, changez la façon d’être trouvé", alternate: "English",
      eyebrow: "Pour les entrepreneurs",
      h1: ["Ne changez pas votre façon de travailler.", "Changez la façon dont les clients vous trouvent."],
      lead: "Vous n’avez pas besoin d’un autre logiciel à apprendre. Gardez votre CRM, vos outils et votre routine. Clara vous aide à trouver des propriétaires, à qualifier leurs besoins et à planifier des rendez-vous exclusifs selon vos disponibilités.",
      primary: { label: "Activer mon profil — 350\u00a0$", to: "activation" },
      secondary: { label: "Discuter avec Clara", to: "offer" },
      imageAlt: "Chantier de rénovation en cours\u00a0: charpente de bois et outils sous un éclairage de travail.",
      terms: {
        text: "Activation\u00a0: " + fee + ", paiement unique en dollars canadiens, sans abonnement automatique. Elle ne comprend pas de rendez-vous par défaut. Les tarifs et les droits de rendez-vous d’une offre personnalisée sont précisés avant le paiement.",
        linkLabel: "Lire les conditions d’utilisation", path: "/conditions",
      },
      intro: {
        title: "Votre téléphone sonne. Rarement pour un contrat.",
        lead: "Entre deux chantiers, les sollicitations s’enchaînent\u00a0:",
        items: [
          "Un nouveau CRM qui promet de tout simplifier, une fois que vous aurez tout reconfiguré.",
          "Une réceptionniste IA qui répond 24\u00a0h sur\u00a024.",
          "Des leads vendus au lot, les mêmes que ceux de vos concurrents.",
          "Quelqu’un qui demande vos disponibilités, puis qui vous présente son produit.",
          "Un meilleur taux pour vos paiements par carte.",
        ],
        close: "Chaque offre vous demande la même chose\u00a0: apprendre un outil de plus et changer vos habitudes. Vous, vous avez des chantiers à livrer.",
      },
      stepsTitle: "L’IA s’adapte à votre entreprise, pas l’inverse",
      steps: [
        { title: "Votre profil", text: "Vous décrivez votre entreprise une seule fois\u00a0: métier, spécialités, territoire, capacité. Clara préremplit ce qu’elle peut et vous pose une question à la fois." },
        { title: "Vos critères de jumelage", text: "Types de projets, budget, secteurs, façon de travailler\u00a0: vous indiquez les mandats que vous voulez vraiment." },
        { title: "La qualification", text: "Clara précise le projet avec le propriétaire avant de vous le proposer\u00a0: travaux, budget, délais et secteur." },
        { title: "Vos créneaux, des rendez-vous exclusifs", text: "Clara propose un moment selon les disponibilités que vous avez indiquées. Chaque rendez-vous est proposé à un seul entrepreneur. Aucun lead partagé." },
      ],
      offers: {
        title: "Une activation, puis une offre à votre mesure",
        items: [
          { name: "L’activation de votre profil", amount: fee, note: "Paiement unique · sans abonnement automatique · taxes en sus", text: "Comprend votre profil professionnel et 12\u00a0mois de présence IA sur UNPRO. Montant en dollars canadiens." },
          { name: "Les rendez-vous planifiés", amount: "Offre personnalisée", note: "Tarifs et droits de rendez-vous définis avant le paiement", text: "Bâtie selon vos spécialités, votre territoire, votre capacité et vos objectifs. Vous voyez le prix, la récurrence s’il y en a une et vos droits de rendez-vous avant de payer." },
        ],
      },
      blocks: [
        { title: "Ce que vous gardez", paragraphs: [
          "Votre CRM, votre logiciel de soumission, votre agenda, votre façon de faire vos suivis. UNPRO ne remplace aucun de vos outils et ne vous demande pas d’y transférer vos données.",
          "Ce qui change se passe avant la rencontre\u00a0: le propriétaire arrive avec un projet déjà précisé, et vous êtes le seul entrepreneur au rendez-vous.",
        ] },
      ],
      closeTitle: "Continuez de travailler à votre façon.",
      closeText: "Activez votre profil, ou voyez avec Clara l’offre qui correspond à vos objectifs.",
      faqTitle: "Questions fréquentes",
      faq: [
        ["Dois-je changer de CRM ou apprendre un nouveau logiciel?", "Non. Vous gardez votre CRM, vos outils et votre routine. Vous remplissez votre profil une fois, avec l’aide de Clara, puis vous indiquez vos critères et vos disponibilités."],
        ["Clara remplace-t-elle ma réceptionniste ou mon équipe?", "Non. Clara travaille du côté d’UNPRO\u00a0: elle discute avec les propriétaires, précise leur projet et propose un moment selon vos disponibilités. Vos appels, vos clients actuels et votre équipe restent les vôtres."],
        ["Les rendez-vous sont-ils partagés avec d’autres entrepreneurs?", "Non. UNPRO ne vend pas de leads partagés. Un rendez-vous organisé par Clara est proposé à un seul entrepreneur."],
        ["Combien ça coûte?", "L’activation coûte " + fee + ", une seule fois, en dollars canadiens. Elle comprend votre profil professionnel et 12\u00a0mois de présence IA sur UNPRO. Les rendez-vous planifiés relèvent d’une offre personnalisée dont le prix vous est présenté avant le paiement."],
        ["Combien de rendez-vous vais-je recevoir?", "L’activation à " + fee + " ne comprend pas de rendez-vous par défaut. Vos droits de rendez-vous dépendent de votre offre personnalisée\u00a0: ils sont définis selon vos spécialités, votre territoire, votre capacité et vos objectifs, et affichés avant le paiement."],
      ],
      relatedTitle: "Pour aller plus loin",
      related: [
        { path: "/entrepreneurs/sans-leads", label: "Des rendez-vous sans courir après les leads" },
        { path: "/entrepreneurs/modele-rendez-vous", label: "Comment UNPRO se rémunère" },
        { path: "/entrepreneurs/pourquoi-un-profil", label: "Pourquoi créer ton profil UNPRO" },
        { path: "/entrepreneurs", label: "UNPRO pour les entrepreneurs" },
      ],
    },
    en: {
      title: "Keep your tools, change how customers find you | UNPRO",
      description: "No new software to learn. Keep your CRM and your routine: Clara qualifies homeowners and schedules exclusive appointments around your availability.",
      crumb: "Contractors", crumbPath: "/entrepreneurs", navLabel: "Keep your tools, change how customers find you", alternate: "Français",
      eyebrow: "For contractors",
      h1: ["Don’t change the way you work.", "Change the way customers find you."],
      lead: "You don’t need another piece of software to learn. Keep your CRM, your tools and your routine. Clara helps you find homeowners, qualify their needs and schedule exclusive appointments around your availability.",
      primary: { label: "Activate my profile — $350", to: "activation" },
      secondary: { label: "Talk with Clara", to: "offer" },
      imageAlt: "A renovation job site in progress: wood framing and tools under a work light.",
      terms: {
        text: "Activation: " + feeEn + ", a one-time payment in Canadian dollars, with no automatic subscription. It includes no appointments by default. The rates and appointment rights of a personalized offer are set out before payment.",
        linkLabel: "Read the terms of use", path: "/conditions",
      },
      intro: {
        title: "Your phone keeps ringing. Rarely for a contract.",
        lead: "Between two job sites, the pitches keep coming:",
        items: [
          "A new CRM that promises to simplify everything, once you have set it all up again.",
          "An AI receptionist that answers around the clock.",
          "Leads sold in bulk, the same ones your competitors get.",
          "Someone asking about your availability, then pitching their product.",
          "A better rate on your card payments.",
        ],
        close: "Every offer asks the same thing of you: learn one more tool and change your habits. You have jobs to deliver.",
      },
      stepsTitle: "AI adapts to your business, not the other way around",
      steps: [
        { title: "Your profile", text: "You describe your business once: trade, specialties, territory, capacity. Clara fills in what she can and asks you one question at a time." },
        { title: "Your matching criteria", text: "Project types, budget, areas, working style: you say which jobs you actually want." },
        { title: "Qualification", text: "Clara clarifies the project with the homeowner before offering it to you: work, budget, timeline and area." },
        { title: "Your time slots, exclusive appointments", text: "Clara proposes a time based on the availability you entered. Each appointment is offered to a single contractor. No shared leads." },
      ],
      offers: {
        title: "One activation, then an offer built for you",
        items: [
          { name: "Your profile activation", amount: feeEn, note: "One-time payment · no automatic subscription · tax extra", text: "Includes your professional profile and 12 months of AI presence on UNPRO. Amount in Canadian dollars." },
          { name: "Scheduled appointments", amount: "Personalized offer", note: "Rates and appointment rights set out before payment", text: "Built around your specialties, territory, capacity and goals. You see the price, any recurrence and your appointment rights before you pay." },
        ],
      },
      blocks: [
        { title: "What you keep", paragraphs: [
          "Your CRM, your quoting software, your calendar, your way of following up. UNPRO replaces none of your tools and does not ask you to move your data into it.",
          "What changes happens before the meeting: the homeowner arrives with a project already clarified, and you are the only contractor at the appointment.",
        ] },
      ],
      closeTitle: "Keep working your way.",
      closeText: "Activate your profile, or see with Clara which offer fits your goals.",
      faqTitle: "Frequently asked questions",
      faq: [
        ["Do I have to switch CRMs or learn new software?", "No. You keep your CRM, your tools and your routine. You fill in your profile once, with Clara’s help, then set your criteria and your availability."],
        ["Does Clara replace my receptionist or my team?", "No. Clara works on the UNPRO side: she talks with homeowners, clarifies their project and proposes a time that suits your availability. Your calls, your current clients and your team stay yours."],
        ["Are appointments shared with other contractors?", "No. UNPRO does not sell shared leads. An appointment arranged by Clara is offered to a single contractor."],
        ["How much does it cost?", "The activation costs " + feeEn + ", once, in Canadian dollars. It includes your professional profile and 12 months of AI presence on UNPRO. Scheduled appointments come under a personalized offer whose price is shown to you before payment."],
        ["How many appointments will I receive?", "The " + feeEn + " activation includes no appointments by default. Your appointment rights depend on your personalized offer: they are defined by your specialties, territory, capacity and goals, and shown before payment."],
      ],
      relatedTitle: "Keep exploring",
      related: [
        { path: "/en/contractors/no-leads", label: "Appointments without chasing leads" },
        { path: "/en/contractors/appointment-model", label: "How UNPRO makes its money" },
        { path: "/en/contractors/why-a-profile", label: "Why create your UNPRO profile" },
        { path: "/en/more-contracts", label: "More contracts, fewer lost quotes" },
      ],
    },
  },
  recycleLeads: {
    fr: {
      title: "Recyclez vos demandes non conclues avec Clara | UNPRO",
      description: "Une demande trop loin, hors spécialité ou restée sans suite? Avec l’accord du client, Clara la requalifie, écarte les doublons et cherche l’entrepreneur compatible.",
      crumb: "Entrepreneurs", crumbPath: "/entrepreneurs", navLabel: "Recycler vos demandes non conclues", alternate: "English",
      eyebrow: "Campagne 2027",
      h1: ["En 2027, on recycle", "vos leads de marde\u00a0!"],
      lead: "Trop loin, hors spécialité, mauvais moment, jamais de retour d’appel\u00a0: une demande qui ne vous sert à rien peut convenir à un autre entrepreneur. Avec l’accord explicite du client, Clara la reprend, la requalifie et cherche le professionnel compatible.",
      primary: { label: "Recycler une demande", to: "recycle" },
      ctaNote: "Réservé aux entrepreneurs dont le profil UNPRO est actif. Connexion requise.",
      terms: {
        text: "Programme réservé aux profils actifs (activation\u00a0: " + fee + ", paiement unique, profil et 12\u00a0mois de présence IA sur UNPRO). Accord du client requis. Un seul crédit UNPRO par dossier, sans valeur en argent, après validation. Le programme ne promet aucun rendez-vous.",
        linkLabel: "Lire les conditions d’utilisation", path: "/conditions",
      },
      intro: {
        title: "Ces demandes dorment dans votre téléphone.",
        lead: "Vous les avez payées, reçues ou héritées, et elles n’iront nulle part\u00a0:",
        items: [
          "Un projet à une heure et demie de route.",
          "Des travaux qui ne sont pas votre spécialité.",
          "Un client prêt maintenant, alors que votre agenda est plein.",
          "Une soumission envoyée, puis le silence.",
          "Un formulaire Web ou Facebook auquel personne n’a donné suite.",
        ],
        close: "Pour vous, c’est une demande perdue. Pour le client, c’est un projet qui attend encore le bon professionnel.",
      },
      stepsTitle: "Comment Clara recycle une demande",
      steps: [
        { title: "Vous confiez la demande", text: "Vous indiquez le service, le secteur et ce qui a bloqué. Les coordonnées du client passent uniquement par le formulaire sécurisé de votre espace." },
        { title: "Le client donne son accord", text: "Il confirme lui-même qu’il accepte d’être recontacté par UNPRO. Sans cet accord explicite, la demande ne va pas plus loin." },
        { title: "Clara écarte les doublons", text: "Si le même projet est déjà connu d’UNPRO, il reste un seul dossier. Personne n’est sollicité deux fois pour la même chose." },
        { title: "Clara requalifie le projet", text: "Travaux, budget, délais et secteur\u00a0: elle précise le besoin avec le client, une question à la fois." },
        { title: "Un jumelage, puis un rendez-vous exclusif", text: "Clara cherche l’entrepreneur le plus compatible avec le projet et le client. Lorsque la demande est qualifiée, elle propose un rendez-vous à un seul entrepreneur." },
      ],
      blocks: [
        { title: "Ce que ce programme n’est pas", paragraphs: [
          "Ce n’est pas une vente de leads\u00a0: la demande n’est jamais revendue ni partagée entre plusieurs entrepreneurs.",
          "UNPRO ne vous verse aucune somme et ne rembourse pas ce que la demande vous a coûté ailleurs. Après validation d’un dossier, un crédit UNPRO non échangeable en argent peut vous être accordé, un seul par dossier.",
          "Chaque demande est évaluée selon le service, le secteur et l’accord du client. Certaines ne seront pas retenues.",
        ] },
      ],
      closeTitle: "Une demande qui dort ne sert à personne.",
      closeText: "Confiez-la à Clara\u00a0: le client garde une chance de trouver le bon professionnel, et vous libérez votre liste.",
      faqTitle: "Questions fréquentes",
      faq: [
        ["Quelles demandes puis-je recycler?", "Celles que vous ne pouvez pas mener à terme\u00a0: trop loin, hors de votre spécialité, mauvais moment ou restées sans suite. Peu importe leur provenance\u00a0: votre site Web, Facebook, le bouche-à-oreille ou une autre plateforme."],
        ["Le client doit-il être d’accord?", "Oui, toujours. Le client confirme lui-même son accord avant que Clara reprenne son projet. Sans accord explicite, rien n’est transmis."],
        ["Qu’est-ce que je reçois en échange?", "Après validation du dossier, un crédit UNPRO non échangeable en argent peut vous être accordé, un seul par dossier. Ce n’est ni un paiement, ni un remboursement, et le programme ne promet aucun montant."],
        ["Qui peut utiliser ce programme?", "Les entrepreneurs dont le profil UNPRO est actif. L’activation coûte " + fee + ", une seule fois\u00a0: elle comprend votre profil professionnel et 12\u00a0mois de présence IA sur UNPRO, et ne comprend pas de rendez-vous par défaut."],
        ["La demande est-elle envoyée à plusieurs entrepreneurs?", "Non. UNPRO ne vend pas de leads partagés. Lorsqu’une demande est qualifiée, le rendez-vous est proposé à un seul entrepreneur, le plus compatible selon les informations disponibles."],
      ],
      relatedTitle: "Pour aller plus loin",
      related: [
        { path: "/entrepreneurs/sans-leads", label: "Des rendez-vous sans courir après les leads" },
        { path: "/entrepreneurs/modele-rendez-vous", label: "Comment UNPRO se rémunère" },
        { path: "/entrepreneurs/pourquoi-un-profil", label: "Pourquoi créer ton profil UNPRO" },
        { path: "/entrepreneurs", label: "UNPRO pour les entrepreneurs" },
      ],
    },
    en: {
      title: "Recycle the requests you couldn’t close, with Clara | UNPRO",
      description: "Too far, outside your trade or gone quiet? With the customer’s consent, Clara requalifies the request, removes duplicates and looks for the compatible contractor.",
      crumb: "Contractors", crumbPath: "/entrepreneurs", navLabel: "Recycle the requests you couldn’t close", alternate: "Français",
      eyebrow: "2027 campaign",
      h1: ["In 2027, we recycle", "your junk leads."],
      lead: "Too far, outside your trade, wrong timing, never called back: a request that is no use to you can suit another contractor. With the customer’s explicit consent, Clara picks it up, requalifies it and looks for the compatible professional.",
      primary: { label: "Recycle a request", to: "recycle" },
      ctaNote: "For contractors with an active UNPRO profile. Sign-in required.",
      terms: {
        text: "Program for active profiles only (activation: " + feeEn + ", a one-time payment, profile and 12 months of AI presence on UNPRO). Customer consent required. One UNPRO credit per case, with no cash value, after review. The program promises no appointments.",
        linkLabel: "Read the terms of use", path: "/conditions",
      },
      intro: {
        title: "These requests are sitting in your phone.",
        lead: "You paid for them, received them or inherited them, and they are going nowhere:",
        items: [
          "A project an hour and a half away.",
          "Work that is not your specialty.",
          "A customer ready now, while your schedule is full.",
          "A quote sent, then silence.",
          "A web or Facebook form nobody followed up on.",
        ],
        close: "For you, it is a lost request. For the customer, it is a project still waiting for the right professional.",
      },
      stepsTitle: "How Clara recycles a request",
      steps: [
        { title: "You hand over the request", text: "You name the service, the area and what got in the way. The customer’s contact details go through the secure form in your account only." },
        { title: "The customer gives consent", text: "They confirm for themselves that UNPRO may contact them. Without that explicit consent, the request goes no further." },
        { title: "Clara removes duplicates", text: "If UNPRO already knows the same project, it stays a single case. Nobody is approached twice about the same thing." },
        { title: "Clara requalifies the project", text: "Work, budget, timeline and area: she clarifies the need with the customer, one question at a time." },
        { title: "A match, then an exclusive appointment", text: "Clara looks for the contractor most compatible with the project and the customer. When the request is qualified, she proposes an appointment to a single contractor." },
      ],
      blocks: [
        { title: "What this program is not", paragraphs: [
          "It is not lead selling: the request is never resold or shared between several contractors.",
          "UNPRO pays you no money and does not refund what the request cost you elsewhere. Once a case is approved, you may be granted one UNPRO credit with no cash value, one per case.",
          "Each request is assessed on the service, the area and the customer’s consent. Some will not be accepted.",
        ] },
      ],
      closeTitle: "A request gathering dust helps no one.",
      closeText: "Hand it to Clara: the customer keeps a chance of finding the right professional, and you clear your list.",
      faqTitle: "Frequently asked questions",
      faq: [
        ["Which requests can I recycle?", "The ones you cannot see through: too far, outside your specialty, wrong timing or gone quiet. It does not matter where they came from: your website, Facebook, word of mouth or another platform."],
        ["Does the customer have to agree?", "Yes, always. The customer confirms their own consent before Clara picks up the project. Without explicit consent, nothing is passed on."],
        ["What do I get in return?", "Once the case is approved, you may be granted one UNPRO credit with no cash value, one per case. It is neither a payment nor a refund, and the program promises no amount."],
        ["Who can use this program?", "Contractors with an active UNPRO profile. The activation costs " + feeEn + ", once: it includes your professional profile and 12 months of AI presence on UNPRO, and includes no appointments by default."],
        ["Is the request sent to several contractors?", "No. UNPRO does not sell shared leads. When a request is qualified, the appointment is proposed to a single contractor, the most compatible based on the information available."],
      ],
      relatedTitle: "Keep exploring",
      related: [
        { path: "/en/contractors/no-leads", label: "Appointments without chasing leads" },
        { path: "/en/contractors/appointment-model", label: "How UNPRO makes its money" },
        { path: "/en/contractors/why-a-profile", label: "Why create your UNPRO profile" },
        { path: "/en/contractors/keep-your-tools", label: "Keep your tools, change how customers find you" },
      ],
    },
  },
};

export const audienceOpposite = (lang: AudienceLang): AudienceLang => lang === "fr" ? "en" : "fr";
/** Existing journeys only: 2027 goal conversation with Clara, 350 activation, homeowner Clara, account creation, contractor profile wizard, free company check, personalized offer intake with Clara. */
export function audienceLandingHref(id: AudienceLandingId, to: AudienceCtaTarget, lang: AudienceLang) {
  const utm = "utm_source=landing_" + id.replace(/[A-Z]/g, m => "_" + m.toLowerCase()) + "&utm_medium=organic";
  if (to === "growth") return (lang === "fr" ? "/croissance" : "/en/croissance") + "?" + utm;
  if (to === "activation") return "/entrepreneurs/activation-350?lang=" + lang + "&" + utm;
  if (to === "profile") return "/entrepreneurs/profil?lang=" + lang + "&" + utm;
  if (to === "scan") return "/scan-ia?lang=" + lang + "&" + utm;
  if (to === "offer") return "/entrepreneur/devis-personnalise?lang=" + lang + "&" + utm;
  /* Same address as benefitUrl("buyback"): the existing signed-in request flow, opened on the right program and language. */
  if (to === "recycle") return "/pro/recycler-un-lead?programme=buyback&lang=" + lang + "&" + utm;
  if (to === "clara") return "/conversation?lang=" + lang + "&" + utm;
  return "/signup";
}
