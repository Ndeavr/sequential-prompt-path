/**
 * UNPRO — Offre personnalisée affichée APRÈS le score IA, AVANT tout paiement.
 *
 * Règles :
 * - aucun prix inventé : les montants viennent du catalogue canonique
 *   (`src/config/contractorPlans.ts`, miroir de public.plans) ;
 * - la garantie est toujours annuelle (`buildAppointmentGuarantee`) ;
 * - l'entrepreneur voit son score, sa recommandation, son forfait, son prix et
 *   ce qu'il obtient AVANT d'être envoyé vers Stripe.
 */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { redirectToCheckout } from "@/lib/redirectToCheckout";
import { logFunnelEvent } from "@/lib/analytics/logFunnelEvent";
import {
  PUBLIC_CONTRACTOR_PLANS,
  formatPrice,
  getRecommendedPlanSlug,
  type ContractorPlan,
  type ContractorPlanSlug,
} from "@/config/pricing";
import { buildAppointmentGuarantee } from "@/lib/pricing/appointmentGuarantee";
import { annualPresenceLines } from "@/lib/pricing/annualPresenceView";
import { readAttribution } from "@/config/contractorFunnel";
import { CONTRACTOR_PLAN_ENTRY_ROUTE, CONTRACTOR_PLAN_INTAKE_ROUTE } from "@/lib/routing/contractorPlanRoute";
import { contractorLoginPath } from "@/lib/routing/contractorAuthHandoff";

export interface AuditOfferAttribution {
  ref?: string | null;
  prospectId?: string | null;
  campaign?: string | null;
  source?: string | null;
  activationToken?: string | null;
}

interface Props {
  auditId: string;
  /** Jeton de l'audit — transmis au devis pour éviter toute re-saisie. */
  auditToken?: string | null;
  /** Devis personnalisé déjà calculé, s'il existe. */
  quoteId?: string | null;
  score: number;
  businessName: string | null;
  city: string | null;
  trade: string | null;
  attribution?: AuditOfferAttribution;
  /** Chemin de retour si l'entrepreneur annule le paiement. */
  returnPath: string;
}

/** Forfaits payants réellement souscriptibles, du plus petit au plus grand. */
const PAID_PLANS: ContractorPlan[] = PUBLIC_CONTRACTOR_PLANS.filter((p) => !p.free);

/**
 * Suggestion initiale à partir du score UNPRO réel. Le parcours de devis
 * confirme ensuite les besoins et la capacité avant tout engagement.
 */
export function recommendPlanFromScore(score: number): ContractorPlanSlug {
  if (!Number.isFinite(score)) return getRecommendedPlanSlug();
  if (score < 35) return "croissance_v2";
  if (score < 70) return getRecommendedPlanSlug(); // pro_v2
  return "depart";
}

export function recommendationReason(score: number, city: string | null): string {
  const where = city ? `à ${city}` : "dans votre secteur";
  const assessment = Number.isFinite(score) ? `Votre score UNPRO est de ${score} / 100.` : "Complétons votre dossier UNPRO.";
  return `${assessment} Ce forfait est un point de départ. Clara vous aide à l'adapter à vos services, à vos objectifs et aux rendez-vous que vous pouvez accueillir ${where}.`;
}

export function AuditPersonalizedOfferCard({
  auditId,
  auditToken,
  quoteId,
  score,
  businessName,
  city,
  trade,
  attribution,
  returnPath,
}: Props) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<ContractorPlanSlug>(() => recommendPlanFromScore(score));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const plan = useMemo(
    () => PAID_PLANS.find((p) => p.slug === selected) ?? PAID_PLANS[0],
    [selected],
  );
  const guarantee = useMemo(
    () => buildAppointmentGuarantee(plan.appointmentsIncluded),
    [plan.appointmentsIncluded],
  );
  const yearlySavings = Math.max(0, plan.monthlyPrice * 12 - plan.yearlyPrice);
  const presenceNote = annualPresenceLines(plan.monthlyPrice * 100, { state: "unknown" }).note;

  // Les deux choix réutilisent le même dossier et le même parcours de devis.
  // Un choix sur mesure ne déduit aucun volume du seul score d'audit.
  const planIntakeParams = (preferredPlan?: ContractorPlanSlug) => {
    const previous = new URLSearchParams(returnPath.split("?")[1] ?? "");
    const params = new URLSearchParams(readAttribution(previous.toString()));
    for (const key of ["promo", "offer", "proposal"]) {
      const value = previous.get(key);
      if (value) params.set(key, value);
    }
    params.set("audit", auditId);
    if (auditToken) params.set("audit_token", auditToken);
    if (businessName) params.set("entreprise", businessName);
    if (city) params.set("ville", city);
    if (trade) params.set("metier", trade);
    if (preferredPlan) params.set("plan", preferredPlan);
    params.set("from", "audit_ia");
    params.set("view", "personalized");
    if (attribution?.ref) params.set("ref", attribution.ref);
    if (attribution?.activationToken) params.set("t", attribution.activationToken);
    if (attribution?.prospectId) params.set("prospect", attribution.prospectId);
    if (attribution?.campaign) params.set("utm_campaign", attribution.campaign);
    if (attribution?.source) params.set("utm_source", attribution.source);
    return params.toString();
  };
  const customPlanPath = quoteId
    ? `${CONTRACTOR_PLAN_ENTRY_ROUTE}/${encodeURIComponent(quoteId)}?${planIntakeParams()}`
    : `${CONTRACTOR_PLAN_INTAKE_ROUTE}?${planIntakeParams()}`;

  const openCustomPlan = async () => {
    setError(null);
    if (!quoteId) {
      navigate(customPlanPath);
      return;
    }
    setLoading(true);
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!data?.session) {
        window.location.assign(contractorLoginPath(customPlanPath));
        return;
      }
      navigate(customPlanPath);
    } catch {
      setError("Votre offre n'a pas pu s'ouvrir. Vos informations sont conservées; réessayez.");
    } finally {
      setLoading(false);
    }
  };

  const startCheckout = async () => {
    setLoading(true);
    setError(null);
    try {
      // Le serveur exige un devis personnalisé persistant avant tout abonnement.
      // Sans devis, on ouvre l'étape canonique de confirmation de capacité :
      // l'entrepreneur y confirme ses chiffres réels, puis paie au prix exact.
      if (!quoteId) {
        navigate(`${CONTRACTOR_PLAN_INTAKE_ROUTE}?${planIntakeParams(plan.slug)}`);
        return;
      }
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session) {
        window.location.assign(contractorLoginPath(customPlanPath));
        return;
      }

      const origin = window.location.origin;
      const { data, error: fnError } = await supabase.functions.invoke("create-checkout-session", {
        body: {
          planId: plan.slug,
          billingInterval: "month",
          quoteId,
          auditId,
          ...(attribution?.ref && { ref: attribution.ref }),
          ...(attribution?.activationToken && { activationToken: attribution.activationToken }),
          ...(attribution?.campaign && { campaign: attribution.campaign }),
          ...(attribution?.source && { source: attribution.source }),
          successUrl: `${origin}/pro/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
          cancelUrl: `${origin}${returnPath}${returnPath.includes("?") ? "&" : "?"}checkout=canceled`,
        },
      });
      if (fnError) throw fnError;
      const payload = data as { url?: string; error?: string } | null;
      if (payload?.error) throw new Error(payload.error);
      if (!payload?.url) throw new Error("url_manquante");
      // A Checkout event means the server returned an actual session URL, not
      // a click, login handoff, or quote-intake navigation. No secrets or PII.
      void logFunnelEvent({
        event_type: "stripe_checkout_started",
        step: "audit_checkout_created",
        current_path: "/entrepreneurs/audit-ia",
        token: "",
        suppress_prospect_ref: true,
        metadata: { surface: "audit_ia", plan_id: plan.slug, phase: "stripe_session_created" },
      });
      redirectToCheckout(payload.url);
      window.setTimeout(() => setLoading(false), 2500);
    } catch {
      // No settled Stripe payment exists at this stage. Do not mislabel an
      // upstream/session failure as a payment failure or log raw error text.
      void logFunnelEvent({
        event_type: "activation_error",
        step: "audit_checkout_unavailable",
        current_path: "/entrepreneurs/audit-ia",
        token: "",
        suppress_prospect_ref: true,
        metadata: { surface: "audit_ia", plan_id: plan.slug, phase: "pre_stripe_session" },
      });
      setError("Le paiement n'a pas pu démarrer. Vos informations sont conservées, vous pouvez réessayer.");
      setLoading(false);
    }
  };

  return (
    <section
      data-testid="audit-personalized-offer"
      aria-labelledby="audit-offer-title"
      className="rounded-[24px] border border-border bg-card p-5 shadow-sm sm:p-7"
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
        Votre forfait UNPRO
      </p>
      <h3 id="audit-offer-title" className="mt-2 text-[22px] font-bold leading-tight text-foreground sm:text-[26px]">
        {businessName ? `${businessName} — ` : ""}score IA {score} / 100
      </h3>
      <p className="mt-3 text-[14.5px] leading-relaxed text-muted-foreground">
        {recommendationReason(score, city)}
      </p>
      {trade && (
        <p className="mt-1 text-[12.5px] text-muted-foreground">
          Métier retenu : {trade} <span className="font-semibold uppercase tracking-wide">· Déclaré</span>
        </p>
      )}

      <p className="mt-5 text-[16px] font-semibold text-foreground" aria-live="polite">
        {selected === recommendPlanFromScore(score) ? "Forfait proposé" : "Votre sélection"} : {plan.name}
      </p>
      <details className="mt-2 rounded-2xl border border-border p-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-[13.5px] font-semibold text-foreground">
          Comparer les forfaits
        </summary>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Choisir un forfait">
          {PAID_PLANS.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => setSelected(p.slug)}
              disabled={loading}
              aria-pressed={p.slug === plan.slug}
              className={`min-h-11 rounded-full border px-4 py-2 text-[13px] font-semibold transition disabled:opacity-60 ${
                p.slug === plan.slug
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:border-primary/50"
              }`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </details>

      <div className="mt-5 rounded-2xl border border-border bg-secondary/40 p-4">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-[28px] font-bold tabular-nums text-foreground">
            {formatPrice(plan.monthlyPrice)}
          </span>
          <span className="text-[14px] text-muted-foreground">par mois, taxes en sus</span>
        </div>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Ou {formatPrice(plan.yearlyPrice)} par année — vous économisez {formatPrice(yearlySavings)}.
        </p>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
          {presenceNote}
        </p>

        <p className="mt-3 text-[15px] font-semibold text-foreground" data-testid="audit-offer-guarantee">
          {guarantee.guaranteeLabel}
        </p>
        <p className="text-[13px] text-muted-foreground">{guarantee.cadenceLabel}</p>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
          {guarantee.seasonalityNote}
        </p>

        <ul className="mt-4 space-y-1.5">
          {plan.features.map((f) => (
            <li key={f} className="flex items-start gap-2 text-[13.5px] text-foreground">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-[13px] text-destructive">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={startCheckout}
        disabled={loading}
        data-testid="audit-offer-cta"
        className="gold-btn mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-bold disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Préparation de votre offre…
          </>
        ) : (
          <>
            {quoteId ? "Activer mon plan" : `Choisir ${plan.name}`} <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
      <p className="mt-3 text-[12.5px] text-muted-foreground">
        Prochaine étape : confirmer vos objectifs et votre capacité. Votre offre détaille le prix total,
        les rendez-vous inclus et les frais d'activation applicables avant tout paiement.
      </p>
      <p className="mt-2 text-[12.5px] text-muted-foreground">
        Rendez-vous exclusifs, jamais partagés avec un autre entrepreneur. Annulable selon les
        conditions de votre entente.
      </p>

      <div className="mt-6 rounded-2xl border border-primary/30 bg-secondary/40 p-4 sm:p-5" data-testid="audit-custom-plan">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">Forfait personnalisé</p>
        <h4 className="mt-2 text-[19px] font-bold text-foreground">Un forfait à votre mesure</h4>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
          Vos services, votre territoire, votre rythme. Clara vous aide à choisir une formule adaptée
          aux rendez-vous que votre entreprise peut accueillir.
        </p>
        <button
          type="button"
          onClick={openCustomPlan}
          disabled={loading}
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-primary px-4 py-3 text-center text-[13.5px] font-semibold text-foreground transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-60"
        >
          Construire mon forfait avec Clara <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
        </button>
        <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">
          Tarif et rendez-vous inclus précisés avant votre engagement. Vos informations déjà fournies sont conservées.
        </p>
      </div>
    </section>
  );
}

export default AuditPersonalizedOfferCard;
