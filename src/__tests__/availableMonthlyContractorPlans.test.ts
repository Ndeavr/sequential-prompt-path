import { describe, expect, it } from "vitest";
import type { CatalogPlan } from "@/hooks/usePlanCatalog";
import { availableMonthlyContractorPlans } from "@/lib/billing/availableMonthlyContractorPlans";
import { CONTRACTOR_OBJECTIVES } from "@/config/contractorOnboarding";

const catalog = (code: string, amount = 59900, stripeId = "price_valid"): CatalogPlan => ({
  code,
  name: code,
  monthlyPrice: amount,
  stripeMonthlyPriceId: stripeId,
  billingMode: "subscription",
  isFree: amount === 0,
} as CatalogPlan);

describe("contractor sales panels — only catalog-backed checkout options", () => {
  it("excludes all retired and legacy plans, even when returned by a stale catalog", () => {
    const plans = ["presence", "pro", "premium", "signature", "signature_v2", "local", "domination", "depart", "pro_v2"]
      .map((code) => catalog(code));
    expect(availableMonthlyContractorPlans(plans).map((p) => p.code)).toEqual(["depart", "pro_v2"]);
  });

  it("never renders an amount without a usable Stripe price", () => {
    const plans = [
      catalog("depart", 14900, ""),
      catalog("croissance_v2", 0),
      catalog("pro_v2", 59900),
      { ...catalog("elite_v2", 99900), billingMode: "one_time" as const },
    ];
    expect(availableMonthlyContractorPlans(plans).map((p) => p.code)).toEqual(["pro_v2"]);
    expect(availableMonthlyContractorPlans(undefined)).toEqual([]);
  });

  it("all objective recommendations use canonical non-retired plan codes", () => {
    for (const goal of CONTRACTOR_OBJECTIVES) {
      expect(["depart", "croissance_v2", "pro_v2", "elite_v2"]).toContain(goal.recommendedPlan);
    }
  });
});
