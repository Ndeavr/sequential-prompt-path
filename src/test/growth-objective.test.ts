import { describe, expect, it } from 'vitest';
import { emptyGrowthFacts, growthProjection, growthQuestion, validateGrowthFacts, growthGoalFields } from '@/lib/growthObjective';
describe('2027 growth objectives', () => {
  const facts = { revenue: 700000, target: 1400000, averageContract: 15000, conversion: 30 };
  it('doubles 700000 with upward-rounded additional contracts', () => { expect(growthProjection(facts)?.contracts).toBe(47); expect(growthProjection(facts)?.additionalRevenue).toBe(700000); });
  it('rounds appointments up from the declared conversion', () => { expect(growthProjection(facts)?.appointments).toBe(157); });
  it('computes a 12-month cadence rounded up', () => { expect(growthProjection(facts)?.monthlyAppointments).toBe(14); });
  it('never defaults an unknown conversion', () => { expect(growthProjection({ ...facts, conversion: null })).toBeNull(); });
  it('refuses zero and above-100 conversion', () => { expect(validateGrowthFacts({ ...facts, conversion: 0 })).toBeNull(); expect(validateGrowthFacts({ ...facts, conversion: 101 })).toBeNull(); });
  it('asks only for the unknown average contract after revenue and target', () => { expect(growthQuestion({ ...facts, averageContract: null, conversion: null }, 'fr')).toBe('Quelle est la valeur moyenne d’un contrat?'); });
  it('does not ask known figures again', () => { expect(growthQuestion(facts, 'en')).not.toContain('?'); });
  it('transfers added revenue, not total target, without price or rights', () => { expect(growthGoalFields(facts)).toEqual({ goal_kind: 'sales', goal_amount: 700000, horizon: '12m', avg_sale: 15000, conversion_pct: 30 }); });
  it('keeps empty figures unknown', () => { expect(growthProjection(emptyGrowthFacts())).toBeNull(); });
  it('does not manufacture growth for a lower goal', () => { expect(growthProjection({ ...facts, target: 600000 })?.appointments).toBe(0); });
});