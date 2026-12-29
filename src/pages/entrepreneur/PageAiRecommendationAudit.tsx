/**
 * UNPRO — /entrepreneurs/audit-ia
 * Dominant contractor acquisition entry point.
 *
 * Visual system: `.audit-gold` — black top nav, white canvas, gold primary,
 * green success, thin gray borders, numbered step cards, premium
 * operational-dashboard density. Mirrors the reference mockup journey:
 *   1. Audit IA gratuit → 2. Résultat → 3. Réclamez votre profil →
 *   4. Éléments manquants → 5. Activation → 6. Recommandable par l'IA
 *
 * Trust contract: nothing is invented. Every fact carries its provenance
 * (Vérifié / Déclaré / Déduit / En attente). The readiness score is the
 * deterministic production score computed server-side from real missions —
 * never a marketing number.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Loader2,
  PenLine,
  Search,
  Sparkles,
  Clock3,
  MapPin,
  Zap,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { logFunnelEvent } from "@/lib/analytics/logFunnelEvent";
import { AuditProHeader } from "@/components/audit-ia/AuditProHeader";
import { JourneySteps } from "@/components/audit-ia/JourneySteps";
import { OperationalSections } from "@/components/audit-ia/OperationalSections";
import { AuditVideoBlock } from "@/components/audit-ia/AuditVideoBlock";
import { HowItWorksBlock } from "@/components/audit-ia/HowItWorksBlock";
import { trackCopilotEvent } from "@/utils/trackCopilotEvent";
import { getClaraQualification } from "@/services/clara/claraContractorQualification";
import { Presence350ValueCard } from "@/components/entrepreneur/Presence350ValueCard";
import { AuditPersonalizedOfferCard } from "@/components/entrepreneur/AuditPersonalizedOfferCard";
import { ProfileRevealCampaign } from "@/components/audit-ia/ProfileRevealCampaign";
import { PROFILE_REVEAL_PATH, EMPTY_SCOPE, type RevealScope } from "@/components/audit-ia/profileRevealCampaignModel";
import ClaraFormAssistant from "@/components/clara/ClaraFormAssistant";
import ClaraAvailabilityCampaign, { AVAILABILITY_CAMPAIGN } from "@/components/audit-ia/ClaraAvailabilityCampaign";


const FALLBACK_AUDIT_DISMISSED_KEY = "unpro_audit_fallback_350_dismissed";

type Provenance = "verified" | "declared" | "inferred" | "pending";
type MissionStatus = "confirmed" | "detected" | "missing";

interface Candidate {
  kind: "contractor" | "prospect";
  id: string;
  business_name: string | null;
  city: string | null;
  trade: string | null;
  has_rbq: boolean;
}
interface Fact {
  key: string;
  label: string;
  value: string;
  provenance: Provenance;
  source?: string;
}
interface Mission {
  key: string;
  label: string;
  status: MissionStatus;
  points: number;
  earned: number;
  impact: "high" | "medium" | "low";
  detected_value: string | null;
  why: string;
  unlocks: string;
  cta: string;
}
interface Gap {
  key: string;
  label: string;
  why: string;
  impact: "high" | "medium" | "low";
}

interface TerritoryCapacity {
  status?: string;
  market_open?: boolean;
  trade?: string;
  city?: string;
  remaining?: number;
  max?: number;
  label?: string;
}

interface AuditResult {
  audit_id: string;
  token: string;
  generated_at?: string;
  business_name: string | null;
  city: string | null;
  trade: string | null;
  readiness_score: number;
  baseline: {
    facts: Fact[];
    checks: { key: string; label: string; ok: boolean }[];
    missions?: Mission[];
    level?: string;
    remaining_steps?: number;
    recommendable: boolean;
    review_note: string | null;
    matched?: { contractor_id?: string | null; prospect_id?: string | null };
  };
  gaps: Gap[];
  capacity: TerritoryCapacity;
}

interface AffiliateAuditTrackResponse {
  audit?: Candidate | null;
}

interface AuditSearchResponse {
  candidates?: Candidate[];
}

interface AuditFunctionResponse extends AuditResult {
  ok?: boolean;
}

const PROVENANCE_META: Record<Provenance, { label: string; cls: string; Icon: typeof BadgeCheck }> = {
  verified: { label: "Vérifié", cls: "border-success/35 bg-[hsl(152_69%_31%/0.08)] text-success", Icon: BadgeCheck },
  declared: { label: "Déclaré", cls: "border-primary/30 bg-secondary text-secondary-foreground", Icon: PenLine },
  inferred: { label: "Déduit", cls: "border-amber-500/35 bg-amber-50 text-amber-800", Icon: Sparkles },
  pending: { label: "En attente", cls: "border-border bg-muted text-muted-foreground", Icon: Clock3 },
};

function ProvenanceTag({ provenance, source }: { provenance: Provenance; source?: string }) {
  const m = PROVENANCE_META[provenance] ?? PROVENANCE_META.pending;
  return (
    <span
      title={source ? `${m.label} — ${source}` : m.label}
      className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium leading-none ${m.cls}`}
    >
      <m.Icon className="h-2.5 w-2.5" aria-hidden />
      {m.label}
    </span>
  );
}

export default function PageAiRecommendationAudit() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const { pathname } = useLocation();
  const campaignMode = pathname.replace(/\/+$/, "") === PROFILE_REVEAL_PATH;
  const [scope, setScope] = useState<RevealScope>(EMPTY_SCOPE);
  // Entreprise déjà donnée à Clara : préremplie, jamais redemandée.
  const [query, setQuery] = useState(() => campaignMode ? "" : (sp.get("q") ?? getClaraQualification().business_name ?? ""));
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [auditing, setAuditing] = useState(false);
  // Résultat conservé pour survivre à l'aller-retour connexion / Stripe.
  const [result, setResultState] = useState<AuditResult | null>(() => {
    try {
      if (campaignMode) return null;
      const raw = sessionStorage.getItem("unpro_audit_ia_result");
      return raw ? (JSON.parse(raw) as AuditResult) : null;
    } catch {
      return null;
    }
  });
  const setResult = (r: AuditResult | null) => {
    setResultState(r);
    if (campaignMode) return;
    try {
      if (r) sessionStorage.setItem("unpro_audit_ia_result", JSON.stringify(r));
      else sessionStorage.removeItem("unpro_audit_ia_result");
    } catch {
      /* ignore */
    }
  };
  // Chemin de retour conservant ref / t / prospect / utm_* (sans marqueurs de paiement).
  const auditReturnPath = (() => {
    const q = new URLSearchParams(sp);
    q.delete("checkout");
    q.delete("credit");
    q.delete("session_id");
    const qs = q.toString();
    return `${campaignMode ? PROFILE_REVEAL_PATH : "/entrepreneurs/audit-ia"}${qs ? `?${qs}` : ""}`;
  })();
  // Offre de repli 350 $ : visible seulement après le score, une fois par session.
  const [fallbackDismissed, setFallbackDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(FALLBACK_AUDIT_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });
  const showFallback = Boolean(result) && !fallbackDismissed;
  const dismissFallback = useCallback(() => {
    try {
      sessionStorage.setItem(FALLBACK_AUDIT_DISMISSED_KEY, "1");
    } catch {
      /* ignore */
    }
    setFallbackDismissed(true);
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [revealCount, setRevealCount] = useState(0);
  const [activating, setActivating] = useState(false);
  // Réponses réellement données à Clara : affichées, jamais redemandées.
  const [claraKnown] = useState<[string, string][]>(() => {
    const q = getClaraQualification();
    return ([
      ["Entreprise", q.business_name],
      ["Métier", q.primary_trade],
      ["Clientèle", q.customer_type],
      ["Ville de l’entreprise", q.business_city],
      ["Villes desservies", q.service_areas?.join(", ")],
      ["Objectifs", q.goals?.join(", ")],
    ] as [string, string | null | undefined][]).filter((row): row is [string, string] => !!row[1]);
  });
  const [activationError, setActivationError] = useState<string | null>(null);
  const debounce = useRef<number | null>(null);
  const auditCardRef = useRef<HTMLDivElement | null>(null);
  const auditInputRef = useRef<HTMLInputElement | null>(null);
  const autoRunRef = useRef(false);

  const inviteToken = campaignMode ? null : sp.get("t");
  /** Exact verified prospect pre-selected by a tokenized outreach link. */
  const prospectId = campaignMode ? null : sp.get("p");
  /** Outreach activation token — forwarded to garantie checkout as `t`. */
  const activationToken = campaignMode ? null : sp.get("at");

  const utm = {
    utm_source: sp.get("utm_source"),
    utm_medium: sp.get("utm_medium"),
    utm_campaign: sp.get("utm_campaign"),
    utm_content: sp.get("utm_content"),
    // Outreach attribution travels inside the audit row's utm payload so the
    // audit → checkout chain stays attributable to the exact token.
    outreach_token: activationToken,
  };

  // Funnel: page view = audit_opened on the canonical funnel logger.
  useEffect(() => {
    void logFunnelEvent({
      event_type: "landing_view",
      event_source: "app",
      current_path: campaignMode ? PROFILE_REVEAL_PATH : "/entrepreneurs/audit-ia",
      step: "audit_opened",
      metadata: { ...utm, invite: Boolean(inviteToken), outreach_prospect: prospectId },
    });
    void logFunnelEvent({
      event_type: "ai_audit_viewed",
      event_source: "app",
      current_path: campaignMode ? PROFILE_REVEAL_PATH : "/entrepreneurs/audit-ia",
      metadata: { ...utm, outreach_prospect: prospectId },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lien d'invitation affilié : enregistre l'ouverture réelle et pré-remplit le nom.
  const trackInvite = useCallback(
    async (event: "opened" | "started" | "completed") => {
      if (!inviteToken) return null;
      const { data } = await supabase.functions.invoke("affiliate-audit-track", {
        body: { token: inviteToken, event },
      });
      return (data as AffiliateAuditTrackResponse | null)?.audit ?? null;
    },
    [inviteToken],
  );

  // Lien affilié personnalisé : on ouvre DIRECTEMENT l'évaluation de cette
  // entreprise (jamais une page générique ni un formulaire vide).
  useEffect(() => {
    if (campaignMode || !inviteToken) return;
    let cancelled = false;
    void trackInvite("opened").then((a) => {
      if (cancelled || !a?.business_name) return;
      setQuery((q) => q || a.business_name);
      if (autoRunRef.current) return;
      autoRunRef.current = true;
      void runAudit(null, a.business_name);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteToken, trackInvite]);

  /**
   * Continuité : ce que l'entrepreneur vient de dire à Clara prépare l'audit.
   * Rien n'est inventé — seules les réponses réellement données sont réutilisées.
   */
  useEffect(() => {
    const qualification = getClaraQualification();
    trackCopilotEvent("contractor_audit_opened", {
      surface: "audit_ia",
      kind: qualification.primary_trade ?? "unknown",
    });
    if (qualification.business_city) {
      trackCopilotEvent("business_location_confirmed", { surface: "audit_ia" });
    }
    if (qualification.service_areas?.length) {
      trackCopilotEvent("service_area_confirmed", {
        surface: "audit_ia",
        count: qualification.service_areas.length,
      });
    }
  }, []);


  const runSearch = useCallback(async (q: string) => {
    if (q.trim().length < 2) {
      setCandidates([]);
      return;
    }
    setSearching(true);
    const { data } = await supabase.functions.invoke("ai-recommendation-audit", {
      body: { action: "search", query: q },
    });
    setCandidates((data as AuditSearchResponse | null)?.candidates ?? []);
    setSearching(false);
  }, []);

  useEffect(() => {
    if (!touched) return;
    if (debounce.current) window.clearTimeout(debounce.current);
    debounce.current = window.setTimeout(() => runSearch(query), 320);
    return () => {
      if (debounce.current) window.clearTimeout(debounce.current);
    };
  }, [query, touched, runSearch]);

  // Tokenized outreach link (SMS score-first): auto-run the exact prospect's
  // audit on arrival — the visitor immediately sees THEIR score, no form.
  useEffect(() => {
    if (campaignMode || !prospectId || autoRunRef.current) return;
    autoRunRef.current = true;
    void runAudit({
      kind: "prospect",
      id: prospectId,
      business_name: query.trim() || null,
      city: null,
      trade: null,
      has_rbq: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prospectId]);

  async function runAudit(c: Candidate | null, overrideName?: string | null) {
    const nameForAudit = (overrideName ?? query).trim();
    setAuditing(true);
    setError(null);
    void trackInvite("started");
    try {
      const { data, error: fnErr } = await supabase.functions.invoke("ai-recommendation-audit", {
        body: {
          action: "audit",
          kind: c ? c.kind : "unknown",
          id: c?.id ?? null,
          business_name: c?.business_name ?? nameForAudit,
          query: nameForAudit,
          source: campaignMode ? "facebook_profile_reveal" : prospectId
            ? "outreach_first_touch"
            : inviteToken
              ? "affiliate_invite"
              : "public_audit_ia",
          utm,
        },
      });
      if (fnErr || !(data as AuditFunctionResponse | null)?.ok) {
        setError("Analyse indisponible pour le moment. Réessayez dans quelques secondes.");
        return;
      }
      const res = data as AuditResult;
      setResult(res);
      if (res.business_name && (!campaignMode || res.baseline.matched?.contractor_id || res.baseline.matched?.prospect_id)) {
        void logFunnelEvent({
          event_type: "company_recognized",
          event_source: "app",
          current_path: campaignMode ? PROFILE_REVEAL_PATH : "/entrepreneurs/audit-ia",
          metadata: {
            ...(campaignMode ? { utm_content: utm.utm_content } : {
              business_name: res.business_name,
              city: res.city,
              readiness_score: res.readiness_score,
            }),
            outreach_prospect: prospectId,
          },
        });
      }
      void trackInvite("completed");
      // Existing business recognised in UNPRO records → eligibility signal.
      if (c) {
        void supabase.functions.invoke("ai-recommendation-audit", {
          body: {
            action: "event",
            audit_id: res.audit_id,
            token: res.token,
            event_type: "eligible_or_existing_business",
            metadata: { kind: c.kind, matched_id: c.id },
          },
        });
      }
      // Le résultat doit être immédiatement visible : on cadre la carte d'audit, pas le haut de page.
      requestAnimationFrame(() => {
        if (auditCardRef.current) auditCardRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
        else window.scrollTo({ top: 0, behavior: "smooth" });
      });
    } catch {
      setError("Analyse indisponible pour le moment. Réessayez dans quelques secondes.");
    } finally {
      setAuditing(false);
    }
  }

  /**
   * « Compléter mon profil » — P0 : ce bouton ouvre TOUJOURS l'écran suivant.
   * La journalisation d'événements ne peut jamais bloquer la navigation, et un
   * échec réel est affiché avec une action de secours plutôt qu'un cul-de-sac.
   */
  function activate(presenceOnly = false) {
    if (!result || activating) return;
    setActivating(true);
    setActivationError(null);
    if (campaignMode) void logFunnelEvent({ event_type: "claim_cta_clicked", current_path: PROFILE_REVEAL_PATH, metadata: { utm_content: utm.utm_content } });
    trackCopilotEvent("profile_completion_clicked", {
      surface: "audit_ia",
      kind: result.audit_id,
    });

    // Journalisation best-effort : jamais bloquante.
    void (async () => {
      try {
        for (const event_type of ["claim_started", "activation_started"] as const) {
          await supabase.functions.invoke("ai-recommendation-audit", {
            body: { action: "event", audit_id: result.audit_id, token: result.token, event_type },
          });
        }
      } catch (error) {
        console.warn("[audit-ia] activation event non journalisé (non bloquant)", error);
      }
    })();

    try {
      const params = new URLSearchParams();
      if (result.business_name) params.set("entreprise", result.business_name);
      if (result.city) params.set("ville", result.city);
      if (result.trade) params.set("metier", result.trade);
      else if (campaignMode) params.set("metier", scope.service === "Autre spécialité" ? scope.other.trim() : scope.service);
      params.set("audit", result.audit_id);
      params.set("audit_token", result.token);
      // Preserve outreach attribution: garantie reads `t` for the attributed
      // personalized profile and quote flow.
      if (activationToken) params.set("t", activationToken);
      const ref = sp.get("ref");
      if (ref) params.set("ref", ref);
      // Toute l'attribution suit le dossier jusqu'au paiement.
      for (const k of [
        "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term",
        "prospect", "prospect_id", "campaign", "campaign_id", "source", "offer", "offre", "promo", "code", "proposal", "aff", "affiliate",
      ]) {
        const v = sp.get(k);
        if (v) params.set(k, v);
      }
      if (presenceOnly) {
        params.set("entry", "profile");
        params.set("from", "audit_ia_presence");
      }
      // Reprise à la première étape incomplète, pas au début du parcours.
      const target = `/entrepreneurs/profil?${params.toString()}`;
      navigate(target);
      trackCopilotEvent("contractor_onboarding_resumed", { surface: "audit_ia", kind: target });
    } catch (error) {
      console.error("[audit-ia] navigation profil impossible", error);
      setActivationError(
        "Je n'ai pas réussi à ouvrir votre profil. Réessayez — vos informations sont conservées.",
      );
    } finally {
      setActivating(false);
    }
  }

  const scrollToAudit = useCallback(() => {
    setRevealCount((c) => c + 1);
    auditCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => {
      if (!result && !auditing) {
        auditInputRef.current?.focus({ preventScroll: true });
      }
    }, 650);
  }, [result, auditing]);

  const currentStep = result ? 2 : 1;

  if (campaignMode) return (
    <>
      <Helmet>
        <title>Découvrez votre profil | UNPRO</title>
        <meta name="description" content="Découvrez votre entreprise sur UNPRO. Aperçu gratuit, sans engagement." />
        <meta name="robots" content="noindex, follow" />
      </Helmet>
      <ProfileRevealCampaign
        variant={sp.get("utm_content")}
        name={query}
        onNameChange={setQuery}
        scope={scope}
        onScopeChange={setScope}
        busy={auditing}
        error={error}
        result={result ? { name: result.business_name, matched: Boolean(result.baseline.matched?.contractor_id || result.baseline.matched?.prospect_id), trade: result.trade, city: result.city, facts: result.baseline.facts } : null}
        onSubmit={() => {
          void logFunnelEvent({ event_type: "cta_click", step: "profile_reveal_submit", current_path: PROFILE_REVEAL_PATH, metadata: { utm_content: utm.utm_content } });
          void runAudit(null);
        }}
        onClaim={() => activate()}
        onCopy={() => { void logFunnelEvent({ event_type: "cta_click", step: "profile_copy_download", current_path: PROFILE_REVEAL_PATH, metadata: { utm_content: utm.utm_content } }); }}
        onRestart={() => { setResult(null); setQuery(""); setScope(EMPTY_SCOPE); setError(null); }}
        claiming={activating}
        claimError={activationError}
      />
    </>
  );

  return (
    <div className="audit-gold audit-pro-page min-h-[100dvh] overflow-x-hidden bg-background text-foreground">
      <Helmet>
        <title>Audit IA — Rénovation, construction, entretien, services | UNPRO</title>
        <meta
          name="description"
          content="Audit IA gratuit pour les professionnels de l’immobilier, entreprises d’entretien et rénovateurs au Québec. Profil et admissibilité évalués selon les informations disponibles."
        />
        <link rel="canonical" href="https://unpro.ca/entrepreneurs/audit-ia" />
      </Helmet>

      <AuditProHeader onAuditClick={scrollToAudit} />

      <main>
        {/* ------------------------------------------------------- Hero */}
        <section className="mx-auto w-full max-w-6xl px-4 pb-5 pt-8 sm:px-6 sm:pb-6 sm:pt-12">
          <div className="max-w-3xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              UNPRO · Intelligence résidentielle
            </p>
            <h1
              className="mt-3 text-[30px] font-bold leading-[1.08] text-foreground sm:text-[44px]"
              style={{ letterSpacing: "-0.03em" }}
            >
              Vos prochains clients demanderont à l'IA qui appeler. Est-ce qu'elle vous comprend&nbsp;?
            </h1>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted-foreground sm:text-[16px]">
              Voyez ce que l'IA comprend de votre entreprise, ce qui manque et les actions prioritaires
              pour examiner votre admissibilité aux recommandations UNPRO. Rénovation, construction, entretien, services : un seul parcours. Les professions réglementées restent sous examen.
            </p>


            {sp.get("utm_campaign") === AVAILABILITY_CAMPAIGN && (
              <div className="mt-6"><ClaraAvailabilityCampaign onContinue={() => { setQuery(getClaraQualification().business_name || query); scrollToAudit(); }} /></div>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={scrollToAudit}
                className="gold-btn inline-flex h-12 items-center gap-2 rounded-2xl px-6 text-[15px] font-bold transition-transform hover:-translate-y-0.5"
              >
                Découvrir mon score IA <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
              <span className="text-[12.5px] text-muted-foreground">Gratuit · environ 60 secondes · aucun engagement</span>
            </div>
            {claraKnown.length > 0 && (
              <div className="mt-5 rounded-2xl border border-border bg-card p-4" data-testid="clara-known-context" aria-label="Ce que Clara sait déjà">
                <p className="text-[13px] font-semibold text-foreground">Ce que vous avez dit à Clara</p>
                <ul className="mt-2 space-y-1 text-[13.5px] text-foreground">
                  {claraKnown.map(([label, value]) => (
                    <li key={label}><span className="text-muted-foreground">{label} :</span> {value} <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">· Déclaré</span></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* ---------------------------------- Vidéo — haut de page, unique */}
        <AuditVideoBlock />

        {/* -------------------------------------------------- Journey */}
        <JourneySteps currentStep={currentStep} />

        {/* ------------------------------------------- Step card / result */}
        <div ref={auditCardRef} className="mx-auto w-full max-w-3xl scroll-mt-24 px-4 py-10 sm:px-6">
          {!result ? (
            <section
              aria-labelledby="audit-start-title"
              className="rounded-[24px] border border-border bg-card p-5 shadow-sm sm:p-7"
            >
              <div className="flex items-center gap-3">
                <span className="gold-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px] font-bold tabular-nums">
                  1
                </span>
                <div>
                  <h2 id="audit-start-title" className="text-[19px] font-bold leading-tight text-foreground">
                    Audit IA gratuit (environ 60 secondes)
                  </h2>
                  <p className="text-[12.5px] text-muted-foreground">
                    Aucune carte de crédit. Valeur immédiate, avant toute inscription.
                  </p>
                </div>
              </div>

              <div key={revealCount} className="audit-field-reveal mt-5">
                <label htmlFor="audit-q" className="sr-only">
                  Nom de votre entreprise
                </label>
                <div className="audit-field-contour relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="audit-q"
                    ref={auditInputRef}
                    value={query}
                    autoComplete="organization"
                    onChange={(e) => {
                      setTouched(true);
                      setQuery(e.target.value);
                    }}
                    placeholder="Nom de votre entreprise"
                    className="h-14 rounded-2xl border-input bg-card pl-9 text-[16px] text-foreground shadow-sm placeholder:text-muted-foreground"
                  />
                  {searching && (
                    <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                  )}
                </div>

                {candidates.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {candidates.map((c) => (
                      <li key={`${c.kind}-${c.id}`}>
                        <button
                          type="button"
                          onClick={() => runAudit(c)}
                          disabled={auditing}
                          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3 text-left shadow-sm transition hover:border-primary/50 hover:bg-secondary/60"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[15px] font-medium text-foreground">
                              {c.business_name}
                            </span>
                            <span className="block truncate text-[12px] text-muted-foreground">
                              {[c.trade, c.city].filter(Boolean).join(" · ") || "Territoire à confirmer"}
                            </span>
                          </span>
                          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <Button
                  onClick={() => runAudit(null)}
                  disabled={auditing || query.trim().length < 2}
                  size="lg"
                  className="gold-btn mt-4 h-14 w-full rounded-2xl border-0 text-[16px] font-bold hover:text-primary-foreground"
                >
                  {auditing ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Analyse en cours…
                    </>
                  ) : (
                    <>
                      Obtenir mon audit IA gratuit <ArrowRight className="ml-1 h-4 w-4" />
                    </>
                  )}
                </Button>

                {error && <p className="mt-3 text-[13px] text-destructive">{error}</p>}
              </div>
            </section>
          ) : (
            <>
              <AuditReport
                result={result}
                onActivate={() => activate()}
                activating={activating}
                activationError={activationError}
                onRestart={() => setResult(null)}
              />
              <div className="mt-6">
                <AuditPersonalizedOfferCard
                  auditId={result.audit_id}
                  auditToken={result.token}
                  score={result.readiness_score}
                  businessName={result.business_name}
                  city={result.city}
                  trade={result.trade}
                  returnPath={auditReturnPath}
                  attribution={{
                    ref: sp.get("ref"),
                    prospectId: sp.get("prospect") ?? sp.get("prospect_id"),
                    campaign: sp.get("utm_campaign") ?? sp.get("campaign"),
                    source: sp.get("utm_source") ?? sp.get("source"),
                    activationToken,
                  }}
                />
              </div>
              {showFallback && (
                <div className="mt-6" data-testid="audit-fallback-350">
                  {(sp.get("credit") === "canceled" || sp.get("checkout") === "canceled") && (
                    <p className="mb-3 text-sm text-muted-foreground">
                      Paiement annulé. Votre dossier est conservé tel quel.
                    </p>
                  )}
                  <Presence350ValueCard
                    onActivate={() => activate(true)}
                    loading={activating}
                    error={activationError}
                    onDecline={dismissFallback}
                  />
                </div>
              )}

            </>
          )}
        </div>

        {/* ------------------------------------- Operational sections A–F */}
        <OperationalSections onAuditClick={scrollToAudit} />
      </main>
      <ClaraFormAssistant form="contractor_audit" step={currentStep} />
    </div>
  );
}

/* ------------------------------------------------------------------ Ring */
function ScoreRing({ score, level, compact }: { score: number; level: string; compact?: boolean }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const dash = (Math.max(0, Math.min(100, score)) / 100) * c;
  return (
    <div className={compact ? "shrink-0" : undefined}>
      <div className={`relative ${compact ? "h-[92px] w-[92px]" : "mx-auto h-[132px] w-[132px]"}`}>
        <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90">
          <circle cx="66" cy="66" r={r} fill="none" stroke="hsl(var(--border))" strokeWidth="10" />
          <circle
            cx="66"
            cy="66"
            r={r}
            fill="none"
            stroke="url(#unproRing)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${c}`}
            style={{ transition: "stroke-dasharray 900ms cubic-bezier(.22,1,.36,1)" }}
          />
          <defs>
            <linearGradient id="unproRing" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="hsl(43 74% 44%)" />
              <stop offset="100%" stopColor="hsl(152 69% 31%)" />
            </linearGradient>
          </defs>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className={`font-bold leading-none tabular-nums text-foreground ${compact ? "text-[26px]" : "text-[34px]"}`}
          >
            {score}
          </span>
          <span className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">/ 100</span>
        </div>
      </div>
      {!compact && <p className="mt-3 text-center text-[13px] font-semibold text-primary">{level}</p>}
    </div>
  );
}

/* -------------------------------------------------------------- Missions */
const STATUS_META: Record<MissionStatus, { label: string; cls: string; dot: string }> = {
  confirmed: { label: "Confirmé", cls: "border-success/25 bg-[hsl(152_69%_31%/0.05)]", dot: "bg-success" },
  detected: { label: "À confirmer", cls: "border-primary/30 bg-secondary/70", dot: "bg-primary" },
  missing: { label: "À compléter", cls: "border-border bg-muted/60", dot: "bg-muted-foreground/40" },
};

function MissionRow({ m }: { m: Mission }) {
  const meta = STATUS_META[m.status];
  const priority = m.status !== "confirmed" && m.impact === "high";
  return (
    <li className={`rounded-2xl border p-3.5 ${meta.cls}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} aria-hidden />
            <p className="truncate text-[14.5px] font-semibold text-foreground">{m.label}</p>
          </div>
          {m.detected_value && (
            <p className="mt-1 truncate text-[12.5px] text-foreground/80" title={m.detected_value}>
              {m.detected_value}
            </p>
          )}
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
            {m.status === "confirmed" ? m.unlocks : m.why}
          </p>
        </div>
        {m.status === "confirmed" && (
          <span className="shrink-0 rounded-full bg-[hsl(152_69%_31%/0.12)] px-2 py-1 text-success">
            <Check className="h-3.5 w-3.5" aria-hidden />
          </span>
        )}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[10.5px] text-muted-foreground">
          {meta.label}
        </span>
        {priority && (
          <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-secondary px-2 py-0.5 text-[10.5px] font-medium text-secondary-foreground">
            <Zap className="h-2.5 w-2.5" aria-hidden /> Priorité
          </span>
        )}
      </div>
    </li>
  );
}

function AuditReport({
  result,
  onActivate,
  activating,
  activationError,
  onRestart,
}: {
  result: AuditResult;
  onActivate: () => void;
  activating: boolean;
  activationError: string | null;
  onRestart: () => void;
}) {
  const { baseline, gaps, capacity } = result;
  const missions: Mission[] =
    baseline.missions ??
    baseline.checks.map((c) => ({
      key: c.key,
      label: c.label,
      status: (c.ok ? "confirmed" : "missing") as MissionStatus,
      points: Math.round(100 / Math.max(1, baseline.checks.length)),
      earned: c.ok ? Math.round(100 / Math.max(1, baseline.checks.length)) : 0,
      impact: "high" as const,
      detected_value: null,
      why: gaps.find((g) => g.key === c.key)?.why ?? "",
      unlocks: "",
      cta: c.ok ? "Confirmé" : "Compléter",
    }));

  const remaining = baseline.remaining_steps ?? missions.filter((m) => m.status !== "confirmed").length;
  const level = baseline.level ?? (result.readiness_score >= 85 ? "Recommandable" : "Invisible pour l'IA");
  // Real facts only, deduplicated, and never repeating what the header already shows.
  const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
  const shownInHeader = new Set([norm(result.business_name), norm(result.trade), norm(result.city)]);
  const seenFacts = new Set<string>();
  const detectedFacts = baseline.facts.filter((f) => {
    if (f.provenance !== "verified" && f.provenance !== "inferred") return false;
    const v = norm(f.value);
    // Bare status words ("Détectée", "Oui") say nothing on their own.
    if (/^(d[ée]tect[ée]e?s?|oui|pr[ée]sente?s?|trouv[ée]e?s?|confirm[ée]e?s?|v[ée]rifi[ée]e?s?)$/i.test(v)) return false;
    if (!v || shownInHeader.has(v) || seenFacts.has(v)) return false;
    seenFacts.add(v);
    return true;
  });
  // Only the 1–3 highest-impact missing items, in priority order.
  const priorityMissing = missions
    .filter((m) => m.status !== "confirmed")
    .sort(
      (a, b) =>
        (a.impact === "high" ? 0 : a.impact === "medium" ? 1 : 2) -
          (b.impact === "high" ? 0 : b.impact === "medium" ? 1 : 2) || b.points - a.points,
    )
    .slice(0, 3);
  const generatedAt = result.generated_at ? new Date(result.generated_at) : new Date();

  return (
    <div className="space-y-4 pb-28">
      <button
        type="button"
        onClick={onRestart}
        className="text-[12.5px] text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        ← Analyser une autre entreprise
      </button>

      {/* Résultat — carte compacte, lisible en 3 secondes */}
      <section className="rounded-[24px] border border-border bg-card p-4 shadow-sm sm:p-6">
        <h1
          className="break-words text-[22px] font-bold leading-tight text-foreground sm:text-[26px]"
          style={{ letterSpacing: "-0.03em" }}
        >
          {result.business_name ?? "Votre entreprise"}
        </h1>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          {[result.trade, result.city].filter(Boolean).join(" · ") || "Territoire à confirmer"}
        </p>

        <p className="mt-3 text-[15px] font-semibold leading-snug text-foreground">
          Votre entreprise est déjà trouvée par UNPRO
        </p>
        <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">
          {baseline.recommendable
            ? "et votre profil peut déjà être recommandé. Complétez-le pour renforcer votre présence."
            : "mais votre profil n'est pas encore assez complet pour être pleinement recommandable."}
        </p>

        <div className="mt-4 flex items-center gap-4 border-t border-border pt-4">
          <ScoreRing score={result.readiness_score} level={level} compact />
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
              Préparation IA UNPRO
            </p>
            <p className="mt-1 text-[15px] font-semibold text-foreground">
              {baseline.recommendable ? "Recommandable" : "Partiellement recommandable"}
            </p>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              {remaining === 0
                ? "Toutes les informations clés sont confirmées."
                : `${remaining} étape${remaining > 1 ? "s" : ""} pour améliorer votre présence.`}
            </p>
          </div>
        </div>

        {detectedFacts.length > 0 && (
          <div className="mt-4 rounded-2xl border border-border bg-muted/40 p-3">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              Déjà détecté
            </p>
            <ul className="mt-2 space-y-1">
              {detectedFacts.slice(0, 3).map((f) => (
                <li key={f.key} className="flex items-start gap-2 text-[13px] text-foreground/90">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
                  <span className="truncate" title={f.value}>
                    {f.value}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          Indicateur UNPRO de préparation du profil, basé sur les informations réellement disponibles
          sur votre entreprise. Ce n'est pas un score officiel de ChatGPT ou d'OpenAI.
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Généré le {generatedAt.toLocaleString("fr-CA")}
        </p>
      </section>

      {/* Ce que l'IA peut déjà dire de vous */}
      {detectedFacts.length > 0 && (
        <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <h2 className="text-sm font-semibold text-foreground">Ce que l'IA comprend déjà de votre entreprise</h2>
          <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {detectedFacts.map((f) => (
              <div key={f.key} className="min-w-0">
                <dt className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-wide text-muted-foreground">
                  {f.label}
                  <ProvenanceTag provenance={f.provenance} source={f.source} />
                </dt>
                <dd className="mt-0.5 truncate text-[14px] font-medium text-foreground" title={f.value}>
                  {f.value}
                </dd>
              </div>
            ))}
          </dl>
          {baseline.review_note && <p className="mt-3 text-[12.5px] text-muted-foreground">{baseline.review_note}</p>}
        </section>
      )}

      {/* Éléments manquants prioritaires (1–3, réels uniquement) */}
      {priorityMissing.length > 0 && (
        <section className="rounded-2xl border border-primary/35 bg-secondary/50 p-4 shadow-sm sm:p-5">
          <h2 className="text-sm font-semibold text-foreground">À compléter en priorité</h2>
          {remaining > 0 && (
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              {remaining} étape{remaining > 1 ? "s" : ""} pour améliorer votre présence
            </p>
          )}

          <ul className="mt-3 space-y-2">
            {priorityMissing.map((m) => (
              <li
                key={m.key}
                className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card p-3"
              >
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-foreground">{m.label}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">{m.why}</p>
                </div>
                <ProvenanceTag provenance="pending" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Missions complètes */}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold text-foreground">Les informations sur votre entreprise</h2>
          <span className="text-[12px] tabular-nums text-muted-foreground">
            {missions.filter((m) => m.status === "confirmed").length}/{missions.length}
          </span>
        </div>
        <ul className="mt-3 space-y-2.5">
          {missions
            .slice()
            .sort((a, b) => (a.status === "confirmed" ? 1 : 0) - (b.status === "confirmed" ? 1 : 0) || b.points - a.points)
            .map((m) => (
              <MissionRow key={m.key} m={m} />
            ))}
        </ul>
      </section>

      {/* Capacité réelle */}
      <section className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="text-sm font-semibold text-foreground">Capacité de votre territoire</h2>
        </div>
        {capacity?.status === "verified" ? (
          <p className="mt-2 text-[13.5px] leading-relaxed text-foreground/85">
            {capacity.market_open === false
              ? `${capacity.trade} à ${capacity.city} : territoire complet pour le moment.`
              : `${capacity.trade} à ${capacity.city} : ${capacity.remaining} place${
                  Number(capacity.remaining) > 1 ? "s" : ""
                } sur ${capacity.max} encore disponible${Number(capacity.remaining) > 1 ? "s" : ""}.`}
            <span className="ml-2 align-middle">
              <ProvenanceTag provenance="verified" source="Capacité UNPRO" />
            </span>
          </p>
        ) : (
          <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
            {capacity?.label ?? "Confirmez votre territoire et votre spécialité pour voir les places disponibles."}
            <span className="ml-2 align-middle">
              <ProvenanceTag provenance="pending" />
            </span>
          </p>
        )}
      </section>

      {/* Comment ça fonctionne — AVANT le prix */}
      <HowItWorksBlock />

      {/* Prochaine étape — le prix vient seulement après le profil et les objectifs. */}
      <section className="rounded-2xl border border-primary/40 bg-gradient-to-br from-secondary to-card p-5 shadow-md">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">Étape 5 — Activation</p>
        <h2 className="mt-2 text-[19px] font-bold leading-tight text-foreground">
          Soyez le professionnel que l'IA peut recommander.
        </h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted-foreground">
          Vérifiez votre profil, précisez vos objectifs et recevez ensuite l'offre la mieux adaptée à votre entreprise.
        </p>
        <ul className="mt-3 space-y-1.5">
          {["Profil vérifié et complété", "Objectifs et capacité analysés", "Offre adaptée à votre marché"].map((b) => (
            <li key={b} className="flex items-start gap-2 text-[13px] text-foreground/85">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
              <span>{b}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-center text-[12px] text-muted-foreground">
          Aucun paiement avant l'affichage de votre offre personnalisée.
        </p>
      </section>

      {/* CTA sticky mobile */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-md sm:max-w-lg">
          <Button
            onClick={onActivate}
            disabled={activating}
            size="lg"
            className="gold-btn h-14 w-full rounded-2xl border-0 px-3 text-[15px] font-bold leading-tight hover:text-primary-foreground"
          >
            {activating ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            ) : (
              <>
                <span className="truncate">Améliorer ma présence IA</span>
                <ArrowRight className="ml-1.5 h-4 w-4 shrink-0" />
              </>
            )}
          </Button>
          {activationError ? (
            <p className="mt-2 text-center text-[12.5px] font-medium text-destructive">{activationError}</p>
          ) : (
            <p className="mt-1.5 text-center text-[12px] text-muted-foreground">
              Prochaine étape&nbsp;: compléter mon profil
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
