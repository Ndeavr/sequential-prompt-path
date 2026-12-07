// Declared objectives only. No price, entitlement, capacity or payment inference.
export type GrowthFacts = { revenue: number | null; target: number | null; averageContract: number | null; conversion: number | null };
export const emptyGrowthFacts = (): GrowthFacts => ({ revenue: null, target: null, averageContract: null, conversion: null });
export function validateGrowthFacts(value: unknown): GrowthFacts | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const result = emptyGrowthFacts();
  for (const key of Object.keys(result) as (keyof GrowthFacts)[]) {
    const n = raw[key];
    if (n === null) continue;
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > (key === 'conversion' ? 100 : 1e10)) return null;
    result[key] = n;
  }
  return result;
}
export function growthProjection(facts: GrowthFacts) {
  const { revenue, target, averageContract, conversion } = facts;
  if (revenue === null || target === null || averageContract === null || conversion === null || !validateGrowthFacts(facts)) return null;
  const additionalRevenue = Math.max(0, target - revenue);
  const contracts = Math.ceil(additionalRevenue / averageContract);
  const appointments = Math.ceil(contracts / (conversion / 100));
  return { additionalRevenue, contracts, appointments, monthlyAppointments: Math.ceil(appointments / 12), monthlyContracts: Math.ceil(contracts / 12) };
}
export function growthQuestion(facts: GrowthFacts, lang: 'fr' | 'en') {
  const fr = lang === 'fr';
  if (facts.revenue === null) return fr ? 'Quel est votre chiffre d’affaires annuel actuel?' : 'What is your current annual revenue?';
  if (facts.target === null) return fr ? 'Quel chiffre d’affaires visez-vous en 2027?' : 'What revenue are you aiming for in 2027?';
  if (facts.averageContract === null) return fr ? 'Quelle est la valeur moyenne d’un contrat?' : 'What is your average contract value?';
  if (facts.conversion === null) return fr ? 'Sur 10 rendez-vous, combien deviennent un contrat?' : 'Out of 10 appointments, how many become a contract?';
  return fr ? 'Voici la progression à viser pour votre objectif 2027.' : 'Here is the progression to aim for toward your 2027 goal.';
}