export { emptyGrowthFacts, validateGrowthFacts, growthProjection, growthQuestion, type GrowthFacts } from '../../supabase/functions/_shared/growthObjective';
import { validateGrowthFacts } from '../../supabase/functions/_shared/growthObjective';
export const GROWTH_DRAFT_KEY = 'unpro_growth_2027_v1';
export function loadGrowthDraft() {
  try { return validateGrowthFacts(JSON.parse(sessionStorage.getItem(GROWTH_DRAFT_KEY) || 'null')); } catch { return null; }
}
export function saveGrowthDraft(facts: import('../../supabase/functions/_shared/growthObjective').GrowthFacts) {
  try { sessionStorage.setItem(GROWTH_DRAFT_KEY, JSON.stringify(facts)); } catch { /* Remains usable without storage. */ }
}
export function growthGoalFields(facts: import('../../supabase/functions/_shared/growthObjective').GrowthFacts) {
  const projection = growthProjectionLocal(facts);
  return projection ? { goal_kind: 'sales' as const, goal_amount: projection.additionalRevenue, horizon: '12m' as const, avg_sale: facts.averageContract, conversion_pct: facts.conversion } : null;
}
import { growthProjection as growthProjectionLocal } from '../../supabase/functions/_shared/growthObjective';