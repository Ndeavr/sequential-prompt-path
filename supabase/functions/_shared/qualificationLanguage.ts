const english: Record<string, string> = {
  "problem.category": "Tell me a little about the project for your property.",
  "property.address": "What is the address of the property?",
  "problem.sub_type": "What work would you like to have done?",
  urgency: "When would you like the work to start?",
  "property.type": "What type of property is it?",
  budget: "What budget do you have in mind for this project?",
  "quotes.received": "Have you already received quotes for this project?",
  photos: "Would you like to add photos?",
};
const choices: Record<string, string> = { urgent: "Urgent", "30d": "Within 30 days", "3m": "Within 3 months", year: "This year", planning: "I am planning ahead", house: "House", condo: "Condo", duplex: "Duplex", multiplex: "Multiplex", cottage: "Cottage", unknown: "I am not sure", "<5k": "Under $5,000", "5-15k": "$5,000–$15,000", "15-50k": "$15,000–$50,000", "50k+": "$50,000 or more" };
export function qualificationQuestionLanguage<T extends { q: string; field: string; options?: any[] }>(question: T | null, language: "fr" | "en"): T | null {
  if (!question || language !== "en") return question;
  return { ...question, q: english[question.field] ?? question.q, options: question.options?.map(o => ({ ...o, label_en: choices[o.value] ?? o.label_en ?? o.label_fr })) };
}