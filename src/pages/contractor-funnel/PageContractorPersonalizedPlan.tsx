import CreditCampaignNotice from "@/components/contractor/CreditCampaignNotice";
import ContractorAffiliateTeaser from "@/components/contractor/ContractorAffiliateTeaser";
/**
 * UNPRO — Personalized Pricing Plan
 * Route: /entrepreneur/plan-personnalise/:quoteId
 * Mobile-first cinematic dark glassmorphism. Outcome-first copy.
 */
import { contractorLoginPath } from "@/lib/routing/contractorAuthHandoff";
import { resumeContractorActivation } from "@/services/contractorActivationResume";
import { reconcileQuoteDetail, planReturnUrl } from "@/lib/billing/reconcileQuotePayment";
import { returnConfirmationMode } from "../../../supabase/functions/_shared/checkoutGuards";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  TrendingUp,
  MapPin,
  ShieldCheck,
  Sparkles,
  ChevronDown,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { CallUnproLink } from "@/components/contact/CallUnproLink";
import {
  fetchPricingQuote,
  formatCAD,
  formatCADFromDollars,
  formatCADCents,
  type PricingQuote,
} from "@/services/contractorPricingQuoteService";
import { supabase } from "@/integrations/supabase/client";
import { redirectToCheckout } from "@/lib/redirectToCheckout";
import { setActiveQuoteId } from "@/lib/checkoutUrl";
import { buildCommercialLines } from "@/lib/pricing/priceBreakdown";
import { buildAppointmentGuarantee } from "@/lib/pricing/appointmentGuarantee";
import { appointmentPlanPayable } from "../../../supabase/functions/_shared/pricingModes";

import { trackFunnelStep, trackFunnelFailure } from "@/lib/analytics/funnelSteps";
import { inputsFromQuote, PlanGoalAdjuster, type GoalAdjusterState } from "@/components/contractor-plan/PlanGoalAdjuster";
import { ClaraBudgetFallback } from "@/components/contractor-plan/ClaraBudgetFallback";
import { appointmentOutcome, goalNeeds, quebecTaxes } from "@/lib/pricing/planGoalModel";
import { ENTRY_350 } from "@/lib/copy/offer350";
import { needsFromExplanation } from "@/lib/pricing/planNeedsView";
import { EntryActivation350Card } from "@/components/entrepreneur/EntryActivation350Card";
import { annualPresenceLines, PLAN_PRESENCE_INCLUDED, readPresenceDecision, type PresenceDecisionView } from "@/lib/pricing/annualPresenceView";
import {
  CONTRACTOR_OBJECTIVE_CTA,
  isContractorObjective,
} from "@/lib/routing/contractorPlanRoute";
import { toast } from "sonner";
import { useLanguage } from "@/components/ui/LanguageToggle";
import { useAlexVoice } from "@/contexts/AlexVoiceContext";

const PLAN_LABEL: Record<string, string> = {
  presence: "Présence",
  depart: "Départ",
  croissance_v2: "Croissance",
  pro_v2: "Pro",
  elite_v2: "Élite",
  signature_v2: "Signature",
  // superseded codes still returned by older quotes
  local: "Départ",
  croissance: "Croissance",
  pro: "Pro",
  premium: "Élite",
  domination: "Signature",
  recrue: "Présence",
  elite: "Élite",
  signature: "Signature",
};

/** État EXACT de l'offre affilié, validé côté serveur. Jamais dérivé de l'URL. */
interface AffiliateOfferState {
  offer_exists: boolean;
  status?: "offered" | "accepted" | "granted" | "consumed" | "expired" | "revoked";
  offered_appointments?: number;
  granted_appointments?: number;
  consumed_appointments?: number;
  remaining_appointments?: number;
  promo_valid: boolean;
  promo_code?: string | null;
  discount_percent?: number | null;
  discount_duration?: string | null;
}

export default function PageContractorPersonalizedPlan() {
  const { quoteId } = useParams<{ quoteId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  // Offre affilié : code promo personnel (50 % du premier mois payé seulement).
  const promoCode = (searchParams.get("promo") ?? "").trim().toUpperCase() || null;
  const affiliateRef = (searchParams.get("ref") ?? "").trim().toUpperCase() || null;
  const offerId = (searchParams.get("offer") ?? "").trim() || null;
  const activationToken = (searchParams.get("t") ?? "").trim() || null;
  const rawObjective = searchParams.get("objective");
  const objective = isContractorObjective(rawObjective) ? rawObjective : null;
  const ctaOrigin = searchParams.get("from");
  const navigate = useNavigate();
  const { openAlex } = useAlexVoice();
  const [quote, setQuote] = useState<PricingQuote | null>(null);
  const [offerState, setOfferState] = useState<AffiliateOfferState | null>(null);
  const [loading, setLoading] = useState(true);
  const [activationConfirmed, setActivationConfirmed] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const { lang } = useLanguage();
  const en = lang === "en";
  // Entente payable confirmée par le serveur quand le volume demandé ne l'est pas.
  const [altQuote, setAltQuote] = useState<PricingQuote | null>(null);
  const [altState, setAltState] = useState<"idle" | "loading" | "ready" | "none">("idle");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [breakdownOpen, setBreakdownOpen] = useState(true);
  const [fallbackVisible, setFallbackVisible] = useState(false);
  const [fallbackDeclined, setFallbackDeclined] = useState(false);
  const [goalState, setGoalState] = useState<GoalAdjusterState>({ dirty: false, recomputing: false, valid: true, error: null });
  const onGoalState = useCallback((s: GoalAdjusterState) => setGoalState(s), []);
  // Devis recalculé sur place : adopté sans recharger la page.
  const adoptedQuoteRef = useRef<string | null>(null);

  // Aucune offre n'est affichée sans preuve serveur : un entrepreneur organique
  // non attribué ne voit jamais l'offre affilié.
  useEffect(() => {
    if (!promoCode && !offerId) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc("affiliate_offer_public_state" as never, {
        _offer_id: offerId,
        _promo_code: promoCode,
      } as never);
      if (cancelled || error) return;
      setOfferState(data as unknown as AffiliateOfferState);
    })();
    return () => {
      cancelled = true;
    };
  }, [promoCode, offerId]);


  useEffect(() => {
    if (!quoteId) return;
    if (adoptedQuoteRef.current === quoteId) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    (async () => {
      try {
        const q = await fetchPricingQuote(quoteId);
        const activated = q?.pricing_status === "paid" || (!!q && await resumeContractorActivation(q.company_name) === "/pro");
        if (!cancelled) {
          setQuote(q);
          setActivationConfirmed(activated);
        }
      } catch {
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [quoteId]);

  const waitlisted = quote?.pricing_status === "waitlisted";
  const entryTier = quote?.pricing_explanation?.entry_tier ?? null;
  const entryTiers = quote?.pricing_explanation?.entry_tiers ?? null;
  const volumeQuote = quote?.pricing_explanation as { personalized_volume?: boolean; volume_estimate_available?: boolean; mode_outcome?: string } | null | undefined;
  const byVolume = volumeQuote?.personalized_volume === true;
  const planLabel = entryTier?.label ?? PLAN_LABEL[quote?.recommended_plan ?? ""] ?? "Pro";
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [tierLoading, setTierLoading] = useState<number | null>(null);
  const chooseTier = async (cents: number) => {
    if (!quote || cents === entryTier?.cents) return;
    setTierLoading(cents);
    try {
      const { data, error } = await supabase.functions.invoke("compute-pricing-quote", {
        body: { ...(quote.input_payload ?? {}), personalized_volume: false, entry_tier_cents: cents, quote_id: undefined },
      });
      const newId = (data as { quote_id?: string } | null)?.quote_id;
      if (error || !newId) throw new Error("tier");
      navigate(`/entrepreneur/plan-personnalise/${newId}?${searchParams.toString()}`, { replace: true });
    } catch {
      toast.error("Impossible de changer d'entente pour le moment. Réessayez dans un instant.");
    } finally {
      setTierLoading(null);
    }
  };

  // Taxes du Québec affichées avant paiement : TPS 5 % + TVQ 9,975 %.
  // Les mêmes taux sont appliqués par le serveur sur la page de paiement.
  const baseCents = quote?.recommended_monthly_price ?? 0;
  const { gst: gstCents, qst: qstCents, total: totalWithTaxCents } = quebecTaxes(baseCents);

  // Offre d'entrée 350 $ : jamais affichée si une promotion (affilié, gratuité)
  // est déjà validée côté serveur, si le devis est payé ou en liste d'attente.
  const personalizedView = activationConfirmed || searchParams.get("view") === "personalized" || objective === "upgrade";
  const promotionGranted = !!offerState && (offerState.promo_valid || (offerState.offer_exists && ["granted", "accepted", "offered"].includes(offerState.status ?? "")));
  const entryEligible = !!quote && !activationConfirmed && !personalizedView && quote.pricing_status !== "paid" && !waitlisted && !promotionGranted && totalWithTaxCents > 0;
  // Présence IA annuelle : lue depuis la décision serveur du propriétaire connecté
  // (affichage seulement — le paiement redécide côté serveur au cent près).
  const [presenceDecision, setPresenceDecision] = useState<PresenceDecisionView>({ state: "unknown" });
  const [presenceRefresh, setPresenceRefresh] = useState(0);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data: sess } = await supabase.auth.getSession();
      if (!sess?.session) { if (alive) setPresenceDecision({ state: "unknown" }); return; }
      const { data, error } = await supabase.rpc("my_annual_presence_decision" as never);
      if (!alive) return;
      setPresenceDecision(readPresenceDecision(error ? undefined : data));
    })();
    return () => { alive = false; };
  }, [quote?.id, presenceRefresh]);
  const presenceLines = annualPresenceLines(quote && quote.pricing_status !== "paid" ? baseCents : 0, presenceDecision, lang);
  const checkoutBlocked = goalState.dirty || goalState.recomputing || !goalState.valid;
  // Repli budgétaire (Clara) : l'objectif initial reste celui du devis d'origine.
  const budgetFallback = (quote?.input_payload as Record<string, unknown> | undefined)?.budget_fallback as
    | { from_quote_id?: string | null; initial_target_monthly_appointments?: number | null; monthly_budget_cents?: number }
    | undefined;
  const isBudgetQuote = quote?.pricing_mode === "budget" || (quote?.input_payload as Record<string, unknown> | undefined)?.pricing_mode === "budget";
  const initialTarget = isBudgetQuote
    ? (budgetFallback?.initial_target_monthly_appointments ?? null)
    : (quote?.target_monthly_appointments ?? null);
  const adoptBudgetQuote = (q: PricingQuote) => {
    setGoalState({ dirty: false, recomputing: false, valid: true, error: null });
    adoptQuote(q);
  };
  const adoptQuote = (q: PricingQuote) => {
    adoptedQuoteRef.current = q.id;
    setQuote(q);
    navigate(`/entrepreneur/plan-personnalise/${q.id}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`, { replace: true });
  };
  const openPresence = () => {
    setFallbackVisible(true);
    setTimeout(() => document.getElementById("presence-fallback")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  // Étape « plan présenté » : écrite une seule fois par session et par devis.
  useEffect(() => {
    if (!quote) return;
    void trackFunnelStep("plan_presented", {
      subjectId: quote.id,
      contractorId: quote.contractor_id ?? null,
      city: quote.city ?? null,
      metadata: {
        plan_code: quote.recommended_plan,
        pricing_status: quote.pricing_status,
        monthly_price: quote.recommended_monthly_price,
        objective,
        from: ctaOrigin,
      },
    });
  }, [quote, objective, ctaOrigin]);

  // Retour depuis Stripe : succès ou annulation, jamais deviné.
  const checkoutOutcome = searchParams.get("checkout");
  useEffect(() => {
    if (!quote || !checkoutOutcome) return;
    // A redirect is not payment evidence. Payment/activation events belong
    // exclusively to the verified server webhook, including TEST separation.
    if (checkoutOutcome === "canceled") {
      void trackFunnelFailure("checkout_created", "checkout_canceled_by_user", {
        subjectId: quote.id,
      });
    }
  }, [quote, checkoutOutcome]);

  /* Étape 4 : activation payante affichée SEULEMENT après confirmation serveur
     (webhook Stripe → pricing_status = "paid"). Le retour Stripe seul ne suffit pas. */
  type ConfirmState = "idle" | "waiting" | "paid" | "timeout" | "no_session" | "expired" | "unpaid" | "confirmation_failed" | "already_active" | "duplicate_payment";
  const [paymentConfirm, setPaymentConfirm] = useState<ConfirmState>("idle");
  const [confirmLivemode, setConfirmLivemode] = useState<boolean | null>(null);
  const stripeSessionId = searchParams.get("session_id");
  const confirmMode = returnConfirmationMode(searchParams.toString());
  useEffect(() => {
    if (!quoteId || checkoutOutcome !== "success") return;
    // Sans identifiant valable, l'URL ne prouve rien : seule la corrélation
    // serveur (devis + compte connecté + registre/événements Stripe signés) compte.
    const sid = confirmMode === "confirm" ? stripeSessionId : null;
    let cancelled = false;
    const done = (st: ConfirmState) => { if (!cancelled) setPaymentConfirm(st); };
    const onPaid = () => {
      done("paid");
      setTimeout(() => { if (!cancelled) navigate("/pro", { replace: true }); }, 6000);
    };
    setPaymentConfirm("waiting");
    void (async () => {
      for (let i = 0; i < 20 && !cancelled; i++) {
        try {
          const q = await fetchPricingQuote(quoteId);
          if (q?.pricing_status === "paid") return onPaid();
        } catch { /* on réessaie */ }
        if (i === 0 || i === 4 || i === 10 || i === 19) {
          const r = await reconcileQuoteDetail(quoteId, sid);
          const st = r.status;
          if (cancelled) return;
          if (typeof r.livemode === "boolean") setConfirmLivemode(r.livemode);
          if (st === "paid") return onPaid();
          if (st === "already_active") return done("already_active");
          if (st === "duplicate_payment") return done("duplicate_payment");
          if (st === "invalid_session" || st === "no_session") return done("no_session");
          if (st === "expired") return done("expired");
          if (st === "confirmation_failed") return done("confirmation_failed");
          if (st === "unpaid" || st === "open") { if (i >= 4) return done("unpaid"); }
        }
        await new Promise((r) => setTimeout(r, 3000));
      }
      done("timeout");
    })();
    return () => { cancelled = true; };
  }, [checkoutOutcome, confirmMode, stripeSessionId, quoteId, navigate]);

  const backToActivation = () => {
    const keep = new URLSearchParams(searchParams);
    keep.delete("checkout");
    keep.delete("session_id");
    const qs = keep.toString();
    setPaymentConfirm("idle");
    navigate(`/entrepreneur/plan-personnalise/${quoteId}${qs ? `?${qs}` : ""}`, { replace: true });
  };

  const handleActivate = (target?: PricingQuote) => payFor(target ?? quote, !!target);
  const payFor = async (quote: PricingQuote | null, isAlt: boolean) => {
    if (!quote || checkoutBlocked || checkoutLoading || waitlisted ||
        !appointmentPlanPayable(quote.recommended_monthly_price, quote.guaranteed_appointments).payable) return;
    setCheckoutLoading(true);
    setCheckoutError(null);
    try {
      // Un entrepreneur arrivé par SMS n'a pas encore de compte : on l'amène
      // se connecter et il revient exactement sur son plan, sans rien reperdre.
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        setActiveQuoteId(quote.id);
        const next = `${window.location.pathname}${window.location.search}`;
        setCheckoutLoading(false);
        navigate(contractorLoginPath(next));
        return;
      }
      const { data, error } = await supabase.functions.invoke(
        "create-checkout-session",
        {
          body: {
            planId: quote.recommended_plan,
            billingInterval: "month",
            quoteId: quote.id,
            // Le montant affiché est transmis pour contrôle : le serveur refuse
            // la transaction si elle ne correspond pas au devis, au cent près.
            displayedPriceCents: quote.recommended_monthly_price,
            // Contrôle de parité : le serveur refuse si sa Présence IA ou le
            // total du premier paiement diffère de ce qui est affiché.
            // Profil + Présence IA inclus : le premier paiement est le forfait et ses taxes.
            displayedTodayCents: quebecTaxes(quote.recommended_monthly_price).total,
            displayedPresenceIncluded: false,
            ...(promoCode && { promoCode }),
            ...(affiliateRef && { ref: affiliateRef }),
            ...(offerId && { offerId }),
            ...(activationToken && { activationToken }),
            successUrl: planReturnUrl(window.location.origin, quote.id, window.location.search, "success"),
            cancelUrl: planReturnUrl(window.location.origin, quote.id, window.location.search, "canceled"),
          },
        },
      );
      let payload = data as { url?: string; sessionId?: string; error?: string; code?: string } | null;
      if (!payload && error) {
        const ctx = (error as { context?: Response }).context;
        try { if (ctx && typeof ctx.json === "function") payload = await ctx.clone().json(); } catch { /* corps illisible */ }
      }
      if (payload?.code === "appointment_commitment_missing") {
        // Ancien devis sans volume inclus : jamais facturé; on montre la reprise.
        setCheckoutError(payload.error ?? "Le nombre de rendez-vous inclus n'est pas encore confirmé. Aucun paiement n'a été créé.");
        setCheckoutLoading(false);
        if (isAlt) { setAltQuote(null); setAltState("none"); }
        else setQuote((q) => (q ? { ...q, guaranteed_appointments: 0 } : q));
        return;
      }
      if (payload?.error && ["checkout_reconciliation_pending", "checkout_in_progress", "checkout_reservation_unavailable", "checkout_state_unverified", "payment_received_pending", "already_paid"].includes(payload.code ?? "")) {
        // Message serveur exact : aucun paiement en double n'est créé.
        setCheckoutError(payload.error);
        setCheckoutLoading(false);
        return;
      }
      if (payload?.code === "presence_mismatch" || payload?.code === "checkout_total_mismatch") {
        setCheckoutError(payload.error ?? "Le montant affiché ne correspond plus au montant à payer. Aucun paiement n'a été créé.");
        setCheckoutLoading(false);
        setPresenceRefresh((n) => n + 1);
        return;
      }
      if (payload?.code === "annual_presence_due_with_free_plan" || payload?.code === "annual_presence_unverified") {
        setCheckoutError(payload.error ?? "Impossible de vérifier votre Présence IA. Aucun paiement n'a été créé.");
        setCheckoutLoading(false);
        setPresenceRefresh((n) => n + 1);
        if (payload.code === "annual_presence_due_with_free_plan") openPresence();
        return;
      }
      if (payload?.error) throw new Error(payload.error);
      if (error) throw error;
      const url = payload?.url;
      if (!url) throw new Error("url_manquante");

      await trackFunnelStep("checkout_created", {
        subjectId: quote.id,
        contractorId: quote.contractor_id ?? null,
        metadata: {
          plan_code: quote.recommended_plan,
          stripe_session_id: payload?.sessionId ?? null,
          promo_code: promoCode,
          objective,
          from: ctaOrigin,
        },
      });

      redirectToCheckout(url);
      setTimeout(() => setCheckoutLoading(false), 2500);
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      void trackFunnelFailure("checkout_created", reason, { subjectId: quote.id });
      setCheckoutError(en ? "Payment could not start. Nothing was charged. Please try again." :
        "Le paiement n'a pas pu démarrer. Réessayez, ou écrivez à Clara pour terminer avec un humain.",
      );
      toast.error("Le paiement n'a pas pu démarrer.");
      setCheckoutLoading(false);
    }
  };

  // Volume demandé non confirmé : on demande au serveur l'entente de départ
  // réellement payable (règles existantes), une seule fois par devis.
  const altSourceId = quote && !entryEligible && byVolume && !waitlisted && quote.pricing_status !== "paid" && !checkoutBlocked &&
    !promotionGranted && !offerId && !(quote.input_payload as Record<string, unknown> | undefined)?.affiliate_proposal_id &&
    !appointmentPlanPayable(quote.recommended_monthly_price, quote.guaranteed_appointments).payable ? quote.id : null;
  useEffect(() => {
    setAltQuote(null);
    if (!altSourceId || !quote) { setAltState("idle"); return; }
    let alive = true;
    setAltState("loading");
    void (async () => {
      const key = `unpro:plan-alt:${altSourceId}`;
      try {
        let altId: string | null = null;
        try { altId = sessionStorage.getItem(key); } catch { /* stockage indisponible */ }
        if (!altId) {
          const { data, error } = await supabase.functions.invoke("compute-pricing-quote", {
            body: { ...(quote.input_payload ?? {}), personalized_volume: false, entry_tier_cents: undefined, quote_id: undefined },
          });
          altId = (data as { quote_id?: string } | null)?.quote_id ?? null;
          if (error || !altId) throw new Error("alt");
          try { sessionStorage.setItem(key, altId); } catch { /* stockage indisponible */ }
        }
        const alt = await fetchPricingQuote(altId);
        if (!alive) return;
        const ok = !!alt && alt.pricing_status === "offered" && (alt.recommended_monthly_price ?? 0) > 0 &&
          appointmentPlanPayable(alt.recommended_monthly_price, alt.guaranteed_appointments).payable;
        setAltQuote(ok ? alt : null);
        setAltState(ok ? "ready" : "none");
      } catch {
        if (alive) setAltState("none");
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [altSourceId]);

  if (paymentConfirm !== "idle") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050816] text-white p-6">
        <div className="max-w-md text-center space-y-4" data-testid="payment-confirmation">
          <p className="text-xs uppercase tracking-wider text-white/60">Confirmation</p>
          {paymentConfirm === "waiting" && (
            <>
              <Loader2 className="w-8 h-8 animate-spin mx-auto opacity-70" />
              <h1 className="text-2xl font-semibold">Confirmation du paiement en cours…</h1>
              <p className="text-white/70">Votre entente sera activée dès que le paiement est confirmé.</p>
            </>
          )}
          {paymentConfirm === "paid" && (
            <>
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <h1 className="text-2xl font-semibold">Votre entente est activée.</h1>
              <ul className="text-sm text-white/75 space-y-1">
                <li>Compte connecté ✓</li>
                <li>Fiche rattachée{quote?.company_name ? ` : ${quote.company_name}` : ""} ✓</li>
                <li>Forfait {planLabel} activé ✓</li>
              </ul>
              <div className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.08] p-3 text-left text-xs text-white/80">
                <p className="font-semibold text-amber-200">Avant de recevoir des mandats</p>
                <p className="mt-1">UNPRO doit encore vérifier votre licence RBQ et votre fiche. Le paiement ne remplace pas cette vérification.</p>
              </div>
              <button onClick={() => navigate("/pro", { replace: true })} className="rounded-full px-6 py-3 bg-amber-500 text-black font-semibold">
                Ouvrir mon espace entrepreneur
              </button>
            </>
          )}
          {(paymentConfirm === "already_active" || paymentConfirm === "duplicate_payment") && (
            <div data-testid="payment-already-active" className="space-y-4">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <p className="inline-block rounded-full border border-white/20 px-3 py-1 text-xs font-semibold">
                {confirmLivemode ? "Paiement réel confirmé" : "Paiement TEST confirmé"}
              </p>
              <h1 className="text-2xl font-semibold">Votre profil est déjà activé.</h1>
              {paymentConfirm === "duplicate_payment" ? (
                <p className="text-white/80">Ce paiement s'ajoute à une activation déjà confirmée. Aucune activation en double n'a été faite; UNPRO a été avertie pour le remboursement.</p>
              ) : (
                <p className="text-white/80">L'activation 350&nbsp;$ est inscrite chez UNPRO. Aucun autre paiement n'est requis.</p>
              )}
              <p className="text-sm font-semibold text-amber-200">Ne payez pas une deuxième fois.</p>
              <button onClick={() => navigate("/pro", { replace: true })} className="rounded-full px-6 py-3 bg-amber-500 text-black font-semibold">
                Ouvrir mon espace entrepreneur
              </button>
            </div>
          )}
          {paymentConfirm === "no_session" && (
            <>
              <h1 className="text-2xl font-semibold">Paiement introuvable pour ce lien</h1>
              <p className="text-white/70">Nous n'avons pas pu associer ce lien à un paiement sur ce compte. Si vous venez de payer, ne payez pas une deuxième fois : vérifiez votre reçu Stripe ou appelez UNPRO.</p>
              <button onClick={() => window.location.reload()} className="rounded-full px-6 py-3 bg-amber-500 text-black font-semibold">
                Vérifier à nouveau
              </button>
              <button onClick={backToActivation} className="block mx-auto text-sm text-white/80 underline">
                Retour à mon activation
              </button>
              <div className="flex justify-center">
                <CallUnproLink context="payment_return_no_session" label="Appeler UNPRO" compact className="text-white/85" />
              </div>
            </>
          )}
          {(paymentConfirm === "expired" || paymentConfirm === "unpaid") && (
            <>
              <h1 className="text-2xl font-semibold">{paymentConfirm === "expired" ? "La page de paiement a expiré" : "Paiement non complété"}</h1>
              <p className="text-white/70">Aucun montant n'a été confirmé. Vous pouvez reprendre le paiement en toute sécurité.</p>
              <button onClick={backToActivation} className="rounded-full px-6 py-3 bg-amber-500 text-black font-semibold">
                Réessayer
              </button>
            </>
          )}
          {(paymentConfirm === "timeout" || paymentConfirm === "confirmation_failed") && (
            <div data-testid="payment-confirmation-problem" className="space-y-4">
              <AlertTriangle className="w-9 h-9 text-amber-300 mx-auto" aria-hidden="true" />
              <h1 className="text-2xl font-semibold">
                {paymentConfirm === "confirmation_failed" ? "Problème de confirmation" : "Confirmation plus longue que prévu"}
              </h1>
              <p className="text-white/80">
                {paymentConfirm === "confirmation_failed"
                  ? "Stripe a bien reçu votre paiement, mais l'activation n'a pas pu être confirmée chez UNPRO. Notre équipe a été avertie."
                  : "Nous n'avons pas encore reçu la confirmation finale de Stripe. Votre profil n'est pas encore affiché comme activé."}
              </p>
              <p className="text-sm font-semibold text-amber-200">Ne payez pas une deuxième fois.</p>
              <button onClick={() => window.location.reload()} className="rounded-full px-6 py-3 bg-amber-500 text-black font-semibold">
                Vérifier à nouveau
              </button>
              <div className="flex justify-center">
                <CallUnproLink context="payment_confirmation_problem" label="Appeler UNPRO" compact className="text-white/85" />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050816] text-white">
        <Loader2 className="w-8 h-8 animate-spin opacity-60" />
      </div>
    );
  }

  if (loadError) {
    return <div className="min-h-screen flex items-center justify-center bg-[#050816] text-white p-6 text-center"><div role="alert"><p>Impossible de vérifier votre proposition et votre activation. Vos réponses sont conservées.</p><button className="mt-4 rounded-full px-5 py-3 bg-amber-500 text-black font-semibold" onClick={() => window.location.reload()}>Réessayer</button></div></div>;
  }

  if (!quote) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050816] text-white p-6 text-center">
        <div>
          <p className="text-lg mb-4">Aucun devis trouvé.</p>
          <button
            onClick={() => navigate("/entrepreneur/devis-personnalise")}
            className="rounded-full px-5 py-3 bg-amber-500 text-black font-semibold"
          >
            Repartir avec Clara
          </button>
        </div>
      </div>
    );
  }

  /**
   * Un plan à 0 $ n'existe pas : quand le budget mensuel choisi ne couvre
   * même pas un rendez-vous exclusif, on le dit clairement au lieu
   * d'afficher un prix faux.
   */
  if (!quote.recommended_monthly_price || quote.recommended_monthly_price <= 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#050816] text-white p-6">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-2xl font-semibold">Votre budget mensuel est encore trop serré pour une entente UNPRO.</h1>
          <p className="text-white/70">
            Chaque rendez-vous UNPRO est exclusif : il n'est jamais partagé. Ajustez votre budget
            mensuel ou le nombre de rendez-vous souhaités, et nous vous proposerons une entente
            adaptée à vos objectifs.
          </p>
          <button
            onClick={() => navigate("/entrepreneur/devis-personnalise")}
            className="rounded-full px-6 py-3 bg-amber-500 text-black font-semibold"
          >
            Ajuster mon plan
          </button>
        </div>
      </div>
    );
  }


  const canBuy = appointmentPlanPayable(baseCents, quote.guaranteed_appointments).payable;
  const showPayBar = !entryEligible && quote.pricing_status !== "paid" && !waitlisted && !checkoutBlocked &&
    !tierLoading && !!(byVolume || entryTier || isBudgetQuote);
  // Entente réellement payable : le devis affiché s'il est confirmé, sinon
  // l'alternative confirmée par le serveur. Jamais une estimation.
  const payQuote = canBuy ? quote : altQuote;
  const payTotals = payQuote ? quebecTaxes(payQuote.recommended_monthly_price) : null;
  const payLabel = payQuote ? (payQuote.pricing_explanation?.entry_tier?.label ?? null) : null;
  return (
    <div data-clara-page="contractor-plan" data-clara-step="Proposition personnalisée" className="min-h-screen bg-[#050816] text-white relative overflow-clip pb-8">
      <Helmet>
        <title>Votre plan recommandé · UNPRO</title>
        <meta
          name="description"
          content="Tarification personnalisée selon vos objectifs, votre territoire et votre métier."
        />
      </Helmet>

      {/* Background stack */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-blue-500/10 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-[520px] h-[520px] rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative max-w-2xl mx-auto px-5 pt-12">
        <CreditCampaignNotice />
        {/* En-tête — étape 3 sur 3 */}
        <div className="mb-6">
          <p className="text-sm text-white/60 tracking-wide uppercase" data-testid="plan-step-label">
            {personalizedView ? "Votre proposition personnalisée" : "Étape 3 sur 3 · Votre entente de départ"}
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold mt-2 tracking-[-0.04em]">
            {personalizedView ? "Votre plan actualisé" : "Pour commencer"}{quote.company_name ? `, ${quote.company_name.trim().replace(/[.!?]+$/, "")}` : ""}.
          </h1>
        </div>

        {/* Compte déjà actif : aucune nouvelle invitation à payer. */}
        {activationConfirmed && (
          <GlassCard className="p-6 mb-5 border-emerald-400/30" >
            <div data-testid="already-active">
              <p className="text-lg font-semibold">Votre entente est déjà activée.</p>
              <p className="text-sm text-white/70 mt-1">{quote.pricing_status === "paid" ? "Aucun nouveau paiement n'est requis." : "Votre activation initiale est déjà réglée. Le forfait mensuel ci-dessous est une nouvelle proposition : aucun changement n'est appliqué sans votre confirmation."}</p>
              <button onClick={() => navigate("/pro", { replace: true })} className="mt-4 rounded-full px-5 py-3 bg-amber-500 text-black font-semibold">
                Ouvrir mon espace entrepreneur
              </button>
            </div>
          </GlassCard>
        )}

        {/* Offre affilié — état EXACT vérifié en base. */}
        {offerState && (offerState.promo_valid || (offerState.offer_exists && ["granted", "accepted", "offered"].includes(offerState.status ?? ""))) && (
          <GlassCard className="p-5 mb-5 border-emerald-400/30">
            <div className="flex items-center gap-2 mb-2 text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              <span className="text-xs uppercase tracking-wider">Offre vérifiée</span>
            </div>
            {offerState.offer_exists && offerState.status === "granted" && (
              <p className="text-sm text-white/80">{offerState.remaining_appointments} rendez-vous offerts disponibles sur {offerState.granted_appointments}.</p>
            )}
            {offerState.offer_exists && (offerState.status === "accepted" || offerState.status === "offered") && (
              <p className="text-sm text-white/80">{offerState.offered_appointments} rendez-vous offerts, accordés à l'activation.</p>
            )}
            {offerState.promo_valid && (
              <p className="mt-1 text-sm text-white/80">
                Code <span className="font-semibold text-white">{offerState.promo_code}</span> : {offerState.discount_percent ?? 50} % sur le premier mois payé, une seule fois.
              </p>
            )}
          </GlassCard>
        )}

        {/* Activation d'entrée 350 $ : nouvel entrepreneur sans promotion déjà accordée. */}
        {entryEligible && (
          <EntryActivation350Card
            quoteId={quote.id}
            contractorId={quote.contractor_id ?? null}
            guaranteedAppointments={null}
            affiliateRef={affiliateRef}
            activationToken={activationToken}
            successUrl={planReturnUrl(window.location.origin, quote.id, window.location.search, "success")}
            cancelUrl={planReturnUrl(window.location.origin, quote.id, window.location.search, "canceled")}
            onLogin={() => {
              setActiveQuoteId(quote.id);
              navigate(contractorLoginPath(`${window.location.pathname}${window.location.search}`));
            }}
            onMore={() => {
              const carry = new URLSearchParams(searchParams);
              carry.set("view", "personalized");
              setSearchParams(carry, { replace: true });
              void trackFunnelStep("plan_presented", { subjectId: quote.id, metadata: { from: "entry_350_more" } });
              setTimeout(() => document.getElementById("plan-volume")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
            }}
          />
        )}
        {showPayBar && (
          <section className="mb-4 rounded-2xl border border-amber-300/40 bg-[#101626]/95 p-4 shadow-lg" data-testid="plan-cart-summary" aria-label={en ? "Accept and pay" : "Accepter et payer"}>
            {!canBuy && (
              <p className="mb-3 text-sm text-amber-100" data-testid="volume-not-confirmed">
                {en
                  ? `${quote.target_monthly_appointments} appointments a month is an estimate: this volume is not confirmed for your territory yet, so it is never charged.`
                  : `${quote.target_monthly_appointments} RDV/mois est une estimation : ce volume n’est pas encore confirmé pour votre territoire et n’est jamais facturé.`}
                {payQuote && (en ? " Confirmed agreement available now:" : " Entente confirmée, disponible maintenant :")}
              </p>
            )}
            {payQuote && payTotals ? (
              <>
                <p className="text-sm text-white/85" data-testid="pay-contract-volume">
                  {payLabel ? `${en ? "Plan" : "Forfait"} ${payLabel} · ` : ""}
                  <strong className="text-white">{payQuote.guaranteed_appointments} {en ? "exclusive appointments a month, in your contract" : "RDV exclusifs par mois, inscrits au contrat"}</strong>
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white" data-testid="pay-total">
                  <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(payTotals.total)}</span>
                  <span className="text-base font-semibold"> {en ? "a month, taxes included" : "par mois, taxes incluses"}</span>
                </p>
                <p className="text-xs text-white/75 tabular-nums" data-testid="pay-tax-detail">
                  <span className="inline-block whitespace-nowrap" data-cad="amount">{formatCADCents(payQuote.recommended_monthly_price)}</span> + {en ? "GST" : "TPS"} <span className="inline-block whitespace-nowrap" data-cad="amount">{formatCADCents(payTotals.gst)}</span> + {en ? "QST" : "TVQ"} <span className="inline-block whitespace-nowrap" data-cad="amount">{formatCADCents(payTotals.qst)}</span>
                </p>
                <ul className="mt-2 space-y-1 text-xs text-white/85">
                  <li data-testid="pay-recurrence">{en ? "Monthly subscription, charged today then every month until you cancel. No annual commitment." : "Abonnement mensuel : prélevé aujourd’hui, puis chaque mois jusqu’à l’annulation. Sans engagement annuel."}</li>
                  <li data-testid="pay-presence-included">{PLAN_PRESENCE_INCLUDED[lang].replace(/(\d) \$/g, "$1\u00a0$$")}</li>
                </ul>
                {checkoutError && <div role="alert" className="mt-3 rounded-xl border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-100">{checkoutError}</div>}
                <button type="button" onClick={() => void handleActivate(payQuote)} disabled={checkoutLoading}
                  className="mt-3 flex min-h-12 w-full items-center justify-center rounded-xl bg-amber-400 px-3 py-2 text-base font-semibold text-black disabled:opacity-60" data-testid="add-plan-cart">
                  {checkoutLoading ? <Loader2 className="h-5 w-5 animate-spin" /> : en ? "I accept and pay with Stripe" : "J’accepte et je paie avec Stripe"}
                </button>
              </>
            ) : altState === "loading" ? (
              <p role="status" className="flex items-center gap-2 text-sm text-white/80"><Loader2 className="h-4 w-4 animate-spin" />{en ? "Checking the agreement available now…" : "Vérification de l’entente disponible maintenant…"}</p>
            ) : (
              <>
                <p className="text-sm text-white/85" data-testid="no-payable-plan">{en ? "No appointment plan can be confirmed for payment yet. Nothing is charged." : "Aucun forfait de rendez-vous ne peut encore être confirmé pour paiement. Rien n’est facturé."}</p>
                {!promotionGranted && !activationConfirmed && presenceDecision.state !== "covered" && (
                  <button type="button" onClick={openPresence} className="mt-3 min-h-12 w-full rounded-xl border border-white/25 px-3 py-2 text-sm font-semibold text-white">
                    {en ? "Profile only — $350 + tax, one payment" : "Profil seul — 350\u00a0$ + taxes, paiement unique"}
                  </button>
                )}
              </>
            )}
          </section>
        )}
        {/* Une seule carte : offre → prestations → conditions → prix → action */}
        {/* Une proposition affiliée ou promotionnelle reste liée à son devis : pas de recalcul ici. */}
        {quote.pricing_status !== "paid" && !entryEligible && !waitlisted && !promotionGranted && !offerId && !(quote.input_payload as Record<string, unknown> | undefined)?.affiliate_proposal_id && (
          isBudgetQuote ? (
            <section className="rounded-[28px] border border-white/10 bg-white/[0.04] p-5 mb-4" data-testid="budget-start-summary">
              <h2 className="text-base font-semibold">Votre budget de départ : <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(budgetFallback?.monthly_budget_cents ?? quote.monthly_budget ?? 0)}</span> / mois</h2>
              <p className="mt-1 text-sm text-white/75">
                {initialTarget ? `Votre objectif initial (${initialTarget} RDV/mois) est conservé.` : "Votre objectif initial est conservé."} Le volume ci-dessous est ce que ce budget inclut réellement.
              </p>
              {budgetFallback?.from_quote_id && (
                <button type="button" data-testid="back-to-initial-objective"
                  onClick={() => navigate(`/entrepreneur/plan-personnalise/${budgetFallback.from_quote_id}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`)}
                  className="mt-3 min-h-11 rounded-[18px] border border-white/20 bg-white/5 px-4 text-sm text-white">
                  Revenir à mon offre selon mes objectifs
                </button>
              )}
            </section>
          ) : (
            <PlanGoalAdjuster quote={quote} onQuote={adoptQuote} onState={onGoalState} />
          )
        )}
        {quote.pricing_status !== "paid" && !entryEligible && (() => {
          const guarantee = buildAppointmentGuarantee(quote.guaranteed_appointments ?? null);
          // Nombre EXACT du contrat serveur : jamais la cible ni la capacité.
          const included = typeof quote.guaranteed_appointments === "number" ? quote.guaranteed_appointments : null;
          // Un forfait mensuel payant n'est proposé qu'avec un volume inclus positif (même règle que le serveur).
          if ((checkoutBlocked || (!byVolume && typeof quote.input_payload?.entry_tier_cents !== "number")) && !isBudgetQuote && !waitlisted && !promotionGranted && !offerId && !(quote.input_payload as Record<string, unknown> | undefined)?.affiliate_proposal_id) {
            return <p role="status" className="p-4 text-sm text-white/80">{goalState.error || (goalState.valid ? "Mise à jour du forfait et du prix…" : "Vérifiez les valeurs de votre objectif pour afficher le devis.")}</p>;
          }
          const commitmentReady = appointmentPlanPayable(quote.recommended_monthly_price, included).payable;
          const inputs = inputsFromQuote(quote);
          const target = goalNeeds(inputs);
          const forecast = commitmentReady && included && !waitlisted ? appointmentOutcome(inputs, included) : null;
          const volume = (included ?? 0) * inputs.horizonMonths;
          const gap = target ? Math.max(0, target.appointmentsTotal - volume) : 0;
          const dollars = (n: number) => Math.round(n).toLocaleString("fr-CA") + "\u00a0$";
          return (
            <GlassCard className="p-6 mb-4">
              <div id="plan-volume" data-testid="starter-offer-card">
                <div className="flex items-center gap-2 mb-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span className="text-xs uppercase tracking-wider text-amber-300/80">{personalizedView ? "Votre proposition actualisée" : "Votre forfait de départ"}</span>
                </div>
                <p className="text-2xl font-semibold tracking-[-0.03em]" data-testid="plan-name">{byVolume ? "Forfait personnalisé" : entryTier ? planLabel : `Forfait ${planLabel}`}</p>
                {typeof quote.input_payload?.monthly_capacity === "number" && (
                  <p className="mt-2 text-sm text-white/80" data-testid="plan-capacity">Votre capacité déclarée : {quote.input_payload.monthly_capacity} rendez-vous par mois.</p>
                )}
                {(() => {
                  const qc = quote.input_payload?.qualification as { preferred_work?: string[]; excluded_work?: string[]; no_excluded_work?: boolean; service_areas?: string[]; excluded_areas?: string[]; no_excluded_areas?: boolean } | undefined;
                  if (!qc) return null;
                  const j = (v?: string[]) => { const l = v ?? []; return l.length > 4 ? `${l.slice(0, 4).join(", ")} +${l.length - 4}` : l.join(", "); };
                  return (
                    <dl className="mt-3 space-y-1 text-sm text-white/80" data-testid="plan-declared-preferences">
                      <dt className="text-xs uppercase tracking-wider text-white/60">{quote.company_name ? `${quote.company_name} · ` : ""}{quote.trade_primary} · déclaré</dt>
                      {qc.preferred_work?.length ? <dd>Recherché : {j(qc.preferred_work)}</dd> : null}
                      <dd>Refusé : {qc.no_excluded_work ? "aucune exclusion" : j(qc.excluded_work) || "non précisé"}</dd>
                      {qc.service_areas?.length ? <dd>Territoire : {j(qc.service_areas)}{qc.excluded_areas?.length ? ` · sauf ${j(qc.excluded_areas)}` : ""}</dd> : null}
                    </dl>
                  );
                })()}
                <p className="text-sm text-white/85 mt-1" data-testid="plan-promise">Moins de soumissions inutiles, plus de contrats adaptés.</p>
                <div data-testid="plan-relevance" className="my-4 text-sm text-white/85">
                  {target && forecast ? (
                    <div className="rounded-2xl border border-white/15 p-3" data-testid="plan-coverage">
                      <h3 className="font-semibold">Objectif et forfait sur {inputs.horizonMonths} mois</h3>
                      <dl className="my-3 grid grid-cols-1 gap-x-2 gap-y-1 tabular-nums min-[400px]:grid-cols-[minmax(0,1fr)_auto] [&>dt]:[overflow-wrap:anywhere] [&>dd]:text-right [&>dd]:font-semibold">
                        <dt>{inputs.kind === "profit" ? "Profit visé" : "Chiffre d’affaires visé"}</dt><dd><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{dollars(inputs.amount ?? 0)}</span></dd>
                        <dt>RDV nécessaires</dt><dd>{target.appointmentsTotal}</dd>
                        <dt>RDV inclus à {included}/mois</dt><dd>{volume}</dd>
                        <dt>RDV à trouver ailleurs</dt><dd className="font-semibold">{gap}</dd>
                        <dt>CA estimé du forfait</dt><dd><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{dollars(forecast.horizonRevenue)}</span></dd>
                        {forecast.horizonProfit !== null && <><dt>Profit estimé avant frais UNPRO</dt><dd><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{dollars(forecast.horizonProfit)}</span></dd></>}
                      </dl>
                      {gap > 0 && <p className="font-medium text-amber-200">Ce forfait seul ne couvre pas le besoin estimé. Il manque en moyenne {(gap / inputs.horizonMonths).toLocaleString("fr-CA", { maximumFractionDigits: 2 })} RDV par mois.</p>}
                      <p className="mt-2 text-xs">Projection si le forfait est maintenu pendant {inputs.horizonMonths} mois, selon vos hypothèses. Aucun revenu garanti.</p>
                    </div>
                  ) : <p>Le nombre de rendez-vous inclus dépend de votre entente.</p>}
                </div>

                <div className="mt-5 space-y-2 text-sm text-white/85">
                  <p className="text-xs uppercase tracking-wider text-white/50">Ce qui est inclus</p>
                  <p className="flex gap-2" data-testid="included-appointments"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />{commitmentReady && included ? (entryTier || byVolume ? `Rendez-vous inclus selon votre entente : ${included} par mois (qualifiés, exclusifs)` : guarantee.checkoutPrimaryLabel) : "Forfait de rendez-vous à confirmer : le nombre de rendez-vous inclus n'est pas encore établi."}</p>
                  {(initialTarget ?? 0) > 0 && (
                    <p className="pl-6 text-xs text-white/65" data-testid="target-appointments">Volume demandé : {initialTarget} RDV/mois. C'est un objectif, pas un nombre inclus.</p>
                  )}
                  {(() => {
                    const needs = needsFromExplanation(quote.pricing_explanation);
                    if (!needs || (target && forecast)) return null;
                    return (
                      <p className="pl-6 text-xs text-white/65" data-testid="appointments-needed">
                        Scénario déclaré, non garanti : {needs.contractsPerMonth.toLocaleString("fr-CA")} contrats par mois avec {needs.closeRatePct.toLocaleString("fr-CA")} % de fermeture demandent environ {needs.needed} rendez-vous par mois.{commitmentReady && included ? ` Votre entente en comprend ${included}.` : ""}
                      </p>
                    );
                  })()}
                  <p className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />Chaque rendez-vous est exclusif, jamais partagé avec d'autres entrepreneurs</p>
                  <p className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />Profil UNPRO pour {quote.trade_primary}, publié après vérification</p>
                  <p className="flex gap-2" data-testid="included-presence"><CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />{PLAN_PRESENCE_INCLUDED[lang].replace(/(\d) \$/g, "$1\u00a0$$")}</p>
                </div>

                <div className="mt-5 space-y-1 text-xs text-white/60 leading-relaxed">
                  <p className="text-xs uppercase tracking-wider text-white/50">Conditions</p>
                  {entryTier || byVolume ? (
                    <p>Facturation mensuelle, sans engagement annuel.</p>
                  ) : (
                    <>
                      <p>{guarantee.checkoutSecondaryLabel}</p>
                      <p>Facturation mensuelle, sans engagement annuel. L'engagement de rendez-vous indiqué ci-dessus est calculé sur 12 mois d'abonnement actif; une résiliation avant 12 mois met fin à l'engagement pour les mois non payés.</p>
                    </>
                  )}
                  <p>Avant de recevoir des mandats, votre licence RBQ et votre fiche doivent être vérifiées par UNPRO. Le paiement ne remplace pas cette vérification.</p>
                  {waitlisted && <p className="text-amber-200/90">Votre métier est en forte demande dans ce territoire : une place d'attente vous est proposée.</p>}
                </div>

                {!commitmentReady && (!waitlisted || byVolume) ? (
                  <div className="mt-6 border-t border-white/10 pt-5" data-testid="appointment-plan-pending">
                    <p className="text-lg font-semibold text-white">Forfait de rendez-vous à confirmer</p>
                    {byVolume && volumeQuote?.volume_estimate_available && (
                      <div className="mt-3 space-y-1" data-testid="volume-estimate">
                        <p className="text-sm text-white/80">Estimation pour {quote.target_monthly_appointments} RDV/mois</p>
                        <p className="text-[clamp(1rem,5.8vw,1.875rem)] font-semibold tabular-nums text-amber-200"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(baseCents)}</span></p>
                        <p className="text-sm">par mois avant taxes</p>
                        {volumeQuote.mode_outcome === "capacity_limited" && <p>Ce volume dépasse la capacité du territoire.</p>}
                      </div>
                    )}
                    <p className="mt-2 text-sm text-white/80">Nous ne pouvons pas encore confirmer un nombre de rendez-vous inclus pour votre métier, votre territoire et votre capacité. Aucun forfait mensuel ne vous est facturé.</p>
                    {checkoutError && (
                      <div role="alert" className="mt-4 rounded-2xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">{checkoutError}</div>
                    )}
                    {!promotionGranted && !activationConfirmed && presenceDecision.state !== "covered" && (
                      <button type="button" onClick={openPresence} data-testid="pending-presence-only" className="mt-5 w-full min-h-14 rounded-[18px] border border-white/25 px-4 text-white font-medium">
                        Présence IA seule — 350&nbsp;$ + taxes, paiement unique
                      </button>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button type="button" data-testid="pending-recompute" onClick={() => { const c = new URLSearchParams(searchParams); c.delete("checkout"); c.set("view", "personalized"); navigate(`/entrepreneur/devis-personnalise?${c.toString()}`); }} className="min-h-11 rounded-[18px] border border-white/20 bg-white/5 px-3 text-sm text-white">Recalculer mon offre</button>
                      <button type="button" data-testid="pending-clara" onClick={() => openAlex("contractor_plan", "user_tapped_plan_clara", "floating")} className="min-h-11 rounded-[18px] border border-white/20 bg-white/5 px-3 text-sm text-white">En parler à Clara</button>
                    </div>
                  </div>
                ) : (<>
                <div className="mt-6 border-t border-white/10 pt-5" data-testid="price-block">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <div className="text-[clamp(1rem,5.8vw,1.875rem)] font-semibold tracking-[-0.04em]" data-testid="plan-price"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(quote.recommended_monthly_price)}</span></div>
                    <div className="text-white/60">/ mois, avant taxes</div>
                  </div>
                  <div className="mt-3 space-y-2 text-sm text-white/75 tabular-nums [&>div]:flex-wrap [&>div]:gap-x-2 [&>div]:gap-y-0.5 [&>div>span:first-child]:flex-[1_1_7rem] [&>div>span:last-child]:ml-auto [&>div>span:last-child]:whitespace-nowrap" data-testid="tax-breakdown">
                    {presenceLines.includePresence && (
                      <div className="flex justify-between gap-3" data-testid="presence-line"><span>Présence IA — paiement unique (profil + 12 mois)</span><span><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(35000)}</span></span></div>
                    )}
                    <div className="flex justify-between gap-3" data-testid="plan-line"><span>Forfait de rendez-vous — abonnement mensuel{included && included > 0 ? ` (${included} RDV inclus/mois)` : ""}</span><span><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(quote.recommended_monthly_price)}</span></span></div>
                    <div className="flex justify-between border-t border-white/10 pt-2"><span>Sous-total aujourd’hui</span><span><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(presenceLines.today.total - presenceLines.today.gst - presenceLines.today.qst)}</span></span></div>
                    <div className="flex justify-between"><span>TPS (5 %)</span><span data-testid="gst-today"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(presenceLines.today.gst)}</span></span></div>
                    <div className="flex justify-between"><span>TVQ (9,975 %)</span><span data-testid="qst-today"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(presenceLines.today.qst)}</span></span></div>
                    <div className="flex justify-between border-t border-white/10 pt-1 font-semibold text-white">
                      <span>À payer aujourd'hui</span><span data-testid="total-with-tax"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(presenceLines.today.total)}</span></span>
                    </div>
                    <div className="flex justify-between gap-3 font-semibold text-white" data-testid="recurring-total">
                      <span>Ensuite par mois (forfait, taxes incluses)</span><span><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(totalWithTaxCents)}</span></span>
                    </div>
                  </div>
                  <p className="text-[11px] text-white/60 mt-2">Les dates de facturation sont celles confirmées par Stripe au paiement.</p>
                  <p className="text-[11px] text-white/70 mt-1" data-testid="presence-note">{presenceLines.note.replace(/(\d) \$/g, "$1\u00a0$$")}</p>
                </div>

                {checkoutError && !showPayBar && (
                  <div role="alert" className="mt-4 rounded-2xl border border-red-400/40 bg-red-500/10 px-4 py-3 text-sm text-red-100">{checkoutError}</div>
                )}
                <button
                  onClick={() => (waitlisted ? navigate("/entrepreneur/devis-personnalise?status=waitlisted") : void handleActivate())}
                  disabled={checkoutLoading || (!waitlisted && checkoutBlocked)}
                  aria-describedby="quote-sync"
                  data-testid="activate-offer"
                  className="mt-5 w-full min-h-14 px-3 py-2 rounded-[18px] bg-amber-500 text-black font-semibold flex items-center justify-center disabled:opacity-60"
                >
                  {checkoutLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : waitlisted ? "Modifier mes objectifs" : checkoutBlocked ? "Proposition en mise à jour…" : totalWithTaxCents > 0 ? <span>Continuer vers le paiement<span className="block text-lg tabular-nums"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCADCents(presenceLines.today.total)}</span>{" aujourd’hui"}</span></span> : "Activer mon offre gratuite"}
                </button>
                </>)}
                {(entryTier || byVolume) && entryTiers && !waitlisted && (
                  <div className="mt-3 text-center">
                    <button type="button" onClick={() => setOptionsOpen((o) => !o)} className="text-sm text-white/70 underline underline-offset-4" data-testid="other-options">
                      Voir les autres options
                    </button>
                    {optionsOpen && (
                      <div className="mt-3 grid grid-cols-2 gap-2" data-testid="tier-options">
                        {entryTiers.filter((t) => !isBudgetQuote || t.cents <= (budgetFallback?.monthly_budget_cents ?? quote.monthly_budget ?? 0)).map((t) => (
                          <button
                            key={t.cents}
                            type="button"
                            disabled={tierLoading !== null}
                            onClick={() => chooseTier(t.cents)}
                            className={`rounded-[18px] border px-3 py-3 text-left text-sm ${t.cents === entryTier?.cents ? "border-amber-400 bg-amber-500/10" : "border-white/15 bg-white/5"}`}
                          >
                            <div className="font-semibold text-white"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatCAD(t.cents)}</span> / mois</div>
                            <div className="text-white/70">{tierLoading === t.cents ? "Chargement…" : t.label}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {checkoutOutcome === "canceled" && (
                  <p className="mt-2 text-xs text-white/60 text-center">Paiement annulé. Votre offre est conservée : vous pouvez reprendre ici.</p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const carry = new URLSearchParams(searchParams);
                    carry.delete("checkout");
                    carry.set("view", "personalized");
                    const qs = carry.toString();
                    navigate(`/entrepreneur/devis-personnalise${qs ? `?${qs}` : ""}`);
                  }}
                  className="mt-3 block mx-auto text-xs text-white/55 underline underline-offset-4 hover:text-white"
                >
                  Ajuster mon offre
                </button>
              </div>
            </GlassCard>
          );
        })()}

        {/* Temps 2 : si l'entrepreneur hésite, Clara demande son budget (une seule question). */}
        {quote.pricing_status !== "paid" && !entryEligible && !waitlisted && !promotionGranted && !offerId && !(quote.input_payload as Record<string, unknown> | undefined)?.affiliate_proposal_id && !checkoutBlocked && (
          <ClaraBudgetFallback quote={quote} initialTarget={initialTarget} onQuote={adoptBudgetQuote} onPresence={openPresence} />
        )}


        {/* Repli : Présence IA annuelle, sans forfait de rendez-vous. */}
        {!activationConfirmed && !waitlisted && !fallbackDeclined && !entryEligible && !promotionGranted && quote.pricing_status !== "paid" && (
          <div className="mt-8" id="presence-fallback">
            {fallbackVisible ? (
              <>
                <EntryActivation350Card
                  variant="fallback"
                  quoteId={quote.id}
                  contractorId={quote.contractor_id ?? null}
                  guaranteedAppointments={null}
                  affiliateRef={affiliateRef}
                  activationToken={activationToken}
                  successUrl={planReturnUrl(window.location.origin, quote.id, window.location.search, "success")}
                  cancelUrl={planReturnUrl(window.location.origin, quote.id, window.location.search, "canceled")}
                  onLogin={() => {
                    setActiveQuoteId(quote.id);
                    navigate(contractorLoginPath(`${window.location.pathname}${window.location.search}`));
                  }}
                />
                <button type="button" className="mx-auto block min-h-11 text-sm text-white/60 underline" onClick={() => {
                  setFallbackDeclined(true);
                  void supabase.functions.invoke("contractor-relance-abandon", { body: { action: "fallback_status", quote_id: quote.id, status: "fallback_350_declined" } });
                }}>Pas maintenant</button>
              </>
            ) : (
              <button
                type="button"
                data-testid="presence-fallback-open"
                onClick={() => {
                  setFallbackVisible(true);
                  void supabase.functions.invoke("contractor-relance-abandon", {
                    body: { action: "fallback_status", quote_id: quote.id, status: "fallback_350_offered" },
                  });
                }}
                className="w-full min-h-11 text-center text-sm text-white/75 underline-offset-4 hover:underline"
              >
                {ENTRY_350.fallback.title}
              </button>
            )}
          </div>
        )}

        {fallbackDeclined && (
          <p className="mt-8 text-center text-sm text-white/50">
            C'est noté. Votre dossier est conservé, vous pourrez reprendre quand vous
            serez prêt.
          </p>
        )}

        <div className="mx-auto max-w-4xl px-5"><ContractorAffiliateTeaser /></div>
        <div className="text-center text-xs text-white/40 mt-8">
          Devis #{quote.id.slice(0, 8)} · Valide 30 jours.
        </div>
      </div>

      <div className="relative px-5 pb-10 text-center">
        <button
          onClick={() => openAlex("contractor_plan", "user_tapped_plan_clara", "floating")}
          className="text-xs text-white/55 underline underline-offset-4"
        >
          Une question? Parler à Clara
        </button>
      </div>
    </div>
  );
}

function GlassCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[28px] bg-white/[0.04] border border-white/10 backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-white/60">{label}</span>
      <span>{value}</span>
    </div>
  );
}
