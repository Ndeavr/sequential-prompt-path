/** One editorial source for the contractor marketing guides: React pages, crawlable snapshots, FAQ schema, sitemap and AI corpus. */
export type GuideLang = "fr" | "en";
export type GuideId = "roas" | "cpa" | "cac" | "roi" | "conversion";
export const MARKETING_GUIDE_ORDER: GuideId[] = ["roas", "cpa", "cac", "roi", "conversion"];
export const MARKETING_GUIDES_PUBLISHED = "2026-12-29";

export const MARKETING_GUIDE_PATHS: Record<GuideId, Record<GuideLang, string>> = {
  roas: { fr: "/entrepreneurs/marketing/roas", en: "/en/contractors/marketing/roas" },
  cpa: { fr: "/entrepreneurs/marketing/cpa", en: "/en/contractors/marketing/cpa" },
  cac: { fr: "/entrepreneurs/marketing/cac", en: "/en/contractors/marketing/cac" },
  roi: { fr: "/entrepreneurs/marketing/roi", en: "/en/contractors/marketing/roi" },
  conversion: { fr: "/entrepreneurs/marketing/taux-de-conversion", en: "/en/contractors/marketing/conversion-rate" },
};

/** Contextual link shown on the other guides and on /entrepreneurs. */
export const MARKETING_GUIDE_LINKS: Record<GuideId, Record<GuideLang, { label: string; context: string }>> = {
  roas: {
    fr: { label: "Calculer mon ROAS", context: "Revenus attribués à la publicité pour chaque dollar d’annonces." },
    en: { label: "Calculate my ROAS", context: "Revenue attributed to advertising for every ad dollar." },
  },
  cpa: {
    fr: { label: "Calculer mon CPA", context: "Dépense publicitaire pour chaque demande, rendez-vous ou client." },
    en: { label: "Calculate my CPA", context: "Ad spend for each inquiry, appointment or customer." },
  },
  cac: {
    fr: { label: "Calculer mon CAC", context: "Coût complet pour gagner un nouveau client, temps de vente compris." },
    en: { label: "Calculate my CAC", context: "Full cost of winning a new customer, sales time included." },
  },
  roi: {
    fr: { label: "Calculer mon ROI marketing", context: "Ce qu’il reste après les coûts du chantier et de l’acquisition." },
    en: { label: "Calculate my marketing ROI", context: "What is left after job costs and acquisition costs." },
  },
  conversion: {
    fr: { label: "Calculer mon taux de conversion", context: "Où les demandes se perdent entre le premier contact et le contrat." },
    en: { label: "Calculate my conversion rate", context: "Where inquiries are lost between first contact and contract." },
  },
};

export interface GuideSection { id: string; title: string; paragraphs: string[]; points?: [string, string][] }
export interface GuideCopy {
  title: string; description: string; h1: string; intro: string; eyebrow: string;
  calculatorTitle: string; calculatorIntro: string;
  formulaTitle: string; formula: string; formulaExample: string;
  sections: GuideSection[];
  faq: [string, string][];
}

const activation = {
  fr: ["Que comprend l’activation UNPRO?", "Le paiement unique de 350\u00a0$\u00a0CA plus taxes comprend votre profil et 12 mois de présence IA sur UNPRO. L’activation de base ne comprend aucun nombre de rendez-vous. Les plans de rendez-vous sont distincts; leurs prix, leurs droits et leurs conditions sont présentés avant tout engagement."] as [string, string],
  en: ["What does UNPRO activation include?", "A one-time CAD $350 payment plus taxes includes your business profile and 12 months of AI presence on UNPRO. The base activation includes no appointment volume. Appointment plans are separate; their pricing, entitlements and terms are shown before any commitment."] as [string, string],
};

export const MARKETING_GUIDE_COPY: Record<Exclude<GuideId, "roas">, Record<GuideLang, GuideCopy>> = {
  cpa: {
    fr: {
      title: "Calcul du CPA\u00a0: coût par demande, rendez-vous ou client | UNPRO",
      description: "Calculez votre coût par action (CPA)\u00a0: coût par demande, par rendez-vous réalisé et par client. Calculateur gratuit, et différence entre CPA, CPL et CAC.",
      h1: "Calcul du CPA\u00a0: combien coûte chaque demande, chaque rendez-vous, chaque client?",
      intro: "Le coût par action (CPA) ne veut rien dire tant que l’action n’est pas nommée. Un formulaire rempli, un rendez-vous réalisé et un contrat signé n’ont pas la même valeur. Choisissez l’action qui compte pour votre entreprise, puis mesurez ce que la publicité dépense pour l’obtenir.",
      eyebrow: "Coût par action · Entrepreneurs",
      calculatorTitle: "Calculateur de CPA",
      calculatorIntro: "Choisissez l’action mesurée, puis remplacez l’exemple fictif par les chiffres d’une même campagne et d’une même période.",
      formulaTitle: "Formule",
      formula: "CPA = dépenses publicitaires ÷ nombre d’actions obtenues",
      formulaExample: "Exemple fictif\u00a0: 2\u00a0000\u00a0$ d’annonces pour 20 rendez-vous réalisés = 100\u00a0$ par rendez-vous. Les mêmes 2\u00a0000\u00a0$ donnent 50\u00a0$ par demande et 400\u00a0$ par client.",
      sections: [
        { id: "definition", title: "Qu’est-ce que le CPA?", paragraphs: [
          "Le CPA, ou coût par action, divise une dépense publicitaire par le nombre de fois où une action précise a été obtenue. Les plateformes publicitaires parlent souvent de «\u00a0conversion\u00a0»\u00a0: c’est vous qui décidez de ce qu’elle désigne.",
          "En rénovation, trois actions reviennent le plus souvent\u00a0: la demande reçue, le rendez-vous réellement tenu et le nouveau client. Plus l’action est proche du contrat, plus le CPA est élevé, et plus il est utile pour décider.",
        ] },
        { id: "action", title: "Quelle action choisir?", paragraphs: [
          "Choisissez l’action la plus proche du revenu que vous pouvez compter de façon fiable. Si vous suivez vos rendez-vous dans un agenda, le coût par rendez-vous réalisé est un bon point de départ.",
        ], points: [
          ["Coût par demande (CPL)", "Utile pour comparer des annonces entre elles. Fragile\u00a0: une demande hors territoire, en double ou injoignable compte autant qu’une bonne."],
          ["Coût par rendez-vous réalisé", "Écarte les demandes sans suite et les absences. C’est souvent l’indicateur le plus parlant pour une entreprise qui se déplace."],
          ["Coût publicitaire par client", "Relie la publicité au contrat. Il demande de suivre chaque client jusqu’à sa source, sans l’attribuer deux fois."],
        ] },
        { id: "difference", title: "CPA, CPL et CAC\u00a0: ne pas confondre", paragraphs: [
          "Le CPL est un CPA dont l’action est la demande. Le CPA par client, lui, ne compte que la publicité. Le CAC ajoute tout ce que l’acquisition coûte vraiment\u00a0: outils, agence, qualification, temps de vente et déplacements.",
          "Un CPA par client de 400\u00a0$ peut donc cacher un CAC de 800\u00a0$. Le CPA sert à piloter des campagnes; le CAC sert à savoir si l’acquisition est rentable.",
        ] },
        { id: "lecture", title: "Comment lire et améliorer votre CPA", paragraphs: [
          "Un CPA bas n’est pas un objectif en soi. Une campagne peut produire des demandes à 30\u00a0$ qui ne mènent à aucun contrat, et une autre des demandes à 100\u00a0$ qui en mènent à plusieurs. Comparez toujours le CPA de l’action la plus proche du contrat.",
        ], points: [
          ["Mesurez la même cohorte.", "Les demandes de mars se comparent aux rendez-vous et aux clients issus de ces mêmes demandes, pas à ceux du mois."],
          ["Précisez le projet avant le déplacement.", "Spécialité, territoire, échéancier et budget approximatif\u00a0: une demande mieux qualifiée fait baisser le coût par rendez-vous utile."],
          ["Testez une hypothèse à la fois.", "Le scénario du calculateur montre ce que deviendrait le CPA avec plus d’actions pour la même dépense. C’est une hypothèse, pas une prévision."],
        ] },
      ],
      faq: [
        ["Qu’est-ce qu’un bon CPA pour un entrepreneur en rénovation?", "Il n’existe pas de seuil universel. Un CPA acceptable dépend de l’action mesurée, de la valeur moyenne de vos contrats, de votre marge et de votre taux de conversion. Comparez-le à ce qu’un client vous rapporte, pas à la moyenne d’un autre métier."],
        ["Quelle est la différence entre CPA et CPL?", "Le CPL est le coût par demande reçue. Le CPA est plus général\u00a0: il mesure le coût de l’action que vous définissez, par exemple un rendez-vous réalisé ou un nouveau client."],
        ["Le CPA par client est-il mon coût d’acquisition?", "Non. Le CPA par client ne compte que la dépense publicitaire. Le coût d’acquisition client (CAC) ajoute les outils, les honoraires, la qualification, le temps de vente et les déplacements attribuables à la même cohorte."],
        ["Que se passe-t-il si je n’ai obtenu aucune action?", "Le CPA n’est pas calculable\u00a0: on ne divise pas par zéro. La dépense reste réelle, et le calculateur l’indique au lieu d’afficher un résultat trompeur."],
        activation.fr,
      ],
    },
    en: {
      title: "CPA calculation: cost per inquiry, appointment or customer | UNPRO",
      description: "Calculate your cost per action (CPA): cost per inquiry, per attended appointment and per customer. Free calculator, plus how CPA, CPL and CAC differ.",
      h1: "CPA calculation: what does each inquiry, appointment and customer cost?",
      intro: "Cost per action (CPA) means nothing until the action is named. A completed form, an attended appointment and a signed contract are not worth the same. Choose the action that matters to your business, then measure what advertising spends to get it.",
      eyebrow: "Cost per action · Contractors",
      calculatorTitle: "CPA calculator",
      calculatorIntro: "Choose the action you measure, then replace the illustration with figures from one campaign and one period.",
      formulaTitle: "Formula",
      formula: "CPA = advertising spend ÷ number of actions obtained",
      formulaExample: "Illustration: $2,000 in ads for 20 attended appointments = $100 per appointment. The same $2,000 gives $50 per inquiry and $400 per customer.",
      sections: [
        { id: "definition", title: "What is CPA?", paragraphs: [
          "CPA, or cost per action, divides advertising spend by the number of times a specific action was obtained. Ad platforms often call it a “conversion”: you decide what that word covers.",
          "In home services, three actions come up most: the inquiry received, the appointment actually held and the new customer. The closer the action is to the contract, the higher the CPA, and the more useful it is for decisions.",
        ] },
        { id: "action", title: "Which action should you choose?", paragraphs: [
          "Choose the action closest to revenue that you can count reliably. If you track appointments in a calendar, cost per attended appointment is a sound starting point.",
        ], points: [
          ["Cost per inquiry (CPL)", "Useful for comparing ads with each other. Fragile: an out-of-area, duplicate or unreachable inquiry counts as much as a good one."],
          ["Cost per attended appointment", "Leaves out dead-end inquiries and no-shows. Often the most telling metric for a business that travels to the customer."],
          ["Ad cost per customer", "Ties advertising to the contract. It requires tracing each customer to a source without crediting it twice."],
        ] },
        { id: "difference", title: "CPA, CPL and CAC: keep them apart", paragraphs: [
          "CPL is a CPA whose action is the inquiry. CPA per customer counts advertising only. CAC adds everything acquisition really costs: tools, agency, qualification, sales time and travel.",
          "A $400 CPA per customer can therefore hide an $800 CAC. CPA steers campaigns; CAC tells you whether acquisition is profitable.",
        ] },
        { id: "reading", title: "How to read and improve your CPA", paragraphs: [
          "A low CPA is not a goal in itself. One campaign can produce $30 inquiries that lead to no contract, another $100 inquiries that lead to several. Always compare the CPA of the action closest to the contract.",
        ], points: [
          ["Measure the same cohort.", "March inquiries are compared with the appointments and customers that came from those inquiries, not with the month's totals."],
          ["Clarify the project before travelling.", "Trade, service area, timeline and approximate budget: a better-qualified inquiry lowers the cost per useful appointment."],
          ["Test one hypothesis at a time.", "The calculator scenario shows what CPA would become with more actions for the same spend. It is a hypothesis, not a forecast."],
        ] },
      ],
      faq: [
        ["What is a good CPA for a contractor?", "There is no universal threshold. An acceptable CPA depends on the action measured, your average job value, your margin and your conversion rate. Compare it with what a customer brings you, not with another trade's average."],
        ["What is the difference between CPA and CPL?", "CPL is the cost per inquiry received. CPA is broader: it measures the cost of the action you define, such as an attended appointment or a new customer."],
        ["Is CPA per customer my acquisition cost?", "No. CPA per customer counts advertising spend only. Customer acquisition cost (CAC) adds tools, fees, qualification, sales time and travel attributable to the same cohort."],
        ["What if I obtained no action at all?", "CPA cannot be calculated: you cannot divide by zero. The spending is still real, and the calculator says so instead of showing a misleading result."],
        activation.en,
      ],
    },
  },
  cac: {
    fr: {
      title: "Calcul du CAC\u00a0: coût d’acquisition client en rénovation | UNPRO",
      description: "Calculez votre coût d’acquisition client (CAC) complet\u00a0: publicité, outils, agence, temps de vente et déplacements. Calculateur gratuit pour entrepreneurs.",
      h1: "Calcul du CAC\u00a0: ce que coûte vraiment un nouveau client",
      intro: "La facture publicitaire n’est qu’une partie du coût d’un client. Le coût d’acquisition client (CAC) additionne tout ce que vous engagez pour le gagner, y compris vos heures de soumission et vos déplacements, puis le divise par les clients réellement obtenus.",
      eyebrow: "Coût d’acquisition client · Entrepreneurs",
      calculatorTitle: "Calculateur de CAC",
      calculatorIntro: "Inscrivez les coûts d’une même période et les nouveaux clients issus de cette période. Laissez à zéro ce qui ne s’applique pas.",
      formulaTitle: "Formule",
      formula: "CAC = coûts d’acquisition attribuables ÷ nouveaux clients de la même cohorte",
      formulaExample: "Exemple fictif\u00a0: 2\u00a0000\u00a0$ d’annonces + 2\u00a0000\u00a0$ d’autres coûts = 4\u00a0000\u00a0$. Avec 5 nouveaux clients, le CAC est de 800\u00a0$, soit le double du coût publicitaire par client.",
      sections: [
        { id: "definition", title: "Qu’est-ce que le CAC?", paragraphs: [
          "Le CAC, ou coût d’acquisition client, répond à une question simple\u00a0: combien l’entreprise a-t-elle dépensé, en argent et en temps, pour chaque nouveau client gagné?",
          "Il se calcule sur une cohorte\u00a0: les coûts d’une période et les clients que cette période a produits. Un client signé en avril à la suite d’une demande de février appartient à la cohorte de février.",
        ] },
        { id: "couts", title: "Quels coûts inclure?", paragraphs: [
          "Incluez ce que vous n’auriez pas dépensé sans chercher de nouveaux clients. Excluez les coûts de réalisation du chantier\u00a0: ils entrent dans la marge, pas dans l’acquisition.",
        ], points: [
          ["Publicité", "Annonces en ligne, imprimés, affichage, commandites."],
          ["Outils", "Logiciel de suivi des clients, numéro de suivi d’appels, site Web, abonnements liés à la prospection."],
          ["Agence et sous-traitance", "Honoraires de gestion, création d’annonces, rédaction."],
          ["Qualification", "Temps ou service pour répondre, rappeler et trier les demandes."],
          ["Temps de vente", "Visites, prises de mesures, soumissions et relances, au coût horaire réel de la personne."],
          ["Déplacements", "Kilométrage et temps de route avant contrat, y compris pour les visites sans suite."],
        ] },
        { id: "difference", title: "CAC, CPA et ROAS\u00a0: trois lectures", paragraphs: [
          "Le CPA mesure ce que la publicité dépense pour une action. Le ROAS compare les revenus aux dépenses publicitaires. Le CAC, lui, est un coût complet par client\u00a0: c’est le seul des trois qui inclut votre temps.",
          "Pour une petite équipe, le temps de vente pèse souvent autant que la publicité. Le calculateur affiche la part du CAC qui ne vient pas des annonces, afin de voir où agir.",
        ] },
        { id: "reduire", title: "Comment réduire son CAC sans couper la publicité", paragraphs: [
          "Réduire le CAC ne veut pas dire dépenser moins. On peut aussi gagner plus de clients avec les mêmes coûts, ou éviter les coûts qui ne mènent nulle part.",
        ], points: [
          ["Éviter les visites sans compatibilité.", "Chaque déplacement pour un projet hors spécialité ou hors budget s’ajoute au coût des clients que vous gagnez."],
          ["Regrouper les rendez-vous par secteur.", "Moins de route par visite, donc moins de temps de vente par client."],
          ["Suivre le CAC par service.", "Une salle de bains et une toiture n’ont ni le même cycle de vente ni la même marge."],
          ["Comparer au revenu par client.", "Un CAC de 800\u00a0$ se juge par rapport à la contribution d’un contrat, pas dans l’absolu."],
        ] },
      ],
      faq: [
        ["Comment calculer le coût d’acquisition client?", "Additionnez tous les coûts d’acquisition attribuables à une période\u00a0: publicité, outils, agence, qualification, temps de vente et déplacements. Divisez ensuite par le nombre de nouveaux clients issus de cette même période."],
        ["Faut-il compter mon propre temps dans le CAC?", "Oui. Les heures passées en visites, en soumissions et en relances ont un coût, même si vous ne vous versez pas de salaire horaire. Utilisez le montant qu’il faudrait payer pour faire faire ce travail."],
        ["Quelle est la différence entre CAC et CPA?", "Le CPA divise la dépense publicitaire par une action définie. Le CAC divise tous les coûts d’acquisition par les nouveaux clients. Le CAC est donc égal ou supérieur au coût publicitaire par client."],
        ["Que faire si aucun client n’a été gagné?", "Le CAC par client n’est pas calculable. Le coût total demeure réel\u00a0: le calculateur l’affiche et indique que le ratio ne peut pas être établi."],
        activation.fr,
      ],
    },
    en: {
      title: "CAC calculation: customer acquisition cost for contractors | UNPRO",
      description: "Calculate your full customer acquisition cost (CAC): advertising, tools, agency, qualification, sales time and travel. Free calculator for contractors.",
      h1: "CAC calculation: what a new customer really costs",
      intro: "The advertising invoice is only part of what a customer costs. Customer acquisition cost (CAC) adds up everything you commit to win one, including quoting hours and travel, then divides it by the customers actually won.",
      eyebrow: "Customer acquisition cost · Contractors",
      calculatorTitle: "CAC calculator",
      calculatorIntro: "Enter the costs of one period and the new customers that came from that period. Leave at zero whatever does not apply.",
      formulaTitle: "Formula",
      formula: "CAC = attributable acquisition costs ÷ new customers from the same cohort",
      formulaExample: "Illustration: $2,000 in ads + $2,000 in other costs = $4,000. With 5 new customers, CAC is $800, twice the ad cost per customer.",
      sections: [
        { id: "definition", title: "What is CAC?", paragraphs: [
          "CAC, or customer acquisition cost, answers a simple question: how much did the business spend, in money and in time, for each new customer won?",
          "It is calculated on a cohort: the costs of a period and the customers that period produced. A customer signed in April from a February inquiry belongs to the February cohort.",
        ] },
        { id: "costs", title: "Which costs belong in CAC?", paragraphs: [
          "Include what you would not have spent without looking for new customers. Leave out job delivery costs: they belong to margin, not to acquisition.",
        ], points: [
          ["Advertising", "Online ads, print, signage, sponsorships."],
          ["Tools", "Customer tracking software, call tracking number, website, prospecting subscriptions."],
          ["Agency and outsourcing", "Management fees, ad creation, copywriting."],
          ["Qualification", "Time or service spent answering, calling back and sorting inquiries."],
          ["Sales time", "Site visits, measurements, quotes and follow-ups, at the person's real hourly cost."],
          ["Travel", "Mileage and road time before the contract, including visits that go nowhere."],
        ] },
        { id: "difference", title: "CAC, CPA and ROAS: three readings", paragraphs: [
          "CPA measures what advertising spends for an action. ROAS compares revenue with ad spend. CAC is a full cost per customer: the only one of the three that includes your time.",
          "For a small team, sales time often weighs as much as advertising. The calculator shows the share of CAC that does not come from ads, so you can see where to act.",
        ] },
        { id: "reduce", title: "How to lower CAC without cutting advertising", paragraphs: [
          "Lowering CAC does not have to mean spending less. You can also win more customers at the same cost, or avoid costs that lead nowhere.",
        ], points: [
          ["Avoid visits with no fit.", "Every trip for a project outside your trade or budget range is added to the cost of the customers you do win."],
          ["Group appointments by area.", "Less road time per visit, so less sales time per customer."],
          ["Track CAC by service.", "A bathroom and a roof do not share the same sales cycle or margin."],
          ["Compare it with revenue per customer.", "An $800 CAC is judged against the contribution of a contract, not in isolation."],
        ] },
      ],
      faq: [
        ["How do you calculate customer acquisition cost?", "Add every acquisition cost attributable to a period: advertising, tools, agency, qualification, sales time and travel. Then divide by the number of new customers that came from that same period."],
        ["Should I count my own time in CAC?", "Yes. Hours spent on visits, quotes and follow-ups have a cost even if you do not pay yourself by the hour. Use what it would cost to have someone else do that work."],
        ["What is the difference between CAC and CPA?", "CPA divides advertising spend by a defined action. CAC divides all acquisition costs by new customers. CAC is therefore equal to or higher than ad cost per customer."],
        ["What if no customer was won?", "CAC per customer cannot be calculated. The total cost is still real: the calculator shows it and states that the ratio cannot be established."],
        activation.en,
      ],
    },
  },
  roi: {
    fr: {
      title: "Calcul du ROI marketing\u00a0: rentabilité réelle en rénovation | UNPRO",
      description: "Calculez le ROI de votre marketing à partir des revenus réalisés, de votre marge et de vos coûts d’acquisition. Calculateur gratuit et différence avec le ROAS.",
      h1: "Calcul du ROI marketing\u00a0: que reste-t-il après le chantier et l’acquisition?",
      intro: "Le ROI marketing ne compare pas des revenus à une dépense\u00a0: il mesure ce qu’il reste une fois payés les coûts directs des chantiers et tous les coûts d’acquisition. C’est l’indicateur qui dit si votre marketing ajoute de l’argent à l’entreprise ou en retire.",
      eyebrow: "Retour sur investissement · Entrepreneurs",
      calculatorTitle: "Calculateur de ROI marketing",
      calculatorIntro: "Utilisez les revenus réellement réalisés d’une cohorte, hors taxes, et non le total des soumissions envoyées.",
      formulaTitle: "Formule",
      formula: "ROI marketing = (revenus réalisés × marge sur coûts directs − coûts d’acquisition) ÷ coûts d’acquisition × 100",
      formulaExample: "Exemple fictif\u00a0: 30\u00a0000\u00a0$ de revenus à 30\u00a0% de marge = 9\u00a0000\u00a0$ de contribution. Moins 4\u00a0000\u00a0$ d’acquisition, il reste 5\u00a0000\u00a0$, soit un ROI de 125\u00a0%.",
      sections: [
        { id: "definition", title: "Qu’est-ce que le ROI marketing?", paragraphs: [
          "Le ROI, ou retour sur investissement, compare un gain net à la somme investie pour l’obtenir. Appliqué au marketing, le gain net est la contribution des contrats gagnés, moins ce que leur acquisition a coûté.",
          "Le résultat présenté ici est une contribution nette avant frais fixes et impôts. Il ne remplace pas vos états financiers\u00a0: il isole l’effet du marketing sur une cohorte de clients.",
        ] },
        { id: "marge", title: "Pourquoi la marge change tout", paragraphs: [
          "Un contrat de 6\u00a0000\u00a0$ ne laisse pas 6\u00a0000\u00a0$. Après les matériaux, la main-d’œuvre directe et les autres coûts variables, il reste la marge sur coûts directs. C’est elle qui paie l’acquisition.",
          "À 30\u00a0% de marge, il faut 13\u00a0333\u00a0$ de revenus réalisés pour couvrir 4\u00a0000\u00a0$ de coûts d’acquisition. En dessous de ce seuil, le marketing coûte plus qu’il ne rapporte, même si les ventes semblent bonnes.",
        ] },
        { id: "difference", title: "ROI, ROI général et ROAS", paragraphs: [
          "Le ROAS divise des revenus par des dépenses publicitaires\u00a0: il ignore les coûts du chantier et les autres coûts d’acquisition. Un ROAS de 7,5× peut correspondre à un ROI de 125\u00a0%, ou à une perte si la marge est faible.",
          "Le ROI général d’une entreprise tient compte de tous ses frais, y compris le loyer, l’administration et les véhicules. Le ROI marketing présenté ici s’arrête avant ces frais fixes, pour répondre à une seule question\u00a0: cette acquisition a-t-elle été rentable?",
        ] },
        { id: "lecture", title: "Lire le résultat sans se tromper", paragraphs: [
          "Un ROI de 0\u00a0% signifie que la contribution a tout juste remboursé l’acquisition. Un ROI négatif indique une perte sur la cohorte. Un ROI positif reste à comparer à vos frais fixes.",
        ], points: [
          ["Comptez les revenus réalisés.", "Une soumission acceptée mais non exécutée n’est pas encore un revenu."],
          ["Gardez la même cohorte.", "Revenus et coûts doivent provenir des mêmes demandes."],
          ["Vérifiez votre marge par service.", "Une marge surestimée de quelques points suffit à transformer une perte en gain apparent."],
          ["Comparez des hypothèses.", "Le scénario montre le ROI pour un autre niveau de revenus, à coûts identiques. C’est une hypothèse de travail, pas un résultat attendu."],
        ] },
      ],
      faq: [
        ["Comment calculer le ROI d’une campagne marketing?", "Multipliez les revenus réellement réalisés par votre marge sur coûts directs, soustrayez tous les coûts d’acquisition, puis divisez le résultat par ces mêmes coûts d’acquisition et multipliez par 100."],
        ["Quelle est la différence entre ROI et ROAS?", "Le ROAS est un ratio de revenus\u00a0: revenus attribués divisés par dépenses publicitaires. Le ROI marketing est un ratio de gain net\u00a0: il retire d’abord les coûts directs du chantier et tous les coûts d’acquisition."],
        ["Un ROI positif veut-il dire que mon entreprise est rentable?", "Pas nécessairement. Le ROI marketing présenté ici est calculé avant frais fixes et impôts. Il montre que l’acquisition s’est remboursée, pas que l’entreprise dégage un bénéfice net."],
        ["Pourquoi le ROI n’est-il pas calculable sans coûts d’acquisition?", "Le ROI divise un gain par un investissement. Sans coût d’acquisition saisi, il n’y a pas d’investissement à comparer; le calculateur affiche alors la contribution, sans ratio."],
        activation.fr,
      ],
    },
    en: {
      title: "Marketing ROI calculation: real profitability for contractors | UNPRO",
      description: "Calculate your marketing ROI from earned revenue, contribution margin and acquisition costs. Free calculator, plus how ROI differs from ROAS.",
      h1: "Marketing ROI calculation: what is left after the job and the acquisition?",
      intro: "Marketing ROI does not compare revenue with spending: it measures what is left once direct job costs and all acquisition costs are paid. It is the metric that says whether your marketing adds money to the business or takes it out.",
      eyebrow: "Return on investment · Contractors",
      calculatorTitle: "Marketing ROI calculator",
      calculatorIntro: "Use the revenue actually earned from one cohort, excluding sales tax, not the total of quotes sent.",
      formulaTitle: "Formula",
      formula: "Marketing ROI = (earned revenue × contribution margin − acquisition costs) ÷ acquisition costs × 100",
      formulaExample: "Illustration: $30,000 in revenue at a 30% margin = $9,000 in contribution. Minus $4,000 in acquisition, $5,000 remains: a 125% ROI.",
      sections: [
        { id: "definition", title: "What is marketing ROI?", paragraphs: [
          "ROI, or return on investment, compares a net gain with the amount invested to obtain it. Applied to marketing, the net gain is the contribution of the jobs won, minus what winning them cost.",
          "The result shown here is a net contribution before overhead and taxes. It does not replace your financial statements: it isolates the effect of marketing on one cohort of customers.",
        ] },
        { id: "margin", title: "Why margin changes everything", paragraphs: [
          "A $6,000 job does not leave $6,000. After materials, direct labour and other variable costs, what remains is the contribution margin. That is what pays for acquisition.",
          "At a 30% margin, it takes $13,333 in earned revenue to cover $4,000 in acquisition costs. Below that threshold, marketing costs more than it brings in, even when sales look good.",
        ] },
        { id: "difference", title: "ROI, overall ROI and ROAS", paragraphs: [
          "ROAS divides revenue by ad spend: it ignores job costs and other acquisition costs. A 7.5× ROAS can correspond to a 125% ROI, or to a loss if the margin is thin.",
          "A company's overall ROI accounts for all its expenses, including rent, administration and vehicles. The marketing ROI shown here stops before that overhead, to answer one question: did this acquisition pay for itself?",
        ] },
        { id: "reading", title: "Reading the result correctly", paragraphs: [
          "A 0% ROI means contribution just repaid acquisition. A negative ROI is a loss on the cohort. A positive ROI still has to be set against your overhead.",
        ], points: [
          ["Count earned revenue.", "An accepted quote that has not been carried out is not revenue yet."],
          ["Keep the same cohort.", "Revenue and costs must come from the same inquiries."],
          ["Check your margin by service.", "Overstating margin by a few points is enough to turn a loss into an apparent gain."],
          ["Compare hypotheses.", "The scenario shows ROI at another revenue level with identical costs. It is a working hypothesis, not an expected result."],
        ] },
      ],
      faq: [
        ["How do you calculate the ROI of a marketing campaign?", "Multiply the revenue actually earned by your contribution margin, subtract all acquisition costs, then divide the result by those same acquisition costs and multiply by 100."],
        ["What is the difference between ROI and ROAS?", "ROAS is a revenue ratio: attributed revenue divided by ad spend. Marketing ROI is a net gain ratio: it first removes direct job costs and all acquisition costs."],
        ["Does a positive ROI mean my business is profitable?", "Not necessarily. The marketing ROI shown here is calculated before overhead and taxes. It shows that acquisition paid for itself, not that the business earns a net profit."],
        ["Why can ROI not be calculated without acquisition costs?", "ROI divides a gain by an investment. With no acquisition cost entered, there is no investment to compare; the calculator then shows the contribution without a ratio."],
        activation.en,
      ],
    },
  },
  conversion: {
    fr: {
      title: "Calcul du taux de conversion\u00a0: demandes, rendez-vous, clients | UNPRO",
      description: "Calculez votre taux de conversion à chaque étape\u00a0: des demandes aux rendez-vous réalisés, puis aux nouveaux clients. Calculateur gratuit pour entrepreneurs.",
      h1: "Calcul du taux de conversion\u00a0: où se perdent vos demandes?",
      intro: "Entre le premier contact et le contrat, chaque étape laisse échapper des occasions. Le taux de conversion mesure la part qui passe d’une étape à la suivante. Le calculer étape par étape montre où agir avant d’acheter plus de demandes.",
      eyebrow: "Taux de conversion · Entrepreneurs",
      calculatorTitle: "Calculateur de taux de conversion",
      calculatorIntro: "Inscrivez les contacts d’une période, puis les rendez-vous réalisés et les clients issus de ces mêmes contacts.",
      formulaTitle: "Formule",
      formula: "Taux de conversion = conversions ÷ nombre à l’étape précédente × 100",
      formulaExample: "Exemple fictif\u00a0: 40 contacts, 20 rendez-vous réalisés, 5 nouveaux clients. Soit 50\u00a0% des contacts en rendez-vous, 25\u00a0% des rendez-vous en clients et 12,5\u00a0% de bout en bout.",
      sections: [
        { id: "definition", title: "Qu’est-ce qu’un taux de conversion?", paragraphs: [
          "Un taux de conversion est une proportion\u00a0: sur 100 personnes arrivées à une étape, combien franchissent la suivante? Il n’a de sens que si l’étape de départ et l’étape d’arrivée sont nommées.",
          "Un taux global de 12,5\u00a0% ne dit pas si le problème vient des rendez-vous qui ne se tiennent pas ou des soumissions qui ne se signent pas. Deux taux par étape le disent.",
        ] },
        { id: "etapes", title: "Les trois étapes à suivre", paragraphs: [
          "Gardez un tunnel simple, que vous pouvez compter sans outil complexe.",
        ], points: [
          ["Contacts", "Personnes uniques qui ont demandé quelque chose\u00a0: appel, formulaire, message. Retirez les doublons et les sollicitations."],
          ["Rendez-vous réalisés", "Rencontres qui ont réellement eu lieu. Un rendez-vous pris puis manqué n’en fait pas partie."],
          ["Nouveaux clients", "Contrats conclus à la suite de ces rendez-vous, dans la même cohorte."],
        ] },
        { id: "fuites", title: "Trouver la fuite la plus coûteuse", paragraphs: [
          "Comptez les occasions perdues à chaque étape, pas seulement les pourcentages. Perdre 20 contacts avant le rendez-vous et 15 rendez-vous avant le contrat ne se corrige pas de la même façon.",
          "Avant le rendez-vous, la perte vient surtout du délai de réponse, des demandes hors territoire ou hors spécialité et des absences. Après le rendez-vous, elle tient davantage à la compatibilité du projet, au budget et au suivi de la soumission.",
        ] },
        { id: "objectif", title: "Fixer un objectif dans les limites de votre capacité", paragraphs: [
          "Un meilleur taux ne sert à rien si vous ne pouvez pas tenir les rendez-vous. Le scénario du calculateur applique un taux hypothétique à vos contacts, puis le plafonne à votre capacité déclarée.",
          "Le résultat est une hypothèse de travail\u00a0: il suppose que votre taux de signature reste le même, ce que rien ne garantit. Il sert à choisir où concentrer vos efforts, pas à prédire vos ventes.",
        ], points: [
          ["Répondre plus vite.", "Un rappel rapide augmente la part des contacts qui acceptent une rencontre."],
          ["Confirmer la veille.", "Un rappel réduit les absences sans ajouter de contacts."],
          ["Qualifier avant la visite.", "Moins de rendez-vous, mais une plus grande part qui devient un contrat."],
        ] },
      ],
      faq: [
        ["Comment calculer un taux de conversion?", "Divisez le nombre de conversions par le nombre de personnes à l’étape précédente, puis multipliez par 100. Par exemple, 20 rendez-vous réalisés pour 40 contacts donnent 50\u00a0%."],
        ["Quel est un bon taux de conversion en rénovation?", "Il n’existe pas de seuil universel. Le taux varie selon le métier, la taille des projets, la source des demandes et la façon de les qualifier. Comparez plutôt vos propres périodes entre elles."],
        ["Faut-il viser le taux le plus élevé possible?", "Non. Un taux de rendez-vous très élevé peut signifier que vous vous déplacez pour des projets peu compatibles. Ce qui compte est la part des contacts qui devient un contrat rentable, dans les limites de votre capacité."],
        ["Que se passe-t-il si une étape est à zéro?", "Le taux de l’étape suivante n’est pas calculable, puisqu’il n’y a rien à diviser. Le calculateur l’indique plutôt que d’afficher 0\u00a0% ou une erreur."],
        activation.fr,
      ],
    },
    en: {
      title: "Conversion rate calculation: inquiries, appointments, customers | UNPRO",
      description: "Calculate your conversion rate at each step: from inquiries to attended appointments, then to new customers. Free calculator for home services contractors.",
      h1: "Conversion rate calculation: where are your inquiries lost?",
      intro: "Between first contact and contract, every step lets opportunities slip away. Conversion rate measures the share that moves from one step to the next. Calculating it step by step shows where to act before buying more inquiries.",
      eyebrow: "Conversion rate · Contractors",
      calculatorTitle: "Conversion rate calculator",
      calculatorIntro: "Enter the contacts of one period, then the attended appointments and customers that came from those same contacts.",
      formulaTitle: "Formula",
      formula: "Conversion rate = conversions ÷ number at the previous step × 100",
      formulaExample: "Illustration: 40 contacts, 20 attended appointments, 5 new customers. That is 50% of contacts to appointments, 25% of appointments to customers and 12.5% end to end.",
      sections: [
        { id: "definition", title: "What is a conversion rate?", paragraphs: [
          "A conversion rate is a proportion: out of 100 people who reach a step, how many move to the next? It only makes sense when the starting step and the arrival step are named.",
          "An overall rate of 12.5% does not say whether the problem is appointments that are not held or quotes that are not signed. Two step rates do.",
        ] },
        { id: "steps", title: "The three steps to track", paragraphs: [
          "Keep a simple funnel that you can count without complex tools.",
        ], points: [
          ["Contacts", "Unique people who asked for something: a call, a form, a message. Remove duplicates and solicitations."],
          ["Attended appointments", "Meetings that actually took place. An appointment booked and then missed does not count."],
          ["New customers", "Contracts concluded after those appointments, within the same cohort."],
        ] },
        { id: "leaks", title: "Finding the costliest leak", paragraphs: [
          "Count the opportunities lost at each step, not just the percentages. Losing 20 contacts before the appointment and 15 appointments before the contract are not fixed the same way.",
          "Before the appointment, losses mostly come from response time, out-of-area or out-of-trade inquiries and no-shows. After the appointment, they have more to do with project fit, budget and quote follow-up.",
        ] },
        { id: "target", title: "Setting a target within your capacity", paragraphs: [
          "A better rate is useless if you cannot hold the appointments. The calculator scenario applies a hypothetical rate to your contacts, then caps it at your stated capacity.",
          "The result is a working hypothesis: it assumes your closing rate stays the same, which nothing guarantees. It helps you choose where to focus, not predict your sales.",
        ], points: [
          ["Answer faster.", "A quick call back raises the share of contacts who agree to meet."],
          ["Confirm the day before.", "A reminder reduces no-shows without adding contacts."],
          ["Qualify before the visit.", "Fewer appointments, but a larger share that becomes a contract."],
        ] },
      ],
      faq: [
        ["How do you calculate a conversion rate?", "Divide the number of conversions by the number of people at the previous step, then multiply by 100. For example, 20 attended appointments from 40 contacts give 50%."],
        ["What is a good conversion rate for contractors?", "There is no universal threshold. The rate varies with the trade, project size, inquiry source and how inquiries are qualified. Compare your own periods with each other instead."],
        ["Should I aim for the highest possible rate?", "No. A very high appointment rate can mean you are travelling for projects with little fit. What matters is the share of contacts that becomes a profitable contract, within your capacity."],
        ["What happens if a step is at zero?", "The rate for the next step cannot be calculated, since there is nothing to divide. The calculator says so rather than showing 0% or an error."],
        activation.en,
      ],
    },
  },
};
