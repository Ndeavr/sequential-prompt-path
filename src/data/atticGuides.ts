import { ATTIC_MATERIALS, ATTIC_SOURCES, type AtticLanguage } from "../lib/atticIntelligence";
export type AtticGuideKind = "grant" | "r" | "materials";
export const ATTIC_ROUTES = {
  grant: { fr: "/subventions/renoclimat", en: "/en/renoclimat" },
  r: { fr: "/valeur-r-isolation-entretoit", en: "/en/attic-insulation-r-value" },
  materials: { fr: "/types-isolants-entretoit", en: "/en/attic-insulation-materials" },
} as const;
export interface AtticGuide { title: string; description: string; h1: string; intro: string; sections: { heading: string; text: string }[]; faq: { question: string; answer: string }[] }
const fr: Record<AtticGuideKind, AtticGuide> = {
  grant: {
    title: "Rénoclimat : aide pour l’entretoit et calculateur 2026 | UNPRO",
    description: "Calculez l’aide conditionnelle pour votre entretoit : surface, R actuel et R final. Comparez les isolants, préparez les documents et poursuivez avec Clara.",
    h1: "Rénoclimat : isoler votre entretoit",
    intro: "Un entretoit bien conçu peut améliorer le confort. Estimez l’aide possible, comprenez ce qu’il faut ajouter et préparez votre projet sans choisir un produit à l’aveugle.",
    sections: [
      { heading: "Le nouveau parcours depuis le 1er octobre 2026", text: "Pour un grenier, la nouvelle grille exige au moins 300 pi² isolés, R-20 ajouté et R-60 final. Le calcul est de 1,75 $ par pi² admissible, avec un plafond de 2 000 $ pour une maison et de 5 000 $ pour un duplex, triplex ou immeuble résidentiel à logements multiples. L’aide ne dépasse pas le coût admissible avant taxes. Les autres conditions du guide restent applicables." },
      { heading: "La surface et l’ajout jouent des rôles différents", text: "Le plafond est atteint autour de 1 143 pi² pour une maison et de 2 858 pi² pour un multilogement, arrondis au pied carré entier. Ajouter davantage de pouces ne relève pas ce plafond. Passer de R-51 à R-60 ajoute R-9 : ce n’est pas admissible au nouveau volet, même si la valeur finale atteint R-60." },
      { heading: "Préparer les documents, pas une promesse de versement", text: "L’entrepreneur remplit et signe l’attestation de conformité. Le propriétaire la joint à sa demande, avec les factures et les pièces justificatives requises. Téléchargez le PDF et ouvrez-le dans Adobe Acrobat Reader pour ses champs interactifs, plutôt que dans le navigateur." },
      { heading: "Le calendrier du portail", text: "Au 28 novembre 2026, le Québec annonce le portail pour l’automne 2026 sans date précise confirmée dans la source consultée. Le formulaire d’avis sert à recevoir une notification : ce n’est pas une demande de subvention. Conservez vos documents en attendant. Un dossier de l’ancien programme suit ses propres modalités transitoires; ses délais ne s’appliquent pas automatiquement au nouveau parcours." },
    ],
    faq: [
      { question: "Quand recevrai-je la subvention?", answer: "Après le dépôt d’une demande complète, son analyse et son acceptation par le programme. Aucun délai fixe de versement n’est confirmé ici. Selon le guide, le paiement se fait par chèque envoyé à l’adresse de correspondance du dossier. Le portail a été annoncé pour l’automne 2026, sans date précise confirmée dans la source consultée au 28 novembre 2026." },
      { question: "Qui doit remplir l’attestation de conformité?", answer: "L’entrepreneur remplit et signe l’attestation de conformité des travaux; le propriétaire la joint à sa demande. Téléchargez le PDF et utilisez Adobe Acrobat Reader pour remplir et enregistrer ses champs interactifs." },
      { question: "R-60 garantit-il la subvention?", answer: "Non. Pour le nouveau volet grenier, il faut aussi au moins R-20 ajouté et 300 pi² admissibles, puis respecter toutes les conditions et fournir les preuves demandées. R-60 est une cible du programme, pas une déclaration de minimum universel du Code du bâtiment." },
      { question: "La cellulose est-elle exclue?", answer: "Non. Le calculateur est neutre : cellulose, fibre de verre et laine minérale peuvent être comparées. La solution doit convenir à l’assemblage et aux exigences du programme. La cellulose soufflée se mesure à son épaisseur tassée; le tableau de couverture du fabricant détermine l’épaisseur installée et la densité." },
      { question: "Puis-je additionner automatiquement LogisVert?", answer: "Non. Les programmes et leurs conditions sont distincts. Ce calculateur n’additionne pas une aide LogisVert présumée; faites vérifier les possibilités de cumul pour vos travaux précis." },
      { question: "Le formulaire d’avis est-il ma demande?", answer: "Non. Il sert uniquement à être informé de l’ouverture du portail. La demande d’aide et les pièces justificatives doivent être déposées selon les instructions officielles du programme." },
    ],
  },
  r: {
    title: "Valeur R de l’entretoit : épaisseur et ajout d’isolant | UNPRO",
    description: "Comprenez R actuel + R ajouté = R final. Estimez la résistance thermique selon le matériau et son épaisseur, sans confondre estimation et prescription.",
    h1: "Comprendre la valeur R de votre entretoit",
    intro: "La valeur R exprime la résistance au passage de la chaleur. Plus elle est élevée, plus le matériau résiste — mais la qualité de l’assemblage, l’air et l’humidité comptent aussi.",
    sections: [
      { heading: "R actuel + R ajouté = R final", text: "Un exemple : R-20 actuel et R-40 ajouté donnent R-60 final. Avec R-45 actuel, atteindre R-60 demande R-15, insuffisant pour le minimum d’ajout R-20 du nouveau volet grenier Rénoclimat. Une cible R-65 répond à ces deux seuils, sans garantir l’admissibilité du dossier." },
      { heading: "Mesurer sans inventer", text: "Les valeurs représentatives par pouce du tableau 3-1 de Keeping the Heat In permettent une estimation et une plage. Une épaisseur inégale, un mélange, un isolant comprimé ou humide rendent ce calcul moins fiable. Ne remuez pas une vermiculite soupçonnée : demandez une évaluation spécialisée." },
      { heading: "Les détails qui changent le résultat", text: "Les fuites d’air, les ponts thermiques, les accès et la ventilation influencent l’ensemble. Des taches, de la condensation ou des barrages de glace ne signifient pas automatiquement qu’il faut tout retirer. L’entrepreneur doit distinguer la cause, l’état de l’isolant et les travaux nécessaires." },
      { heading: "La cible n’est pas un code universel", text: "R-60 est la cible finale du nouveau volet grenier Rénoclimat. Les exigences réglementaires dépendent du bâtiment et des travaux. Ce guide ne promet ni conformité automatique ni pourcentage d’économie sur toute la maison." },
    ],
    faq: [
      { question: "Puis-je calculer R avec des centimètres?", answer: "Oui : convertissez l’épaisseur en pouces en divisant les centimètres par 2,54, puis multipliez par le coefficient représentatif. Le résultat reste une estimation avec une plage, pas une valeur vérifiée sur place." },
      { question: "Quelle épaisseur de cellulose faut-il mesurer?", answer: "L’épaisseur tassée. Le tassement, la densité et la couverture du produit font varier l’épaisseur à installer. Utilisez le tableau du fabricant pour le chantier, et non le seul coefficient générique de ce guide." },
      { question: "Un parement réfléchissant fournit-il un R équivalent?", answer: "Pas comme un isolant autonome de même épaisseur. Sa performance dépend notamment de l’espace d’air et de l’assemblage. Aucun coefficient générique n’est attribué ici à une feuille réfléchissante." },
    ],
  },
  materials: {
    title: "Isolants d’entretoit : cellulose, laine, fibre et mousses | UNPRO",
    description: "Comparez les principaux isolants, leurs valeurs R par pouce et leurs limites. Choisissez selon l’assemblage, pas selon une marque préférée.",
    h1: "Comparer les isolants pour votre entretoit",
    intro: "Aucun matériau ne gagne dans toutes les situations. Comparez la performance indicative, l’accès, la densité, la gestion de l’humidité et la conception avant de choisir.",
    sections: [
      { heading: "Soufflé ou matelas : la couverture compte", text: "Les fibres soufflées peuvent suivre les contours du plancher; les matelas demandent un ajustement soigné sans compression ni espaces. Cellulose, fibre de verre et laine minérale restent des choix à examiner selon l’état de l’entretoit. Vérifiez le produit, la densité, la couverture et la hauteur disponible." },
      { heading: "Mousses et panneaux : des assemblages à concevoir", text: "Les polyuréthanes et les panneaux XPS ou EPS ne sont pas des remplacements universels d’une couverture d’isolant au plancher du grenier. Leur emplacement, la continuité air/vapeur, la protection incendie et les interactions avec la toiture doivent être confirmés par un professionnel. Aucun mode d’emploi de pulvérisation n’est proposé ici." },
      { heading: "Avant de remplacer", text: "Un isolant sec et sain n’exige pas nécessairement un retrait complet. Un matériau inconnu, mélangé ou une vermiculite soupçonnée demande une évaluation; un coefficient standard ne peut pas établir sa performance ni sa sécurité. Pour un autre produit, utilisez une valeur documentée du fabricant et faites-la confirmer." },
    ],
    faq: [
      { question: "Le meilleur R par pouce est-il le meilleur choix?", answer: "Non. L’épaisseur n’est qu’un facteur. La compatibilité avec l’assemblage, l’humidité, la sécurité incendie, la couverture et les conditions d’installation doivent être examinées avec l’entrepreneur." },
      { question: "UNPRO favorise-t-elle AttiCat ou exclut-elle la cellulose?", answer: "Non. Le choix de nouvel isolant est « À déterminer avec l’entrepreneur » par défaut. Les matériaux sont présentés sans préférence de marque; la cellulose fait partie de la comparaison." },
      { question: "Les coefficients sont-ils des instructions d’installation?", answer: "Non. Ce sont des moyennes et plages représentatives du tableau 3-1 de Keeping the Heat In. Les fiches techniques, tableaux de couverture, densités et exigences de l’assemblage gouvernent les travaux." },
    ],
  },
};
const en: Record<AtticGuideKind, AtticGuide> = {
  grant: { title: "Rénoclimat attic grant guide and calculator 2026 | UNPRO", description: "Estimate a conditional attic grant using area, existing R and target R. Compare insulation materials, prepare official documents and continue with Clara.", h1: "Rénoclimat: improve your attic insulation", intro: "A well-designed attic can improve comfort. Estimate potential assistance and plan the added insulation without defaulting to a product or brand.",
    sections: [
      { heading: "The new pathway since October 1, 2026", text: "For an attic, the new grid requires at least 300 ft² insulated, R-20 added and a final R-60. Assistance is $1.75 per eligible square foot, capped at $2,000 for a house and $5,000 for a duplex, triplex or multi-unit residential building. It cannot exceed eligible pre-tax cost. All other program conditions still apply." },
      { heading: "Area and added insulation do different jobs", text: "The cap is reached at about 1,143 ft² for a house and 2,858 ft² for a multi-unit building, rounded to whole square feet. Extra inches alone do not raise the cap. Going from R-51 to R-60 adds only R-9 and does not qualify for the new attic pathway." },
      { heading: "Prepare evidence, not a payment promise", text: "The contractor completes and signs the compliance attestation. The owner attaches it to the application with invoices and required evidence. Download the PDF and open its interactive fields in Adobe Acrobat Reader, not a browser." },
      { heading: "Portal timing", text: "As of November 28, 2026, Québec announces the portal for autumn 2026 without a confirmed exact opening date in the consulted source. The notification subscription is not a grant application. Keep your documents meanwhile. Former-program files follow separate transitional rules; their timelines do not automatically apply to this pathway." },
    ], faq: [
      { question: "When will I receive the grant?", answer: "After a complete application is submitted, reviewed and accepted by the program. No fixed payment time is confirmed here. The guide states payment is by cheque mailed to the correspondence address on file. The portal was announced for autumn 2026 with no exact opening date confirmed in the source consulted on November 28, 2026." },
      { question: "Who completes the compliance attestation?", answer: "The contractor completes and signs it; the owner attaches it to the application. Download the PDF and use Adobe Acrobat Reader to fill and save its interactive fields." },
      { question: "Does R-60 guarantee a grant?", answer: "No. The new attic pathway also requires at least R-20 added and 300 eligible ft², plus all other conditions and supporting documents. R-60 is a program target, not a universal building-code minimum." },
      { question: "Is cellulose excluded?", answer: "No. UNPRO neutrally compares cellulose, fiberglass and mineral wool. The solution must suit the assembly and program conditions. Blown cellulose thickness is settled thickness; the manufacturer's coverage chart controls installed depth and density." },
      { question: "Can I automatically add LogisVert assistance?", answer: "No. These programs have separate conditions. This calculator does not add an assumed LogisVert amount. Have eligibility and stacking checked for your specific work." },
      { question: "Is the notification form my application?", answer: "No. It only subscribes you to portal-opening updates. Submit your assistance application and supporting documents according to official program instructions." },
    ] },
  r: { title: "Attic R-value: thickness and added insulation | UNPRO", description: "Understand existing R + added R = final R. Estimate a material's thermal resistance and range without treating a generic coefficient as a specification.", h1: "Understand your attic’s R-value", intro: "R-value describes resistance to heat flow. Higher resistance helps, but air leakage, moisture and assembly quality matter too.",
    sections: [
      { heading: "Existing R + added R = final R", text: "Existing R-20 plus added R-40 gives final R-60. From existing R-45, R-60 needs only R-15, below the new attic grant's R-20 increment. A target of R-65 meets both numerical thresholds, without guaranteeing an approved application." },
      { heading: "Measure without guessing", text: "Keeping the Heat In Table 3-1 gives representative R per inch and ranges. Uneven thickness, mixed insulation, compression or moisture reduce certainty. Do not disturb suspected vermiculite; request a specialist assessment." },
      { heading: "Details change performance", text: "Air leaks, thermal bridges, access and ventilation affect the assembly. Stains, condensation or ice dams do not automatically require complete removal. A professional should distinguish the cause, insulation condition and needed intervention." },
      { heading: "A target, not a universal code rule", text: "R-60 is the final target in the new Rénoclimat attic pathway. Regulatory requirements depend on the building and work. This guide promises neither automatic compliance nor a whole-home savings percentage." },
    ], faq: [
      { question: "Can I estimate R from centimetres?", answer: "Yes. Divide centimetres by 2.54 to obtain inches, then multiply by the representative coefficient. The result remains an estimate and range, not an on-site verified value." },
      { question: "Which cellulose thickness should I measure?", answer: "Settled thickness. Settlement, density and coverage affect required installed depth. Follow the manufacturer's coverage chart for installation, not the generic coefficient alone." },
      { question: "Does reflective foil have an equivalent standalone R?", answer: "Not as an independent insulation layer of the same thickness. Performance depends on the air space and assembly. No generic standalone coefficient is assigned to foil here." },
    ] },
  materials: { title: "Attic insulation: cellulose, fiberglass, wool and foams | UNPRO", description: "Compare major insulation materials, representative R per inch and assembly limitations. Plan around the building, not a preferred brand.", h1: "Compare attic insulation materials", intro: "No material wins in every situation. Compare indicative performance, access, density, moisture control and assembly design before deciding.",
    sections: [
      { heading: "Loose fill or batts: coverage matters", text: "Loose fibers can follow attic-floor contours; batts require careful fitting without compression or gaps. Cellulose, fiberglass and mineral wool are choices to examine against existing conditions. Check the product, density, coverage and available depth." },
      { heading: "Foams and boards require an assembly design", text: "Polyurethane and XPS or EPS boards are not universal substitutes for a blanket of attic-floor insulation. Placement, air/vapour continuity, fire protection and roof interactions require professional confirmation. This guide provides no DIY spray instructions." },
      { heading: "Before replacing", text: "Dry, sound insulation does not necessarily need complete removal. Unknown or mixed insulation and suspected vermiculite need assessment: a standard coefficient cannot establish performance or safety. Other products require a documented manufacturer value and confirmation." },
    ], faq: [
      { question: "Is the highest R per inch always best?", answer: "No. Thickness is only one factor. Assembly compatibility, moisture, fire safety, coverage and installation conditions should be reviewed with a professional." },
      { question: "Does UNPRO favour AttiCat or exclude cellulose?", answer: "No. The default new-material choice is “To determine with the contractor.” Materials are presented without brand preference, and cellulose is included." },
      { question: "Are these coefficients installation instructions?", answer: "No. They are representative averages and ranges from Keeping the Heat In Table 3-1. Product technical data, coverage charts, densities and assembly requirements govern the work." },
    ] },
};
export function atticGuide(kind: AtticGuideKind, lang: AtticLanguage) { return (lang === "fr" ? fr : en)[kind]; }
export function materialComparison(lang: AtticLanguage) { return ATTIC_MATERIALS.map(m => ({ ...m, label: m[lang] })); }
export const ATTIC_OG_IMAGE = "https://unpro.ca/og/link/unpro-v1.jpg";
export function atticSchema(kind: AtticGuideKind, lang: AtticLanguage) {
  const c = atticGuide(kind, lang); const url = `https://unpro.ca${ATTIC_ROUTES[kind][lang]}`;
  return { "@context": "https://schema.org", "@graph": [
    { "@type": "Article", headline: c.h1, description: c.description, url, inLanguage: lang === "fr" ? "fr-CA" : "en-CA", datePublished: "2026-11-28", dateModified: "2026-11-28", publisher: { "@type": "Organization", name: "UNPRO" }, citation: [ATTIC_SOURCES.program, ATTIC_SOURCES.materials] },
    { "@type": "FAQPage", mainEntity: c.faq.map(f => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) },
  ] };
}