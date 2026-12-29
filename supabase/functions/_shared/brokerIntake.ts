/** Clara broker intake: shared deterministic questions for text and Maude. */
export type BrokerLanguage = "fr" | "en";
export type BrokerField = "identity" | "brokerageTypes" | "territories" | "clientFocus" | "propertyTypes" | "yearsExperience" | "annualTransactions" | "contractorNetwork" | "followup" | "goals" | "license" | "contact";
export type BrokerAnswers = Partial<Record<BrokerField, string>>;
export interface BrokerQuestion { field: BrokerField; fr: string; en: string; skip?: (answers: BrokerAnswers) => boolean }
const commercialOnly = (a: BrokerAnswers) => { const value = (a.brokerageTypes ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); return value.includes("commercial") && !/residential|residentiel|revenus|income/.test(value); };
export const BROKER_QUESTIONS: BrokerQuestion[] = [
  { field: "identity", fr: "Quel est votre nom professionnel et votre agence immobilière ?", en: "What is your professional name and real estate agency?" },
  { field: "brokerageTypes", fr: "Faites-vous du courtage résidentiel, commercial ou d'immeubles à revenus ?", en: "Do you work in residential, commercial or income property brokerage?" },
  { field: "territories", fr: "Quels territoires desservez-vous ?", en: "Which areas do you serve?" },
  { field: "clientFocus", fr: "Accompagnez-vous surtout des acheteurs, des vendeurs ou les deux ?", en: "Do you mainly help buyers, sellers or both?", skip: commercialOnly },
  { field: "propertyTypes", fr: "Quels types de propriétés et quelles spécialités ?", en: "Which property types and specialties do you focus on?" },
  { field: "yearsExperience", fr: "Combien d'années d'expérience avez-vous ?", en: "How many years of experience do you have?" },
  { field: "annualTransactions", fr: "Environ combien de transactions par année ?", en: "About how many transactions do you complete each year?" },
  { field: "contractorNetwork", fr: "Avez-vous un réseau d'entrepreneurs que vous recommandez ?", en: "Do you have a network of contractors you recommend?" },
  { field: "followup", fr: "Comment faites-vous le suivi de vos clients après la transaction ?", en: "How do you follow up with clients after their transaction?" },
  { field: "goals", fr: "Combien de nouveaux mandats annuels recherchez-vous ?", en: "How many new mandates are you looking for each year?" },
  { field: "license", fr: "Quel est votre numéro de permis OACIQ ?", en: "What is your OACIQ licence number?" },
  { field: "contact", fr: "Vos coordonnées, votre site Web et vos disponibilités ?", en: "What are your contact details, website and availability?" },
];
/** Target is separate from completed annual transactions and is an intention, never an entitlement. */
export function normalizeAnnualMandateTarget(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const raw = String(value).trim();
  if (!/^\d{1,4}$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 5000 ? String(n) : null;
}
export function prefillAnnualMandateGoal(answers: BrokerAnswers, target: unknown): BrokerAnswers {
  const normalized = normalizeAnnualMandateTarget(target);
  return normalized !== null && !answers.goals?.trim() ? { ...answers, goals: normalized } : answers;
}
export const BROKER_VALUE_PITCH = "Votre relation avec vos clients ne devrait pas se terminer chez le notaire. UNPRO vous permet de continuer à les accompagner dans la gestion, l'entretien et la rénovation de leur propriété.";
export const BROKER_VALUE_PITCH_EN = "Your relationship with your clients should continue after their visit to the notary. UNPRO helps you keep supporting them as they manage, maintain and renovate their property.";
export const brokerValuePitch = (lang: BrokerLanguage) => lang === "en" ? BROKER_VALUE_PITCH_EN : BROKER_VALUE_PITCH;
export function nextBrokerQuestion(answers: BrokerAnswers): BrokerQuestion | null { return BROKER_QUESTIONS.find(q => !answers[q.field]?.trim() && !q.skip?.(answers)) ?? null; }
export function brokerProgress(answers: BrokerAnswers) { const relevant = BROKER_QUESTIONS.filter(q => !q.skip?.(answers)); return { done: relevant.filter(q => answers[q.field]?.trim()).length, total: relevant.length }; }
/** Fixed keys only: client-supplied text must never receive a TTS ticket. */
export function brokerPrompt(field: unknown, lang: BrokerLanguage, intro = false): string | null {
  const q = BROKER_QUESTIONS.find(item => item.field === field);
  const text = field === "review" ? (lang === "en" ? "Your profile preview is ready. Review your answers, then save your profile." : "L'aperçu de votre fiche est prêt. Vérifiez vos réponses, puis enregistrez votre fiche.") : q?.[lang];
  return text ? (intro ? `${lang === "en" ? "Hello, I'm Clara." : "Bonjour, je suis Clara."} ${brokerValuePitch(lang)} ${text}` : text) : null;
}
export function sanitizeBrokerAnswers(value: unknown): BrokerAnswers {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  return Object.fromEntries(BROKER_QUESTIONS.flatMap(q => { const answer = source[q.field]; return typeof answer === "string" && answer.trim() ? [[q.field, answer.trim().slice(0, 2000)]] : []; })) as BrokerAnswers;
}
const integer = (value?: string): number | null => { const raw = value?.trim().toLowerCase() ?? ""; if (/^(aucun[e]?|zéro|zero|none|no transactions)$/.test(raw)) return 0; if (/-\s*\d/.test(raw)) return null; const match = raw.match(/\d+/); return match ? Number.parseInt(match[0], 10) : null; };
/** Formatting checks a declaration, never whether the OACIQ licence is valid. */
export function brokerAnswerError(field: BrokerField, value: string, lang: BrokerLanguage): string | null {
  if (!value.trim()) return lang === "en" ? "Please enter an answer to continue." : "Ajoutez une réponse pour continuer.";
  if (value.length > 2000) return lang === "en" ? "Keep your answer under 2,000 characters." : "Limitez votre réponse à 2 000 caractères.";
  if (field === "yearsExperience" || field === "annualTransactions") { const number = integer(value); if (number === null || number > (field === "yearsExperience" ? 80 : 5000)) return lang === "en" ? "Enter an approximate number, including 0 if you are starting." : "Indiquez un nombre approximatif, ou 0 si vous commencez."; }
  if (field === "license" && !/^[A-Z0-9]{4,12}$/i.test(value.replace(/[\s-]+/g, ""))) return lang === "en" ? "Check the licence number you are declaring." : "Vérifiez le numéro de permis que vous déclarez.";
  return null;
}
const list = (value?: string) => (value ?? "").split(/[,;\n]| et | and /i).map(item => item.trim()).filter(Boolean);
/** Declared fields only: no verification, payment or activation rights. */
export function toBrokerProfileRow(a: BrokerAnswers) {
  const [name, ...agency] = (a.identity ?? "").split(/,| chez | at | - /i);
  const contact = a.contact ?? "";
  // Match the save RPC: preserve bare domains in the answer, require an explicit URL for the website column.
  const rawWebsite = contact.match(/https?:\/\/[^\s,;]+/)?.[0];
  return { agency_name: agency.join(" ").trim() || name?.trim() || null, professional_name: name?.trim() || null, bio: name?.trim() || null,
    brokerage_types: list(a.brokerageTypes), service_areas: list(a.territories), city: list(a.territories)[0] ?? null, client_focus: commercialOnly(a) ? null : a.clientFocus ?? null,
    specialties: list(a.propertyTypes), years_experience: integer(a.yearsExperience), annual_transactions: integer(a.annualTransactions), contractor_network: a.contractorNetwork ?? null,
    post_transaction_followup: a.followup ?? null, growth_goals: a.goals ?? null, license_number: a.license?.replace(/[\s-]+/g, "").toUpperCase() || null,
    website: rawWebsite ?? null, contact_phone: contact.match(/\+?\d[\d\s().-]{8,}\d/)?.[0]?.trim() ?? null, availability: contact || null };
}
export function brokerAnswersFromProfile(profile: Record<string, unknown>): BrokerAnswers {
  const text = (key: string) => typeof profile[key] === "string" ? profile[key] as string : "";
  const items = (key: string) => Array.isArray(profile[key]) ? (profile[key] as unknown[]).filter(item => typeof item === "string").join(", ") : "";
  const number = (key: string) => typeof profile[key] === "number" ? String(profile[key]) : "";
  const mapped = sanitizeBrokerAnswers({ identity: text("professional_name") ? [text("professional_name"), text("agency_name")].filter(Boolean).join(", ") : "", brokerageTypes: items("brokerage_types"), territories: items("service_areas") || text("city"), clientFocus: text("client_focus"), propertyTypes: items("specialties"), yearsExperience: number("years_experience"), annualTransactions: number("annual_transactions"), contractorNetwork: text("contractor_network"), followup: text("post_transaction_followup"), goals: text("growth_goals"), license: text("license_number"), contact: text("availability") || [text("contact_phone"), text("website")].filter(Boolean).join(", ") });
  const raw = sanitizeBrokerAnswers(profile.intake_answers);
  const restored = { ...mapped, ...raw };
  const declared = toBrokerProfileRow(raw);
  // Legacy profile edits may not rewrite intake_answers. Never restore an old identity or licence over the current record.
  if (("professional_name" in profile && text("professional_name") !== (declared.professional_name ?? ""))
    || ("agency_name" in profile && text("agency_name") !== (declared.agency_name ?? ""))) {
    if (mapped.identity) restored.identity = mapped.identity; else delete restored.identity;
  }
  if ("license_number" in profile && text("license_number").replace(/[\s-]+/g, "").toUpperCase() !== (declared.license_number ?? "")) {
    if (mapped.license) restored.license = mapped.license; else delete restored.license;
  }
  return restored;
}
