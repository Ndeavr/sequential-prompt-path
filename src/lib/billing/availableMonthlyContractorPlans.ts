/**
 * Monthly contractor checkout choices are derived exclusively from the live
 * active catalog. Historical plans remain readable for existing subscribers
 * but can never be recommended or purchased from a public sales panel.
 */
import type { CatalogPlan } from "@/hooks/usePlanCatalog";
import { isSubscribablePlanSlug, isRetiredPlanSlug } from "@/config/contractorPlans";

export function availableMonthlyContractorPlans(plans: readonly CatalogPlan[] | null | undefined): CatalogPlan[] {
  return (plans ?? []).filter((plan) =>
    isSubscribablePlanSlug(plan.code) &&
    !isRetiredPlanSlug(plan.code) &&
    plan.billingMode === "subscription" &&
    !plan.isFree &&
    Number.isSafeInteger(plan.monthlyPrice) &&
    plan.monthlyPrice > 0 &&
    Boolean(plan.stripeMonthlyPriceId?.trim())
  );
}
