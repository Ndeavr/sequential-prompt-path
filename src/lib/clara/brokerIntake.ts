/**
 * Clara — intake « Courtier immobilier ». Machine à états pure : une question
 * à la fois, jamais une information déjà connue, questions adaptées.
 */
export type BrokerAnswers = Partial<Record<BrokerField, string>>;
export type BrokerField =
  | "identity" | "brokerageTypes" | "territories" | "clientFocus" | "propertyTypes"
  | "yearsExperience" | "annualTransactions" | "contractorNetwork" | "followup"
  | "goals" | "license" | "contact";

interface Q { field: BrokerField; fr: string; skip?: (a: BrokerAnswers) => boolean }

const isCommercialOnly = (a: BrokerAnswers) => {
  const t = (a.brokerageTypes ?? "").toLowerCase();
  return t.includes("commercial") && !t.includes("résidentiel") && !t.includes("residentiel") && !t.includes("revenus");
};

export const BROKER_QUESTIONS: Q[] = [
  { field: "identity", fr: "Quel est votre nom professionnel et votre agence immobilière ?" },
  { field: "brokerageTypes", fr: "Faites-vous du courtage résidentiel, commercial ou d'immeubles à revenus ?" },
  { field: "territories", fr: "Quels territoires desservez-vous ?" },
  { field: "clientFocus", fr: "Accompagnez-vous surtout des acheteurs, des vendeurs ou les deux ?", skip: isCommercialOnly },
  { field: "propertyTypes", fr: "Quels types de propriétés et quelles spécialités ?" },
  { field: "yearsExperience", fr: "Combien d'années d'expérience avez-vous ?" },
  { field: "annualTransactions", fr: "Environ combien de transactions par année ?" },
  { field: "contractorNetwork", fr: "Avez-vous un réseau d'entrepreneurs que vous recommandez ?" },
  { field: "followup", fr: "Comment faites-vous le suivi de vos clients après la transaction ?" },
  { field: "goals", fr: "Quels sont vos objectifs de développement ?" },
  { field: "license", fr: "Quel est votre numéro de permis OACIQ ?" },
  { field: "contact", fr: "Vos coordonnées, votre site Web et vos disponibilités ?" },
];

export const BROKER_VALUE_PITCH =
  "Votre relation avec vos clients ne devrait pas se terminer chez le notaire. UNPRO vous permet de continuer à les accompagner dans la gestion, l'entretien et la rénovation de leur propriété.";

export function nextBrokerQuestion(answers: BrokerAnswers): Q | null {
  return BROKER_QUESTIONS.find(q => !answers[q.field]?.trim() && !q.skip?.(answers)) ?? null;
}

export function brokerProgress(answers: BrokerAnswers) {
  const relevant = BROKER_QUESTIONS.filter(q => !q.skip?.(answers));
  return { done: relevant.filter(q => answers[q.field]?.trim()).length, total: relevant.length };
}

const firstInt = (s?: string) => { const m = s?.match(/\d+/); return m ? parseInt(m[0], 10) : null; };
const list = (s?: string) => (s ?? "").split(/[,;\n]| et /).map(x => x.trim()).filter(Boolean);

/** Réponses → colonnes de broker_profiles (déclaré, jamais vérifié). */
export function toBrokerProfileRow(a: BrokerAnswers) {
  const [name, ...agency] = (a.identity ?? "").split(/,| chez | - /);
  const contact = a.contact ?? "";
  return {
    agency_name: agency.join(" ").trim() || name?.trim() || null,
    bio: name?.trim() || null,
    brokerage_types: list(a.brokerageTypes),
    service_areas: list(a.territories),
    city: list(a.territories)[0] ?? null,
    client_focus: a.clientFocus ?? null,
    specialties: list(a.propertyTypes),
    years_experience: firstInt(a.yearsExperience),
    annual_transactions: firstInt(a.annualTransactions),
    contractor_network: a.contractorNetwork ?? null,
    post_transaction_followup: a.followup ?? null,
    growth_goals: a.goals ?? null,
    license_number: a.license?.trim().toUpperCase() || null,
    website: contact.match(/https?:\/\/\S+|\b[\w-]+\.(?:ca|com|net|org)\S*/i)?.[0] ?? null,
    contact_phone: contact.match(/\+?\d[\d\s().-]{8,}\d/)?.[0]?.trim() ?? null,
    availability: contact || null,
  };
}
