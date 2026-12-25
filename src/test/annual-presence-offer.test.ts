import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ANNUAL_PRESENCE_LINE_TYPE, PLAN_PRESENCE_SESSION_METADATA, annualPresenceLineItem, decideAnnualPresence, isPreRuleProposal, isPresenceOverlapError, planCheckoutParity, planFirstPaymentCents, sessionMatchesPresence, verifyCombinedPresenceLine } from "../../supabase/functions/_shared/annualPresence";
import { annualPresenceLines, readPresenceDecision } from "@/lib/pricing/annualPresenceView";
import { ENTRY_350, OFFER_350 } from "@/lib/copy/offer350";
import { homeFin3 } from "@/lib/copy/homeFin3";
import { OFFER } from "../../supabase/functions/_shared/offerCopy";

describe("Présence IA annuelle : décision serveur, achat combiné, aucune double facturation", () => {
  it("Présence valide ou droit historique prouvé : forfait seul", () => {
    expect(decideAnnualPresence({ rpc: { required: false, reason: "valid_annual_presence", valid_until: "2027-06-01T00:00:00Z" }, preRuleProposal: false }))
      .toEqual({ include: false, reason: "valid_annual_presence", validUntil: "2027-06-01T00:00:00Z" });
    expect(decideAnnualPresence({ rpc: { required: false, reason: "historical_subscription" }, preRuleProposal: false })?.include).toBe(false);
    expect(decideAnnualPresence({ rpc: { required: false, reason: "historical_activation" }, preRuleProposal: false })?.include).toBe(false);
  });
  it("aucune Présence valide (nouvelle ou expirée) : ligne 350 $ ajoutée au même paiement", () => {
    expect(decideAnnualPresence({ rpc: { required: true, reason: "annual_presence_required" }, preRuleProposal: false })).toEqual({ include: true, reason: "annual_presence_required", validUntil: null });
    expect(decideAnnualPresence({ rpc: { required: true, reason: "annual_presence_expired" }, preRuleProposal: false })?.reason).toBe("annual_presence_expired");
  });
  it("aucun contournement large : code de plan, activation_status ou raison inconnue ne suffisent pas", () => {
    expect(decideAnnualPresence({ rpc: { required: false, reason: "croissance_v2" }, preRuleProposal: false })).toBeNull();
    expect(decideAnnualPresence({ rpc: "presence", preRuleProposal: false })).toBeNull();
    expect(decideAnnualPresence({ rpc: null, preRuleProposal: false })).toBeNull();
  });
  it("droit antérieur non prouvé : ni accordé ni facturé, caisse bloquée jusqu'à la revue", () => {
    const d = decideAnnualPresence({ rpc: { required: true, blocked: true, reason: "historical_right_review_required" }, preRuleProposal: true });
    expect(d).toEqual({ include: false, reason: "historical_right_review_required", validUntil: null, blocked: true });
    expect(decideAnnualPresence({ rpc: { required: true, blocked: true, reason: "croissance_v2" }, preRuleProposal: false })).toBeNull();
    expect(readPresenceDecision({ required: true, blocked: true, reason: "historical_right_review_required" })).toEqual({ state: "unknown" });
  });
  it("SQL : abonnement historique seulement antérieur à la règle ET prouvé par Stripe; droit figé seulement confirmé", () => {
    const sql = readFileSync("drizzle/migrations/0044_checkout_reservation_and_historical_right_provenance.sql", "utf8");
    const fn = sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.annual_presence_decision"), sql.indexOf("REVOKE ALL ON FUNCTION public.annual_presence_decision"));
    expect(fn).toMatch(/cs\.created_at < rule_at\s+AND cs\.stripe_subscription_id IS NOT NULL\s+AND EXISTS \(\s+SELECT 1 FROM public\.stripe_webhook_events e/);
    expect(fn).toMatch(/h\.review_status = 'confirmed' AND h\.stripe_mode = mode/);
    expect(fn).toMatch(/'blocked', true, 'reason', 'historical_right_review_required'/);
    expect(sql).toMatch(/WHEN q\.qa THEN 'qa_test_only' ELSE 'unproven_activation_status'/);
    expect(sql).toMatch(/length\(coalesce\(trim\(_reason\), ''\)\) < 20/);
  });
  it("proposition affiliée émise avant la règle : conditions d'origine; après : Présence incluse", () => {
    expect(isPreRuleProposal("2026-10-01T00:00:00Z")).toBe(true);
    expect(isPreRuleProposal("2026-11-10T00:00:00Z")).toBe(false);
    expect(decideAnnualPresence({ rpc: { required: true, reason: "annual_presence_required" }, preRuleProposal: true })?.reason).toBe("existing_promotion");
  });
  it("ligne Présence : ponctuelle, 350 $ CAD, quantité 1, identifiable", () => {
    const li = annualPresenceLineItem();
    expect(li.price_data.unit_amount).toBe(35000);
    expect(li.price_data.currency).toBe("cad");
    expect("recurring" in li.price_data).toBe(false);
    expect(li.price_data.product_data.metadata.type).toBe(ANNUAL_PRESENCE_LINE_TYPE);
  });
  it("session ouverte réutilisée seulement avec la même décision Présence", () => {
    expect(sessionMatchesPresence({ annual_presence: "included" }, true)).toBe(true);
    expect(sessionMatchesPresence({}, true)).toBe(false);
    expect(sessionMatchesPresence({ annual_presence: "included" }, false)).toBe(false);
  });
  it("webhook (fixture synthétique) : seule une ligne 350 $ exacte, non réduite, ouvre le droit", () => {
    const session = { payment_status: "paid", currency: "cad", metadata: { annual_presence: "included", annual_presence_cents: "35000" } };
    const line = (o: Record<string, unknown> = {}) => ({ quantity: 1, amount_subtotal: 35000, amount_discount: 0, currency: "cad", price: { type: "one_time", unit_amount: 35000, product: { metadata: { type: ANNUAL_PRESENCE_LINE_TYPE } } }, ...o });
    const plan = { quantity: 1, amount_subtotal: 50000, price: { type: "recurring", unit_amount: 50000, product: { metadata: {} } } };
    expect(verifyCombinedPresenceLine(session, [plan, line()])).toEqual({ ok: true });
    expect(verifyCombinedPresenceLine(session, [plan])).toEqual({ ok: false, reason: "missing_line" });
    expect(verifyCombinedPresenceLine(session, [line({ amount_discount: 17500 })])).toEqual({ ok: false, reason: "discounted" });
    expect(verifyCombinedPresenceLine(session, [line({ amount_subtotal: 1 })])).toEqual({ ok: false, reason: "amount" });
    expect(verifyCombinedPresenceLine(session, [line({ quantity: 2 })])).toEqual({ ok: false, reason: "quantity" });
    expect(verifyCombinedPresenceLine({ ...session, payment_status: "unpaid" }, [line()])).toEqual({ ok: false, reason: "unpaid" });
    expect(verifyCombinedPresenceLine({ ...session, metadata: {} }, [line()])).toEqual({ ok: false, reason: "not_tagged" });
    expect(isPresenceOverlapError('new row violates: annual_presence_still_valid')).toBe(true);
  });
  it("checkout : forfait payant = profil + Présence IA inclus, aucune ligne 350 $ ni frais de profil", () => {
    const src = readFileSync("supabase/functions/create-checkout-session/index.ts", "utf8");
    expect(src).not.toContain("annualPresenceLineItem");
    expect(src).not.toContain("ANNUAL_PRESENCE_SESSION_METADATA");
    expect(src).toContain("const presenceIncluded = false as boolean;");
    expect(src).toContain("if (quoteRow) profileFeeCents = 0;");
    expect(src).toContain("...(presenceBundled && PLAN_PRESENCE_SESSION_METADATA)");
    expect(src).toContain("planCheckoutParity(displayedTodayCents, personalizedPriceCents)");
    expect(src).toContain("couponParams.applies_to = { products: [planProduct] }");
    // L'offre profil seule à 350 $ + taxes reste en place.
    expect(src).toContain('offer: isEntryActivation ? "entry_activation_350"');
  });
  it("webhook : renouvellement après expiration permis, doublon < 12 mois refusé par garde SQL", () => {
    const src = readFileSync("supabase/functions/stripe-webhook/index.ts", "utf8");
    expect(src).toContain('.gte("created_at", addCalendarMonths(new Date(), -120).toISOString())');
    expect(src).toContain("presenceMonthsFromLedger(r.metadata)");
    expect(src).toContain("verifyCombinedPresenceLine(session");
    expect(src).toContain("isPresenceOverlapError(ledgerErr.message)");
  });
});

describe("plan personnalisé : Présence IA incluse dans tout forfait payant (décision 2026-12-25)", () => {
  it("Présence absente : 500 $ → TPS 25,00 $, TVQ 49,88 $, total 574,88 $, aucun 350 $ ajouté", () => {
    const v = annualPresenceLines(50000, readPresenceDecision({ required: true, reason: "annual_presence_required" }));
    expect(v.includePresence).toBe(false);
    expect(v.bundled).toBe(true);
    expect(v.today).toEqual({ gst: 2500, qst: 4988, total: 57488 });
    expect(v.note).toContain("inclus dans ce forfait, sans supplément");
  });
  it("Présence valide : forfait seul 574,88 $, date d'échéance réelle", () => {
    const v = annualPresenceLines(50000, readPresenceDecision({ required: false, reason: "valid_annual_presence", valid_until: "2027-06-15T16:00:00Z" }));
    expect(v.today.total).toBe(57488);
    expect(v.note).toContain("15 juin 2027");
  });
  it("décision inconnue et anglais : même total, même inclusion", () => {
    expect(annualPresenceLines(50000, readPresenceDecision(undefined)).today.total).toBe(57488);
    const en = annualPresenceLines(50000, readPresenceDecision(undefined), "en");
    expect(en.note).toBe("Profile and 12 months of AI Presence ($350 value) included with this plan at no extra charge.");
  });
  it("serveur : parité du premier paiement et métadonnées sans fausse activation 350", () => {
    expect(planFirstPaymentCents(50000)).toEqual({ subtotal: 50000, gst: 2500, qst: 4988, total: 57488 });
    expect(planCheckoutParity(57488, 50000)).toEqual({ ok: true });
    expect(planCheckoutParity(undefined, 50000)).toEqual({ ok: true });
    // Ancien écran (forfait + 350 $ taxes incluses) : le client paie moins, jamais plus.
    expect(planCheckoutParity(97729, 50000)).toEqual({ ok: true });
    expect(planCheckoutParity(50000, 50000)).toEqual({ ok: false, expected_today_cents: 57488 });
    expect(PLAN_PRESENCE_SESSION_METADATA.annual_presence).toBe("bundled_with_plan");
    expect(PLAN_PRESENCE_SESSION_METADATA.annual_presence_cents).toBe("0");
    // Le webhook n'inscrit une activation 350 $ que pour une ligne 350 $ réellement payée.
    expect(verifyCombinedPresenceLine({ payment_status: "paid", currency: "cad", metadata: { ...PLAN_PRESENCE_SESSION_METADATA } }, [])).toEqual({ ok: false, reason: "not_tagged" });
  });
});

describe("formulation commerciale (décision 2026-11-18) : paiement unique, 12 mois, sans abonnement", () => {
  it("FR/EN et miroir serveur : paiement unique, 12 mois, jamais « par année »", () => {
    const all = JSON.stringify([OFFER_350, ENTRY_350, homeFin3.en.entrepreneurs.note, OFFER.payment_note]);
    expect(all).not.toMatch(/par année|per year|\/an\b/i);
    expect(ENTRY_350.paymentLabel).toBe("Paiement unique · sans abonnement automatique · taxes en sus");
    expect(ENTRY_350.paymentNote).toContain("paiement unique");
    expect(ENTRY_350.paymentNote).toContain("402,41 $");
    expect(OFFER.payment_note).toContain("payés une fois");
    expect(homeFin3.en.entrepreneurs.note).toContain("one-time payment");
  });
  it("carte de présence : bénéfices expliqués et modalités de l’activation conservées", () => {
    expect(ENTRY_350.fallback.price).toBe("350 $ + taxes");
    expect(ENTRY_350.fallback.scope).toBe("Votre profil + 12 mois de présence IA sur UNPRO");
    expect(ENTRY_350.fallback.payment).toContain("Paiement unique");
    expect(ENTRY_350.fallback.payment).toContain("sans abonnement ni renouvellement automatique");
    expect(ENTRY_350.fallback.cta).toBe("Bâtir ma présence — 350 $ + taxes");
    expect(ENTRY_350.fallback.appointments).toBe("Les rendez-vous ne sont pas inclus.");
    expect(ENTRY_350.fallback.appointmentsHelp).toContain("prix et son volume");
    expect(ENTRY_350.fallback.aiLimit).toContain("ne garantit pas un classement ni une recommandation externe");
  });
});
