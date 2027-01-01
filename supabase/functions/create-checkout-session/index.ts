import { contractorIdentityFromQuote, missingContractorIdentity } from "../_shared/contractorIdentity.ts";
import { sanitizeCampaignAttribution } from "../_shared/campaignAttribution.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { ensureQuebecTaxRates, entry350TaxCollectionApproved, ENTRY350_TAX_CONTRACT } from "../_shared/entry350Tax.ts";
import { PRESENCE_OFFERS, resolvePresenceTier } from "../_shared/presenceOffers.ts";
import { ENTRY350_PROMO_TAX_CONTRACT, ENTRY350_PROMO_AMOUNTS, normalizePromoInput, resolveEntry350Promo } from "../_shared/entry350Promo.ts";
import { isSessionPaid, safeRedirectUrl, isValidCheckoutSessionId, sessionMismatch, webhookConfirmationFailed, normalizeAffiliateRef } from "../_shared/checkoutGuards.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import {
  assertCompensationAllowed,
  complianceErrorPayload,
} from "../_shared/professionCompliance.ts";
import {
  FALLBACK_CREDIT_AMOUNT_CENTS,
  FALLBACK_CREDIT_OFFER_KEY,
  FALLBACK_CREDIT_PRODUCT_NAME,
  assertFallbackCreditAmount,
} from "../_shared/fallbackCredit350.ts";
import { GUARANTEE_COPY, GUARANTEE_OFFER, GUARANTEE_OFFER_CODE } from "../_shared/contractGuarantee.ts";
import { appointmentPlanPayable } from "../_shared/pricingModes.ts";
import { ANNUAL_PRESENCE_CENTS, HISTORICAL_REVIEW_MESSAGE, PLAN_PRESENCE_SESSION_METADATA, PLAN_PRESENCE_STRIPE_NOTE, decideAnnualPresence, isPreRuleProposal, planCheckoutParity } from "../_shared/annualPresence.ts";
import {
  acquireCheckoutReservation, attachCheckoutSession, expireUndeliverable, liveReservationDeps,
  releaseBeforeSessionCreate, releaseIfNotCreated,
  presencePaymentAwaitingConfirmation, purchaseFingerprint, stepKey, type ReservationDeps,
} from "../_shared/checkoutReservation.ts";


const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

// Stripe price IDs are now fetched from plan_catalog table (no hardcoded map)

// ── Taxes du Québec : TPS 5 % + TVQ 9,975 % ──
// Source de vérité serveur. Les taux Stripe sont créés une seule fois par clé
// (test ou live) puis retrouvés par leur metadata unpro_tax.

/** Session non remise : n'affirme « aucun paiement ouvert » que si Stripe a confirmé l'expiration. */
function undeliveredBody(outcome: "released" | "blocked") {
  return outcome === "released"
    ? { error: "Impossible d'enregistrer le paiement chez UNPRO. Aucun paiement n'a été ouvert; réessayez.", code: "checkout_reservation_unavailable" }
    : { error: "Le paiement n'a pas pu être confirmé chez UNPRO. Ne payez pas deux fois : réessayez dans quelques minutes, la même demande reprend le même paiement.", code: "checkout_reconciliation_pending" };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");
    if (!stripeKey) throw new Error("STRIPE_SECRET_KEY not configured");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey =
      Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = userData.user.id;
    const userEmail = userData.user.email as string;

    const {
      planId,
      billingInterval,
      successUrl: rawSuccessUrl,
      cancelUrl: rawCancelUrl,
      promoCode,
      appointmentPack,
      uiMode,
      returnUrl: rawReturnUrl,
      quoteId,
      action,
      displayedPriceCents,
      displayedTodayCents,
      displayedGuaranteedAppointments,
      includeProfileFee,
      ref: rawRef,
      affiliateProposalToken,
      offerId,
      professionCode,
      activationToken,
      fallbackCredit,
      entryActivation,
      declaredCompanyName,
      entryPromoCode,
      entryPromoPreview,
      offerVersion,
      presenceOffer,
      auditId,
      campaign,
      source,
      campaignAttribution: rawCampaignAttribution,
      testMode,
      sessionId: rawSessionId,
    } = await req.json();
    // Redirects only to our own origins (undefined → existing defaults).
    const successUrl = rawSuccessUrl ? safeRedirectUrl(rawSuccessUrl, "") || undefined : undefined;
    const cancelUrl = rawCancelUrl ? safeRedirectUrl(rawCancelUrl, "") || undefined : undefined;
    const returnUrl = rawReturnUrl ? safeRedirectUrl(rawReturnUrl, "") || undefined : undefined;

    // ── MODE TEST STRIPE (validation E2E uniquement) ──────────────────────
    // Réutilise exactement ce parcours : seule la clé Stripe change. Réservé
    // aux comptes admin ou aux comptes de test e2e+…@unpro.ca. Jamais par défaut.
    const stripeTestKey = Deno.env.get("STRIPE_TEST_SECRET_KEY") || "";
    // Comptes QA (e2e+…@unpro.ca ou metadata e2e_test) : TOUJOURS test,
    // jamais de repli live, même sans ?stripe_test=1. Échec fermé.
    const meta = (userData.user.user_metadata ?? {}) as Record<string, unknown>;
    const isE2eAccount =
      /^e2e\+[^@]+@unpro\.ca$/i.test(userEmail || "") || meta.e2e_test === true || meta.e2e_test === "true";
    if (isE2eAccount && !stripeTestKey.startsWith("sk_test_")) {
      return new Response(
        JSON.stringify({ error: "Paiement test indisponible pour ce compte QA.", code: "qa_test_key_missing" }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    let useTestMode = isE2eAccount;
    if (!useTestMode && testMode === true && stripeTestKey) {
      const { data: adminOk } = await supabase.rpc("has_role", {
        _user_id: userId,
        _role: "admin",
      });
      useTestMode = adminOk === true;
      if (!useTestMode) {
        return new Response(
          JSON.stringify({ error: "Mode test non autorisé.", code: "test_mode_forbidden" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }
    const activeStripeKey = useTestMode ? stripeTestKey : stripeKey;

    // Attribution transmise à Stripe : identifiants courts, jamais de PII.
    const safeMeta = (v: unknown): string | null =>
      typeof v === "string" && v.trim() ? v.trim().slice(0, 120) : null;
    const auditIdMeta = safeMeta(auditId);
    const campaignMeta = safeMeta(campaign);
    const sourceMeta = safeMeta(source);
    const utm = sanitizeCampaignAttribution(rawCampaignAttribution);
    const interval: "month" | "year" = billingInterval === "year" ? "year" : "month";

    const serviceClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    let ref = rawRef;
    let proposalContext: Record<string, unknown> | null = null;
    const proposalFailure = () => new Response(JSON.stringify({ error: "invalid_proposal", code: "invalid_proposal" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const resolveProposal = async (token: unknown) => {
      if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return null;
      const { data, error } = await serviceClient.rpc("resolve_affiliate_proposal_context", { _token: token });
      if (error || !data) return null;
      const { data: affiliate, error: affiliateError } = await serviceClient.from("affiliates").select("user_id").eq("id", data.affiliate_entity_id).single();
      if (affiliateError || !affiliate || affiliate.user_id === userId) return null;
      return data as Record<string, unknown>;
    };
    if (action !== "reconcile") {
      // Quote binding is authoritative; a separate bearer cannot relabel another quote.
      if (quoteId) {
        const { data: q, error } = await serviceClient.from("contractor_pricing_quotes").select("user_id, input_payload").eq("id", quoteId).maybeSingle();
        if (error || !q || (q.user_id && q.user_id !== userId)) return proposalFailure();
        const binding = q.input_payload?.affiliate_proposal_id;
        if (binding) {
          const { data: p, error: proposalError } = await serviceClient.from("affiliate_proposals").select("client_draft_token").eq("id", binding).single();
          if (proposalError || !p || (affiliateProposalToken !== undefined && affiliateProposalToken !== p.client_draft_token)) return proposalFailure();
          proposalContext = await resolveProposal(p.client_draft_token);
          if (!proposalContext || proposalContext.offer_type !== "personnalise" || proposalContext.id !== binding || proposalContext.prospect_id !== q.input_payload?.affiliate_prospect_id || entryActivation === true) return proposalFailure();
        } else if (affiliateProposalToken !== undefined) return proposalFailure();
      } else if (affiliateProposalToken !== undefined) {
        proposalContext = await resolveProposal(affiliateProposalToken);
        if (!proposalContext || entryActivation !== true || proposalContext.offer_type !== "activation_350") return proposalFailure();
      }
      if (proposalContext) ref = proposalContext.ref;
    }

    // ── RÉCONCILIATION (retour de paiement / reconnexion) ─────────────────
    // Lecture Stripe côté serveur. N'active jamais directement : si Stripe
    // confirme le paiement et que le webhook n'est pas encore traité, l'événement
    // authentique récupéré chez Stripe est rejoué dans le webhook canonique.
    if (action === "reconcile") {
      const json = (b: unknown, st = 200) => new Response(JSON.stringify(b), { status: st, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (!quoteId) return json({ error: "quote_required" }, 400);
      const { data: rq } = await serviceClient.from("contractor_pricing_quotes")
        .select("id, user_id, pricing_status, contractor_id").eq("id", String(quoteId)).maybeSingle();
      if (!rq) return json({ error: "quote_not_found" }, 404);
      if (rq.user_id && rq.user_id !== userId) return json({ error: "quote_forbidden" }, 403);
      if (rq.pricing_status === "paid") return json({ status: "paid" });
      // Identifiant fourni au retour : format strict. Sinon (ou si falsifié),
      // corrélation serveur par devis + compte via les événements Stripe signés.
      let sid: string | undefined;
      const v = typeof rawSessionId === "string" ? rawSessionId.trim() : "";
      if (v && isValidCheckoutSessionId(v)) sid = v;
      if (!sid && rq.user_id === userId) {
        const { data: evs } = await serviceClient.from("stripe_webhook_events")
          .select("session_id, payload").eq("event_type", "checkout.session.completed")
          .eq("payload->data->object->metadata->>quote_id", String(quoteId))
          .eq("payload->data->object->metadata->>user_id", String(userId))
          .order("received_at", { ascending: false }).limit(1);
        sid = (evs?.[0]?.session_id as string | undefined) ?? undefined;
      }
      if (!sid) {
        const { data: cs } = await serviceClient.from("checkout_sessions")
          .select("external_checkout_id").eq("quote_id", String(quoteId))
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        sid = cs?.external_checkout_id as string | undefined;
      }
      // Fiche déjà activée par un paiement 350 $ inscrit au registre (source de vérité).
      if (rq.contractor_id && rq.user_id === userId) {
        const { data: led } = await serviceClient.from("contractor_activation_ledger")
          .select("metadata").eq("action", "entry_activation_350_paid")
          .eq("contractor_id", rq.contractor_id).limit(1).maybeSingle();
        // A receipt can precede a failed role/profile/quote write. In that case
        // continue to the authenticated Stripe event replay, not already_active.
        if (led) {
          const m = (led.metadata ?? {}) as Record<string, unknown>;
          const livemode = m.livemode === true;
          const dup = !!sid && sid !== m.stripe_session_id;
          if (dup) return json({ status: "duplicate_payment", livemode });
        }
      }
      if (!sid) return json({ status: "no_session" });
      const key = sid.startsWith("cs_test_") ? stripeTestKey : stripeKey;
      if (!key) return json({ status: "pending" });
      const rs = new Stripe(key, { apiVersion: "2025-08-27.basil" });
      let sess: Stripe.Checkout.Session;
      try { sess = await rs.checkout.sessions.retrieve(sid); } catch { return json({ status: "invalid_session" }); }
      const mismatch = sessionMismatch(sess as never, { quoteId: String(quoteId), userId, testKey: sid.startsWith("cs_test_") });
      if (mismatch) {
        console.warn("[checkout:reconcile:mismatch]", { quote_id: quoteId, session: sid, reason: mismatch });
        return json({ status: "invalid_session" });
      }
      if (!isSessionPaid(sess)) {
        return json({ status: sess.status === "expired" ? "expired" : sess.status === "open" ? "open" : "unpaid" });
      }
      const events = await rs.events.list({ type: "checkout.session.completed", created: { gte: sess.created - 60 }, limit: 100 });
      const ev = events.data.find((e: Stripe.Event) => (e.data.object as { id?: string }).id === sid);
      if (!ev) return json({ status: "webhook_pending" });
      const { data: evRow } = await serviceClient.from("stripe_webhook_events")
        .select("processing_status").eq("stripe_event_id", ev.id).maybeSingle();
      if (evRow?.processing_status === "processed") return json({ status: "webhook_pending" });
      const replay = await fetch(`${supabaseUrl}/functions/v1/stripe-webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-replay-token": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! },
        body: JSON.stringify(ev),
      });
      await replay.text();
      console.info("[checkout:reconcile]", { quote_id: quoteId, session: sid, event: ev.id, replay_status: replay.status });
      const { data: after } = await serviceClient.from("contractor_pricing_quotes")
        .select("pricing_status").eq("id", String(quoteId)).maybeSingle();
      if (after?.pricing_status === "paid") return json({ status: "paid" });
      // Paiement confirmé par Stripe mais traitement UNPRO en échec ou bloqué :
      // on le dit clairement plutôt que de laisser la page attendre sans fin.
      const { data: evAfter } = await serviceClient.from("stripe_webhook_events")
        .select("processing_status, received_at").eq("stripe_event_id", ev.id).maybeSingle();
      if (!replay.ok || webhookConfirmationFailed(evAfter)) {
        console.error("[checkout:reconcile:confirmation_failed]", { quote_id: quoteId, session: sid, event: ev.id, replay_status: replay.status, processing_status: evAfter?.processing_status });
        return json({ status: "confirmation_failed" });
      }
      return json({ status: "webhook_pending" });
    }

    let verifiedProspectId: string | null = null;
    let verifiedActivationToken: string | null = null;
    if (typeof activationToken === "string" && activationToken.trim()) {
      const token = activationToken.trim();
      if (token.length > 128) {
        return new Response(JSON.stringify({ error: "Lien d’activation invalide.", code: "invalid_activation_token" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: tokenRow, error: tokenError } = await serviceClient
        .from("verified_prospect_tokens")
        .select("prospect_id, expires_at")
        .eq("token", token)
        .maybeSingle();
      if (tokenError || !tokenRow || (tokenRow.expires_at && new Date(tokenRow.expires_at).getTime() <= Date.now())) {
        return new Response(JSON.stringify({ error: "Lien d’activation invalide ou expiré.", code: "invalid_activation_token" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      verifiedProspectId = tokenRow.prospect_id;
      verifiedActivationToken = token;
    }

    // ── OFFRE DE REPLI — CRÉDIT UNPRO 350 $ ───────────────────────────────
    // Paiement unique, montant fixé côté serveur. Le crédit n'est JAMAIS
    // accordé ici : seul le webhook Stripe crédite, après confirmation.
    // ── ACTIVATION D'ENTRÉE 350 $ (nouvel entrepreneur) ──────────────────
    // Même chemin serveur que le crédit de repli (montant fixe, fiche unique,
    // activation sur webhook seulement), mais présenté comme l'activation du
    // profil + 12 mois de Présence IA. Aucun crédit n'est accordé.
    const isEntryActivation = entryActivation === true;
    if (fallbackCredit === true || isEntryActivation) {
      const stripeFallback = new Stripe(activeStripeKey, { apiVersion: "2025-08-27.basil" });
      // Validate quote ownership before creating any business record.
      let identityQuote: Record<string, unknown> | null = null;
      if (quoteId) {
        const { data: q, error } = await serviceClient.from("contractor_pricing_quotes")
          .select("company_name,city,trade_primary,input_payload,user_id,contractor_id")
          .eq("id", String(quoteId)).maybeSingle();
        if (error || !q) return new Response(JSON.stringify({ error: "Devis introuvable", code: "quote_not_found" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        if (q.user_id && q.user_id !== userId) return new Response(JSON.stringify({ error: "Ce devis ne vous appartient pas.", code: "quote_forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        if (q.contractor_id) {
          const { data: owner, error: ownerError } = await serviceClient.from("contractors").select("id").eq("id", q.contractor_id).eq("user_id", userId).maybeSingle();
          if (ownerError || !owner) return new Response(JSON.stringify({ error: "Ce devis ne vous appartient pas.", code: "quote_forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        identityQuote = q;
      }
      // Founder released LIVE CA$350 entry sales on 2026-10-29: the commercial
      // boolean gate no longer blocks this checkout. Auth, server-side key,
      // tax contract, signed webhook, idempotency and paid-only activation remain.
      void entry350TaxCollectionApproved;

      // ── PROMO entrée (Stripe natif, usage unique global) ─────────────────
      // Le serveur résout le code avec la clé du mode actif; jamais de montant
      // client. LIVE exige en plus ENTRY350_PROMO_LIVE_RELEASED === "true".
      const entryMode = useTestMode && stripeTestKey.startsWith("sk_test_") ? "test" : "live";
      const promoInput = isEntryActivation ? normalizePromoInput(entryPromoCode) : null;
      // ── OFFRE PRÉSENCE IA — Lancement (défaut) ou Fondateur 120 mois ─────
      // Seul l'identifiant vient du client; montant, taxes et durée = serveur.
      // Fondateur : prix complet seul (aucun code, devis, proposition, garantie);
      // LIVE fermé tant que PRESENCE_FOUNDER_LIVE_RELEASED !== "true".
      const presenceTier = resolvePresenceTier(presenceOffer);
      const refusePresence = (code: string, error: string, status = 409) => new Response(JSON.stringify({ code, error }),
        { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (!presenceTier || (presenceTier === "founder_120m" && !isEntryActivation)) {
        return refusePresence("presence_offer_invalid", "Cette offre n'est pas disponible. Rien n'a été facturé.", 400);
      }
      const founderTier = presenceTier === "founder_120m";
      const presence = PRESENCE_OFFERS[presenceTier];
      if (founderTier) {
        if (promoInput || entryPromoPreview === true || (offerVersion !== undefined && offerVersion !== null && offerVersion !== "") || quoteId || affiliateProposalToken) {
          return refusePresence("founder_offer_incompatible", "L'option Fondateur se paie seule, au prix complet, sans code ni devis. Rien n'a été facturé.");
        }
        if (entryMode === "live" && Deno.env.get("PRESENCE_FOUNDER_LIVE_RELEASED") !== "true") {
          return refusePresence("founder_live_not_released", "L'option Fondateur n'est pas encore ouverte au paiement. Rien n'a été facturé.", 503);
        }
      }

      let entryPromo: { promotionCodeId: string; couponId: string; productId: string } | null = null;
      if (promoInput) {
        const promoRefuse = (code: string, status = 409) => new Response(JSON.stringify({ code, error:
          code === "promo_invalid" ? "Ce code n'est pas valide." : code === "promo_used" ? "Ce code a déjà été utilisé." : "Ce code n'est pas disponible pour le moment. Rien n'a été facturé." }),
          { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        if (entryMode === "live" && Deno.env.get("ENTRY350_PROMO_LIVE_RELEASED") !== "true") return promoRefuse("promo_unavailable", 503);
        const r = await resolveEntry350Promo(stripeFallback, promoInput, entryMode === "live");
        if (!r.ok) return promoRefuse(r.code, r.code === "promo_invalid" ? 400 : 409);
        // Déjà consommé chez UNPRO par un paiement vérifié (tout compte) : refus.
        const { data: usedRow, error: usedErr } = await serviceClient.from("contractor_activation_ledger")
          .select("id").eq("action", "entry_activation_350_paid").eq("metadata->>promo_code_id", r.promotionCodeId).limit(1).maybeSingle();
        if (usedErr) return promoRefuse("promo_unavailable", 503);
        if (usedRow) return promoRefuse("promo_used");
        entryPromo = r;
      }
      // ── OFFRE « 10 contrats garantis » (campagne /allume) ───────────────
      // Version immuable lue en base; prix complet seulement (aucun code promo,
      // aucun devis combiné). Le webhook signé crée la garantie après paiement.
      let guaranteeOffer = false;
      if (offerVersion !== undefined && offerVersion !== null && offerVersion !== "") {
        const refuseOffer = (code: string, error: string, status = 409) => new Response(JSON.stringify({ code, error }),
          { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        if (!isEntryActivation || offerVersion !== GUARANTEE_OFFER_CODE) return refuseOffer("offer_version_invalid", "Cette offre n'est pas disponible. Rien n'a été facturé.", 400);
        if (promoInput) return refuseOffer("guarantee_promo_incompatible", "L'offre 10 contrats garantis se paie au prix complet de 350 $ + taxes; retirez le code promo. Rien n'a été facturé.");
        if (quoteId) return refuseOffer("guarantee_quote_incompatible", "L'offre 10 contrats garantis ne se combine pas avec un devis de rendez-vous. Rien n'a été facturé.");
        const { data: ov, error: ovErr } = await serviceClient.from("contractor_offer_versions")
          .select("code,is_active,base_amount_cents,guaranteed_contracts,refund_per_missing_cents,refund_cap_cents,term_months,auto_renew")
          .eq("code", GUARANTEE_OFFER_CODE).maybeSingle();
        if (ovErr) return refuseOffer("offer_version_unverified", "Impossible de vérifier l'offre. Rien n'a été facturé.", 503);
        if (!ov?.is_active || ov.base_amount_cents !== GUARANTEE_OFFER.baseAmountCents || ov.guaranteed_contracts !== GUARANTEE_OFFER.guaranteedContracts
          || ov.refund_per_missing_cents !== GUARANTEE_OFFER.refundPerMissingCents || ov.refund_cap_cents !== GUARANTEE_OFFER.refundCapCents
          || ov.term_months !== GUARANTEE_OFFER.termMonths || ov.auto_renew !== false) {
          return refuseOffer("offer_version_invalid", "Cette offre n'est pas disponible. Rien n'a été facturé.");
        }
        guaranteeOffer = true;
      }

      if (isEntryActivation && entryPromoPreview === true) {
        if (!entryPromo) return new Response(JSON.stringify({ code: "promo_invalid", error: "Ce code n'est pas valide." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        return new Response(JSON.stringify({ code: "promo_valid", amounts: ENTRY350_PROMO_AMOUNTS }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Rattachement idempotent : une fiche entrepreneur par compte, jamais de
      // doublon sur double-clic ou nouvelle tentative (user_id est unique).
      const findContractor = async () => {
        const { data, error } = await serviceClient
          .from("contractors")
          .select("id,business_name,city,specialty,website,phone,address,province")
          .eq("user_id", userId)
          .maybeSingle();
        if (error) throw error;
        return data ?? null;
      };

      let fbContractor = await findContractor();
      // Le nom est DÉCLARÉ, jamais marqué vérifié RBQ. Une activation sans
      // devis ne doit pas créer silencieusement une entreprise dont le nom
      // est seulement le courriel de connexion.
      const entryDeclaredName = isEntryActivation && typeof declaredCompanyName === "string"
        ? declaredCompanyName.trim().replace(/[\u0000-\u001F\u007F]/g, "").slice(0, 160)
        : "";
      const knownQuoteName = typeof identityQuote?.company_name === "string"
        ? identityQuote.company_name.trim() : "";
      const knownOwnedName = typeof fbContractor?.business_name === "string"
        && fbContractor.business_name.trim() !== userEmail
        ? fbContractor.business_name.trim() : "";
      if (isEntryActivation && !knownQuoteName && !knownOwnedName && entryDeclaredName.length < 2) {
        return new Response(JSON.stringify({ error: "Confirmez le nom de votre entreprise avant le paiement.", code: "business_name_required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      if (!fbContractor) {
        const { data: created, error: createErr } = await serviceClient
          .from("contractors")
          .insert({ user_id: userId, ...contractorIdentityFromQuote(identityQuote, userEmail), ...(isEntryActivation && !knownQuoteName && entryDeclaredName ? { business_name: entryDeclaredName } : {}) })
          .select("id,business_name,city,specialty,website,phone,address,province")
          .maybeSingle();

        if (created) {
          fbContractor = created;
        } else {
          // Course concurrente : la fiche vient d'être créée par l'autre appel.
          fbContractor = await findContractor();
        }

        if (!fbContractor) {
          console.error(
            "[checkout:fallback_credit_350:contractor_create_failed]",
            { user_id: userId, reason: createErr?.message ?? "unknown" },
          );
          return new Response(
            JSON.stringify({
              error:
                "Nous n'avons pas pu préparer votre compte entrepreneur. Réessayez dans un instant.",
              code: "contractor_create_failed",
              retryable: true,
            }),
            { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
      }

      const identityPatch = missingContractorIdentity(fbContractor, identityQuote, userEmail);
      // Ne jamais écraser un nom déjà confirmé : seul le placeholder courriel
      // initial peut être remplacé par le nom déclaré.
      if (isEntryActivation && !knownQuoteName && entryDeclaredName && fbContractor.business_name === userEmail) {
        identityPatch.business_name = entryDeclaredName;
      }
      if (Object.keys(identityPatch).length) {
        const { error } = await serviceClient.from("contractors").update(identityPatch).eq("id", fbContractor.id).eq("user_id", userId);
        if (error) throw error;
      }

      const amountCents = founderTier ? presence.subtotal : assertFallbackCreditAmount(FALLBACK_CREDIT_AMOUNT_CENTS);
      const origin = req.headers.get("origin") ?? "https://unpro.ca";
      const isEmbeddedFallback = uiMode === "embedded";

      // Activation d'entrée : refus d'une deuxième facturation, garantie lue
      // uniquement depuis le devis serveur du même propriétaire.
      let entryGuaranteed: number | null = null;
      if (isEntryActivation) {
        // Présence encore valide (ou droit historique) = refus; expirée = renouvellement
        // manuel permis. Décision canonique, jamais le seul activation_status.
        const { data: entryDecision, error: entryDecisionErr } = await serviceClient.rpc("annual_presence_decision", {
          _contractor_id: fbContractor.id, _include_test: useTestMode,
        });
        const entryPresence = entryDecisionErr ? null : decideAnnualPresence({ rpc: entryDecision, preRuleProposal: false });
        if (!entryPresence) {
          return new Response(JSON.stringify({ error: "Impossible de vérifier votre Présence IA. Aucun paiement n'a été créé.", code: "annual_presence_unverified" }), {
            status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (entryPresence.blocked) {
          return new Response(JSON.stringify({ error: HISTORICAL_REVIEW_MESSAGE, code: "historical_right_review_required" }), {
            status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (!entryPresence.include) {
          return new Response(
            JSON.stringify({ error: "Votre profil est déjà activé.", code: "already_active", annual_presence_reason: entryPresence.reason, valid_until: entryPresence.validUntil }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        // Un forfait de rendez-vous payant actif comprend déjà le profil et la
        // Présence IA : jamais de 350 $ en plus. Lecture illisible = refus.
        {
          const { data: activePlan, error: activePlanErr } = await serviceClient
            .from("contractor_subscriptions")
            .select("id")
            .eq("contractor_id", fbContractor.id)
            .in("status", ["active", "trialing", "past_due"])
            .not("stripe_subscription_id", "is", null)
            .limit(1);
          if (activePlanErr) {
            return new Response(JSON.stringify({ error: "Impossible de vérifier votre forfait actuel. Aucun paiement n'a été créé.", code: "checkout_state_unverified" }), {
              status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          if ((activePlan ?? []).length) {
            return new Response(
              JSON.stringify({ error: "Votre forfait comprend déjà votre profil et la Présence IA. Aucun paiement n'a été créé.", code: "already_active", annual_presence_reason: "bundled_with_plan" }),
              { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
        }
        // Un paiement 350 $ déjà reçu par Stripe pour cette fiche, mais pas encore
        // confirmé chez UNPRO : jamais de deuxième facturation.
        {
          // Seul ou avec un forfait : lecture illisible = refus (aucun paiement créé).
          const awaiting = await presencePaymentAwaitingConfirmation(serviceClient, fbContractor.id, !useTestMode);
          if (awaiting === null) {
            return new Response(JSON.stringify({ error: "Impossible de vérifier vos paiements précédents. Aucun paiement n'a été créé.", code: "checkout_state_unverified" }), {
              status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          if (awaiting) {
            return new Response(
              JSON.stringify({ error: "Votre paiement a déjà été reçu. La confirmation est en cours chez UNPRO.", code: "payment_received_pending" }),
              { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
            );
          }
        }
        if (quoteId) {
          const { data: eq } = await serviceClient
            .from("contractor_pricing_quotes")
            .select("user_id, pricing_status, pricing_explanation")
            .eq("id", String(quoteId))
            .maybeSingle();
          if (eq?.user_id && eq.user_id !== userId) {
            return new Response(JSON.stringify({ error: "Ce devis ne vous appartient pas.", code: "quote_forbidden" }), {
              status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          if (eq?.pricing_status === "paid") {
            return new Response(JSON.stringify({ error: "Cette entente est déjà payée.", code: "already_paid" }), {
              status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
          // L'activation 350 $ n'inclut aucun RDV par défaut : le volume d'un
          // forfait mensuel du devis n'est jamais transféré à ce paiement unique.
          entryGuaranteed = null;
        }
      }

      // Activation 350 $ : le ref n'est jamais cru tel quel. Seule une affiliée
      // ACTIVE résolue ici est écrite (code + id réel) pour la commission.
      let entryAffRef = "";
      let entryAffId = "";
      const entryRefNorm = isEntryActivation ? normalizeAffiliateRef(ref) : null;
      if (entryRefNorm) {
        const { data: aff } = await serviceClient
          .from("affiliates")
          .select("id, referral_code")
          .eq("referral_code", entryRefNorm)
          .eq("status", "active")
          .maybeSingle();
        if (aff?.id) {
          entryAffRef = String(aff.referral_code).toUpperCase();
          entryAffId = String(aff.id);
        }
      }

      const fallbackConfig: Record<string, unknown> = {
        mode: "payment",
        locale: "fr",
        customer_email: userEmail,
        line_items: [
          {
            price_data: {
              currency: "cad",
              unit_amount: amountCents,
              // Promo : la ligne utilise le seul produit Stripe autorisé par le coupon.
              ...(entryPromo ? { product: entryPromo.productId } : {}),
              ...(entryPromo ? {} : { product_data: guaranteeOffer
                ? { name: GUARANTEE_COPY.stripeName, description: GUARANTEE_COPY.stripeDescription }
                : founderTier
                ? { name: presence.stripeName, description: presence.stripeDescription }
                : isEntryActivation
                ? {
                    name: "Activation du profil UNPRO",
                    description: entryGuaranteed
                      ? `Profil entrepreneur + 12 mois de Présence IA + ${entryGuaranteed} rendez-vous qualifiés exclusifs. Paiement unique.`
                      : "Profil entrepreneur + 12 mois de Présence IA. Paiement unique, aucun abonnement.",
                  }
                : {
                    name: FALLBACK_CREDIT_PRODUCT_NAME,
                    description:
                      "Crédit UNPRO applicable à vos futurs achats admissibles.",
                  } }),
            },
            quantity: 1,
            ...(isEntryActivation && { tax_rates: await ensureQuebecTaxRates(stripeFallback) }),
          },
        ],
        metadata: {
          offer: isEntryActivation ? "entry_activation_350" : FALLBACK_CREDIT_OFFER_KEY,
          contractor_id: fbContractor.id,
          user_id: userId,
          ...(isEntryActivation
            ? {
                amount_cents: String(amountCents),
                entry_tax_contract: entryPromo ? ENTRY350_PROMO_TAX_CONTRACT : founderTier ? presence.taxContract : ENTRY350_TAX_CONTRACT,
                ...(founderTier ? { presence_tier: presence.tier } : {}),
                ...(entryPromo ? { promo_code: "PROMO", promo_code_id: entryPromo.promotionCodeId, promo_coupon_id: entryPromo.couponId, promo_discount_cents: String(ENTRY350_PROMO_AMOUNTS.discount) } : {}),
                presence_ia_months: String(presence.months),
                guaranteed_appointments: String(entryGuaranteed ?? 0),
                ...(guaranteeOffer ? { offer_version: GUARANTEE_OFFER_CODE, guaranteed_contracts: String(GUARANTEE_OFFER.guaranteedContracts) } : {}),
              }
            : { credit_amount_cents: String(amountCents) }),
          ...(proposalContext && { affiliate_proposal_id: String(proposalContext.id), affiliate_prospect_id: String(proposalContext.prospect_id) }),
          ...(quoteId && { quote_id: String(quoteId) }),
          ...(verifiedProspectId && { prospect_id: verifiedProspectId }),
          ...(verifiedActivationToken && { activation_token: verifiedActivationToken }),
          ...(isEntryActivation
            ? (entryAffId ? { ref: entryAffRef, affiliate_id: entryAffId } : {})
            : (typeof ref === "string" && ref.trim() && { ref: ref.trim() })),
          ...(auditIdMeta && { audit_id: auditIdMeta }),
          ...(campaignMeta && { campaign: campaignMeta }),
          ...(sourceMeta && { source: sourceMeta }),
          ...utm,
        },
      };

      if (isEntryActivation) fallbackConfig.custom_text = { submit: { message: guaranteeOffer
        ? GUARANTEE_COPY.stripeSubmit
        : founderTier
        ? presence.stripeSubmit
        : entryPromo
        ? "350 $ CA − code PROMO 349 $ = 1,00 $ avant taxes. TPS : 0,05 $; TVQ : 0,10 $; total : 1,15 $ CA. Paiement unique."
        : "350 $ CA avant taxes. TPS : 17,50 $; TVQ : 34,91 $; total : 402,41 $ CA. Paiement unique, aucun abonnement." } };
      if (entryPromo) {
        fallbackConfig.discounts = [{ promotion_code: entryPromo.promotionCodeId }];
        // Une session non payée expire vite (échéance fixée par la réservation) :
        // le code n'est jamais consommé par un abandon.
      }

      if (isEmbeddedFallback) {
        fallbackConfig.ui_mode = "embedded";
        fallbackConfig.return_url =
          returnUrl || `${origin}/pro/billing?credit=success&session_id={CHECKOUT_SESSION_ID}`;
      } else {
        fallbackConfig.success_url =
          successUrl || `${origin}/pro/billing?credit=success&session_id={CHECKOUT_SESSION_ID}`;
        fallbackConfig.cancel_url = cancelUrl || `${origin}/pro/billing?credit=canceled`;
      }

      // Identical entry requests (double click, concurrent tabs, network retry)
      // must resolve to the same Stripe session before any paid webhook exists.
      // Hash the complete server-built contract: never trust a client key, and
      // never reuse a key with different redirect, quote or attribution params.
      // A different request (other quote, embedded ↔ hosted, combined plan) first
      // expires the previous open session: one payable 350 session per contractor.
      let entryRequestOptions: { idempotencyKey: string } | undefined;
      let entryReservation: { id: string; deps: ReservationDeps; fresh: boolean } | null = null;
      if (isEntryActivation) {
        const fingerprint = await purchaseFingerprint({ v: 1, kind: "entry_350", mode: useTestMode ? "test" : "live", config: fallbackConfig });
        const deps = liveReservationDeps(serviceClient, stripeFallback, {
          contractorId: fbContractor.id, stripeMode: useTestMode ? "test" : "live", kind: "entry_350",
          includesPresence: true, quoteId: quoteId ? String(quoteId) : null, fingerprint,
        });
        const acquired = await acquireCheckoutReservation(deps, { embedded: isEmbeddedFallback });
        if (acquired.kind === "refuse") {
          return new Response(JSON.stringify({ error: acquired.message, code: acquired.code }), {
            status: acquired.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (acquired.kind === "reuse") {
          return new Response(JSON.stringify(isEmbeddedFallback
            ? { clientSecret: acquired.session.client_secret, reused: true }
            : { url: acquired.session.url, sessionId: acquired.session.id, reused: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        fallbackConfig.expires_at = acquired.expiresAt;
        (fallbackConfig.metadata as Record<string, string>).checkout_reservation_id = acquired.reservationId;
        entryRequestOptions = { idempotencyKey: stepKey(acquired.idempotencyKey, "session") };
        entryReservation = { id: acquired.reservationId, deps, fresh: acquired.fresh };
      }
      // Preserve a real, authenticated buyer's company/contact association BEFORE
      // calling Stripe. A provider outage must not erase the attempt or prevent
      // an operator from locating the user. No card data or secrets are stored.
      if (isEntryActivation) {
        const { error: attemptError } = await serviceClient.from("contractor_funnel_events").insert({
          contractor_id: fbContractor.id,
          user_id: userId,
          email: userEmail,
          phone: fbContractor.phone ?? null,
          event_type: "entry_350_checkout_attempted",
          step: "stripe_checkout_request",
          environment: useTestMode ? "test" : "live",
          is_test: useTestMode,
          metadata: {
            offer: "entry_activation_350",
            presence_tier: presenceTier,
            amount_cents: amountCents,
            ref: entryAffRef || null,
            declared_business_name: fbContractor.business_name,
          },
        });
        // Logging problems never become a reason to refuse a legitimate payment.
        if (attemptError) console.error("[checkout:entry350] preflight record failed", attemptError.code);
      }

      let fbSession: Stripe.Checkout.Session;
      try {
        fbSession = await stripeFallback.checkout.sessions.create(fallbackConfig as never, entryRequestOptions);
      } catch (stripeError) {
        if (!isEntryActivation) throw stripeError;
        // Non-création prouvée (validation 400, clé 401/403) sur une réservation
        // neuve : libérée. Tout autre échec (réseau, 5xx, 409/429, idempotence) :
        // conservée; la même demande reprend la même clé d'idempotence.
        if (entryReservation) {
          await releaseIfNotCreated(entryReservation.deps, entryReservation.id, entryReservation.fresh, stripeError, "stripe_rejected");
        }
        const { error: recoveryError } = await serviceClient.from("contractor_funnel_events").insert({
          contractor_id: fbContractor.id,
          user_id: userId,
          email: userEmail,
          phone: fbContractor.phone ?? null,
          event_type: "entry_350_checkout_failed",
          step: "stripe_session_create_failed",
          environment: useTestMode ? "test" : "live",
          is_test: useTestMode,
          failure_reason: "stripe_checkout_unavailable",
          metadata: {
            offer: "entry_activation_350",
            amount_cents: amountCents,
            recovery_state: "manual_review",
            ref: entryAffRef || null,
          },
        });
        if (recoveryError) console.error("[checkout:entry350] recovery record failed", recoveryError.code);
        return new Response(
          JSON.stringify({
            code: "checkout_recovery_available",
            error: "Le paiement n'a pas pu s'ouvrir. Vos informations d'inscription sont conservées; vous pouvez réessayer ou demander de l'aide.",
            recovery_logged: !recoveryError,
          }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      // Stripe is authoritative for the amount and paid state. A snapshot of
      // the OPEN session lets admin recover abandoned checkouts and reconnect
      // to the original buyer. INSERT only; an idempotent retry must never
      // downgrade a completed/paid snapshot.
      if (entryReservation) {
        const attached = await attachCheckoutSession(entryReservation.deps, entryReservation.id, fbSession);
        if (!attached.ok) {
          return new Response(JSON.stringify(undeliveredBody(attached.expired ? "released" : "blocked")), {
            status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
      if (isEntryActivation) {
        const { error: snapshotError } = await serviceClient.from("billing_checkout_sessions").insert({
          contractor_id: fbContractor.id,
          stripe_checkout_session_id: fbSession.id,
          amount_total: fbSession.amount_total ?? 0,
          currency: fbSession.currency ?? "cad",
          checkout_status: "open",
          payment_status: "unpaid",
          metadata_json: {
            offer: "entry_activation_350",
            presence_tier: presenceTier,
            user_id: userId,
            amount_subtotal: fbSession.amount_subtotal ?? amountCents,
            ref: entryAffRef || null,
            ...utm,
            environment: useTestMode ? "test" : "live",
          },
        });
        if (snapshotError && snapshotError.code !== "23505") {
          console.error("[checkout:entry350] open-session record failed", snapshotError.code);
          // Never hand out a payable session UNPRO cannot trace.
          const outcome = entryReservation ? await expireUndeliverable(entryReservation.deps, entryReservation.id, fbSession.id, "snapshot_failed") : "blocked";
          return new Response(JSON.stringify(undeliveredBody(outcome)), {
            status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }

      console.info("[checkout:fallback_credit_350:created]", {
        user_id: userId,
        contractor_id: fbContractor.id,
        amount_cents: amountCents,
        quote_id: quoteId ?? null,
        checkout_session_id: fbSession.id,
      });

      await serviceClient.from("contractor_funnel_events").insert({
        contractor_id: fbContractor.id,
        event_type: isEntryActivation ? "entry_350_checkout_created" : "fallback_350_checkout_created",
        dedupe_key: `checkout_created:${fbSession.id}`,
        event_source: "edge",
        is_test: useTestMode,
        utm_source: utm.utm_source ?? null,
        utm_medium: utm.utm_medium ?? null,
        utm_campaign: utm.utm_campaign ?? null,
        metadata: {
          checkout_session_id: fbSession.id,
          amount_cents: amountCents,
          quote_id: quoteId ?? null,
          ...utm,
        },
      });

      if (isEmbeddedFallback) {
        if (!fbSession.client_secret) {
          return new Response(
            JSON.stringify({ error: "Stripe n'a pas retourné de secret de paiement. Réessayez." }),
            { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({ clientSecret: fbSession.client_secret }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ url: fbSession.url, sessionId: fbSession.id }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── PROFESSIONAL COMPLIANCE GATE (fail closed) ────────────────────────
    // A declared regulated profession must have an explicitly ALLOWED
    // compensation rule before any Stripe object is created. Undeclared
    // professions = existing contractor golden path, untouched.
    {
      const declaredProfession =
        (typeof professionCode === "string" && professionCode.trim()) || null;
      if (declaredProfession) {
        const compensationType = interval === "year"
            ? "membership_annual"
            : "membership_monthly";
        const gate = await assertCompensationAllowed(serviceClient, {
          professionCode: declaredProfession,
          compensationType,
          entityType: "stripe_checkout_session",
          entityId: userId,
          actorId: userId,
          metadata: { plan_id: planId ?? null, quote_id: quoteId ?? null },
        });
        if (!gate.ok) {
          return new Response(JSON.stringify(complianceErrorPayload(gate.verdict)), {
            status: 409,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }


    // ── AFFILIATE ATTRIBUTION ─────────────────────────────────────────────
    // The referral code travels in the URL (?ref=CODE). It is NEVER trusted as
    // given: it is resolved server-side against an ACTIVE affiliate row, and
    // only then written to Stripe metadata, where the webhook reads it to
    // record the real commission. Unknown code → no attribution, no commission.
    let affiliateRefCode = "";
    let affiliateRefId = "";
    if (typeof ref === "string" && ref.trim()) {
      const { data: aff } = await serviceClient
        .from("affiliates")
        .select("id, referral_code")
        .eq("referral_code", ref.trim().toUpperCase())
        .eq("status", "active")
        .maybeSingle();
      if (aff) {
        affiliateRefCode = aff.referral_code as string;
        affiliateRefId = aff.id as string;
      }
    }


    // A contractor subscription always resolves against a persisted personalized
    // quote. This is a NORMAL state, never an error shown to the contractor: the
    // UI routes to the personalized growth-plan journey instead.
    if (!quoteId) {
      return new Response(
        JSON.stringify({
          error: "Plan personnalisé requis avant l'activation.",
          code: "personalized_quote_required",
          next_path: "/entrepreneur/devis-personnalise",
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }


    // Canonical source of truth: public.plans (legacy codes resolved server-side)
    const { data: canonical } = await serviceClient.rpc("canonical_plan_code", { _code: planId });
    const resolvedPlanCode = (canonical as string | null) || planId;

    const priceColumn = interval === "year" ? "stripe_yearly_price_id" : "stripe_monthly_price_id";
    const { data: planRow, error: planError } = await serviceClient
      .from("plans")
      .select(`code, name, monthly_price, yearly_price, legacy, billing_interval, ${priceColumn}`)
      .eq("code", resolvedPlanCode)
      .eq("active", true)
      .maybeSingle();

    if (planError || !planRow) {
      console.error("[create-checkout-session] plans lookup failed", { planId, resolvedPlanCode, interval, planError });
      return new Response(JSON.stringify({ error: "Invalid plan", code: "invalid_plan", planId, details: planError?.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // A retired plan keeps serving its existing subscribers, but can never back
    // a NEW subscription.
    if ((planRow as any).legacy === true) {
      return new Response(
        JSON.stringify({
          error: "Ce forfait n'est plus offert.",
          code: "plan_retired",
          next_path: "/entrepreneur/devis-personnalise",
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // The free entry plan is an activation, never a Stripe checkout.
    if (
      (planRow as any).billing_interval === "free" ||
      Number((planRow as any).monthly_price ?? 0) === 0
    ) {
      return new Response(
        JSON.stringify({
          error: "Ce forfait est gratuit : aucune facturation requise.",
          code: "free_plan_activation",
          next_path: "/entrepreneur/onboarding",
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const resolvedPriceId = (planRow as any)[priceColumn];
    const planName = (planRow as any).name || (resolvedPlanCode.charAt(0).toUpperCase() + resolvedPlanCode.slice(1));
    const stripeProductId: string | null = null;


    // ── PERSONALIZED QUOTE OVERRIDE ──
    // When quoteId is present, the AI-recommended price becomes the single source of truth.
    let personalizedPriceCents: number | null = null;
    let quoteIncludedAppointments = 0;
    let quoteRow: any = null;
    if (quoteId) {
      const { data: q, error: qErr } = await serviceClient
        .from("contractor_pricing_quotes")
        .select("id, user_id, contractor_id, company_name, city, trade_primary, input_payload, recommended_plan, recommended_monthly_price, annual_price_cents, profile_fee_cents, pricing_status, pricing_mode, expires_at, guaranteed_appointments")
        .eq("id", quoteId)
        .maybeSingle();
      if (qErr || !q) {
        return new Response(JSON.stringify({ error: "Devis introuvable", code: "quote_not_found" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      quoteRow = q;
      if (q.pricing_mode === "pack") {
        return new Response(JSON.stringify({ error: "Cette campagne historique n'est pas accessible ici.", code: "historical_campaign_only" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (q.user_id && q.user_id !== userId) {
        return new Response(JSON.stringify({ error: "Ce devis ne vous appartient pas.", code: "quote_forbidden" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (q.contractor_id) {
        const { data: quoteOwner, error: ownerError } = await serviceClient.from("contractors").select("id").eq("id", q.contractor_id).eq("user_id", userId).maybeSingle();
        if (ownerError || !quoteOwner) return new Response(JSON.stringify({ error: "Ce devis ne vous appartient pas.", code: "quote_forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (q.expires_at && new Date(q.expires_at).getTime() <= Date.now()) {
        return new Response(JSON.stringify({ error: "Ce devis est expiré.", code: "quote_expired" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (q.pricing_status === "paid") {
        return new Response(JSON.stringify({ error: "Cette entente est déjà payée.", code: "already_paid" }), {
          status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (q.pricing_status === "waitlisted") {
        return new Response(JSON.stringify({ error: "Ce territoire est en liste d'attente", code: "waitlisted" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // P0 2026-11-09 : jamais de forfait mensuel de rendez-vous payant sans
      // volume POSITIF inclus sur le devis (y compris les anciens devis non payés).
      const commitment = appointmentPlanPayable(q.recommended_monthly_price, q.guaranteed_appointments);
      if (!commitment.payable) {
        console.warn("[checkout:appointment_commitment_missing]", { quote_id: quoteId });
        return new Response(JSON.stringify({
          error: "Le nombre de rendez-vous inclus dans ce forfait n'est pas encore confirmé. Aucun paiement n'a été créé.",
          code: "appointment_commitment_missing",
        }), { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      quoteIncludedAppointments = commitment.monthly_appointments;
      if ((await serviceClient.rpc("canonical_plan_code", { _code: q.recommended_plan })).data !== resolvedPlanCode) {
        return new Response(
          JSON.stringify({
            error: "Désaccord plan/devis détecté.",
            code: "pricing_mismatch",
            expected_plan: q.recommended_plan,
            received_plan: planId,
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      // Quotes store CAD cents. Never re-scale.
      // Annual = the quoted annual amount only (20 % off 12 months, computed by
      // the pricing engine). No ×10 / −15 % / −16,7 % fallback is permitted.
      const monthlyCents = Math.round(Number(q.recommended_monthly_price));
      if (interval === "year") {
        const annualCents = Math.round(Number(q.annual_price_cents ?? 0));
        if (!annualCents) {
          return new Response(
            JSON.stringify({
              error: "La facturation annuelle n'est pas disponible pour ce forfait.",
              code: "yearly_price_not_configured",
            }),
            { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
        personalizedPriceCents = annualCents;
      } else {
        personalizedPriceCents = monthlyCents;
      }



      // Closed-loop validation: client-displayed price must match server-computed quote price
      if (
        typeof displayedPriceCents === "number" &&
        Math.abs(displayedPriceCents - personalizedPriceCents) > 1
      ) {
        console.error("[pricing_mismatch]", {
          quoteId,
          displayedPriceCents,
          personalizedPriceCents,
          planId,
        });
        try {
          await serviceClient.from("acquisition_events").insert({
            event_type: "pricing_mismatch",
            metadata: {
              quote_id: quoteId,
              plan_id: resolvedPlanCode,
              displayed: displayedPriceCents,
              server: personalizedPriceCents,
            },
          });
        } catch { /* table optional */ }
        return new Response(
          JSON.stringify({
            error: "Désaccord de prix détecté entre l'écran et le serveur.",
            code: "pricing_mismatch",
            displayed_cents: displayedPriceCents,
            server_cents: personalizedPriceCents,
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Require a Stripe price ID only when we are NOT overriding with a personalized quote
    if (!personalizedPriceCents && !resolvedPriceId) {
      return new Response(JSON.stringify({ error: "Price not configured for this plan/interval" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get or create contractor
    let { data: contractor, error: contractorLookupError } = await serviceClient
      .from("contractors")
      .select("id, email, phone,business_name,city,specialty,website,address,province")
      .eq("user_id", userId)
      .maybeSingle();

    if (contractorLookupError) throw contractorLookupError;
    if (!contractor) {
      const { data: newContractor, error: insertErr } = await serviceClient
        .from("contractors")
        .insert({ user_id: userId, ...contractorIdentityFromQuote(quoteRow, userEmail) })
        .select("id, email, phone,business_name,city,specialty,website,address,province")
        .single();
      if (insertErr || !newContractor) {
        return new Response(
          JSON.stringify({ error: "Could not create contractor profile" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      contractor = newContractor;
    }

    if (verifiedProspectId) {
      const { data: claim, error: claimError } = await serviceClient
        .from("contractor_prospect_claims")
        .select("id")
        .eq("prospect_id", verifiedProspectId)
        .eq("user_id", userId)
        .eq("contractor_id", contractor.id)
        .maybeSingle();
      if (claimError || !claim) {
        return new Response(JSON.stringify({ error: "Ce lien n’est pas associé à ce compte.", code: "activation_token_not_owned" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── DEVIS ↔ ENTREPRISE : même identité canonique jusqu'au paiement ──
    if (quoteRow) {
      if (quoteRow.contractor_id && quoteRow.contractor_id !== contractor.id) {
        return new Response(JSON.stringify({ error: "Ce plan appartient à une autre entreprise.", code: "quote_wrong_company" }), {
          status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (!quoteRow.contractor_id || !quoteRow.user_id) {
        const { error: linkErr } = await serviceClient
          .from("contractor_pricing_quotes")
          .update({ contractor_id: contractor.id, user_id: userId, updated_at: new Date().toISOString() })
          .eq("id", quoteRow.id)
          .or(`contractor_id.is.null,contractor_id.eq.${contractor.id}`);
        if (linkErr) {
          console.error("[create-checkout-session] quote link failed", linkErr.message);
          return new Response(JSON.stringify({ error: "Impossible de rattacher ce plan à votre entreprise.", code: "quote_link_failed" }), {
            status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        quoteRow.contractor_id = contractor.id;
        quoteRow.user_id = userId;
      }
    }

    const identityPatch = missingContractorIdentity(contractor, quoteRow, userEmail);
    if (Object.keys(identityPatch).length) {
      const { error } = await serviceClient.from("contractors").update(identityPatch).eq("id", contractor.id).eq("user_id", userId);
      if (error) throw error;
    }

    // ── PROMO CODE VALIDATION ──
    let promoResult: any = null;
    let redemptionId: string | null = null;
    let isZeroTotal = false;

    if (promoCode && promoCode.trim()) {
      const normalizedPromoCode = promoCode.trim().toUpperCase();
      const { data: affiliatePromo, error: affiliatePromoError } = await serviceClient
        .from("promo_codes")
        .select("id, affiliate_id, discount_type, discount_value, duration_type, active, valid_until")
        .eq("code", normalizedPromoCode)
        .maybeSingle();
      if (
        affiliatePromoError ||
        !affiliatePromo?.affiliate_id ||
        affiliatePromo.active !== true ||
        affiliatePromo.discount_type !== "percentage" ||
        Number(affiliatePromo.discount_value) !== 50 ||
        affiliatePromo.duration_type !== "once" ||
        (affiliatePromo.valid_until && new Date(affiliatePromo.valid_until).getTime() <= Date.now())
      ) {
        return new Response(
          JSON.stringify({ error: "Ce code affilié n'est pas valide pour cette offre.", code: "affiliate_promo_invalid" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      const { data: promoAffiliate } = await serviceClient
        .from("affiliates")
        .select("id, referral_code")
        .eq("id", affiliatePromo.affiliate_id)
        .eq("status", "active")
        .maybeSingle();
      if (!promoAffiliate) {
        return new Response(
          JSON.stringify({ error: "Ce code affilié n'est plus actif.", code: "affiliate_inactive" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      if (offerId) {
        const { data: linkedOffer } = await serviceClient
          .from("affiliate_free_appointment_offers")
          .select("id, promo_code_id, affiliate_id")
          .eq("id", offerId)
          .maybeSingle();
        if (!linkedOffer || linkedOffer.promo_code_id !== affiliatePromo.id || linkedOffer.affiliate_id !== affiliatePromo.affiliate_id) {
          return new Response(
            JSON.stringify({ error: "L'offre et le code affilié ne correspondent pas.", code: "affiliate_offer_mismatch" }),
            { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
          );
        }
      }
      const normalizedEmail = userEmail?.toLowerCase().trim() || null;
      const normalizedPhone = contractor.phone?.replace(/\D/g, "") || null;

      const { data: reserveResult, error: reserveError } = await serviceClient.rpc(
        "reserve_promo_code_redemption",
        {
          p_code: promoCode.trim(),
          p_user_id: userId,
          p_contractor_id: contractor.id,
          p_normalized_email: normalizedEmail,
          p_normalized_phone: normalizedPhone,
        }
      );

      if (reserveError) {
        console.error("Promo reservation error:", reserveError);
        return new Response(
          JSON.stringify({ error: "Erreur de validation du code promo" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      promoResult = reserveResult;

      if (!promoResult.ok) {
        const reasonMap: Record<string, string> = {
          invalid_or_inactive_code: "Code promo invalide ou expiré",
          max_redemptions_reached: `Limite d'utilisation atteinte (${promoResult.used_count}/${promoResult.max_allowed})`,
          global_limit_reached: "Ce code promo n'est plus disponible",
        };
        return new Response(
          JSON.stringify({
            error: reasonMap[promoResult.reason] || promoResult.reason,
            reason: promoResult.reason,
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Check plan eligibility
      if (
        promoResult.eligible_plan_codes &&
        Array.isArray(promoResult.eligible_plan_codes) &&
        !promoResult.eligible_plan_codes.includes(resolvedPlanCode)
      ) {
        // Reverse reservation
        await serviceClient
          .from("promo_code_redemptions")
          .update({ status: "rejected" })
          .eq("id", promoResult.redemption_id);

        return new Response(
          JSON.stringify({ error: `Ce code n'est pas valide pour le plan ${planId}` }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      redemptionId = promoResult.redemption_id;

      // ── AFFILIATE-OWNED PROMO → PERMANENT ATTRIBUTION ──
      // A personal affiliate promo keeps the originating affiliate attached even
      // when the contractor lands without a ?ref= code. Never overrides an
      // explicit, already-resolved referral.
      if (!affiliateRefCode) {
        affiliateRefCode = promoAffiliate.referral_code as string;
        affiliateRefId = promoAffiliate.id as string;
      }

      // Check if 100% discount = zero total
      if (promoResult.discount_type === "percentage" && promoResult.discount_value >= 100) {
        isZeroTotal = true;
      }
    }


    // ── PRÉSENCE IA INCLUSE DANS TOUT FORFAIT PAYANT (décision 25 déc. 2026) ──
    // Profil + 12 mois de Présence IA (valeur 350 $) : inclus, aucune ligne ni
    // frais en plus. La décision canonique sert seulement à la traçabilité et
    // au cas d'un forfait rendu gratuit par un code (la Présence reste alors due).
    let presence: ReturnType<typeof decideAnnualPresence> = null;
    if (quoteRow) {
      let preRuleProposal = false;
      if (proposalContext?.id) {
        const { data: prop, error: propErr } = await serviceClient.from("affiliate_proposals")
          .select("created_at").eq("id", String(proposalContext.id)).maybeSingle();
        if (!propErr) preRuleProposal = isPreRuleProposal(prop?.created_at);
      }
      const { data: decisionRpc, error: decisionErr } = await serviceClient.rpc("annual_presence_decision", {
        _contractor_id: contractor.id, _include_test: useTestMode,
      });
      presence = decisionErr ? null : decideAnnualPresence({ rpc: decisionRpc, preRuleProposal });
      if (!presence) console.warn("[create-checkout-session] annual presence decision unreadable", decisionErr?.message ?? "unreadable");
      // Un forfait gratuit (code 100 %) ne rend jamais la Présence gratuite.
      if (isZeroTotal && (!presence || presence.blocked || presence.include)) {
        return new Response(JSON.stringify(!presence
          ? { error: "Impossible de vérifier votre Présence IA. Aucun paiement n'a été créé.", code: "annual_presence_unverified" }
          : presence.blocked
          ? { error: HISTORICAL_REVIEW_MESSAGE, code: "historical_right_review_required" }
          : {
            error: "Votre code rend le forfait gratuit, mais la Présence IA (350 $ + taxes, paiement unique) reste due. Activez d'abord votre Présence IA, puis revenez appliquer ce code.",
            code: "annual_presence_due_with_free_plan",
            annual_presence_cents: ANNUAL_PRESENCE_CENTS,
          }), { status: !presence ? 503 : 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      // Parité écran ↔ Stripe : jamais plus que le total affiché (sans code promo,
      // dont la remise est calculée par Stripe).
      if (!isZeroTotal && personalizedPriceCents && !promoResult?.ok) {
        const parity = planCheckoutParity(displayedTodayCents, personalizedPriceCents);
        if (!parity.ok) {
          console.error("[checkout_total_mismatch]", { quoteId, expected: parity.expected_today_cents });
          return new Response(JSON.stringify({
            error: "Le montant affiché ne correspond plus au montant à payer. Aucun paiement n'a été créé.",
            code: "checkout_total_mismatch",
            expected_today_cents: parity.expected_today_cents,
          }), { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
    }
    // Plus aucune ligne 350 $ ajoutée à un forfait.
    const presenceIncluded = false as boolean;
    const presenceBundled = !!quoteRow && !isZeroTotal;

    // ── ZERO-TOTAL ACTIVATION (no Stripe needed) ──
    if (isZeroTotal) {
      // Create checkout session record
      const { data: checkoutRecord } = await serviceClient
        .from("checkout_sessions")
        .insert({
          contractor_profile_id: contractor.id,
          selected_plan_code: resolvedPlanCode,
          selected_plan_name: resolvedPlanCode.charAt(0).toUpperCase() + resolvedPlanCode.slice(1),
          billing_cycle: interval === "year" ? "yearly" : "monthly",
          base_price: 0,
          subtotal_before_discount: 0,
          promo_code: promoCode?.toUpperCase(),
          promo_code_type: "freeone",
          discount_type: promoResult.discount_type,
          discount_value: promoResult.discount_value,
          discount_amount: 0,
          taxable_amount: 0,
          tax_amount: 0,
          final_total_after_discount: 0,
          checkout_status: "completed_free",
          zero_dollar_activation: true,
          card_required: false,
          adaptive_pricing_enabled: false,
          promo_redemption_id: redemptionId,
        })
        .select("id")
        .single();

      // Mark promo as consumed
      if (redemptionId) {
        await serviceClient
          .from("promo_code_redemptions")
          .update({ status: "consumed", checkout_session_id: checkoutRecord?.id })
          .eq("id", redemptionId);
      }

      // Activate contractor — real columns only. `status` / `subscription_plan`
      // do not exist on public.contractors: the previous write failed silently
      // and never activated anything. Any error is now surfaced, never swallowed.
      const { error: legacyActivateErr } = await serviceClient
        .from("contractors")
        .update({
          account_status: "active",
          activation_status: "activated",
          updated_at: new Date().toISOString(),
        })
        .eq("id", contractor.id);

      if (legacyActivateErr) {
        console.error("[create-checkout-session] zero-total activation failed", {
          contractor_id: contractor.id,
          plan: resolvedPlanCode,
          error: legacyActivateErr.message,
        });
        return new Response(
          JSON.stringify({
            error: "L'activation n'a pas pu être complétée. Aucun paiement n'a été créé.",
            code: "zero_total_activation_failed",
          }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      // Create subscription record
      await serviceClient.from("contractor_subscriptions").upsert(
        {
          contractor_id: contractor.id,
          plan_id: resolvedPlanCode,
          billing_interval: interval,
          status: "active",
          current_period_start: new Date().toISOString(),
          current_period_end: new Date(
            Date.now() + (interval === "year" ? 365 : 30) * 86400000
          ).toISOString(),
        },
        { onConflict: "contractor_id" }
      );

      return new Response(
        JSON.stringify({
          activated: true,
          zero_total: true,
          checkout_id: checkoutRecord?.id,
          message: "Votre plan a été activé gratuitement!",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ── STRIPE CHECKOUT (paid flow) ──
    const stripe = new Stripe(activeStripeKey, { apiVersion: "2025-08-27.basil" });
    const stripeMode: "live" | "test" = useTestMode ? "test" : "live";

    // Get existing Stripe customer (a new one is created only after the reservation).
    const { data: existingSub, error: existingSubErr } = await serviceClient
      .from("contractor_subscriptions")
      .select("stripe_customer_id")
      .eq("contractor_id", contractor.id)
      .maybeSingle();
    if (existingSubErr) {
      return new Response(JSON.stringify({ error: "Impossible de préparer le paiement pour le moment. Aucun paiement n'a été créé.", code: "checkout_state_unverified" }), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Un client Stripe live n'existe pas en mode test : ne jamais le réutiliser.
    const existingCustomerId: string | null = useTestMode ? null : (existingSub?.stripe_customer_id ?? null);

    // Build line items — personalized quote overrides catalog price via price_data
    const planLineItem: any = personalizedPriceCents
      ? {
          price_data: {
            currency: "cad",
            recurring: { interval },
            unit_amount: personalizedPriceCents,
            ...(stripeProductId
              ? { product: stripeProductId }
              : { product_data: { name: `UNPRO Plan ${planName}` } }),
          },
          quantity: 1,
        }
      : { price: resolvedPriceId, quantity: 1 };
    const lineItems: any[] = [planLineItem];

    // Add one-time appointment pack if present
    if (appointmentPack && appointmentPack.totalPriceCents > 0) {
      lineItems.push({
        price_data: {
          currency: "cad",
          product_data: {
            name: `${appointmentPack.size} rendez-vous à la carte`,
            metadata: { type: "appointment_pack", size: String(appointmentPack.size) },
          },
          unit_amount: appointmentPack.totalPriceCents,
        },
        quantity: 1,
      });
    }

    // ── One-time profile creation & optimization fee (server truth only) ──
    let profileFeeCents = 0;
    if (includeProfileFee) {
      const quoteFee = Math.round(Number(quoteRow?.profile_fee_cents ?? 0));
      if (quoteFee > 0) {
        profileFeeCents = quoteFee;
      } else {
        const { data: growthCfg } = await serviceClient
          .from("pricing_growth_settings")
          .select("profile_fee_cents")
          .eq("active", true)
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        profileFeeCents = Math.round(Number(growthCfg?.profile_fee_cents ?? 0));
      }
    }

    // Le forfait comprend le profil et la Présence IA : aucun frais de profil,
    // aucune ligne 350 $ (ni maintenant ni sur la première facture).
    if (quoteRow) profileFeeCents = 0;

    // ── Taxes du Québec (TPS 5 % + TVQ 9,975 %) ──
    // Les taux sont créés une seule fois puis réutilisés (repérés par metadata).
    const quebecTaxRateIds = await ensureQuebecTaxRates(stripe);
    for (const li of lineItems) {
      li.tax_rates = quebecTaxRateIds;
    }

    // Build checkout config
    const isEmbedded = uiMode === "embedded";
    const checkoutConfig: any = {
      mode: "subscription",
      locale: "fr",
      line_items: lineItems,
      metadata: {
        contractor_id: contractor.id,
        plan_id: resolvedPlanCode,
        billing_interval: interval,
        ...(proposalContext && { affiliate_proposal_id: String(proposalContext.id), affiliate_prospect_id: String(proposalContext.prospect_id) }),
        ...(affiliateRefCode && { ref: affiliateRefCode, affiliate_id: affiliateRefId }),
        ...(quoteId && { quote_id: String(quoteId) }),
         ...(verifiedProspectId && { prospect_id: verifiedProspectId }),
         ...(verifiedActivationToken && { activation_token: verifiedActivationToken, landing_token: verifiedActivationToken }),
        ...(redemptionId && { redemption_id: redemptionId }),
        ...(promoCode && { promo_code: promoCode.toUpperCase() }),
        ...(profileFeeCents > 0 && { profile_fee_cents: String(profileFeeCents) }),
        ...(presenceBundled && PLAN_PRESENCE_SESSION_METADATA),
        ...(presence && { annual_presence_reason: presence.reason }),
        ...(appointmentPack && {
          appointment_pack_size: String(appointmentPack.size),
          appointment_pack_total_cents: String(appointmentPack.totalPriceCents),
        }),
        ...(auditIdMeta && { audit_id: auditIdMeta }),
        ...(campaignMeta && { campaign: campaignMeta }),
        ...(sourceMeta && { source: sourceMeta }),
        ...(useTestMode && { test_mode: "true" }),
      },
      subscription_data: {
        metadata: {
          contractor_id: contractor.id,
          plan_id: resolvedPlanCode,
          billing_interval: interval,
          ...(proposalContext && { affiliate_proposal_id: String(proposalContext.id), affiliate_prospect_id: String(proposalContext.prospect_id) }),
          ...(quoteId && { quote_id: String(quoteId) }),
           ...(verifiedProspectId && { prospect_id: verifiedProspectId }),
           ...(verifiedActivationToken && { activation_token: verifiedActivationToken }),
          ...(auditIdMeta && { audit_id: auditIdMeta }),
          ...(campaignMeta && { campaign: campaignMeta }),
          ...(sourceMeta && { source: sourceMeta }),
          ...(useTestMode && { test_mode: "true" }),
        },
        ...(profileFeeCents > 0 && {
          add_invoice_items: [
            {
              price_data: {
                currency: "cad",
                unit_amount: profileFeeCents,
                product_data: {
                  name: "Création et optimisation du profil UNPRO",
                },
              },
              quantity: 1,
              tax_rates: quebecTaxRateIds,
            },
          ],
        }),
      },

    };

    // Même volume et même période que le devis, affichés sur Stripe et
    // transmis à la confirmation de paiement (abonnement lié au quote_id).
    if (quoteRow && quoteIncludedAppointments > 0) {
      const commitmentMeta = { guaranteed_appointments: String(quoteIncludedAppointments), appointment_period: "month" };
      Object.assign(checkoutConfig.metadata, commitmentMeta);
      Object.assign(checkoutConfig.subscription_data.metadata, commitmentMeta);
      if (presenceBundled) Object.assign(checkoutConfig.subscription_data.metadata, PLAN_PRESENCE_SESSION_METADATA);
      checkoutConfig.custom_text = { submit: { message: `Forfait de rendez-vous ${interval === "year" ? "annuel" : "mensuel"} : ${quoteIncludedAppointments} rendez-vous qualifiés exclusifs inclus par mois. ${PLAN_PRESENCE_STRIPE_NOTE} Abonnement renouvelé automatiquement jusqu'à l'annulation. Taxes du Québec (TPS 5 %, TVQ 9,975 %) appliquées.` } };
    }

    const checkoutOrigin = req.headers.get("origin") ?? "https://unpro.ca";
    if (isEmbedded) {
      checkoutConfig.ui_mode = "embedded";
      checkoutConfig.return_url = returnUrl || `${checkoutOrigin}/pro/onboarding?plan=${resolvedPlanCode}&checkout=success&session_id={CHECKOUT_SESSION_ID}`;
    } else {
      checkoutConfig.success_url = successUrl || `${checkoutOrigin}/pro/billing?success=true`;
      checkoutConfig.cancel_url = cancelUrl || `${checkoutOrigin}/pro/billing?canceled=true`;
    }

    // Promo (partial discount): the coupon is created only after the reservation,
    // with an idempotency key, so a retry never mints a second discount.
    const couponIntent: Record<string, unknown> | null = promoResult?.ok && !isZeroTotal
      ? {
          duration: "once",
          metadata: { promo_code: promoCode, redemption_id: redemptionId, affiliate_first_month_only: "true" },
          ...(promoResult.discount_type === "percentage"
            ? { percent_off: 50 }
            : { amount_off: promoResult.discount_value, currency: "cad" }),
        }
      : null;

    // A Presence payment already signed by Stripe but not yet confirmed: never a second 350.
    if (presenceIncluded) {
      const awaiting = await presencePaymentAwaitingConfirmation(serviceClient, contractor.id, !useTestMode);
      if (awaiting !== false) {
        return new Response(JSON.stringify(awaiting === null
          ? { error: "Impossible de vérifier vos paiements précédents. Aucun paiement n'a été créé.", code: "checkout_state_unverified" }
          : { error: "Votre paiement a déjà été reçu. La confirmation est en cours chez UNPRO.", code: "payment_received_pending" }), {
          status: awaiting === null ? 503 : 409, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // ── Atomic reservation: one payable session per contractor and Stripe mode ──
    const fingerprint = await purchaseFingerprint({
      v: 1, kind: presenceIncluded ? "combined_presence_plan" : "plan", mode: stripeMode,
      quote: quoteRow ? { id: String(quoteId), price: quoteRow.recommended_monthly_price ?? null, expires_at: quoteRow.expires_at ?? null } : null,
      customer: existingCustomerId, coupon: couponIntent, config: checkoutConfig,
    });
    const reservationDeps = liveReservationDeps(serviceClient, stripe, {
      contractorId: contractor.id, stripeMode, kind: presenceIncluded ? "combined_presence_plan" : "plan",
      includesPresence: presenceIncluded, quoteId: quoteId ? String(quoteId) : null, fingerprint,
    });
    const acquired = await acquireCheckoutReservation(reservationDeps, { embedded: isEmbedded });
    if (acquired.kind === "refuse") {
      return new Response(JSON.stringify({ error: acquired.message, code: acquired.code }), {
        status: acquired.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (acquired.kind === "reuse") {
      return new Response(JSON.stringify(isEmbedded
        ? { clientSecret: acquired.session.client_secret, reused: true }
        : { url: acquired.session.url, sessionId: acquired.session.id, reused: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const reservationId = acquired.reservationId;
    const idemKey = acquired.idempotencyKey;
    // Avant tout appel de création de session : libérée seulement si la réservation est neuve.
    const failReservation = async (reason: string) => {
      await releaseBeforeSessionCreate(reservationDeps, reservationId, acquired.fresh, reason);
    };

    let customerId = existingCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: userEmail,
        metadata: { contractor_id: contractor.id, user_id: userId },
      }, { idempotencyKey: stepKey(idemKey, "customer") });
      customerId = customer.id;
    }
    checkoutConfig.customer = customerId;
    checkoutConfig.expires_at = acquired.expiresAt;
    checkoutConfig.metadata.checkout_reservation_id = reservationId;
    checkoutConfig.subscription_data.metadata.checkout_reservation_id = reservationId;

    if (couponIntent) {
      try {
        const couponParams: any = { ...couponIntent };
        // Avec la Présence IA dans le même paiement, la réduction vise le forfait
        // seulement : la ligne 350 $ n'est jamais réduite par un code de forfait.
        if (presenceIncluded) {
          let planProduct: string | null = null;
          if (planLineItem.price_data?.product) {
            planProduct = String(planLineItem.price_data.product);
          } else if (planLineItem.price_data) {
            const prod = await stripe.products.create(
              { name: `UNPRO Plan ${planName}`, metadata: { type: "appointment_plan", contractor_id: contractor.id } },
              { idempotencyKey: stepKey(idemKey, "plan_product") },
            );
            planProduct = prod.id;
            planLineItem.price_data = { ...planLineItem.price_data, product: prod.id };
            delete (planLineItem.price_data as Record<string, unknown>).product_data;
          } else if (resolvedPriceId) {
            const price = await stripe.prices.retrieve(resolvedPriceId);
            planProduct = typeof price.product === "string" ? price.product : price.product?.id ?? null;
          }
          if (!planProduct) throw new Error("plan_product_unresolved");
          couponParams.applies_to = { products: [planProduct] };
        }
        const coupon = await stripe.coupons.create(couponParams, { idempotencyKey: stepKey(idemKey, "coupon") });
        checkoutConfig.discounts = [{ coupon: coupon.id }];
      } catch (couponErr) {
        console.error("Coupon creation failed; checkout aborted:", couponErr);
        await failReservation("promo_application_failed");
        if (redemptionId) {
          await serviceClient.from("promo_code_redemptions").update({ status: "rejected" }).eq("id", redemptionId);
        }
        return new Response(
          JSON.stringify({ error: "La réduction n'a pas pu être appliquée. Aucun paiement n'a été créé.", code: "promo_application_failed" }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }

    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.create(checkoutConfig, { idempotencyKey: stepKey(idemKey, "session") });
    } catch (stripeError) {
      // Libérée seulement sur non-création prouvée; sinon la même demande reprend la même clé.
      await releaseIfNotCreated(reservationDeps, reservationId, acquired.fresh, stripeError, "stripe_rejected");
      throw stripeError;
    }

    // Attach BEFORE handing the session out; failure = session expired, never payable.
    const attached = await attachCheckoutSession(reservationDeps, reservationId, session);
    if (!attached.ok) {
      return new Response(JSON.stringify(undeliveredBody(attached.expired ? "released" : "blocked")), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Sanitized checkout observability — never logs payment data or secrets.
    console.info("[checkout:created]", {
      user_id: userId,
      contractor_id: contractor.id,
      plan_slug: resolvedPlanCode,
      billing_interval: interval,
      currency: "cad",
      resolved_price_id: personalizedPriceCents ? null : resolvedPriceId,
      expected_amount_cents: personalizedPriceCents ?? null,
      quote_id: quoteId ?? null,
      checkout_session_id: session.id,
      checkout_reservation_id: reservationId,
      status: "pending",
    });

    // Create checkout_sessions record (an idempotent replay may already have it).
    const { error: recordErr } = await serviceClient.from("checkout_sessions").insert({
      contractor_profile_id: contractor.id,
      selected_plan_code: resolvedPlanCode,
      selected_plan_name: planName,
      billing_cycle: interval === "year" ? "yearly" : "monthly",
      external_checkout_id: session.id,
      stripe_customer_id: customerId,
      promo_code: promoCode?.toUpperCase() || null,
      promo_redemption_id: redemptionId,
      checkout_status: "pending",
      payment_provider: "stripe",
      adaptive_pricing_enabled: false,
      quote_id: quoteId || null,
      personalized_monthly_price_cents: personalizedPriceCents,
    });
    if (recordErr && recordErr.code !== "23505") {
      console.error("[create-checkout-session] checkout record failed", recordErr.code);
      const outcome = await expireUndeliverable(reservationDeps, reservationId, session.id, "checkout_record_failed");
      return new Response(JSON.stringify(undeliveredBody(outcome)), {
        status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (isEmbedded) {
      if (!session.client_secret) {
        console.error("Stripe returned no client_secret for embedded session", session.id);
        await expireUndeliverable(reservationDeps, reservationId, session.id, "missing_client_secret");
        // Si l'expiration n'est pas confirmée, la réservation reste bloquante (réconciliation).
        return new Response(
          JSON.stringify({ error: "Stripe n'a pas retourné de secret de paiement. Réessayez." }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ clientSecret: session.client_secret }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ url: session.url, sessionId: session.id }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    console.error("Checkout error:", error);
    const msg = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
