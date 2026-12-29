/** Shared, bilingual editorial content for the UNPRO educational MCP page. */
export const MCP_ROUTES = { fr: "/mcp", en: "/en/mcp" } as const;
export const MCP_EDITED = "2026-12-29";
export const MCP_SOURCES = [
  { url: "https://modelcontextprotocol.io/specification/2026-07-28", fr: "Spécification officielle du Model Context Protocol", en: "Official Model Context Protocol specification" },
  { url: "https://developers.openai.com/plugins/deploy/connect-chatgpt", fr: "OpenAI — connecter et tester un serveur MCP", en: "OpenAI — connecting and testing MCP servers" },
] as const;
type Section = { title: string; paragraphs: string[] };
type Faq = { q: string; a: string };
type Copy = {
  title: string; description: string; h1: string; intro: string; state: string; alternate: string;
  ownerCta: string; proCta: string; diagramTitle: string; diagram: { title: string; text: string }[];
  definition: Section; example: Section & { question: string; steps: string[] };
  comparisonTitle: string; comparison: { name: string; purpose: string; meaning: string }[];
  owner: Section; pro: Section; security: Section; tech: Section;
  faqTitle: string; faq: Faq[]; sourceTitle: string; relatedTitle: string; related: { path: string; label: string }[];
};
export type McpLang = keyof typeof MCP_ROUTES;
export const MCP_COPY: Record<McpLang, Copy> = {
  fr: {
    title: "MCP\u00a0: connecter les assistants IA à UNPRO | Model Context Protocol",
    description: "Qu’est-ce que MCP? Découvrez comment ce protocole relie les assistants IA à des outils comme UNPRO, pour faciliter la recherche d’un entrepreneur et la prise de rendez-vous.",
    h1: "MCP\u00a0: quand votre assistant IA peut aller au-delà d’une réponse.",
    intro: "Et si, au lieu de simplement vous expliquer comment trouver un entrepreneur, votre assistant IA pouvait interroger un service spécialisé pour vous aider à choisir le bon professionnel? C’est le potentiel du Model Context Protocol (MCP). UNPRO prépare cette intégration pour la rénovation résidentielle.",
    state: "Le connecteur MCP grand public d’UNPRO est en développement. Il n’est pas encore disponible à l’installation dans les assistants externes. Clara est accessible directement sur UNPRO.CA.",
    alternate: "English",
    ownerCta: "Parler à Clara de mon projet",
    proCta: "Découvrir UNPRO pour mon entreprise",
    diagramTitle: "Comment un assistant IA pourrait utiliser UNPRO",
    diagram: [
      { title: "Assistant IA", text: "Le propriétaire explique son besoin dans un assistant compatible." },
      { title: "MCP", text: "Une demande structurée est transmise à un outil autorisé." },
      { title: "UNPRO", text: "Le moteur de jumelage évalue les professionnels admissibles." },
      { title: "Clara", text: "Le propriétaire valide son projet et choisit un rendez-vous réellement disponible." },
    ],
    definition: {
      title: "Qu’est-ce que MCP (Model Context Protocol)?",
      paragraphs: [
        "MCP est un protocole ouvert qui standardise la communication entre les applications d’intelligence artificielle et des services externes. Un assistant compatible peut découvrir des outils, leur envoyer des paramètres structurés et recevoir une réponse exploitable. Les capacités dépendent du serveur et des permissions accordées.",
        "Un modèle d’IA n’a pas, par défaut, accès à toutes les bases de données, ressources ou fonctions d’une entreprise. MCP fournit une méthode d’intégration. Ce n’est ni un moteur de recherche, ni une licence d’accès universelle, ni un moyen de forcer une intelligence artificielle à recommander une marque.",
      ],
    },
    example: {
      title: "Un exemple concret\u00a0: trouver un peintre à Laval",
      question: "«\u00a0Je veux repeindre mon salon à Laval. Je préfère un entrepreneur qui peut s’adapter à mon horaire. Peux-tu m’aider?\u00a0»",
      paragraphs: [
        "Voici un scénario illustratif de l’expérience visée par UNPRO MCP, et non une démonstration d’un connecteur déjà publié.",
      ],
      steps: [
        "L’assistant précise la nature du projet et demande l’autorisation nécessaire pour utiliser UNPRO.",
        "Le propriétaire connecté choisit sa propriété ou poursuit directement avec Clara s’il n’a pas encore de profil.",
        "Le moteur de jumelage UNPRO évalue les spécialités, le territoire et les critères de vérification. Il peut proposer un professionnel admissible ou indiquer qu’aucun jumelage n’a été confirmé.",
        "Le propriétaire poursuit avec Clara pour valider la compatibilité, vérifier les disponibilités et réserver. Un aperçu ne constitue jamais une réservation.",
      ],
    },
    comparisonTitle: "SEO, AEO, GEO et MCP\u00a0: quelles différences?",
    comparison: [
      { name: "SEO", purpose: "Être trouvé", meaning: "Optimiser les pages et leur contenu pour les moteurs de recherche." },
      { name: "AEO / GEO", purpose: "Être compris", meaning: "Rendre les informations claires et utiles pour les moteurs de réponse et les systèmes d’IA générative." },
      { name: "MCP", purpose: "Pouvoir agir", meaning: "Permettre à un assistant compatible d’interroger ou d’utiliser des outils spécifiquement autorisés." },
    ],
    owner: {
      title: "Pour les propriétaires\u00a0: moins de recherches, plus de pertinence",
      paragraphs: [
        "Trouver un entrepreneur ne se résume pas à choisir le premier résultat, les meilleures étoiles ou le professionnel le plus proche. La nature des travaux, le territoire desservi, les qualifications, les préférences et la disponibilité réelle font la différence.",
        "UNPRO vise à relier ces critères à une recommandation personnalisée. Clara aide les propriétaires à préciser leur projet et à poursuivre vers un rendez-vous exclusif, plutôt que de transmettre la même demande à plusieurs entrepreneurs concurrents.",
        "Vous n’avez pas besoin d’attendre le connecteur MCP. Vous pouvez déjà commencer votre conversation sur UNPRO.CA.",
      ],
    },
    pro: {
      title: "Pour les entrepreneurs\u00a0: un nouveau canal de découverte",
      paragraphs: [
        "Un profil professionnel bien documenté décrit les services réellement offerts, les territoires desservis, les qualifications et les préférences de projet. Ces informations structurées peuvent aider UNPRO à évaluer l’admissibilité et la compatibilité d’une entreprise.",
        "Avec un connecteur MCP, l’objectif est de permettre à des assistants externes compatibles d’interroger le moteur de jumelage d’UNPRO lorsque le propriétaire formule une demande pertinente. Le choix reste lié au projet et aux critères de vérification, pas à l’achat d’un classement.",
        "L’activation UNPRO à 350 $ plus taxes comprend un profil et 12 mois de présence IA sur UNPRO. Les plans de rendez-vous sont distincts. L’activation ne donne pas droit à une recommandation garantie par ChatGPT, Claude ou un autre assistant externe, ni à une installation automatique du connecteur.",
      ],
    },
    security: {
      title: "Confidentialité, vérification et contrôle du propriétaire",
      paragraphs: [
        "L’intégration prévue sépare les outils grand public des fonctions administratives internes. L’accès aux propriétés personnelles doit être authentifié et autorisé; seules les informations nécessaires au choix et au jumelage sont utilisées.",
        "Un profil publié n’est pas synonyme d’admissibilité pour tous les travaux. UNPRO applique ses critères de jumelage et de vérification, notamment les licences requises au Québec. Aucune disponibilité ou confirmation de rendez-vous ne doit être inventée.",
        "MCP n’accorde pas automatiquement accès à vos documents, à votre agenda, à votre répertoire de contacts ou à votre compte. Chaque intégration doit respecter ses propres limites, permissions et règles de sécurité.",
      ],
    },
    tech: {
      title: "Pour les développeurs et partenaires\u00a0: une intégration standardisée",
      paragraphs: [
        "Le serveur MCP expose des outils et leurs schémas d’entrée. Le client MCP, au sein d’une application compatible, transmet les demandes autorisées et interprète les résultats. L’implémentation peut inclure une authentification et des contrôles d’accès propres à chaque utilisateur.",
        "UNPRO prépare un périmètre grand public centré sur l’aide au choix du professionnel et le passage vers Clara. La connexion à chaque plateforme, son processus de validation, les limites d’utilisation et la réservation réelle doivent être vérifiés avant une diffusion publique. Aucun endpoint public d’UNPRO MCP n’est annoncé sur cette page.",
      ],
    },
    faqTitle: "Questions fréquentes sur MCP et UNPRO",
    faq: [
      { q: "MCP est-il une intelligence artificielle?", a: "Non. Le Model Context Protocol est un protocole de communication. Une application IA compatible peut l’utiliser pour accéder à des outils et ressources autorisés." },
      { q: "MCP remplace-t-il le SEO?", a: "Non. Le SEO aide un site à être découvert; l’AEO et le GEO structurent les réponses et le contenu. MCP complète ces approches par l’utilisation d’outils connectés." },
      { q: "Puis-je installer UNPRO MCP dans ChatGPT ou Claude aujourd’hui?", a: "Pas encore. Le connecteur grand public d’UNPRO est en développement. La disponibilité dépendra des validations techniques et des règles de chaque plateforme. Vous pouvez utiliser Clara directement sur UNPRO.CA." },
      { q: "MCP peut-il réserver automatiquement un rendez-vous avec un entrepreneur?", a: "Un outil MCP pourrait faire partie d’un parcours de réservation autorisé. Dans l’intégration UNPRO prévue, l’assistant peut obtenir un aperçu de jumelage, puis le propriétaire poursuit avec Clara pour vérifier les créneaux et confirmer le rendez-vous." },
      { q: "Dois-je payer pour que ChatGPT recommande mon entreprise?", a: "Non. L’activation UNPRO concerne le profil et la présence IA sur UNPRO. Aucun paiement ne garantit qu’un assistant externe choisira ou citera votre entreprise." },
      { q: "Qu’arrive-t-il si aucun entrepreneur admissible n’est disponible?", a: "Le système ne doit pas inventer de recommandation ou de créneau. Clara peut poursuivre la qualification et vous aider à examiner la suite selon votre projet." },
      { q: "MCP donne-t-il un accès complet à mon compte UNPRO?", a: "Non. L’accès dépend de l’authentification, des permissions et des outils autorisés. Le connecteur grand public prévu ne donne pas accès aux outils administratifs ni aux données privées d’autres utilisateurs." },
    ],
    sourceTitle: "Documentation de référence",
    relatedTitle: "À découvrir sur UNPRO",
    related: [
      { path: "/conversation", label: "Clara — discuter de mes travaux" },
      { path: "/entrepreneurs", label: "Créer ma présence professionnelle UNPRO" },
      { path: "/visibilite-ia-entrepreneurs", label: "Comprendre la visibilité IA pour entrepreneurs" },
      { path: "/pourquoi-pas-trois-soumissions", label: "Pourquoi UNPRO privilégie les rendez-vous exclusifs" },
    ],
  },
  en: {
    title: "MCP: connecting AI assistants to UNPRO | Model Context Protocol",
    description: "What is MCP? Learn how the Model Context Protocol connects AI assistants to tools like UNPRO to help homeowners find the right contractor and book a visit.",
    h1: "MCP: when your AI assistant can go beyond an answer.",
    intro: "What if, instead of explaining how to find a contractor, your AI assistant could ask a specialized service to help you choose the right professional? That is the potential of the Model Context Protocol (MCP). UNPRO is preparing this integration for residential renovation.",
    state: "UNPRO’s consumer MCP connector is in development. It is not yet available to install in external assistants. Clara is available directly on UNPRO.CA.",
    alternate: "Français",
    ownerCta: "Discuss my project with Clara",
    proCta: "Explore UNPRO for my business",
    diagramTitle: "How an AI assistant could use UNPRO",
    diagram: [
      { title: "AI assistant", text: "The homeowner describes their need in a compatible assistant." },
      { title: "MCP", text: "A structured request is passed to an authorized tool." },
      { title: "UNPRO", text: "The matching engine evaluates eligible professionals." },
      { title: "Clara", text: "The homeowner reviews their project and selects a genuinely available appointment." },
    ],
    definition: {
      title: "What is MCP (Model Context Protocol)?",
      paragraphs: [
        "MCP is an open protocol that standardizes communication between AI applications and external services. A compatible assistant can discover tools, send structured parameters and receive usable results. Capabilities depend on the server and granted permissions.",
        "An AI model does not automatically have access to every database, resource or function of a business. MCP provides a way to integrate them. It is not a search engine, a universal access pass or a way to force artificial intelligence to recommend a brand.",
      ],
    },
    example: {
      title: "A practical example: finding a painter in Laval",
      question: "“I want to repaint my living room in Laval. I’d prefer a contractor who can work around my schedule. Can you help?”",
      paragraphs: ["This is an illustrative scenario for the intended UNPRO MCP experience, not a demonstration of a published connector."],
      steps: [
        "The assistant clarifies the project and requests the permission necessary to use UNPRO.",
        "The signed-in homeowner chooses their property, or continues directly with Clara if they do not have a profile yet.",
        "UNPRO’s matching engine evaluates specialties, service territory and verification criteria. It may suggest an eligible professional or report that no match has been confirmed.",
        "The homeowner continues with Clara to confirm compatibility, check availability and book. A preview is never a confirmed appointment.",
      ],
    },
    comparisonTitle: "SEO, AEO, GEO and MCP: what is the difference?",
    comparison: [
      { name: "SEO", purpose: "Be found", meaning: "Optimize pages and content for search engines." },
      { name: "AEO / GEO", purpose: "Be understood", meaning: "Make information clear and useful for answer engines and generative AI systems." },
      { name: "MCP", purpose: "Enable action", meaning: "Let a compatible assistant query or use specifically authorized tools." },
    ],
    owner: {
      title: "For homeowners: less searching, more relevance",
      paragraphs: [
        "Choosing a contractor is about more than selecting the first result, the highest star rating or the nearest company. The nature of the work, service territory, qualifications, preferences and genuine availability all matter.",
        "UNPRO aims to connect those criteria to a personalized recommendation. Clara helps homeowners clarify their project and move towards an exclusive appointment, rather than passing the same request to competing contractors.",
        "You do not have to wait for the MCP connector. You can already start a conversation on UNPRO.CA.",
      ],
    },
    pro: {
      title: "For contractors: a new discovery channel",
      paragraphs: [
        "A well-documented professional profile describes actual services, service areas, qualifications and project preferences. This structured information can help UNPRO evaluate a business’s eligibility and compatibility.",
        "With MCP, the objective is to let compatible external assistants query UNPRO’s matching engine when a homeowner expresses a relevant need. Selection is tied to the project and verification criteria, not the purchase of a ranking.",
        "UNPRO’s $350 CAD activation plus tax includes a profile and 12 months of AI presence on UNPRO. Appointment plans are separate. Activation does not guarantee a recommendation by ChatGPT, Claude or another external assistant, or automatic installation of the connector.",
      ],
    },
    security: {
      title: "Privacy, verification and homeowner control",
      paragraphs: [
        "The planned integration separates consumer tools from internal administrative functions. Access to personal properties must be authenticated and authorized; only information needed for selection and matching is used.",
        "A published profile does not establish eligibility for every project. UNPRO applies its matching and verification criteria, including required licences in Québec. Availability and booking confirmations must never be invented.",
        "MCP does not automatically give access to your documents, calendar, contacts or account. Each integration must respect its own access limits, permissions and security rules.",
      ],
    },
    tech: {
      title: "For developers and partners: standardized integration",
      paragraphs: [
        "The MCP server exposes tools and their input schemas. The MCP client, within a compatible application, sends authorized requests and interprets the results. Implementations can include authentication and per-user access controls.",
        "UNPRO is preparing a consumer scope focused on helping homeowners select a professional and continue with Clara. Each platform connection, its review process, usage limits and real booking workflow must be verified before public distribution. No public UNPRO MCP endpoint is announced on this page.",
      ],
    },
    faqTitle: "Frequently asked questions about MCP and UNPRO",
    faq: [
      { q: "Is MCP an artificial intelligence?", a: "No. Model Context Protocol is a communication protocol. A compatible AI application can use it to access authorized tools and resources." },
      { q: "Does MCP replace SEO?", a: "No. SEO helps a website be discovered; AEO and GEO structure content and answers. MCP complements those approaches by enabling connected tools." },
      { q: "Can I install UNPRO MCP in ChatGPT or Claude today?", a: "Not yet. UNPRO’s consumer connector is in development. Availability depends on technical validation and each platform’s rules. You can use Clara directly on UNPRO.CA." },
      { q: "Can MCP automatically book an appointment with a contractor?", a: "An MCP tool could contribute to an authorized booking workflow. In the planned UNPRO integration, an assistant can obtain a matching preview, then the homeowner continues with Clara to check slots and confirm the appointment." },
      { q: "Do I have to pay to make ChatGPT recommend my company?", a: "No. UNPRO activation covers a profile and AI presence on UNPRO. No payment guarantees an external assistant will select or cite your business." },
      { q: "What if no eligible contractor is available?", a: "The system must not invent a recommendation or appointment slot. Clara can continue qualification and help you consider next steps for your project." },
      { q: "Does MCP give full access to my UNPRO account?", a: "No. Access depends on authentication, permissions and authorized tools. The planned consumer connector does not give access to administrative tools or other users’ private data." },
    ],
    sourceTitle: "Reference documentation",
    relatedTitle: "Explore UNPRO",
    related: [
      { path: "/conversation", label: "Clara — discuss my renovation project" },
      { path: "/entrepreneurs", label: "Create my UNPRO professional presence" },
      { path: "/visibilite-ia-entrepreneurs", label: "Understand AI visibility for contractors" },
      { path: "/pourquoi-pas-trois-soumissions", label: "Why UNPRO prioritizes exclusive appointments" },
    ],
  },
};
export const mcpOpposite = (lang: McpLang): McpLang => lang === "fr" ? "en" : "fr";

export const mcpActionHref = (path: "/conversation" | "/entrepreneurs", lang: McpLang) => path + "?utm_source=mcp_page&utm_medium=organic&lang=" + lang;
