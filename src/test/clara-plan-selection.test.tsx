import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { checkout } = vi.hoisted(() => ({ checkout: vi.fn() }));
vi.mock("@/services/alexContractorOnboardingService", () => ({ getContractorCheckoutUrl: checkout }));

import { LanguageProvider } from "@/components/ui/LanguageToggle";
import SelectedPlanCheckoutCard from "@/components/entrepreneur/SelectedPlanCheckoutCard";
import { planCheckoutCardData, readPlanCheckoutCard, resolveSelectedPlan } from "@/services/clara/claraPlanSelection";
import type { PlanDefinition } from "@/services/alexPlanTruthEngine";

const plan = (code: string, name: string, priceMonthly: number, appointmentsIncluded: number): PlanDefinition => ({
  id: code, code, name, priceMonthly, appointmentsIncluded, appointmentType: "exclusive", features: [], priorityLevel: 1,
  territoryAccess: "", optimizationLevel: "", differentiator: "", positionRank: 1,
});
const SHOWN = [plan("pro", "Pro", 34900, 5), plan("premium", "Premium", 59900, 12), plan("elite", "Élite", 99900, 25), plan("signature", "Signature", 149900, 50)];

beforeEach(() => { checkout.mockReset(); localStorage.clear(); });

describe("Clara — le forfait choisi garde son identifiant, son prix et son cycle", () => {
  it.each(SHOWN.map((p) => [p.name, p.code, p.priceMonthly] as const))("« Je choisis le plan %s » → %s, %i cents, mensuel", (name, code, price) => {
    const selected = resolveSelectedPlan(`Je choisis le plan ${name}`, SHOWN);
    expect(selected).toMatchObject({ code, name, priceMonthlyCents: price, interval: "monthly" });
    const card = planCheckoutCardData(selected);
    expect(card).toMatchObject({ explicitPlanChoice: true, planCode: code, priceCents: price, interval: "monthly", currency: "cad" });
    expect(readPlanCheckoutCard(card)).toEqual(selected);
  });
  it("forfait inconnu, ambigu ou approximatif : aucune sélection", () => {
    expect(resolveSelectedPlan("Je choisis le plan Platine", SHOWN)).toBeNull();
    expect(resolveSelectedPlan("Je choisis le plan Pr", SHOWN)).toBeNull();
    expect(resolveSelectedPlan("Je choisis le plan ", SHOWN)).toBeNull();
    expect(resolveSelectedPlan("Je choisis le plan Élite", [...SHOWN, plan("elite_v2", "Élite", 1000, 1)])).toBeNull();
    expect(resolveSelectedPlan("Je choisis le plan Pro", [plan("pro", "Pro", 0, 5)])).toBeNull();
    expect(resolveSelectedPlan("Je veux payer", SHOWN)).toBeNull();
  });
  it("sans choix : carte vide (activation de base); données incomplètes ou modifiées : refusées", () => {
    expect(planCheckoutCardData(null)).toEqual({});
    expect(readPlanCheckoutCard({})).toBeNull();
    expect(readPlanCheckoutCard({ explicitPlanChoice: true, planCode: "elite", interval: "monthly" })).toBeNull();
    expect(readPlanCheckoutCard({ explicitPlanChoice: true, planCode: "elite", priceCents: 99900, interval: "yearly" })).toBeNull();
    expect(readPlanCheckoutCard({ explicitPlanChoice: true, planCode: "elite", priceCents: 99900, interval: "monthly", currency: "usd" })).toBeNull();
    expect(readPlanCheckoutCard({ planCode: "elite", priceCents: 99900, interval: "monthly" })).toBeNull();
  });
});

describe("Clara — carte du forfait choisi", () => {
  const show = (lang: "fr" | "en", code = "elite") => {
    localStorage.setItem("unpro-lang", lang);
    const selected = resolveSelectedPlan(`Je choisis le plan ${code}`, SHOWN)!;
    return render(<LanguageProvider><MemoryRouter><SelectedPlanCheckoutCard plan={selected} /></MemoryRouter></LanguageProvider>);
  };
  it.each(["fr", "en"] as const)("%s : demande exactement le forfait et le prix affichés, sans lien vers l'activation 350 $", async (lang) => {
    checkout.mockResolvedValue({ errorCode: "plan_price_mismatch", error: "x" });
    show(lang);
    expect(screen.getByTestId("selected-plan-name").textContent).toBe("Élite");
    expect(screen.getByTestId("selected-plan-price").textContent).toMatch(lang === "fr" ? /999\s\$/ : /\$999/);
    expect(document.querySelector('a[href*="activation-350"]')).toBeNull();
    fireEvent.click(screen.getByTestId("selected-plan-cta"));
    await waitFor(() => expect(screen.getByTestId("selected-plan-refusal").getAttribute("data-error-code")).toBe("plan_price_mismatch"));
    expect(checkout).toHaveBeenCalledWith("elite", { explicitPlanChoice: true, source: "clara_chat", expectedMonthlyPriceCents: 99900 });
    // Refus : offre personnalisée proposée, jamais l'activation 350 $ à la place.
    expect(document.querySelector('a[href*="activation-350"]')).toBeNull();
    expect(document.querySelector('a[href^="/entrepreneur/devis-personnalise"]')).not.toBeNull();
  });
});
