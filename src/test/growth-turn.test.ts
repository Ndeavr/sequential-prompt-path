import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { emptyGrowthFacts, growthQuestion, validateGrowthFacts } from '../../supabase/functions/_shared/growthObjective';
const source = ts.transpileModule(readFileSync('supabase/functions/_shared/growthTurn.ts', 'utf8').replace(/^import .*$/gm, '').replace('export async function', 'async function'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText.replace(/export \{\};/, '');
function harness(extracted = { revenue: 700000, target: 1400000, averageContract: null, conversion: null }) {
  let calls = 0;
  const context = vm.createContext({ Response, JSON, Object, Error, emptyGrowthFacts, growthQuestion, validateGrowthFacts, streamResponse: async () => { calls++; return (async function* () { yield { type: 'response.output_text.delta', delta: JSON.stringify(extracted) }; })(); } });
  vm.runInContext(source, context);
  return { run: (body: unknown) => context.handleGrowthTurn(JSON.stringify(body)), calls: () => calls };
}
describe('bounded growth extraction', () => {
  it('refuses oversized input before inference', async () => { const h = harness(); expect((await h.run({ message: 'x'.repeat(2001), lang: 'fr' })).status).toBe(400); expect(h.calls()).toBe(0); });
  it('refuses invalid language before inference', async () => { const h = harness(); expect((await h.run({ message: 'bonjour', lang: 'xx' })).status).toBe(400); expect(h.calls()).toBe(0); });
  it('refuses a null body before inference', async () => { const h = harness(); expect((await h.run(null)).status).toBe(400); expect(h.calls()).toBe(0); });
  it('refuses invalid conversion instead of substituting a rate', async () => { const h = harness(); expect((await h.run({ message: 'bonjour', lang: 'fr', facts: { revenue: null, target: null, averageContract: null, conversion: 101 } })).status).toBe(400); });
  it('opening uses no inference', async () => { const h = harness(); expect((await h.run({ intro: true, message: 'intro', lang: 'fr' })).status).toBe(200); expect(h.calls()).toBe(0); });
  it('resumes from known revenue and target without reconfirmation', async () => { const h = harness(); const d = await (await h.run({ intro: true, message: 'intro', lang: 'fr', facts: { revenue: 700000, target: 1400000, averageContract: null, conversion: null } })).json(); expect(d.reply).toBe(growthQuestion(d.facts, 'fr')); expect(d.facts.revenue).toBe(700000); });
  it('keeps missing declared contract and conversion unknown', async () => { const h = harness(); const d = await (await h.run({ message: 'Je fais 700 000 $ et veux doubler en 2027', lang: 'fr' })).json(); expect(d.facts).toEqual({ revenue: 700000, target: 1400000, averageContract: null, conversion: null }); expect(h.calls()).toBe(1); });
  it('rejects invalid model figures rather than inventing a result', async () => { const h = harness({ revenue: -1, target: 1400000, averageContract: null, conversion: null }); await expect(h.run({ message: 'bonjour', lang: 'fr' })).rejects.toThrow('invalid_extraction'); });
});