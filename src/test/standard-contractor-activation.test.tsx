import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";

const invoke = vi.fn();
const getUser = vi.fn();
const prospectRow = { id: "p1", business_name: "Toitures Test inc.", trade: "Toiture", city: "Laval", aipp_score: 42, review_count: 3, review_rating: 4.5, rbq: null, website_url: null };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: () => getUser() },
    functions: { invoke: (...a: unknown[]) => invoke(...a) },
    from: (table: string) => {
      const q: any = { select: () => q, eq: () => q, order: () => q, limit: () => q,
        maybeSingle: async () => ({ data: table === "contractor_prospects" ? prospectRow : null, error: null }) };
      return q;
    },
  },
}));

import {
  resolveContractorCheckoutIntent, safeCheckoutOrigin, standardActivationOffer, standardActivationUrl,
} from "../../supabase/functions/_shared/contractorCheckoutIntent";
import { getContractorCheckoutUrl } from "@/services/alexContractorOnboardingService";
import { STANDARD_ACTIVATION_COPY } from "@/lib/contractor/standardActivationCopy";
import { LanguageProvider } from "@/components/ui/LanguageToggle";
import PageContractorAIScoreLanding from "@/pages/contractor-funnel/PageContractorAIScoreLanding";

beforeEach(() => { invoke.mockReset(); getUser.mockReset(); localStorage.clear(); });

describe("Activation entrepreneur standard — règle serveur", () => {
  it("sans forfait : offre canonique 350 $, jamais un forfait", () => {
    expect(resolveContractorCheckoutIntent({})).toEqual({ kind: "standard_activation", ignoredPlanCode: null });
    expect(resolveContractorCheckoutIntent(null).kind).toBe("standard_activation");
    expect(resolveContractorCheckoutIntent({ plan_code: "entry_activation_350" }).kind).toBe("standard_activation");
  });
  it("forfait non explicitement choisi (pro, pro_v2, premium) : ramené à l'activation standard", () => {
    for (const plan_code of ["pro", "pro_v2", "premium", "PRO_V2 "]) {
      const r = resolveContractorCheckoutIntent({ plan_code });
      expect(r.kind).toBe("standard_activation");
    }
    expect(resolveContractorCheckoutIntent({ plan_code: "pro_v2", explicit_plan_choice: "true" }).kind).toBe("standard_activation");
  });
  it("forfait distinct explicitement choisi : conservé, source déclarée en liste fermée", () => {
    expect(resolveContractorCheckoutIntent({ plan_code: "Croissance_v2", explicit_plan_choice: true, source: "contractor_ai_growth" }))
      .toEqual({ kind: "explicit_plan", planCode: "croissance_v2", source: "contractor_ai_growth" });
    expect(resolveContractorCheckoutIntent({ plan_code: "pro_v2", explicit_plan_choice: true, source: "alex_chat_contractor_onboarding" }))
      .toEqual({ kind: "explicit_plan", planCode: "pro_v2", source: "contractor_plan_explicit" });
  });
  it("350 $ avant taxes, 402,41 $ au Québec, 12 mois, 0 rendez-vous inclus", () => {
    expect(standardActivationOffer()).toMatchObject({
      offer: "entry_activation_350", one_time: true, currency: "cad",
      subtotal_cents: 35000, tax_cents_qc: 5241, total_cents_qc: 40241, presence_months: 12, included_appointments: 0,
    });
  });
  it("lien du récapitulatif canonique, origine jamais arbitraire", () => {
    expect(standardActivationUrl()).toBe("/entrepreneurs/activation-350?from=activation_350&activate=1");
    expect(standardActivationUrl("https://unpro.ca")).toBe("https://unpro.ca/entrepreneurs/activation-350?from=activation_350&activate=1");
    expect(safeCheckoutOrigin("https://evil.example")).toBe("https://unpro.ca");
    expect(safeCheckoutOrigin("https://unpro.ca.evil.example")).toBe("https://unpro.ca");
    expect(safeCheckoutOrigin(null)).toBe("https://unpro.ca");
  });
  it("la fonction ne marque plus toute session alex_chat_contractor_onboarding et ne crée pas de session standard", () => {
    const src = readFileSync("supabase/functions/create-contractor-checkout/index.ts", "utf8");
    expect(src).not.toContain("alex_chat_contractor_onboarding");
    expect(src.indexOf('intent.kind === "standard_activation"')).toBeGreaterThan(0);
    expect(src.indexOf('intent.kind === "standard_activation"')).toBeLessThan(src.indexOf("new Stripe("));
    expect(src.indexOf('intent.kind === "standard_activation"')).toBeLessThan(src.indexOf("STRIPE_SECRET_KEY"));
  });
});

describe("Activation entrepreneur standard — service", () => {
  it("par défaut : récapitulatif canonique, aucun appel serveur ni forfait", async () => {
    for (const plan of [undefined, null, "pro_v2", "premium"] as const) {
      const r = await getContractorCheckoutUrl(plan as never);
      expect(r).toEqual({ url: "/entrepreneurs/activation-350?from=activation_350&activate=1", standardActivation: true });
    }
    expect(invoke).not.toHaveBeenCalled();
  });
  it("forfait explicitement choisi : compte requis, puis choix explicite transmis", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null } });
    expect(await getContractorCheckoutUrl("croissance_v2", { explicitPlanChoice: true })).toEqual({ requiresAuth: true });
    expect(invoke).not.toHaveBeenCalled();
    getUser.mockResolvedValueOnce({ data: { user: { id: "u1" } } });
    invoke.mockResolvedValueOnce({ data: { url: "https://checkout.test/s" }, error: null });
    expect(await getContractorCheckoutUrl("croissance_v2", { explicitPlanChoice: true, source: "contractor_ai_growth" }))
      .toEqual({ url: "https://checkout.test/s" });
    expect(invoke).toHaveBeenCalledWith("create-contractor-checkout", {
      body: { plan_code: "croissance_v2", explicit_plan_choice: true, source: "contractor_ai_growth" },
    });
  });
});

describe("Activation entrepreneur standard — page score IA", () => {
  const renderPage = (lang: "fr" | "en") => {
    localStorage.setItem("unpro-lang", lang);
    return render(
      <HelmetProvider><LanguageProvider>
        <MemoryRouter initialEntries={["/contractor/ai-score/p1?ref=abc-1&utm_source=sms"]}>
          <Routes><Route path="/contractor/ai-score/:prospectId" element={<PageContractorAIScoreLanding />} /></Routes>
        </MemoryRouter>
      </LanguageProvider></HelmetProvider>,
    );
  };
  it("FR : 350 $ + taxes, 402,41 $, 12 mois, aucun rendez-vous par défaut, aucun forfait mensuel", async () => {
    renderPage("fr");
    const card = await screen.findByTestId("ai-score-standard-activation");
    expect(card.textContent).toContain("350 $ + taxes");
    expect(card.textContent).toContain("402,41 $");
    expect(card.textContent).toContain("12 mois");
    expect(screen.getByTestId("ai-score-appointments-disclosure").textContent).toContain("Aucun rendez-vous inclus par défaut");
    const body = document.body.textContent ?? "";
    for (const banned of ["599", "349", "/mois", "garantis", "Premium"]) expect(body).not.toContain(banned);
    const cta = screen.getByTestId("ai-score-activate") as HTMLAnchorElement;
    expect(cta.textContent).toContain("Activer mon profil — 350 $ + taxes");
    const u = new URL(cta.href, "https://unpro.ca");
    expect(u.pathname).toBe("/entrepreneurs/activation-350");
    expect(u.searchParams.get("activate")).toBe("1");
    expect(u.searchParams.get("ref")).toBe("ABC-1");
    expect((screen.getByTestId("ai-score-more") as HTMLAnchorElement).href).toContain("/entrepreneur/devis-personnalise");
    await waitFor(() => expect(invoke).not.toHaveBeenCalled());
  });
  it("EN : même offre, texte anglais", async () => {
    renderPage("en");
    const card = await screen.findByTestId("ai-score-standard-activation");
    expect(card.textContent).toContain("$350 + taxes");
    expect(card.textContent).toContain("$402.41");
    expect(screen.getByTestId("ai-score-appointments-disclosure").textContent).toContain(STANDARD_ACTIVATION_COPY.en.appointments);
    expect(screen.getByTestId("ai-score-activate").textContent).toContain("Activate my profile — $350 + taxes");
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe("Activation entrepreneur standard — panneau conseiller", () => {
  const src = readFileSync("src/components/PanelContractorAdvisorAlex.tsx", "utf8");
  it("n'affiche plus de forfait mensuel par défaut ni d'anciens prix", () => {
    for (const banned of ["monthlyPrice", "Pro 349", "Premium 599", "getContractorCheckoutUrl", "Activer {recommendedPlan"]) expect(src).not.toContain(banned);
    expect(src).toContain("getStandardActivationUrl()");
    expect(src).toContain("act.appointments");
  });
});
