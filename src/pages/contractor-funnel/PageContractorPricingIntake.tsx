import { useLanguage } from "@/components/ui/LanguageToggle";
import { SuggestedInput } from "@/components/ui/SuggestedInput";
import { canonicalProfileRows, contactFirstName } from "@/lib/contractor/profileCarryover";
import { getMatchingSessionKey as getSessionKey } from "@/lib/matching/sessionKey";
import { invokeMatchingProfile } from "@/lib/matching/invokeMatchingProfile";
import { CLARA_QUALIFICATION_UPDATED_EVENT, getClaraQualification, hydrateClaraQualification } from "@/services/clara/claraContractorQualification";
import { ATTRIBUTION_PARAMS } from "@/config/contractorFunnel";
import CreditCampaignNotice from "@/components/contractor/CreditCampaignNotice";
import { claraFieldKeyForLabel } from "@/services/clara/claraPageContext";
/**
 * UNPRO — Pricing Intake (Clara-style conversational)
 * Route: /entrepreneur/devis-personnalise
 *
 * L'identité de l'entreprise vient TOUJOURS du serveur (audit revalidé via la
 * fonction `matching-profile`), jamais de l'URL et jamais d'un exemple de
 * démonstration. Sans audit valide, l'entrepreneur cherche son entreprise
 * réelle (Google via `business-lookup`) avant toute autre question.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ClaraFormAssistant from "@/components/clara/ClaraFormAssistant";
import { registerClaraFormIntake, shareIntakeDraftWithClara, mergeIntakeDraft, applyIntakeAnswer, INTAKE_FIELD_LABELS, type IntakeDraft, type IntakeField } from "@/services/clara/claraFormIntake";
import { interpretContractorPreferences, territoryRuleLabel, clarificationQuestion, type PreferenceClarification, type TerritoryRule } from "@/lib/contractorPreferenceInterpreter";

/** Consigne unique pour les réponses libres (aucune virgule ni puce imposée). */
export const PREFERENCES_COPY = "Décrivez vos préférences dans vos mots. Clara s’occupe de les organiser.";
import { useNavigate, useSearchParams } from "react-router-dom";
import { parseHandoffParams, loadHandoff, goalConflicts, handoffToGoalFields, type SimHandoff } from "@/lib/heatPumpSimHandoff";
import { loadGrowthDraft, growthGoalFields } from "@/lib/growthObjective";
import { Helmet } from "react-helmet-async";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Loader2, Sparkles, ShieldCheck, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import BusinessNameSearch, { type BusinessSearchResult } from "@/components/contractor/BusinessNameSearch";
import {
  computePricingQuote,
  type PricingIntakeInput,
} from "@/services/contractorPricingQuoteService";
import { toast } from "sonner";
import { trackFunnelStep } from "@/lib/analytics/funnelSteps";
import TradePickerSheet from "@/components/contractor/TradePickerSheet";
import { detectTrade, useTradeTaxonomy } from "@/hooks/useTradeTaxonomy";
import { setActiveActivationToken } from "@/lib/checkoutUrl";
import { getKnownContractorContext } from "@/lib/contractorKnownContext";
import { avgTicketFor, closeRateFor } from "@/config/scanCapacityTickets";
import { editMoney, formatQuebecNumber, parseQuebecNumber } from "@/lib/formatting";
import { useProposalContext } from "@/features/affiliate/components/ProposalContext";
import { Button } from "@/components/ui/button";
import { saveClaraQualification, flushClaraQualification } from "@/services/clara/claraContractorQualification";
import {
  INTAKE_PRIORITIES, type IntakeQualification, hasPriorities, hasWork, hasTerritories, declaredCapacity,
  isQualificationReady, prefillQualification, toClaraPatch, toQuoteContext, qualitativePayload, splitList, applyTerritoryRules,
} from "@/lib/contractorIntakeQualification";

type Step = {
  key: string;
  question: string;
  hint?: string;
  render: (
    data: Partial<PricingIntakeInput>,
    set: (patch: Partial<PricingIntakeInput>) => void,
  ) => React.ReactNode;
  isValid: (d: Partial<PricingIntakeInput>) => boolean;
};

/** Identité d'entreprise résolue côté serveur à partir de l'audit validé. */
type AuditContext = {
  audit_id: string;
  business_name: string | null;
  city: string | null;
  trade: string | null;
  readiness_score: number | null;
  facts?: Array<{ key: string; value: string }>;
};

// Aucune liste de métiers codée en dur : la taxonomie canonique
// (`service_categories`) est la seule source, via `useTradeTaxonomy`.


const SEASONS = [
  { v: "spring", l: "Printemps" },
  { v: "summer", l: "Été" },
  { v: "fall", l: "Automne" },
  { v: "winter", l: "Hiver" },
  { v: "all", l: "Toute l'année" },
];



const BASE_DEFAULTS: Partial<PricingIntakeInput> = {
  seasonal_priority: "all",
  wants_exclusivity: false,
  desired_growth_level: "growth",
  service_radius_km: 50,
  close_rate_estimate: 0.4,
  // Aucun score de visibilité par défaut : une valeur inventée fausserait le plan.
};

/** Champs que l'entrepreneur a lui-même confirmés — priorité absolue. */
type ConfirmableField = "city" | "trade_primary" | "trade_secondary" | "company_name" | "service_radius_km";

export default function PageContractorPricingIntake() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const auditId = searchParams.get("audit");
  const auditToken = searchParams.get("audit_token");
  const activationToken = searchParams.get("t");
  const proposalToken = searchParams.get("proposal");
  const proposalContext = useProposalContext(proposalToken);
  // Une proposition activation_350 n'est valide que sur la page d'activation : le serveur
  // la refuse ici (invalid_proposal). On l'ignore pour le devis, sans bloquer la saisie.
  const proposalIncompatible = Boolean(proposalContext.proposal && proposalContext.proposal.offer_type !== "personnalise");
  const quoteProposalToken = proposalIncompatible ? null : proposalToken;
  const [proposalApplied, setProposalApplied] = useState(false);
  const sessionKey = useMemo(getSessionKey, []);
  const draftKey = `unpro_pricing_intake_draft:${auditId ?? sessionKey}`;

  const [booting, setBooting] = useState<boolean>(Boolean(auditId && auditToken));
  const [audit, setAudit] = useState<AuditContext | null>(null);
  const [step, setStep] = useState(0);
  const [editingProfile, setEditingProfile] = useState(false);
  const [data, setData] = useState<Partial<PricingIntakeInput>>(BASE_DEFAULTS);
  const [submitting, setSubmitting] = useState(false);
  const [detected, setDetected] = useState<{ trade: boolean; city: boolean }>({ trade: false, city: false });
  const [businessConfirmed, setBusinessConfirmed] = useState(false);
  const [manualEntry, setManualEntry] = useState(false);
  const [searchState, setSearchState] = useState({ loading: false, count: 0, searched: false });
  const [hydrated, setHydrated] = useState(false);
  /** Saisie manuelle en cours : le résumé ne remplace jamais le formulaire avant « Continuer ». */
  const [userEditing, setUserEditing] = useState(false);

  useEffect(() => {
    setActiveActivationToken(activationToken);
  }, [activationToken]);
  /**
   * Hiérarchie de confiance : confirmé par l'entrepreneur > vérifié par une
   * source > déduit. Une donnée déduite (ville d'un autre appel, catégorie
   * devinée) ne remplace jamais silencieusement un champ confirmé ici.
   */
  const [confirmedFields, setConfirmedFields] = useState<ConfirmableField[]>([]);
  const confirm = useCallback(
    (field: ConfirmableField) =>
      setConfirmedFields((f) => (f.includes(field) ? f : [...f, field])),
    [],
  );

  const set = useCallback(
    (patch: Partial<PricingIntakeInput>) => setData((d) => ({ ...d, ...patch })),
    [],
  );

  /** Métier canonique correspondant au libellé réellement détecté (jamais deviné au hasard). */
  const { taxonomy } = useTradeTaxonomy();
  const tradeSlugOf = useCallback(
    (label?: string | null) => (label ? detectTrade(taxonomy, label)?.slug ?? null : null),
    [taxonomy],
  );


  /* ---------- Brouillon local (reprise après rafraîchissement) ---------- */
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          data?: Partial<PricingIntakeInput>;
          step?: number;
          businessConfirmed?: boolean;
          manualEntry?: boolean;
          detected?: { trade: boolean; city: boolean };
          confirmedFields?: ConfirmableField[];
        };
        if (parsed.data) setData({ ...BASE_DEFAULTS, ...parsed.data });
        if (typeof parsed.step === "number") setStep(Math.max(0, parsed.step));
        if (parsed.businessConfirmed) setBusinessConfirmed(true);
        if (parsed.manualEntry) setManualEntry(true);
        if (parsed.detected) setDetected(parsed.detected);
        if (Array.isArray(parsed.confirmedFields)) setConfirmedFields(parsed.confirmedFields);
      }
    } catch {
      /* brouillon illisible : on repart proprement, sans fausse donnée */
    } finally {
      // `hydrated` est un state (pas un ref) pour que la sauvegarde ci-dessous
      // ne s'exécute qu'après le rendu portant les valeurs restaurées.
      setHydrated(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({ data, step, businessConfirmed, manualEntry, detected, confirmedFields }),
      );
    } catch {
      /* stockage indisponible : le parcours reste utilisable */
    }
  }, [hydrated, draftKey, data, step, businessConfirmed, manualEntry, detected, confirmedFields]);


  /* ---------- Continuité simulateur thermopompes (hypothèses déclarées) ----------
   * Lues depuis l'URL (ou le stockage local si l'URL les a perdues), validées et
   * recalculées. Ne remplacent jamais des valeurs déjà saisies sans confirmation,
   * ni un prix serveur, ni un droit d'activation.
   */
  const [naturalText, setNaturalText] = useState<Partial<Record<"work" | "territories", string>>>({});
  const [organize, setOrganize] = useState<{ target: "work" | "territories" | null; state: "idle" | "saving" | "saved" | "error"; clarification?: PreferenceClarification | null }>({ target: null, state: "idle" });
  const [simHandoff, setSimHandoff] = useState<SimHandoff | null>(null);
  const [simConflict, setSimConflict] = useState(false);
  const [growthHandoff, setGrowthHandoff] = useState<ReturnType<typeof growthGoalFields>>(null);
  const [growthConflict, setGrowthConflict] = useState(false);
  useEffect(() => {
    if (!hydrated || simHandoff) return;
    if (searchParams.get('from') === 'croissance') {
      const growth = loadGrowthDraft();
      const goal = growth ? growthGoalFields(growth) : null;
      if (goal) {
        setGrowthHandoff(goal);
        const saved = data as Record<string, unknown>;
        if (Object.entries(goal).some(([key, value]) => saved[key] !== undefined && saved[key] !== null && saved[key] !== value)) setGrowthConflict(true);
        else setData(d => ({ ...d, ...goal }));
      }
      return;
    }
    const h = parseHandoffParams(searchParams) ?? (searchParams.get("metier") === "Thermopompes" ? loadHandoff() : null);
    if (!h) return;
    setSimHandoff(h);
    if (goalConflicts(data as Record<string, unknown>, h)) setSimConflict(true);
    else setData((d) => ({ ...d, ...(handoffToGoalFields(h) as Partial<PricingIntakeInput>) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  /* ---------- Audit revalidé côté serveur avant tout rendu ---------- */
  useEffect(() => {
    if (!auditId || !auditToken) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data: res } = await invokeMatchingProfile({ action: "get", session_key: sessionKey, audit_id: auditId, audit_token: auditToken });
        if (cancelled) return;
        const resolved = (res as { audit?: AuditContext | null } | null)?.audit ?? null;
        if (resolved) {
          setAudit(resolved);
          setData((d) => ({
            ...d,
            // Une valeur confirmée par l'entrepreneur n'est jamais écrasée.
            company_name: confirmedFields.includes("company_name")
              ? d.company_name
              : resolved.business_name ?? d.company_name,
            trade_primary: confirmedFields.includes("trade_primary")
              ? d.trade_primary
              : resolved.trade ?? d.trade_primary,
            city: confirmedFields.includes("city") ? d.city : resolved.city ?? d.city,
            website_url: d.website_url || resolved.facts?.find(f => f.key === "website")?.value || undefined,
          }));
          setBusinessConfirmed(true);
        }
      } catch {
        /* audit non résolu : parcours neutre, jamais une entreprise inventée */
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auditId, auditToken, sessionKey]);

  /* ---------- Continuité : ce que l'entrepreneur a déjà répondu ----------
   * Les réponses du profil de compatibilité (services, territoires) et
   * l'identité transmise par l'étape précédente ne sont jamais redemandées.
   * Rien n'est inventé : seuls des champs réellement déclarés sont repris,
   * et une valeur confirmée ici n'est jamais écrasée.
   */
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const qsName = searchParams.get("entreprise");
      const qsCity = searchParams.get("ville");
      const qsTrade = searchParams.get("metier");
      let answers: Record<string, unknown> = {};
      const qualificationAtStart = getClaraQualification().updated_at;
      try {
        const { data: res } = await invokeMatchingProfile({ action: "get", session_key: sessionKey });
        const profile = (res as { profile?: { answers?: Record<string, unknown> } | null } | null)?.profile;
        answers = profile?.answers ?? {};
        if (answers.clara_qualification && getClaraQualification().updated_at === qualificationAtStart) {
          hydrateClaraQualification({ contractor_qualification: answers.clara_qualification }, { ownerValidated: true });
        }
      } catch {
        /* profil indisponible : le parcours reste utilisable */
      }
      if (cancelled) return;
      setProfileRows(canonicalProfileRows(answers));
      const listOf = (v: unknown): string[] =>
        Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim()) : [];
      // Ce que l'entrepreneur a déjà déclaré ailleurs (Clara, brouillon, tunnel).
      const known = getKnownContractorContext();
      const declaredName = qsName || known.businessName;
      // Un service voulu n'est pas un métier, un territoire n'est pas la ville
      // de l'entreprise : chacun retourne dans son champ canonique.
      const declaredTrade = qsTrade || known.trade;
      const declaredCity = qsCity || known.city;
      const wanted = listOf(answers.services_wanted);
      const refused = listOf(answers.services_refused);
      const territories = listOf(answers.territories);
      const savedRules = Array.isArray(answers.territory_rules) ? (answers.territory_rules as TerritoryRule[]) : [];
      if (wanted.length || refused.length || territories.length || savedRules.length || answers.services_refused_status === "none") {
        setData((d) => {
          const cur = ((d as QD).qualification ?? {}) as IntakeQualification;
          const next: IntakeQualification = { ...cur };
          if (!next.preferred_work && wanted.length) next.preferred_work = wanted.join(", ");
          if (!next.excluded_work && !next.no_excluded_work) {
            if (refused.length) next.excluded_work = refused.join(", ");
            else if (answers.services_refused_status === "none") next.no_excluded_work = true;
          }
          if (!next.territory_rules?.length && savedRules.length) next.territory_rules = savedRules;
          if (!next.service_areas && territories.length) next.service_areas = territories.join(", ");
          return { ...d, qualification: next } as Partial<PricingIntakeInput>;
        });
      }
      setData((d) => ({
        ...d,
        company_name: confirmedFields.includes("company_name") ? d.company_name : d.company_name || declaredName || undefined,
        trade_primary: confirmedFields.includes("trade_primary") ? d.trade_primary : d.trade_primary || declaredTrade || undefined,
        city: confirmedFields.includes("city") ? d.city : d.city || declaredCity || undefined,
        website_url: d.website_url || known.website || undefined,
      }));
      setClaraDeclared({ serviceAreas: known.serviceAreas, goals: known.goals, preferences: known.preferences });
      if ((declaredName || declaredTrade || declaredCity)) setBusinessConfirmed(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey]);

  // The minimized Clara assistant fills this same form while it stays open.
  useEffect(() => {
    const applyClara = () => {
      const known = getKnownContractorContext();
      setData(d => ({ ...d,
        company_name: confirmedFields.includes("company_name") ? d.company_name : known.businessName || d.company_name,
        trade_primary: confirmedFields.includes("trade_primary") ? d.trade_primary : known.trade || d.trade_primary,
        city: confirmedFields.includes("city") ? d.city : known.city || d.city,
        website_url: d.website_url || known.website || undefined,
      }));
      setClaraDeclared({ serviceAreas: known.serviceAreas, goals: known.goals, preferences: known.preferences });
    };
    window.addEventListener(CLARA_QUALIFICATION_UPDATED_EVENT, applyClara);
    return () => window.removeEventListener(CLARA_QUALIFICATION_UPDATED_EVENT, applyClara);
  }, [confirmedFields]);

  /* Déclaré à Clara : affiché tel quel, jamais redemandé ni chiffré. */
  const [profileRows, setProfileRows] = useState<Array<[string, string]>>([]);
  const [claraDeclared, setClaraDeclared] = useState<{ serviceAreas: string[]; goals: string[]; preferences?: ReturnType<typeof getKnownContractorContext>["preferences"] }>({ serviceAreas: [], goals: [] });
  // Réponses déjà connues : préremplies et modifiables, jamais réécrites sur une saisie.
  useEffect(() => {
    if (!hydrated) return;
    setData((d) => ({ ...d, qualification: prefillQualification((d as QD).qualification, claraDeclared) } as Partial<PricingIntakeInput>));
  }, [claraDeclared, hydrated]);

  /* ---------- Fiche entrepreneur rattachée au compte : source prioritaire ---------- */
  const [linked, setLinked] = useState<{ id: string; business_name: string | null; address: string | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return;
      const { data: c } = await supabase
        .from("contractors")
        .select("id,business_name,specialty,city,address,travel_radius_km,website,phone,province")
        .eq("user_id", auth.user.id)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (cancelled || !c) return;
      const { data: areas } = await supabase
        .from("contractor_service_areas" as never)
        .select("city_name,radius_km")
        .eq("contractor_id", (c as { id: string }).id)
        .limit(1);
      if (cancelled) return;
      const row = c as { id: string; business_name: string | null; specialty: string | null; city: string | null; address: string | null; travel_radius_km: number | null; website: string | null; phone: string | null; province: string | null };
      const area = (areas as unknown as Array<{ city_name: string | null; radius_km: number | null }> | null)?.[0];
      setLinked({ id: row.id, business_name: row.business_name, address: row.address });
      setData((d) => ({
        ...d,
        company_name: confirmedFields.includes("company_name") ? d.company_name : row.business_name || d.company_name,
        trade_primary: confirmedFields.includes("trade_primary") ? d.trade_primary : row.specialty || d.trade_primary,
        city: confirmedFields.includes("city") ? d.city : area?.city_name || row.city || d.city,
        website_url: d.website_url || row.website || undefined,
        business_phone: d.business_phone || row.phone || undefined,
        business_address: d.business_address || row.address || undefined,
        business_province: d.business_province || row.province || undefined,
        service_radius_km: confirmedFields.includes("service_radius_km") ? d.service_radius_km : area?.radius_km ?? row.travel_radius_km ?? d.service_radius_km,
      }));
      if (row.business_name) setBusinessConfirmed(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const auditValid = Boolean(audit?.business_name);
  /** Identité déjà connue (audit ou étape précédente) : on ne la redemande pas. */
  // Identité confiée (entreprise sélectionnée/déclarée) ≠ état d'édition :
  // modifier ville/métier/rayon ne doit jamais renvoyer à la recherche.
  const identityKnown = isIdentityKnown({ businessConfirmed, data });
  const detectedCity = audit?.city ?? data.city ?? null;
  /** L'audit vient de mesurer la présence : on ne la redemande pas. */
  const auditScoreKnown = typeof audit?.readiness_score === "number";

  /* ---------- Points d'abandon mesurables (une seule table, dédupliqués) ---------- */
  useEffect(() => {
    void trackFunnelStep("analysis_started", {
      metadata: { has_audit: Boolean(auditId), surface: "pricing_intake" },
    });
    void trackFunnelStep("profile_started", { metadata: { surface: "pricing_intake" } });
  }, [auditId]);

  const onBusinessSelected = useCallback((r: BusinessSearchResult) => {
    setData((d) => ({
      ...d,
      company_name: r.business_name,
      // Source vérifiée : elle complète, mais n'écrase jamais un champ confirmé.
      city: confirmedFields.includes("city") ? d.city : r.city || d.city,
      trade_primary: confirmedFields.includes("trade_primary")
        ? d.trade_primary
        : r.primary_category || d.trade_primary,
      website_url: r.website || d.website_url,
      business_phone: r.phone || d.business_phone,
      business_address: r.address || d.business_address,
      business_province: r.province || d.business_province,
    }));
    setDetected({ trade: Boolean(r.primary_category), city: Boolean(r.city) });
    setBusinessConfirmed(true);
    setUserEditing(false);
    setManualEntry(false);
    // Entreprise réelle reconnue : l'analyse est rattachée à une identité vérifiable.
    void trackFunnelStep("company_recognized", {
      subjectId: r.business_name,
      city: r.city ?? null,
      metadata: { source: "business_lookup", has_website: Boolean(r.website) },
    });
    void trackFunnelStep("analysis_completed", {
      subjectId: r.business_name,
      city: r.city ?? null,
      metadata: { provenance: "verifie_source_google" },
    });
  }, [confirmedFields]);

  /* ---------- Étapes ---------- */
  const identityStep: Step = {
    key: "identity",
    question: "Commençons. Quelle est votre entreprise?",
    hint: "Tapez les premières lettres : nous cherchons votre entreprise réelle.",
    isValid: (d) =>
      Boolean((businessConfirmed || manualEntry) && d.company_name && d.trade_primary && d.city),
    render: (d, set) => (
      <div className="space-y-3">
        <BusinessNameSearch
          tone="dark"
          source="unpro"

          label="Nom de l'entreprise"
          placeholder="Ex. Isolation Solution Royal"
          value={d.company_name ?? ""}
          minChars={2}
          debounceMs={300}
          onChange={(v) => {
            set({ company_name: v });
            setBusinessConfirmed(false);
          }}
          onBusinessSelected={onBusinessSelected}
          onSearchState={setSearchState}
        />

        {!businessConfirmed && !manualEntry && (d.company_name ?? "").trim().length >= 2 && (
          /* L'option « Mon entreprise n'est pas listée » est disponible dès que
             deux caractères sont saisis — pendant la recherche, avec résultats
             ou sans résultat. La saisie reste déclarée, jamais vérifiée, et ne
             bloque jamais « Continuer ». */
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/70">
            <div className="space-y-2">
              <p className="flex items-center gap-2">
                {searchState.loading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Recherche en cours…
                  </>
                ) : searchState.searched && searchState.count === 0 ? (
                  "Aucune entreprise trouvée pour cette recherche."
                ) : (
                  <>
                    <Search className="w-3.5 h-3.5" /> Sélectionnez votre entreprise dans la liste.
                  </>
                )}
              </p>
              <button
                type="button"
                data-testid="company-not-listed"
                onClick={() => {
                  setManualEntry(true);
                  setBusinessConfirmed(true);
                  void trackFunnelStep("analysis_completed", {
                    subjectId: (d.company_name ?? "").trim() || null,
                    metadata: { provenance: "declare_non_verifie" },
                  });
                }}
                className="w-full rounded-xl border border-amber-400/40 bg-amber-500/10 py-2.5 text-sm font-medium text-amber-200"
              >
                Mon entreprise n'est pas listée
              </button>
            </div>
          </div>
        )}

        {manualEntry && !detected.trade && (
          <p className="text-xs text-white/50">
            Nom d'entreprise déclaré — non vérifié pour l'instant.
          </p>
        )}

        {(businessConfirmed || manualEntry) && (
          <>
            <TradePickerSheet
              label={`Métier principal${detected.trade ? " · Détecté — à confirmer" : ""}`}
              value={tradeSlugOf(d.trade_primary)}
              fallbackLabel={d.trade_primary ?? null}
              excludeSlug={tradeSlugOf(d.trade_secondary)}
              onChange={(trade) => { confirm("trade_primary"); set({ trade_primary: trade.label }); }}
              testId="trade-primary-picker"
            />

            <TextInput
              label={`Ville desservie${detected.city ? " · Détecté — à confirmer" : ""}`}
              city value={d.city ?? ""}
              placeholder="Ex. Laval, Montréal, Terrebonne"
              onChange={(v) => { confirm("city"); set({ city: v }); }}
            />
          </>
        )}
      </div>
    ),
  };

  const scopeStep: Step = {
    key: "scope",
    question: auditValid && detectedCity
      ? `${detectedCity} détecté — confirmez vos territoires desservis.`
      : "Jusqu'où vous déplacez-vous?",
    hint: "Rayon de service et second métier (optionnel).",
    isValid: (d) => Boolean(d.trade_primary && d.city),
    render: (d, set) => (
      <div className="space-y-3">
        {!d.trade_primary && (
          <TradePickerSheet
            label="Métier principal"
            sheetTitle="Votre métier principal"
            placeholder="Choisir mon métier"
            value={tradeSlugOf(d.trade_primary)}
            fallbackLabel={d.trade_primary ?? null}
            onChange={(trade) => { confirm("trade_primary"); set({ trade_primary: trade.label }); }}
            testId="trade-primary-picker-scope"
          />
        )}
        <TextInput
          label="Ville principale desservie"
          city value={d.city ?? ""}
          placeholder="Ex. Laval, Montréal, Terrebonne"
          onChange={(v) => { confirm("city"); set({ city: v }); }}
        />
        <NumberInput
          label="Rayon de service (km)"
          value={d.service_radius_km ?? null}
          onChange={(v) => { confirm("service_radius_km"); set({ service_radius_km: v ?? undefined }); }}
          min={5}
          max={300}
          placeholder="Ex. 50"
        />
        <TradePickerSheet
          label="Métier secondaire (optionnel)"
          sheetTitle="Votre métier secondaire"
          placeholder="Aucun"
          allowNone
          excludeSlug={tradeSlugOf(d.trade_primary)}
          onClear={() => { confirm("trade_secondary"); set({ trade_secondary: undefined }); }}
          value={tradeSlugOf(d.trade_secondary)}
          fallbackLabel={d.trade_secondary ?? null}
          onChange={(trade) => { confirm("trade_secondary"); set({ trade_secondary: trade.label }); }}
          testId="trade-secondary-picker"
        />

      </div>
    ),
  };

  /* Étape 1 — Votre entreprise : résumé prérempli, modifiable, confirmé une fois. */
  const summaryReady = Boolean(!userEditing && identityKnown && data.company_name && data.trade_primary && data.city);
  const profileStep: Step = {
    key: "profile",
    question: summaryReady && !editingProfile
      ? "Voici ce que nous avons trouvé sur votre entreprise. Est-ce exact?"
      : identityKnown ? "Complétez votre entreprise." : "Commençons. Quelle est votre entreprise?",
    hint: summaryReady && !editingProfile
      ? "Corrigez au besoin. Vos corrections ne seront jamais remplacées par une donnée trouvée en ligne."
      : identityKnown
        ? "Complétez seulement ce qui manque."
        : "Tapez les premières lettres : nous cherchons votre entreprise réelle.",
    isValid: (d) => Boolean(d.company_name && d.trade_primary && d.city),
    render: (d, rawSet) => {
      const set = (p: Partial<PricingIntakeInput>) => { setUserEditing(true); rawSet(p); };
      return (
      summaryReady && !editingProfile ? (
        <div className="space-y-2 text-sm" data-testid="company-summary">
          {[
            ["Entreprise", d.company_name],
            ["Métier principal", d.trade_primary],
            ...(d.website_url ? [["Site web", d.website_url]] : []),
            ...(d.business_phone ? [["Téléphone", d.business_phone]] : []),
            ["Territoire", `${d.city}${d.service_radius_km ? ` · ${d.service_radius_km} km` : ""}`],
            ["Capacité de travaux", d.monthly_capacity ? `${d.monthly_capacity} projets/mois` : "Non indiquée"],
            ...(claraDeclared.serviceAreas.length ? [["Territoires desservis", claraDeclared.serviceAreas.join(", ")]] : []),
            ...(claraDeclared.goals.length ? [["Vos priorités (déclarées)", claraDeclared.goals.join(", ")]] : []),
            ...(claraDeclared.preferences?.work.length ? [["Travaux préférés (déclarés)", claraDeclared.preferences.work.join(", ")]] : []),
            ...(claraDeclared.preferences?.excludedWork.length ? [["Mandats à éviter (déclarés)", claraDeclared.preferences.excludedWork.join(", ")]] : []),
            ...(claraDeclared.preferences?.excludedAreas.length ? [["Territoires exclus (déclarés)", claraDeclared.preferences.excludedAreas.join(", ")]] : []),
            ...(claraDeclared.preferences?.projectSizes.length ? [["Taille des contrats (déclarée)", claraDeclared.preferences.projectSizes.join(", ")]] : []),
            // Profil de jumelage enregistré : langues, disponibilité, services déclarés.
            ...profileRows.filter(([k]) => !(claraDeclared.preferences?.work.length && k.startsWith("Services offerts"))),
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-white/5 pb-2">
              <span className="text-white/55">{k}</span>
              <span className="text-white text-right">{v}</span>
            </div>
          ))}
          <button type="button" onClick={() => setEditingProfile(true)} className="pt-2 text-xs text-white/60 underline underline-offset-4">
            Modifier
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {!identityKnown ? (
            identityStep.render(d, set)
          ) : (
            <>
              <TradePickerSheet
                label="Métier principal"
                sheetTitle="Votre métier principal"
                placeholder="Choisir mon métier"
                value={tradeSlugOf(d.trade_primary)}
                fallbackLabel={d.trade_primary ?? null}
                onChange={(trade) => { confirm("trade_primary"); set({ trade_primary: trade.label }); }}
                testId="trade-primary-picker-scope"
              />
              <TextInput
                label="Ville principale desservie"
                city value={d.city ?? ""}
                placeholder="Ex. Laval, Montréal, Terrebonne"
                onChange={(v) => { confirm("city"); set({ city: v }); }}
              />
            </>
          )}
          <TextInput label="Site web (optionnel)" value={d.website_url ?? ""} onChange={(v) => set({ website_url: v })} placeholder="https://votre-entreprise.ca" />
          <TextInput label="Téléphone professionnel (optionnel)" value={d.business_phone ?? ""} onChange={(v) => set({ business_phone: v })} />
          <NumberInput
            label="Rayon desservi autour de cette ville (km)"
            value={d.service_radius_km ?? null}
            onChange={(v) => { confirm("service_radius_km"); set({ service_radius_km: v ?? undefined }); }}
            min={5}
            max={300}
            placeholder="Ex. 40"
          />
          <NumberInput
            label="Capacité de travaux (projets réalisables par mois, optionnel)"
            value={d.monthly_capacity ?? null}
            onChange={(v) => set({ monthly_capacity: v ?? undefined })}
            min={1}
            max={200}
            placeholder="Ex. 6"
          />
        </div>
      )
      );
    },
  };

  /* Étape 2 — Votre objectif financier, calcul transparent, capacité du mois prochain. */
  const simSummary = growthHandoff ? (
    <div className="border border-border bg-card p-4 space-y-2 text-foreground">
      <p>Votre objectif 2027 : <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatQuebecNumber(growthHandoff.goal_amount, "$")}</span> de chiffre d’affaires supplémentaire.</p>
      <p>Contrat moyen : <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{formatQuebecNumber(growthHandoff.avg_sale ?? 0, "$")}</span> · Conversion : {formatQuebecNumber(growthHandoff.conversion_pct ?? 0, "%")}</p>
      {growthConflict && <><p>Vos valeurs enregistrées sont conservées.</p><Button variant="outline" onClick={() => { setData(d => ({ ...d, ...growthHandoff })); setGrowthConflict(false); }}>Utiliser mon objectif 2027</Button></>}
    </div>
  ) : simHandoff && (() => {
            const h = simHandoff;
            const n = (v: number) => new Intl.NumberFormat("fr-CA").format(v);
            const m = (v: number) => formatQuebecNumber(v, "$");
            const pl: Record<string, string> = { priority: "prioritaire", accepted: "accepté", excluded: "non recherché" };
            return (
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/80 space-y-2" data-testid="sim-handoff-summary">
                <p className="text-[11px] uppercase tracking-wider text-white/50">Repris de votre simulation thermopompes — déclaré, à confirmer</p>
                {simConflict && (
                  <div className="space-y-2" data-testid="sim-handoff-conflict">
                    <p className="text-amber-300">Votre plan contient déjà d'autres valeurs. Elles sont conservées.</p>
                    <button type="button" className="min-h-11 underline text-white" onClick={() => { setData((d) => ({ ...d, ...(handoffToGoalFields(h) as Partial<PricingIntakeInput>) })); setSimConflict(false); }}>Utiliser les valeurs de la simulation</button>
                  </div>
                )}
                <ul className="space-y-1">
                  <li data-testid="sim-h-objective">Objectif annuel de chiffre d'affaires ajouté : <strong className="text-white"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{m(h.objective)}</span></strong> (CAD HT / an)</li>
                  <li data-testid="sim-h-ticket">Panier moyen : <strong className="text-white"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{m(h.avgTicket)}</span></strong> HT</li>
                  <li data-testid="sim-h-rates">Conversion RDV tenus → vente : <strong className="text-white">{formatQuebecNumber(h.conversionPct, "%")}</strong> · Présence : <strong className="text-white">{formatQuebecNumber(h.showRatePct, "%")}</strong> · {h.weeks} semaines travaillées</li>
                  <li data-testid="sim-h-appointments"><strong className="text-white">{n(h.sales)} ventes</strong>, <strong className="text-white">{n(h.plannedAppointments)} RDV planifiés / an</strong>, ≈ <strong className="text-white">{n(h.monthlyAppointments)} / mois</strong></li>
                  {h.preferences && <li data-testid="sim-h-prefs">Centrale {pl[h.preferences.central]}, murale {pl[h.preferences.wall]}, réparation {pl[h.preferences.repair]}</li>}
                  <li data-testid="sim-h-costs">Hypothèses de coût : <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{m(h.costPerAppointment)}</span> / RDV, abonnement <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{m(h.monthlySubscription)}</span> / mois — non tarifaires, le prix réel est calculé dans votre proposition</li>
                  {h.alreadyActivatedDeclared && <li data-testid="sim-h-activated">Profil déjà activé : déclaré, vérifié avant paiement</li>}
                </ul>
                <p className="text-[11px] text-white/55">Modifiez l'objectif, le panier et la conversion ci-dessus; la présence et les coûts restent des hypothèses de simulation.</p>
              </div>
            );
          })();

  const objectiveStep: Step = {
    key: "objective",
    question: "Souhaitez-vous préciser un objectif financier? (facultatif)",
    hint: "Laissez vide si votre priorité n'est pas un montant. Si vous en indiquez un, nous le traduisons en rendez-vous avec des hypothèses modifiables.",
    isValid: (d) => !((d as GoalFields).goal_amount && (d as GoalFields).goal_amount! > 0) || Boolean(objectiveToPayload(d)),
    render: (d, set) => {
      const g = d as GoalFields;
      const kind = g.goal_kind ?? "sales";
      const sim = simulateGoal(d);
      const calc = sim.ok ? sim : null;
      const confirmed = Boolean(g.avg_sale || g.conversion_pct || typeof g.margin_pct === "number");
      const setG = (p: Partial<GoalFields>) => set(p as Partial<PricingIntakeInput>);
      const money = (n: number) => formatQuebecNumber(n, "$");
      const simMessage: Record<string, string> = {
        missing_margin: "Indiquez votre marge bénéficiaire estimée pour calculer un objectif de profit.",
        invalid_margin: "La marge doit être supérieure à 0 % et au plus 100 % pour un objectif de profit.",
        invalid_sale: "Indiquez une vente moyenne supérieure à 0 $.",
        invalid_conversion: "Indiquez un taux de conversion entre 1 % et 100 %.",
      };
      return (
        <div className="space-y-3">
          <NumberInput
            label="Montant supplémentaire ($)"
            unit="$"
            value={g.goal_amount ?? null}
            onChange={(v) => setG({ goal_amount: v ?? undefined })}
            min={500}
            max={10000000}
            step={1000}
            placeholder="Ex. 30000"
          />
          <ChoiceGroup
            label="Il s'agit de"
            value={kind}
            onChange={(v) => setG({ goal_kind: v as "sales" | "profit" })}
            options={[
              { v: "sales", l: "Chiffre d'affaires supplémentaire" },
              { v: "profit", l: "Profit supplémentaire" },
            ]}
          />
          <ChoiceGroup
            label="Horizon"
            value={g.horizon ?? "12m"}
            onChange={(v) => setG({ horizon: v as "year_end" | "12m" })}
            options={[
              { v: "12m", l: "12 prochains mois" },
              { v: "year_end", l: "D'ici la fin de l'année" },
            ]}
          />
          {g.goal_amount && g.goal_amount > 0 && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white/80 space-y-3" data-testid="objective-assumptions">
              <p className="text-[11px] uppercase tracking-wider text-white/50">
                Hypothèses {confirmed ? "(modifiées par vous)" : "à confirmer — estimations UNPRO, non sourcées"}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <NumberInput unit="$" label="Vente moyenne ($)" value={g.avg_sale ?? avgTicketFor(d.trade_primary)} onChange={(v) => setG({ avg_sale: v ?? undefined })} min={100} max={1000000} step={100} />
                <NumberInput unit="%" label="Conversion RDV → contrat (%)" value={g.conversion_pct ?? Math.round(closeRateFor(d.trade_primary) * 100)} onChange={(v) => setG({ conversion_pct: v ?? undefined })} min={1} max={100} />
                <div className="col-span-2 space-y-2">
                  <ChoiceGroup
                    label="Marge bénéficiaire estimée (%)"
                    value={g.margin_other || (typeof g.margin_pct === "number" && !(MARGIN_PRESETS as readonly number[]).includes(g.margin_pct)) ? "other" : typeof g.margin_pct === "number" ? String(g.margin_pct) : ""}
                    onChange={(v) => v === "other" ? setG({ margin_other: true }) : setG({ margin_pct: Number(v), margin_other: false })}
                    options={[...MARGIN_PRESETS.map((m) => ({ v: String(m), l: formatQuebecNumber(m, "%") })), { v: "other", l: "Autre" }]}
                  />
                  {(g.margin_other || (typeof g.margin_pct === "number" && !(MARGIN_PRESETS as readonly number[]).includes(g.margin_pct))) && (
                  <NumberInput
                    label="Votre marge (%)"
                    unit="%"
                    value={g.margin_pct ?? null}
                    onChange={(v) => setG({ margin_pct: v ?? undefined })}
                    min={0}
                    max={100}
                    placeholder="Ex. 30"
                    hint="Marge après les coûts directs des travaux, avant les frais UNPRO, les autres frais non inclus et les impôts."
                  />
                  )}
                </div>
              </div>
              {calc ? (
                <div data-testid="objective-calc" className="space-y-1.5">
                  <p>
                    {calc.kind === "profit"
                      ? <><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(calc.amount)}</span> ÷ (<span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(calc.avgSale)}</span> × {Math.round((calc.margin ?? 0) * 100)} %) → </>
                      : <><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(calc.amount)}</span> ÷ <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(calc.avgSale)}</span> → </>}
                    <strong className="text-white">{calc.contracts} contrats</strong> →{" "}
                    <strong className="text-white">{calc.appointmentsTotal} rendez-vous</strong> sur {calc.months} mois
                    (≈ {calc.cadence}/mois).
                  </p>
                  <p data-testid="objective-revenue">Chiffre d'affaires supplémentaire estimé : <strong className="text-white"><span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(calc.estimatedRevenue)}</span></strong></p>
                  <p data-testid="objective-profit">
                    Profit estimé avant frais UNPRO :{" "}
                    <strong className="text-white">{calc.estimatedProfit === null ? "indiquez votre marge" : <span className="inline-block whitespace-nowrap tabular-nums" data-cad="amount">{money(calc.estimatedProfit)}</span>}</strong>
                  </p>
                </div>
              ) : (
                <p data-testid="objective-calc-missing" className="text-amber-300">{simMessage[(sim as { reason: string }).reason] ?? ""}</p>
              )}
              <p className="text-[11px] text-white/55">
                Projection selon vos hypothèses, jamais une garantie. Le volume réel dépend de la demande et de la capacité validées dans votre territoire. Le coût UNPRO est présenté dans votre proposition.
              </p>
            </div>
          )}
          {simSummary}
        </div>
      );
    },
  };

  const q = (d: Partial<PricingIntakeInput>) => ((d as QD).qualification ?? {}) as IntakeQualification;
  const setQ = (d: Partial<PricingIntakeInput>, patch: Partial<IntakeQualification>) =>
    set({ qualification: { ...q(d), ...patch } } as Partial<PricingIntakeInput>);
  const field = "w-full min-h-12 rounded-xl border border-white/25 bg-white/[0.06] px-4 py-3 text-[16px] text-white placeholder:text-white/55 focus:outline-none focus:ring-2 focus:ring-amber-400";
  const labelCls = "mb-1.5 block text-sm font-medium text-white/90";
  const NoneToggle = ({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) => (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)}
      className={`mt-2 min-h-11 rounded-full border px-4 text-sm ${on ? "border-amber-400 bg-amber-500/20 text-amber-100" : "border-white/20 bg-white/[0.04] text-white/85"}`}>
      {children}
    </button>
  );

  const prioritiesStep: Step = {
    key: "priorities",
    question: "Parlez-nous de vos objectifs",
    hint: "Augmenter votre rentabilité, obtenir de meilleurs mandats ou travailler plus près de chez vous? Clara apprend à connaître votre entreprise pour vous proposer un plan adapté.",
    isValid: (d) => hasPriorities(q(d)),
    render: (d) => {
      const cur = q(d).priorities ?? [];
      return (
        <div className="space-y-4" data-testid="intake-priorities">
          <p className="text-sm text-white/75">Choisissez une ou plusieurs priorités.</p>
          <div className="flex flex-wrap gap-2">
            {INTAKE_PRIORITIES.map((p) => {
              const on = cur.includes(p);
              return (
                <button key={p} type="button" aria-pressed={on}
                  onClick={() => setQ(d, { priorities: on ? cur.filter((x) => x !== p) : [...cur, p] })}
                  className={`min-h-11 rounded-full border px-4 py-2 text-left text-sm ${on ? "border-amber-400 bg-amber-500/20 text-amber-100" : "border-white/20 bg-white/[0.04] text-white/85"}`}>
                  {p}
                </button>
              );
            })}
          </div>
          <div>
            <label htmlFor="intake-other-goal" className={labelCls}>Autre objectif (facultatif)</label>
            <input id="intake-other-goal" className={field} value={q(d).other_goal ?? ""} maxLength={80}
              onChange={(e) => setQ(d, { other_goal: e.target.value })} placeholder="Ex. Travailler moins les fins de semaine" />
          </div>
        </div>
      );
    },
  };

  const workStep: Step = {
    key: "work",
    question: "Quels mandats voulez-vous faire?",
    hint: PREFERENCES_COPY,
    isValid: (d) => hasWork(q(d)),
    render: (d) => (
      renderNatural("work", d)
    ),
  };

  const territoryStep: Step = {
    key: "territories",
    question: "Où voulez-vous travailler?",
    hint: "Les territoires desservis peuvent être différents de l'adresse de votre entreprise.",
    isValid: (d) => hasTerritories(q(d)),
    render: (d) => (
      renderNatural("territories", d)
    ),
  };

  /** Réponse libre → Clara organise → résumé modifiable. Succès seulement après sauvegarde. */
  const organizeAnswer = async (target: "work" | "territories", raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const rawKey = target === "work" ? "work_raw" : "territory_raw";
    setOrganize({ target, state: "saving" });
    const cur = q(data);
    const { draft } = applyIntakeAnswer({ qualification: { ...cur }, capacity_range: (data as GoalFields).capacity_range as IntakeDraft["capacity_range"], next_month_appointments: (data as GoalFields).next_month_appointments }, target === "work" ? "preferred_work" : "service_areas", text);
    const nq: IntakeQualification = { ...draft.qualification, [rawKey]: text };
    const clar = interpretContractorPreferences(text).clarifications[0] ?? null;
    try {
      saveClaraQualification(toClaraPatch(nq, declaredCapacity(data as GoalFields)), "declared", { replaceLists: true });
      await flushClaraQualification();
      setData((d) => ({ ...d, qualification: nq } as Partial<PricingIntakeInput>));
      setOrganize({ target, state: "saved", clarification: clar });
    } catch {
      setData((d) => ({ ...d, qualification: { ...q(d), [rawKey]: text } } as Partial<PricingIntakeInput>));
      setOrganize({ target, state: "error" });
    }
  };

  const removeItem = (d: Partial<PricingIntakeInput>, key: "preferred_work" | "excluded_work" | "excluded_areas", item: string) => {
    const left = splitList(q(d)[key]).filter((x) => x !== item).join(", ");
    setQ(d, { [key]: left } as Partial<IntakeQualification>);
  };
  const removeRule = (d: Partial<PricingIntakeInput>, index: number) => {
    const rules = [...(q(d).territory_rules ?? [])];
    rules.splice(index, 1);
    const nq = applyTerritoryRules({ ...q(d), territory_rules: rules, service_areas: rules.some((r) => r.include) ? q(d).service_areas : "" });
    setQ(d, nq);
  };

  function renderNatural(target: "work" | "territories", d: Partial<PricingIntakeInput>) {
    const Q = q(d);
    const rawKey = target === "work" ? "work_raw" : "territory_raw";
    const text = naturalText[target] ?? (Q[rawKey] as string | undefined) ?? "";
    const setText = (v: string) => setNaturalText((m) => ({ ...m, [target]: v }));
    const st = organize.target === target ? organize : { state: "idle" as const };
    const chips = (items: string[], key: "preferred_work" | "excluded_work" | "excluded_areas") => (
      <ul className="flex flex-wrap gap-2">
        {items.map((it) => (
          <li key={it} className="inline-flex min-h-11 items-center gap-1 rounded-full border border-white/20 bg-white/[0.06] pl-3 pr-1 text-sm text-white">
            {it}
            <button type="button" aria-label={`Retirer ${it}`} className="min-h-11 min-w-11 text-white/70 hover:text-white" onClick={() => removeItem(d, key, it)}>×</button>
          </li>
        ))}
      </ul>
    );
    const offered = splitList(Q.preferred_work);
    const refused = splitList(Q.excluded_work);
    const rules = Q.territory_rules ?? [];
    const excludedAreas = splitList(Q.excluded_areas);
    return (
      <div className="space-y-4" data-testid={target === "work" ? "intake-work" : "intake-territories"}>
        <div>
          <label htmlFor={`intake-natural-${target}`} className={labelCls}>{target === "work" ? "Vos mandats, dans vos mots" : "Votre territoire, dans vos mots"}</label>
          <textarea id={`intake-natural-${target}`} rows={3} className={field} value={text} data-testid={`natural-${target}`}
            onChange={(e) => setText(e.target.value)}
            placeholder={target === "work" ? "Ex. « Je fais surtout … , pas de … , dans un rayon de 30 km autour de … »" : "Ex. « Dans un rayon de 30 km autour de … , sauf … »"} />
          <p className="mt-1 text-[12px] text-white/70">{PREFERENCES_COPY}</p>
          <button type="button" data-testid={`organize-${target}`} disabled={!text.trim() || st.state === "saving"}
            onClick={() => void organizeAnswer(target, text)}
            className="mt-2 min-h-11 rounded-full border border-amber-400/60 bg-amber-500/15 px-4 text-sm font-medium text-amber-100 disabled:opacity-50">
            {st.state === "saving" ? "Clara organise…" : st.state === "error" ? "Réessayer" : "Organiser avec Clara"}
          </button>
          {st.state === "error" && <p role="alert" className="mt-2 text-sm text-red-200" data-testid={`organize-error-${target}`}>Vos préférences n'ont pas pu être enregistrées. Votre texte est conservé; réessayez.</p>}
          {st.state === "saved" && <p role="status" className="mt-2 text-sm text-emerald-200" data-testid={`organize-ok-${target}`}>Préférences organisées et enregistrées. Modifiez au besoin.</p>}
          {st.state === "saved" && st.clarification && <p className="mt-1 text-sm text-amber-200" data-testid={`organize-clarify-${target}`}>{clarificationQuestion(st.clarification)}</p>}
        </div>
        {target === "work" ? (
          <div className="space-y-3 text-sm" data-testid="work-summary">
            <div>
              <p className="text-xs uppercase tracking-wider text-white/60">Travaux recherchés · déclaré</p>
              {offered.length ? chips(offered, "preferred_work") : <p className="text-white/70">À préciser</p>}
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-white/60">Travaux refusés · déclaré</p>
              {refused.length ? chips(refused, "excluded_work") : <p className="text-white/70" data-testid="excluded-work-status">{Q.no_excluded_work ? "Aucune exclusion (choisi)" : "Non précisé — facultatif"}</p>}
              <NoneToggle on={Boolean(Q.no_excluded_work)} onChange={(v) => setQ(d, { no_excluded_work: v, ...(v ? { excluded_work: "" } : {}) })}>Aucune exclusion</NoneToggle>
            </div>
            {!offered.length && <p className="text-[12px] text-amber-200" data-testid="work-validation">Indiquez au moins un type de mandat recherché pour continuer.</p>}
          </div>
        ) : null}
        {(target === "territories" || rules.length > 0) && (
          <div className="space-y-2 text-sm" data-testid="territory-summary">
            <p className="text-xs uppercase tracking-wider text-white/60">Territoire · déclaré, à confirmer</p>
            {rules.length ? (
              <ul className="space-y-1">
                {rules.map((r, i) => (
                  <li key={`${r.kind}-${r.place}-${i}`} className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-3" data-testid="territory-rule">
                    <span className="py-2 text-white">{territoryRuleLabel(r)}</span>
                    <button type="button" aria-label="Retirer cette règle" className="min-h-11 min-w-11 text-white/70" onClick={() => removeRule(d, i)}>×</button>
                  </li>
                ))}
              </ul>
            ) : Q.service_areas ? <p className="text-white">{splitList(Q.service_areas).join(" · ")}</p> : <p className="text-white/70">À préciser</p>}
            {target === "territories" && (
              <>
                <p className="text-xs uppercase tracking-wider text-white/60">Secteurs exclus</p>
                {excludedAreas.length ? chips(excludedAreas, "excluded_areas") : <p className="text-white/70">{Q.no_excluded_areas ? "Aucun secteur exclu (choisi)" : "Non précisé — facultatif"}</p>}
                <NoneToggle on={Boolean(Q.no_excluded_areas)} onChange={(v) => setQ(d, { no_excluded_areas: v, ...(v ? { excluded_areas: "" } : {}) })}>Aucun secteur exclu</NoneToggle>
                {!hasTerritories(Q) && <p className="text-[12px] text-amber-200" data-testid="territory-validation">Indiquez au moins une ville, un secteur ou un rayon pour continuer.</p>}
                <p className="text-[11px] text-white/60">Un rayon est mesuré à vol d'oiseau; un temps de route reste distinct. Aucune ville n'est ajoutée sans votre déclaration.</p>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  const capacityStep: Step = {
    key: "capacity",
    question: "Quelle est votre capacité réaliste?",
    hint: "Nous ne proposons jamais plus que ce que vous pouvez accueillir.",
    isValid: (d) => declaredCapacity(d as GoalFields) !== null,
    render: (d, set) => {
      const g = d as GoalFields;
      const setG = (p: Partial<GoalFields>) => set(p as Partial<PricingIntakeInput>);
      return (
        <div className="space-y-3">
          {(() => {
            const range: CapacityRange | "" = g.capacity_range ?? (typeof g.next_month_appointments === "number" ? "other" : "");
            const bounds = capacityBounds(g);
            const sim = simulateGoal(d); const calc = sim.ok ? sim : null;
            const warn = calc ? capacityWarning(calc.cadence, bounds) : null;
            return (
              <div className="space-y-2" data-testid="capacity-choice">
                <ChoiceGroup
                  label="Pour commencer, combien de rendez-vous pourriez-vous accueillir le mois prochain?"
                  value={range}
                  onChange={(v) => {
                    const r = v as CapacityRange;
                    if (r === "other") setG({ capacity_range: "other" });
                    else setG({ capacity_range: r, next_month_appointments: CAPACITY_RANGES[r].min });
                  }}
                  options={[
                    ...(Object.keys(CAPACITY_RANGES) as Exclude<CapacityRange, "other">[]).map((k) => ({ v: k, l: CAPACITY_RANGES[k].label })),
                    { v: "other", l: "Autre" },
                  ]}
                />
                {range === "other" && (
                  <NumberInput
                    label="Nombre de rendez-vous le mois prochain"
                    value={g.next_month_appointments ?? null}
                    onChange={(v) => setG({ next_month_appointments: v ?? undefined })}
                    min={1}
                    max={200}
                    placeholder={calc ? `Ex. ${calc.cadence}` : "Ex. 4"}
                  />
                )}
                {bounds?.isRange && (
                  <p className="text-[11px] text-white/60" data-testid="capacity-basis">
                    Plage déclarée {bounds.min} à {bounds.max}. Base prudente utilisée pour votre entente de départ : {bounds.min} rendez-vous (borne basse).
                  </p>
                )}
                {warn === "low_end" && (
                  <p className="text-[11px] text-amber-300" data-testid="capacity-warning">
                    Votre objectif demande environ {calc!.cadence} rendez-vous par mois : votre capacité pourrait être insuffisante au bas de votre plage.
                  </p>
                )}
                {warn === "insufficient" && (
                  <p className="text-[11px] text-amber-300" data-testid="capacity-warning">
                    Votre objectif demande environ {calc!.cadence} rendez-vous par mois, au-delà de la capacité déclarée.
                  </p>
                )}
              </div>
            );
          })()}
          <p className="text-[11px] text-white/50">
            Ce sont des rencontres avec des clients, pas des chantiers. Votre entente de départ se base sur ce nombre.
          </p>
        </div>
      );
    },
  };

  const summaryStep: Step = {
    key: "summary",
    question: "Votre profil avant le plan",
    hint: "Vérifiez et modifiez au besoin. Ces préférences sont déclarées, non vérifiées.",
    isValid: (d) => isQualificationReady(d as QD & GoalFields),
    render: (d) => {
      const Q = q(d);
      const cap = declaredCapacity(d as GoalFields);
      const rows: Array<[string, string, string]> = [
        ["Travaux recherchés", splitList(Q.preferred_work).join(", "), "work"],
        ["Travaux exclus", Q.no_excluded_work ? "Aucune exclusion" : splitList(Q.excluded_work).join(", "), "work"],
        ["Territoires", splitList(Q.service_areas).join(", "), "territories"],
        ["Secteurs exclus", Q.no_excluded_areas ? "Aucun secteur exclu" : splitList(Q.excluded_areas).join(", "), "territories"],
        ["Priorités", [...(Q.priorities ?? []), ...(Q.other_goal?.trim() ? [Q.other_goal.trim()] : [])].join(", "), "priorities"],
        ...((d as GoalFields).goal_amount ? [["Objectif financier", formatQuebecNumber((d as GoalFields).goal_amount!, "$"), "objective"] as [string, string, string]] : []),
        ["Capacité", cap ? (cap.min === cap.max ? `${cap.min} rendez-vous le mois prochain` : `${cap.min} à ${cap.max} rendez-vous le mois prochain`) : "À préciser", "capacity"],
      ];
      return (
        <dl className="space-y-3 text-sm" data-testid="intake-summary">
          {rows.map(([k, v, target]) => (
            <div key={k} className="flex items-start justify-between gap-3 border-b border-white/10 pb-2">
              <div className="min-w-0"><dt className="text-white/65">{k}</dt><dd className="break-words text-white">{v || "À préciser"}</dd></div>
              <button type="button" className="min-h-11 shrink-0 px-2 text-sm text-amber-300 underline underline-offset-2"
                onClick={() => setStep(stepsRef.findIndex((x) => x.key === target))}>Modifier</button>
            </div>
          ))}
        </dl>
      );
    },
  };

  const steps: Step[] = [profileStep, workStep, territoryStep, prioritiesStep, objectiveStep, capacityStep, summaryStep];
  const stepsRef = steps;

  const total = steps.length;
  // Un brouillon repris ne saute jamais une étape requise incomplète.
  const firstInvalid = steps.findIndex((s) => !s.isValid(data));
  const safeStep = Math.min(step, total - 1, firstInvalid >= 0 ? firstInvalid : total - 1);
  // Ramène l'état au premier écran incomplet : remplir un champ n'avance jamais seul.
  useEffect(() => { if (hydrated && safeStep < step) setStep(safeStep); }, [hydrated, safeStep, step]);
  const current = steps[safeStep];
  const isLast = safeStep === total - 1;

  /* Clara remplit ce même formulaire (brouillon courant lu à chaque tour, jamais soumis). */
  const dataRef = useRef(data);
  dataRef.current = data;
  const [claraFilled, setClaraFilled] = useState<IntakeField[]>([]);
  const [firstName, setFirstName] = useState<string | null>(null);
  useEffect(() => {
    void supabase.auth.getUser().then(({ data: auth }) => {
      // Prénom de la personne seulement — jamais le nom de l'entreprise.
      const n = contactFirstName((auth.user?.user_metadata ?? {}) as Record<string, unknown>, dataRef.current.company_name as string | undefined);
      if (n) setFirstName(n);
    }).catch(() => undefined);
  }, []);
  const toIntakeDraft = (d: Partial<PricingIntakeInput>): IntakeDraft => ({
    qualification: (d as QD).qualification ?? {},
    capacity_range: (d as GoalFields).capacity_range,
    next_month_appointments: (d as GoalFields).next_month_appointments,
  });
  const intakeCtxRef = useRef<Parameters<typeof registerClaraFormIntake>[0]>(null);
  useEffect(() => {
    intakeCtxRef.current = Object.assign(intakeCtxRef.current ?? {}, {
      getDraft: () => toIntakeDraft(dataRef.current),
      apply: (incoming, changed) => {
        setData((d) => mergeIntakeDraft(d as Partial<PricingIntakeInput> & IntakeDraft, incoming, changed) as Partial<PricingIntakeInput>);
        setClaraFilled(changed);
      },
      firstName,
      businessName: (data.company_name as string | undefined) || linked?.business_name || audit?.business_name || null,
      stepKey: current.key,
      stepLabel: current.question,
    });
    registerClaraFormIntake(intakeCtxRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstName, data.company_name, linked?.business_name, audit?.business_name, current.key, current.question]);
  useEffect(() => () => registerClaraFormIntake(null), []);

  const submit = async () => {
    if (quoteProposalToken && (!proposalContext.proposal || !proposalApplied)) return;
    const cap = declaredCapacity(data as GoalFields);
    if (!isQualificationReady(data as QD & GoalFields) || !cap) {
      toast.error("Complétez vos objectifs, mandats, territoires et capacité avant le plan.");
      return;
    }
    const hasMoney = Boolean((data as GoalFields).goal_amount && (data as GoalFields).goal_amount! > 0);
    const calc = hasMoney ? objectiveToPayload(data) : null;
    if (hasMoney && !calc) return;
    const Q = (data as QD).qualification ?? {};
    const qualification = toQuoteContext(Q, cap);
    const { qualification: _q, ...base } = data as QD & Partial<PricingIntakeInput>;
    const payload = { ...(calc ? calc.payload : qualitativePayload(base, cap)), qualification } as unknown as Partial<PricingIntakeInput>;
    setSubmitting(true);
    try {
      saveClaraQualification(toClaraPatch(Q, cap), "declared", { replaceLists: true });
      await flushClaraQualification();
    } catch {
      toast.error("Vos préférences n'ont pas pu être enregistrées. Réessayez.");
      setSubmitting(false);
      return;
    }
    void trackFunnelStep("profile_completed", {
      subjectId: payload.company_name ?? null,
      city: payload.city ?? null,
      metadata: { manual_entry: manualEntry, linked_contractor: linked?.id ?? null },
    });
    void trackFunnelStep("goals_completed", {
      subjectId: payload.company_name ?? null,
      metadata: {
        goal_kind: (data as GoalFields).goal_kind ?? "sales",
        horizon: (data as GoalFields).horizon ?? "12m",
        goal_amount: (data as GoalFields).goal_amount ?? null,
        margin_pct: (data as GoalFields).margin_pct ?? null,
        contracts_needed: calc?.contracts ?? null,
        appointments_needed_total: calc?.appointmentsTotal ?? null,
        financial_goal_declared: hasMoney,
        average_project_value: payload.average_project_value ?? null,
        close_rate_estimate: payload.close_rate_estimate ?? null,
        target_monthly_appointments: payload.target_monthly_appointments ?? null,
        monthly_capacity: payload.monthly_capacity ?? null,
        assumptions_confirmed: objectiveToPayload(data)?.assumptionsConfirmed ?? false,
      },
    });
    try {
      const quote = await computePricingQuote({ ...payload, ...(quoteProposalToken ? { affiliate_proposal_token: quoteProposalToken } : {}) } as PricingIntakeInput);
      void trackFunnelStep("quote_computed", {
        subjectId: quote.id,
        city: payload.city ?? null,
        metadata: { plan_code: quote.recommended_plan ?? null, from: searchParams.get("from") },
      });
      const carry = new URLSearchParams();
      for (const key of new Set([...ATTRIBUTION_PARAMS, "proposal", "promo", "offer", "audit", "audit_token", "objective", "from", "view"])) {
        const value = searchParams.get(key);
        if (value) carry.set(key, value);
      }
      navigate(`/entrepreneur/plan-personnalise/${quote.id}${carry.size ? `?${carry}` : ""}`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Impossible de calculer votre forfait.");
      setSubmitting(false);
    }
  };

  const next = () => {
    if (!current.isValid(data)) {
      toast.error("Complétez les champs pour continuer.");
      return;
    }
    if (isLast) void submit();
    else setStep(safeStep + 1);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#050816] text-white flex items-center justify-center">
        <Helmet><title>Votre plan personnalisé · UNPRO</title></Helmet>
        <div className="flex items-center gap-3 text-white/70">
          <Loader2 className="w-5 h-5 animate-spin" /> Nous récupérons votre analyse…
        </div>
      </div>
    );
  }

  return (
    <div data-clara-page="contractor-pricing" data-clara-step={current.question} className="min-h-screen bg-[#050816] text-white relative overflow-hidden pb-32">
      <Helmet>
        <title>Votre plan personnalisé · UNPRO</title>
      </Helmet>

      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-blue-500/10 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-[520px] h-[520px] rounded-full bg-cyan-400/10 blur-3xl" />
      </div>

      <div className="relative max-w-xl mx-auto px-5 pt-10">
        <CreditCampaignNotice />
        {proposalToken && <section className="mb-5 rounded-xl border border-border bg-card p-4 text-foreground space-y-2">
          {proposalContext.loading && <p role="status">Lecture de votre proposition…</p>}
          {proposalContext.error && <p role="alert" className="text-destructive">{proposalContext.error}</p>}
          {proposalIncompatible && <div role="status" className="space-y-2"><p className="font-semibold">Ce lien concernait l'activation du profil (350 $ + taxes).</p><p className="text-sm">Remplissez le formulaire ci-dessous pour obtenir votre plan de rendez-vous personnalisé ; votre saisie et votre référence sont conservées.</p><a className="text-sm underline" href={`/entrepreneurs/activation-350?proposal=${encodeURIComponent(proposalToken ?? "")}&activate=1`}>Revenir à l'activation du profil</a></div>}
          {proposalContext.proposal && !proposalIncompatible && <><p className="font-semibold">Proposition pour {proposalContext.proposal.company_name}</p><p className="text-sm">Objectifs déclarés par votre contact UNPRO, à confirmer. Le prix et les droits seront calculés par le serveur.</p><p className="text-sm">{proposalContext.proposal.inputs.target_monthly_appointments} RDV / mois · capacité {proposalContext.proposal.inputs.monthly_capacity} / mois · panier {proposalContext.proposal.inputs.average_project_value} $ HT · conversion {Number(proposalContext.proposal.inputs.close_rate_estimate ?? 0) * 100} %</p><Button className="h-auto max-w-full whitespace-normal" disabled={proposalApplied} onClick={() => { setData(d => ({ ...d, ...proposalContext.proposal?.inputs })); setManualEntry(true); setBusinessConfirmed(true); setProposalApplied(true); }}> {proposalApplied ? "Informations reprises — modifiables ci-dessous" : "Confirmer et reprendre ces informations"}</Button></>}
        </section>}
        {/* Fiche rattachée / entreprise analysée — jamais de détour vers l'audit. */}
        {(linked || auditValid) && (
          <div
            data-testid="audit-identity-banner"
            className="mb-6 rounded-2xl border border-amber-400/30 bg-amber-500/[0.08] px-4 py-3"
          >
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-amber-300/90">
              <ShieldCheck className="w-3.5 h-3.5" /> {linked ? "Fiche rattachée à votre compte" : "Entreprise analysée"}
            </div>
            <p className="mt-1 text-sm font-semibold text-white">{linked?.business_name ?? audit?.business_name}</p>
            {linked?.address && <p className="text-xs text-white/60">Siège : {linked.address}</p>}
          </div>
        )}

        {/* Progression : nombre réel d'écrans */}
        <div className="mb-8">
          <div className="flex items-center gap-1.5">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  i <= safeStep ? "bg-amber-400" : "bg-white/10"
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-white/50 mt-3 tracking-wider uppercase" data-testid="intake-step-label">
            Étape {safeStep + 1} sur {total}
          </p>
        </div>

        <ClaraFormAssistant
          form="contractor_pricing"
          step={current.question}
          inlineLabel="Parler à Clara"
          formIntake={{ onBeforeOpen: () => shareIntakeDraftWithClara(toIntakeDraft(dataRef.current)) }}
        />
        {claraFilled.length > 0 && (
          <p role="status" data-testid="clara-filled-fields" className="mb-3 text-sm text-white/80">
            Rempli avec Clara (déclaré, modifiable) : {claraFilled.map((f) => INTAKE_FIELD_LABELS.fr[f]).join(", ")}
          </p>
        )}
        <AnimatePresence mode="wait">
          <motion.div
            key={current.key}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center gap-2 text-amber-300/80 text-xs uppercase tracking-wider mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              Clara vous guide
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] mb-2">
              {current.question}
            </h1>
            {current.hint && (
              <p className="text-sm text-white/60 mb-6">{current.hint}</p>
            )}

            <div className="rounded-[28px] bg-white/[0.04] border border-white/10 backdrop-blur-xl p-5">
              {safeStep === 0 && simSummary}
              {current.render(data, set)}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* CTA dans le flux : ne masque jamais un champ ni une condition. */}
      <div className="relative px-5 pt-6 pb-10">
        <div className="max-w-xl mx-auto flex gap-2">
          {safeStep > 0 && (
            <button
              onClick={() => setStep(safeStep - 1)}
              className="h-14 px-5 rounded-[18px] bg-white/[0.06] border border-white/10 text-sm"
              disabled={submitting}
            >
              Retour
            </button>
          )}
          <button
            onClick={next}
            disabled={submitting || !current.isValid(data)}
            data-testid="intake-next"
            className="flex-1 h-14 rounded-[18px] bg-amber-500 text-black font-semibold flex items-center justify-center gap-2 disabled:opacity-60 shadow-[0_10px_30px_-10px_rgba(251,191,36,0.6)]"
          >
            {submitting ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <>
                {isLast ? "Voir mon plan personnalisé" : summaryReady && !editingProfile ? "Confirmer et continuer" : "Continuer"}
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}





/* ---------- Inputs ---------- */

function TextInput({
  city,
  label,
  value,
  onChange,
  placeholder,
}: {
  city?: boolean;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs uppercase tracking-wider text-white/50">
        {label}
      </span>
      <SuggestedInput bare kind={city ? "city" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1.5 w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-white placeholder:text-white/30 focus:outline-none focus:border-amber-400"
      />
    </label>
  );
}

/**
 * Champ numérique mobile — jamais de zéro parasite.
 * Le champ vide affiche un texte d'aide (pas la valeur 0), la première frappe
 * remplace réellement la valeur et les zéros de tête sont normalisés
 * (« 075 » → 75, « 04 » → 4, « 03000 » → 3000).
 */
export function NumberInput({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  placeholder,
  hint,
  unit,
}: {
  label: string;
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  hint?: string;
  unit?: "$" | "%";
}) {
  const { lang: uiLang } = useLanguage();
  const englishMoney = /^\/en(?:\/|$)/.test(window.location.pathname) || uiLang === "en";
  const en = unit === "$" && englishMoney;
  const read = (s: string) => parseQuebecNumber(en ? s.replace(/^\$/, "").replace(/,/g, "") : s);
  const display = (n: number) => en ? new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 20 }).format(n) : unit ? formatQuebecNumber(n, unit) : String(n);
  const external = typeof value === "number" && Number.isFinite(value)
    ? display(value)
    : "";
  const [draft, setDraft] = useState(external);
  const [focused, setFocused] = useState(false);

  // Hors saisie, la valeur affichée suit toujours le dossier.
  useEffect(() => {
    if (!focused) setDraft(external);
    // Focus changes must not restore a cleared field's estimated default.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [external]);

  const commit = (raw: string) => {
    if (unit) {
      // Keep the exact draft and caret; only the calculation gets a number.
      setDraft(raw);
      onChange(read(raw));
      return;
    }
    const cleaned = raw.replace(/[^\d.]/g, "");
    if (cleaned === "") {
      setDraft("");
      onChange(null);
      return;
    }
    const normalized = cleaned.replace(/^0+(?=\d)/, "");
    setDraft(normalized);
    const parsed = Number(normalized);
    onChange(Number.isFinite(parsed) ? parsed : null);
  };

  return (
    <label className="block">
      <span className="text-xs uppercase tracking-wider text-white/50">
        {label}
      </span>
      <input
        type="text"
        inputMode={unit ? "decimal" : "numeric"}
        data-clara-field={claraFieldKeyForLabel(label)}
        pattern={unit ? undefined : "[0-9]*"}
        value={draft}
        placeholder={placeholder ?? "—"}
        onFocus={(e) => {
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={(e) => {
          setFocused(false);
          const raw = e.currentTarget.value.trim();
          if (raw === "") return;
          let parsed = unit ? read(raw) : Number(raw.replace(/^0+(?=\d)/, ""));
          if (parsed === null || !Number.isFinite(parsed)) { onChange(null); setDraft(""); return; }
          if (typeof min === "number" && parsed < min) parsed = min;
          if (typeof max === "number" && parsed > max) parsed = max;
          setDraft(display(parsed));
          onChange(parsed);
        }}
        onChange={(e) => commit(unit === "$" ? editMoney(e.currentTarget, en) : e.target.value)}
        className="mt-1.5 w-full bg-black/30 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-amber-400"
      />
      {hint && <span className="mt-1 block text-[11px] text-white/45">{hint}</span>}
    </label>
  );
}




function ChoiceGroup({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { v: string; l: string }[];
}) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-white/50 mb-2">
        {label}
      </div>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            onClick={() => onChange(o.v)}
            aria-pressed={value === o.v}
            className={`px-4 py-2 rounded-full text-sm border transition-colors ${
              value === o.v
                ? "border-amber-400 bg-amber-500/20 text-amber-100"
                : "border-white/10 bg-white/[0.04] text-white/80"
            }`}
          >
            {o.l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!value)}
      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-colors ${
        value
          ? "border-amber-400 bg-amber-500/15"
          : "border-white/10 bg-white/[0.04]"
      }`}
    >
      <span className="text-sm">{label}</span>
      <span
        className={`w-11 h-6 rounded-full p-0.5 transition-colors ${
          value ? "bg-amber-400" : "bg-white/20"
        }`}
      >
        <span
          className={`block w-5 h-5 bg-white rounded-full transition-transform ${
            value ? "translate-x-5" : ""
          }`}
        />
      </span>
    </button>
  );
}

/* ---------- Objectif de contrats → rendez-vous recommandés ---------- */

type QD = { qualification?: IntakeQualification };

export type GoalFields = {
  contract_goal_value?: number;
  contract_goal_unit?: "month" | "year";
  monthly_budget_cents?: number;
  pricing_mode?: "goal" | "budget";
  /** Objectif financier annuel : ventes OU profit supplémentaire. */
  goal_kind?: "sales" | "profit";
  goal_amount?: number;
  horizon?: "year_end" | "12m";
  /** Hypothèses modifiables (confirmées par l'entrepreneur si modifiées). */
  avg_sale?: number;
  margin_pct?: number;
  conversion_pct?: number;
  /** Rendez-vous que l'entrepreneur peut accueillir le mois prochain. */
  next_month_appointments?: number;
  /** Plage déclarée (UI). Une plage n'est jamais une valeur exacte : la borne basse sert de base prudente. */
  capacity_range?: CapacityRange;
  /** « Autre » choisi pour la marge : la saisie libre reste visible. */
  margin_other?: boolean;
};

export type CapacityRange = "1-9" | "10-15" | "16-20" | "other";
export const CAPACITY_RANGES: Record<Exclude<CapacityRange, "other">, { min: number; max: number; label: string }> = {
  "1-9": { min: 1, max: 9, label: "Moins de 10" },
  "10-15": { min: 10, max: 15, label: "10 à 15" },
  "16-20": { min: 16, max: 20, label: "16 à 20" },
};
export const MARGIN_PRESETS = [20, 25, 30, 35, 40] as const;

/** Plage déclarée : borne basse prudente (affichée) et borne haute; « Autre » = valeur exacte saisie. */
export function capacityBounds(g: GoalFields): { min: number; max: number; isRange: boolean } | null {
  const r = g.capacity_range;
  if (r && r !== "other") return { ...CAPACITY_RANGES[r], isRange: true };
  const n = g.next_month_appointments;
  return typeof n === "number" && n >= 1 ? { min: n, max: n, isRange: false } : null;
}

/** Compare la cadence calculée à la capacité déclarée. Jamais une promesse de volume. */
export function capacityWarning(cadence: number, b: { min: number; max: number; isRange: boolean } | null): "ok" | "low_end" | "insufficient" | null {
  if (!b || !cadence) return null;
  if (cadence > b.max) return "insufficient";
  if (cadence > b.min) return "low_end";
  return "ok";
}

/** Mois restants d'ici la fin de l'année (mois courant exclu, minimum 1). */
export function monthsToYearEnd(now = new Date()): number {
  return Math.max(1, 11 - now.getMonth());
}

/**
 * Calcul transparent : ventes → contrats = ⌈objectif / vente moyenne⌉ ;
 * profit → contrats = ⌈objectif / (vente moyenne × marge)⌉ ;
 * rendez-vous = ⌈contrats / conversion⌉. Estimation avant le coût d'UNPRO.
 * L'entente de départ se base sur la capacité du mois prochain, pas sur l'objectif annuel.
 */
/**
 * L'identité est confiée dès qu'une entreprise est sélectionnée ou déclarée.
 * Elle ne dépend PAS des champs modifiables (ville, métier, rayon) : vider la
 * ville pour la retaper ne doit jamais faire réapparaître la recherche.
 */
export function isIdentityKnown(args: {
  businessConfirmed: boolean;
  data: Partial<PricingIntakeInput>;
}): boolean {
  return Boolean(args.businessConfirmed && (args.data.company_name ?? "").trim());
}

export type GoalSimulation =
  | { ok: false; reason: "missing_goal" | "missing_margin" | "invalid_margin" | "invalid_sale" | "invalid_conversion" }
  | {
      ok: true;
      kind: "sales" | "profit";
      amount: number;
      avgSale: number;
      margin: number | null;
      conversion: number;
      contribution: number;
      contracts: number;
      appointmentsTotal: number;
      months: number;
      cadence: number;
      estimatedRevenue: number;
      /** Profit avant frais UNPRO; null si la marge est inconnue. */
      estimatedProfit: number | null;
    };

/**
 * Simulation pure et auditable.
 * ventes : contrats = ⌈objectif / vente moyenne⌉
 * profit : contrats = ⌈objectif / (vente moyenne × marge/100)⌉ — marge obligatoire.
 * RDV = ⌈contrats / (conversion/100)⌉ ; par mois = ⌈RDV / mois de l'horizon⌉.
 */
export function simulateGoal(d: Partial<PricingIntakeInput>, now = new Date()): GoalSimulation {
  const g = d as GoalFields;
  const kind = g.goal_kind ?? "sales";
  const amount = Number(g.goal_amount ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: "missing_goal" };
  const avgSale = typeof g.avg_sale === "number" ? g.avg_sale : avgTicketFor(d.trade_primary);
  if (!Number.isFinite(avgSale) || avgSale <= 0) return { ok: false, reason: "invalid_sale" };
  const convPct = typeof g.conversion_pct === "number" ? g.conversion_pct : Math.round(closeRateFor(d.trade_primary) * 100);
  if (!Number.isFinite(convPct) || convPct <= 0 || convPct > 100) return { ok: false, reason: "invalid_conversion" };
  const conversion = convPct / 100;
  const hasMargin = typeof g.margin_pct === "number" && Number.isFinite(g.margin_pct);
  if (hasMargin && (g.margin_pct! < 0 || g.margin_pct! > 100)) return { ok: false, reason: "invalid_margin" };
  const margin = hasMargin ? g.margin_pct! / 100 : null;
  if (kind === "profit") {
    if (margin === null) return { ok: false, reason: "missing_margin" };
    if (margin <= 0) return { ok: false, reason: "invalid_margin" };
  }
  const contribution = kind === "profit" ? avgSale * (margin as number) : avgSale;
  const contracts = Math.ceil(amount / contribution);
  const appointmentsTotal = Math.ceil(contracts / conversion);
  const months = (g.horizon ?? "12m") === "year_end" ? monthsToYearEnd(now) : 12;
  const cadence = Math.ceil(appointmentsTotal / months);
  const estimatedRevenue = contracts * avgSale;
  const estimatedProfit = margin === null ? null : Math.round(estimatedRevenue * margin);
  return { ok: true, kind, amount, avgSale, margin, conversion, contribution, contracts, appointmentsTotal, months, cadence, estimatedRevenue, estimatedProfit };
}

export function objectiveToPayload(d: Partial<PricingIntakeInput>, now = new Date()): {
  payload: Partial<PricingIntakeInput>;
  avgSale: number;
  margin: number | null;
  conversion: number;
  contribution: number;
  contracts: number;
  appointmentsTotal: number;
  months: number;
  cadence: number;
  startAppointments: number;
  assumptionsConfirmed: boolean;
} | null {
  const g = d as GoalFields;
  const kind = g.goal_kind ?? "sales";
  const sim = simulateGoal(d, now);
  if (!sim.ok) return null;
  const { avgSale, margin, conversion, contribution, contracts, appointmentsTotal, months, cadence } = sim;
  const next = g.next_month_appointments ?? 0;
  if (!next || next <= 0) return null;
  // Le forfait de départ couvre les RDV demandés pour le mois prochain (jamais réduits).
  const startAppointments = next;
  return {
    avgSale, margin, conversion, contribution, contracts, appointmentsTotal, months, cadence,
    startAppointments,
    assumptionsConfirmed: Boolean(g.avg_sale || g.conversion_pct || (kind === "profit" && g.margin_pct)),
    payload: {
      ...(({ capacity_range: _r, margin_other: _m, ...rest }) => rest)(d as GoalFields & Partial<PricingIntakeInput>),
      contract_goal_value: contracts,
      contract_goal_unit: "year",
      average_project_value: avgSale,
      close_rate_estimate: conversion,
      target_monthly_appointments: startAppointments,
      // Capacité en RENDEZ-VOUS par mois (borne haute déclarée), jamais gonflée
      // par la demande ni mélangée avec la capacité de chantiers.
      monthly_capacity: declaredCapacity(g)?.max ?? next,
      capacity_unit: "appointments_per_month",
      monthly_project_capacity: d.monthly_capacity ?? undefined,
      capacity_gap: sim.cadence > (declaredCapacity(g)?.max ?? next) ? { needed_per_month: sim.cadence, capacity_per_month: declaredCapacity(g)?.max ?? next } : undefined,
      pricing_mode: "goal",
      monthly_budget_cents: undefined,
    } as Partial<PricingIntakeInput>,
  };
}

/**
 * Convertit un objectif de contrats en nombre de rendez-vous exclusifs.
 * Aucune valeur inventée : sans objectif confirmé, aucune recommandation.
 */
export function recommendAppointments(d: Partial<PricingIntakeInput>): {
  contractsPerMonth: number;
  closeRate: number;
  needed: number;
  capacity: number;
  recommended: number;
  limitedByCapacity: boolean;
} | null {
  const g = d as GoalFields;
  const goal = g.contract_goal_value;
  if (!goal || goal <= 0) return null;
  const perMonth = (g.contract_goal_unit ?? "year") === "year" ? goal / 12 : goal;
  const contractsPerMonth = Math.max(1, Math.ceil(perMonth));
  const closeRate =
    typeof d.close_rate_estimate === "number" && d.close_rate_estimate > 0
      ? Math.min(0.95, d.close_rate_estimate)
      : 0.4;
  const needed = Math.max(1, Math.ceil(contractsPerMonth / closeRate));
  const capacity = d.monthly_capacity ?? 0;
  const capacityAppointments = capacity > 0 ? Math.max(1, Math.ceil(capacity / closeRate)) : needed;
  const recommended = Math.min(needed, capacityAppointments);
  return {
    contractsPerMonth,
    closeRate,
    needed,
    capacity,
    recommended,
    limitedByCapacity: recommended < needed,
  };
}
