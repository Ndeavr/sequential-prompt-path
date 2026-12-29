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
  checkPlanExpectation, resolveContractorCheckoutIntent, safeCheckoutOrigin, standardActivationOffer, standardActivationUrl,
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
  it("forfait nommé sans choix explicite (pro, pro_v2, premium, élite) : refusé, jamais ramené à 350 $", () => {
    for (const plan_code of ["pro", "pro_v2", "premium", "PRO_V2 ", "élite", "signature"]) {
      const r = resolveContractorCheckoutIntent({ plan_code });
      expect(r.kind).toBe("rejected");
      expect(r).toMatchObject({ reason: "plan_choice_not_confirmed", planCode: plan_code.trim().toLowerCase() });
    }
    expect(resolveContractorCheckoutIntent({ plan_code: "pro_v2", explicit_plan_choice: "true" }).kind).toBe("rejected");
  });
  it("identifiant de forfait invalide : refusé", () => {
    for (const plan_code of [42, { a: 1 }, "pro v2; drop", "x"]) {
      expect(resolveContractorCheckoutIntent({ plan_code, explicit_plan_choice: true })).toMatchObject({ kind: "rejected", reason: "plan_code_invalid" });
    }
  });
  it("forfait, prix et cycle attendus : toute différence avec le catalogue est refusée", () => {
    const elite = { code: "elite_v2", monthlyPrice: 99900 };
    expect(checkPlanExpectation(elite, { expected_monthly_price_cents: 99900, interval: "month" }, "clara_chat")).toBeNull();
    expect(checkPlanExpectation(elite, { expected_monthly_price_cents: 59900 }, "clara_chat")).toBe("plan_price_mismatch");
    expect(checkPlanExpectation(elite, { expected_monthly_price_cents: 35000 }, "clara_chat")).toBe("plan_price_mismatch");
    expect(checkPlanExpectation(elite, {}, "clara_chat")).toBe("expected_price_required");
    expect(checkPlanExpectation(elite, { expected_monthly_price_cents: "99900" }, "clara_chat")).toBe("expected_price_invalid");
    expect(checkPlanExpectation(elite, { expected_monthly_price_cents: 99900, interval: "year" }, "clara_chat")).toBe("interval_unsupported");
    expect(checkPlanExpectation(elite, { expected_monthly_price_cents: 99900, expected_canonical_plan_code: "pro_v2" }, "clara_chat")).toBe("plan_code_mismatch");
    expect(checkPlanExpectation(elite, {}, "admin_plan_proposal")).toBeNull();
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
  it("sans forfait : récapitulatif canonique 350 $, aucun appel serveur", async () => {
    for (const plan of [undefined, null] as const) {
      const r = await getContractorCheckoutUrl(plan as never);
      expect(r).toEqual({ url: "/entrepreneurs/activation-350?from=activation_350&activate=1", standardActivation: true });
    }
    expect(invoke).not.toHaveBeenCalled();
  });
  it("forfait nommé sans choix explicite : refusé, jamais l'activation 350 $ à sa place", async () => {
    for (const plan of ["pro_v2", "premium", "elite"] as const) {
      const r = await getContractorCheckoutUrl(plan as never);
      expect(r.errorCode).toBe("plan_choice_not_confirmed");
      expect(r.url).toBeUndefined();
      expect(r.standardActivation).toBeUndefined();
    }
    expect(invoke).not.toHaveBeenCalled();
  });
  it("forfait choisi dans Clara : identifiant et prix exacts transmis, réponse différente refusée", async () => {
    getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    invoke.mockResolvedValueOnce({ data: { url: "https://checkout.test/elite", plan_code: "elite_v2", monthly_price_cents: 99900, interval: "month" }, error: null });
    expect(await getContractorCheckoutUrl("elite", { explicitPlanChoice: true, source: "clara_chat", expectedMonthlyPriceCents: 99900 }))
      .toEqual({ url: "https://checkout.test/elite" });
    expect(invoke).toHaveBeenLastCalledWith("create-contractor-checkout", {
      body: { plan_code: "elite", explicit_plan_choice: true, source: "clara_chat", expected_monthly_price_cents: 99900, interval: "month" },
    });
    invoke.mockResolvedValueOnce({ data: { url: "https://checkout.test/other", plan_code: "elite_v2", monthly_price_cents: 99900, interval: "month" }, error: null });
    const wrong = await getContractorCheckoutUrl("premium", { explicitPlanChoice: true, source: "clara_chat", expectedMonthlyPriceCents: 59900 });
    expect(wrong.url).toBeUndefined();
    expect(wrong.errorCode).toBe("plan_price_mismatch");
    invoke.mockResolvedValueOnce({ data: null, error: { message: "non-2xx", context: new Response(JSON.stringify({ error: "x", error_code: "plan_inactive" }), { status: 409 }) } });
    const inactive = await getContractorCheckoutUrl("signature", { explicitPlanChoice: true, source: "clara_chat", expectedMonthlyPriceCents: 149900 });
    expect(inactive).toMatchObject({ errorCode: "plan_inactive" });
    expect(inactive.url).toBeUndefined();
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

import {
  isStandardActivationMetadata, signedSessionPlanCode, standardActivationSms,
} from "../../supabase/functions/_shared/contractorCheckoutIntent";
import { decideContractorNext } from "@/services/alexCopilotEngine";
import StandardActivationCard from "@/components/entrepreneur/StandardActivationCard";

describe("Activation standard — vérifications serveur sur session signée", () => {
  it("une activation 350 $ ne reçoit jamais « pro » par défaut", () => {
    for (const md of [
      { offer: "entry_activation_350" },
      { presence_tier: "launch_12m", entry_tax_contract: "qc-exclusive-v1" },
      { presence_tier: "founder_120m" },
      { offer: "entry_activation_350", plan_code: "pro" },
    ]) {
      expect(isStandardActivationMetadata(md)).toBe(true);
      expect(signedSessionPlanCode(md, "pro", "premium")).toBe("entry_activation_350");
    }
  });
  it("les autres flux gardent leur forfait signé puis leur repli", () => {
    expect(signedSessionPlanCode({ plan_code: "croissance_v2" }, "pro")).toBe("croissance_v2");
    expect(signedSessionPlanCode({}, "pro", null, "premium")).toBe("premium");
    expect(signedSessionPlanCode(null, "pro")).toBe("pro");
    expect(isStandardActivationMetadata({ plan_code: "pro_v2" })).toBe(false);
  });
  it("les fonctions de confirmation utilisent cette règle", () => {
    for (const f of ["activate-contractor-plan", "outbound-checkout-verify"]) {
      const src = readFileSync(`supabase/functions/${f}/index.ts`, "utf8");
      expect(src).toContain("signedSessionPlanCode(session.metadata");
      expect(src).not.toMatch(/metadata\?\.plan_code[^\n]*"pro"/);
    }
  });
});

describe("Activation standard — SMS de réponse", () => {
  it("même récapitulatif 350 $, aucun forfait ni rendez-vous promis", () => {
    const url = "https://unpro.ca/entrepreneurs/activation-350?from=activation_350&activate=1";
    const sms = standardActivationSms("Marie", url);
    expect(sms.startsWith("Marie, voici")).toBe(true);
    expect(sms).toContain("350 $ + taxes, paiement unique, 12 mois");
    expect(sms).toContain("Aucun rendez-vous inclus par défaut");
    expect(sms).toContain(url);
    expect(sms).not.toMatch(/plan |\/mois/);
    expect(standardActivationSms(null, url).startsWith("Voici votre lien")).toBe(true);
    const src = readFileSync("supabase/functions/agent-activation-reply/index.ts", "utf8");
    for (const banned of ["pickPlan", "create-contractor-checkout", "recommendPlan"]) expect(src).not.toContain(banned);
  });
});

describe("Activation standard — conversation, cartes et écrans", () => {
  it("Clara propose l'activation 350 $ après l'objectif, sans forfait mensuel", () => {
    const d = decideContractorNext(
      { mode: "contractor_onboarding", contractorIdentity: { businessName: "Test inc." }, aippPreview: { score: 50, topGap: "x" }, objective: "Recevoir plus de rendez-vous" } as never,
      "Recevoir plus de rendez-vous",
    );
    expect(d.alexText).toContain("350 $ + taxes");
    expect(d.alexText).toContain("402,41 $");
    expect(d.alexText).toContain("Aucun rendez-vous inclus par défaut");
    expect(d.alexText).not.toMatch(/\/mois|plan Pro|plan Premium/);
    expect(d.quickReplies?.map((q) => q.action.kind)).toEqual(["open_standard_activation", "open_appointment_options", "send"]);
    expect((d.sessionPatch as { recommendedPlan?: string }).recommendedPlan).toBeUndefined();
  });
  it("carte standard : même récapitulatif, option rendez-vous distincte", () => {
    localStorage.setItem("unpro-lang", "fr");
    render(<LanguageProvider><MemoryRouter><StandardActivationCard /></MemoryRouter></LanguageProvider>);
    const cta = screen.getByTestId("standard-activation-cta") as HTMLAnchorElement;
    expect(cta.getAttribute("href")).toBe("/entrepreneurs/activation-350?from=activation_350&activate=1");
    expect(screen.getByTestId("standard-activation-appointments").textContent).toContain("Aucun rendez-vous inclus par défaut");
    expect(invoke).not.toHaveBeenCalled();
  });
  it("aucun point d'entrée ne retombe sur un forfait par défaut", () => {
    const read = (p: string) => readFileSync(p, "utf8");
    expect(read("src/pages/entrepreneur/activation/ScreenPlan.tsx")).not.toContain('|| "pro_v2"');
    expect(read("src/pages/entrepreneur/activation/ScreenPayment.tsx")).not.toContain('state.selected_plan || "pro_v2"');
    expect(read("src/pages/entrepreneur/PageOnboardingPayment.tsx")).not.toContain('|| "pro_v2"');
    expect(read("src/pages/PageHomeAlexConversationalLite.tsx")).not.toContain('planCode || "pro"');
    expect(read("src/features/alex/visual/AlexActionRenderer.tsx")).not.toContain('|| "premium"');
    expect(read("src/pages/entrepreneur/EntrepreneurVoiceSalesPage.tsx")).not.toContain('|| "pro"}`');
    expect(read("src/hooks/useAlexConversationLite.ts")).not.toContain("activer votre plan Pro");
  });
});
