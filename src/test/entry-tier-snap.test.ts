import { describe, it, expect } from "vitest";
// Mirror of server ladder (compute-pricing-quote). Kept in sync by this test reading the source.
import { readFileSync } from "node:fs";
const src = readFileSync("supabase/functions/compute-pricing-quote/index.ts", "utf8");
describe("entry ladder", () => {
  it("server exposes exactly 100/200/350/500", () => {
    for (const c of [10000, 20000, 35000, 50000]) expect(src).toContain(`cents: ${c}`);
    expect(src).toContain("snapToEntryTier(finalPrice)");
  });
  it("agreement screen shows only the EXACT server-included count, never the target or capacity", () => {
    const ui = readFileSync("src/pages/contractor-funnel/PageContractorPersonalizedPlan.tsx", "utf8");
    expect(ui).toContain("Forfait de rendez-vous à confirmer");
    expect(ui).toContain("C'est un objectif, pas un nombre inclus.");
    expect(ui).not.toContain("quote.guaranteed_appointments ?? quote.target_monthly_appointments");
    expect(ui).toContain("Voir les autres options");
  });
});

import { goalAgreement } from "../../supabase/functions/_shared/pricingModes";
import { formatCurrency } from "@/lib/formatting";

it("keeps the server price above the starter ladder unless explicitly selected", () => {
  const top = { cents: 50000, label: "Croissance" };
  expect(goalAgreement(265075, top).cents).toBe(265075);
  expect(goalAgreement(265075, top, top)).toBe(top);
  expect(goalAgreement(49500, top)).toBe(top);
  expect(formatCurrency(1234567)).toBe("1\u00a0234\u00a0567\u00a0$");
  expect(formatCurrency(977.29)).toBe("977,29\u00a0$");
});
