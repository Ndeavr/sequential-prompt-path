import { getMatchingSessionKey as getSessionKey } from "@/lib/matching/sessionKey";
import { contractorDraftName, normalizeContractorEntry } from "@/lib/contractorProfileEntry";
import { readDeclaredName } from "@/features/scanIA/companyPreview";
import { invokeMatchingProfile } from "@/lib/matching/invokeMatchingProfile";
import { dossierValue, type DraftEvidence } from "@/lib/claraContractorWorkspace";
import { ClaraWorkPanel, PresencePreview } from "@/components/entrepreneur/ClaraContractorWorkspace";
import { Textarea } from "@/components/ui/textarea";
import { GUARANTEE_COPY, isGuaranteeOfferParam } from "../../../supabase/functions/_shared/contractGuarantee";
/**
 * UNPRO — /entrepreneurs/profil
 *
 * Assistant de complétion du profil de MATCHING. Une question à la fois,
 * sauvegarde progressive à chaque réponse, reprise automatique (jamais de
 * redémarrage), puis transition vers l'étape d'activation appropriée. Les
 * membres fondateurs gratuits passent à l'agenda inclus; les autres parcours
 * conservent la transition vers les forfaits.
 *
 * Attribution : audit, audit_token, jeton d'activation (?t=), ref affilié et
 * UTM sont conservés sur la ligne serveur ET dans l'URL vers les forfaits.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Loader2, Plus, ShieldCheck, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { extractEdgeReason } from "@/lib/edgeFunctionError";
import { openAuthOverlay } from "@/hooks/useAuthOverlay";

/** Profil déjà lié à un compte : on demande la connexion au lieu d'afficher une erreur brute. */
async function friendlyProfileError(error: unknown, data: unknown, fallback: string): Promise<string> {
  const reason = await extractEdgeReason(error, data) ?? (data as { error?: string } | null)?.error
    ?? await (async () => {
      try { return ((await (error as { context?: Response })?.context?.clone().json()) as { error?: string })?.error ?? null; }
      catch { return null; }
    })();
  if (reason === "authentication_required" || reason === "invalid_session") {
    openAuthOverlay({
      label: "Reprendre votre profil",
      returnPath: window.location.pathname + window.location.search,
    });
    return "Ce profil est lié à votre compte. Connectez-vous pour le reprendre.";
  }
  if (reason === "profile_access_denied") return "Ce profil appartient à un autre compte. Connectez-vous avec le bon compte.";
  return fallback;
}
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/ui/LanguageToggle";
import ActivationDailyPrice from "@/components/entrepreneur/ActivationDailyPrice";
import { logFunnelEvent } from "@/lib/analytics/logFunnelEvent";
import { AuditProHeader } from "@/components/audit-ia/AuditProHeader";
import UnproLogo from "@/components/brand/UnproLogo";
import { HowItWorksBlock } from "@/components/audit-ia/HowItWorksBlock";
import { resumeContractorActivation } from "@/services/contractorActivationResume";
import {
  type FreeServiceEntitlement,
  getMyFreeServiceEntitlement,
  isActiveFreeServiceEntitlement,
  postMatchingProfileDestination,
} from "@/lib/founderEntitlement";
import {
  completionOf,
  questionsForTrade,
  type MatchingQuestion,
} from "@/lib/matching/matchingQuestions";



type Answers = Record<string, unknown>;
const DOSSIER_KEYS = ["services_wanted", "services_refused", "territories"] as const;
/** Company identity resolved server-side from the validated audit. */
type AuditContext = {
  audit_id: string;
  business_name: string | null;
  city: string | null;
  trade: string | null;
  readiness_score: number | null;
};
type MatchingProfileResponse = {
  error?: string;
  audit?: AuditContext | null;
  audit_valid?: boolean;
  current_step?: number;
  profile?: { answers?: Answers; status?: string; current_step?: number } & Record<string, unknown>;
};

export default function PageMatchingProfileWizard() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const { lang } = useLanguage();
  // French-first : l'anglais n'est servi que si l'utilisateur l'a explicitement choisi.
  const explicitEn = (() => {
    try { return localStorage.getItem("unpro-lang") === "en"; } catch { return false; }
  })();
  const fr = sp.get("lang") ? sp.get("lang") !== "en" : !(explicitEn && lang === "en");
  const simpleEntry = sp.get("entry") === "profile";
  // Offre campagne « 10 contrats garantis » (FR seulement) : conditions affichées avant le paiement.
  const guaranteeOffer = fr && isGuaranteeOfferParam(sp.get("offre"));
  const [reviewed, setReviewed] = useState(false);
  // Point de départ seulement : l'identité enregistrée ou rattachée au compte garde la priorité.
  const [declaredName, setDeclaredName] = useState(() => sp.get("entreprise") ?? (simpleEntry ? readDeclaredName() : ""));
  const [declaredWebsite, setDeclaredWebsite] = useState(normalizeContractorEntry(sp.get("website") ?? "", "website")?.website ?? "");
  const [declaredDescription, setDeclaredDescription] = useState("");
  const [descriptionSource, setDescriptionSource] = useState<"saved" | "account" | "none">("none");
  const [draftMeta, setDraftMeta] = useState<DraftEvidence | null>(null);

  const sessionKey = useMemo(getSessionKey, []);
  // L'URL ne sert que de repli d'affichage : l'identité réelle vient du serveur.
  const urlBusinessName = sp.get("entreprise");
  const urlCity = sp.get("ville");
  const urlTrade = sp.get("metier");
  const auditId = sp.get("audit");
  const auditToken = sp.get("audit_token");
  const activationToken = sp.get("t");
  const affiliateRef = sp.get("ref");

  const [audit, setAudit] = useState<AuditContext | null>(null);
  const businessName = audit?.business_name ?? (simpleEntry ? declaredName : urlBusinessName);
  const city = audit?.city ?? urlCity;
  const trade = audit?.trade ?? urlTrade;

  const questions = useMemo(() => questionsForTrade(trade), [trade]);
  const [answers, setAnswers] = useState<Answers>({});
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [chipDraft, setChipDraft] = useState("");
  const [founderEntitlement, setFounderEntitlement] = useState<FreeServiceEntitlement | null>(null);
  const [entitlementCheckFailed, setEntitlementCheckFailed] = useState(false);
  const [activationRouting, setActivationRouting] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const startedLogged = useRef(false);
  const hasFreeYear = isActiveFreeServiceEntitlement(founderEntitlement);
  const cameFromFounderSignup = sp.get("source") === "founder_free";

  const context = useMemo(
    () => ({
      session_key: sessionKey,
      business_name: urlBusinessName,
      city: urlCity,
      trade: urlTrade,
      audit_id: auditId,
      audit_token: auditToken,
      activation_token: activationToken,
      affiliate_ref: affiliateRef,
      utm: {
        utm_source: sp.get("utm_source"),
        utm_medium: sp.get("utm_medium"),
        utm_campaign: sp.get("utm_campaign"),
        utm_content: sp.get("utm_content"),
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sessionKey],
  );

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") setAuthRevision(value => value + 1);
    });
    return () => subscription.unsubscribe();
  }, []);

  // Reprise : le profil et le droit gratuit sont chargés séparément. Une panne
  // temporaire du RPC d'adhésion ne doit jamais faire perdre les réponses.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setAuthRequired(false);
    void (async () => {
      try {
        const profileRequest = await invokeMatchingProfile({
            action: "get",
            session_key: sessionKey,
            // L'audit est revalidé côté serveur : l'entreprise affichée ici est
            // celle qui vient d'être analysée, jamais une valeur de l'URL.
            audit_id: auditId,
            audit_token: auditToken,
        }, { promptSignIn: false });
        if (cancelled) return;

        const response = profileRequest.data as MatchingProfileResponse | null;
        if (response?.error === "authentication_required" || response?.error === "invalid_session") {
          setAuthRequired(true);
          return;
        }
        const profile = response?.profile;
        if (simpleEntry && profile) {
          setDeclaredName(current => contractorDraftName(current, profile.business_name, null));
          const website = profile.answers?.company_website;
          if (typeof website === "string") setDeclaredWebsite(website);
          setDraftMeta(draftEvidenceOf(profile, resolvedTrade(response?.audit?.trade ?? urlTrade)));
        }
        const savedDescription = profile?.answers?.company_description;
        if (simpleEntry && !profileRequest.error && !response?.error && !(typeof savedDescription === "string" && savedDescription.trim())) {
          const { data: session, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) throw sessionError;
          if (session.session?.user) {
            const { data: owned, error: ownedError } = await supabase.from("contractors")
              .select("business_name, description").eq("user_id", session.session.user.id)
              .order("updated_at", { ascending: false }).limit(1).maybeSingle();
            // Identity lookup is required only for a fresh draft; the optional
            // description prefill never blocks resuming a saved draft.
            if (ownedError && !profile) throw ownedError;
            if (cancelled) return;
            if (!profile) setDeclaredName(current => contractorDraftName(current, null, owned?.business_name));
            const fromAccount = dossierValue(null, owned?.description);
            if (fromAccount.source === "account") { setDeclaredDescription(fromAccount.value.slice(0, 600)); setDescriptionSource("account"); }
          }
        } else if (typeof savedDescription === "string" && savedDescription.trim()) {
          setDeclaredDescription(savedDescription);
          setDescriptionSource("saved");
        }
        if (profileRequest.error || response?.error) {
          const message = await friendlyProfileError(profileRequest.error, response, "Impossible de reprendre le profil. Réessayez.");
          if (cancelled) return;
          setLoadError(message);
        }
        const resolvedAudit = response?.audit ?? null;
        if (resolvedAudit) setAudit(resolvedAudit);
        if (profile?.answers) {
          setAnswers(profile.answers as Answers);
          if (profile.status === "completed") setDone(true);
          // Reprise exacte : l'étape enregistrée prime, sans jamais dépasser la
          // première question réellement sans réponse.
          const list = questionsForTrade(resolvedAudit?.trade ?? urlTrade);
          const restoredAnswers = profile.answers;
          const firstUnanswered = list.findIndex((q) => !isFilled(restoredAnswers?.[q.key]));
          const fallback = firstUnanswered === -1 ? list.length - 1 : firstUnanswered;
          const savedStep = Number(response?.current_step ?? profile.current_step ?? 0);
          setIndex(Math.min(Math.max(savedStep, 0), fallback));
        }
      } catch {
        if (!cancelled) setLoadError("Impossible de reprendre le profil. Réessayez.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    void (async () => {
      try {
        const entitlement = await getMyFreeServiceEntitlement();
        if (cancelled) return;
        setFounderEntitlement(entitlement);
        setEntitlementCheckFailed(false);
      } catch {
        if (!cancelled) setEntitlementCheckFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionKey, authRevision]);

  useEffect(() => {
    if (startedLogged.current) return;
    startedLogged.current = true;
    void logFunnelEvent({
      event_type: "profile_started",
      event_source: "app",
      current_path: "/entrepreneurs/profil",
      step: "matching_profile",
      metadata: { audit_id: auditId, outreach_token: activationToken, ref: affiliateRef, utm_content: sp.get("utm_content") },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = useCallback(
    async (next: Answers, complete = false, nextStep?: number) => {
      setSaving(true);
      setSaveError(null);
      try {
      const { data, error } = await invokeMatchingProfile({
          ...context,
          ...(simpleEntry ? { business_name: declaredName.trim() } : {}),
          action: complete ? "complete" : "save",
          answers: next,
          current_step: nextStep,
      });
      const response = data as MatchingProfileResponse | null;
      if (error || response?.error) {
        setSaveError(await friendlyProfileError(error, response, fr ? "La sauvegarde a échoué. Réessayez." : "Your changes could not be saved. Please try again."));
        return null;
      }
      if (response?.profile) setDraftMeta(draftEvidenceOf(response.profile, resolvedTrade(trade)));
      return response?.profile ?? null;
      } catch {
        setSaveError(fr ? "La sauvegarde a échoué. Réessayez." : "Your changes could not be saved. Please try again.");
        return null;
      } finally {
        setSaving(false);
      }
    },
    [context, simpleEntry, declaredName, fr, trade],
  );

  const q = questions[index];
  const completion = completionOf(answers);

  async function commit(value: unknown) {
    if (!q) return;
    const next = { ...answers, [q.key]: value };
    setAnswers(next);
    setChipDraft("");
    void logFunnelEvent({
      event_type: "matching_field_completed",
      event_source: "app",
      current_path: "/entrepreneurs/profil",
      step: q.key,
      metadata: { completion: completionOf(next) },
    });
    const isLast = index >= questions.length - 1;
    // L'étape est enregistrée avec la réponse : reprise exacte au rechargement.
    const saved = await save(next, isLast, isLast ? index : index + 1);
    if (!saved) return;
    if (isLast) {
      setDone(true);
      void logFunnelEvent({
        event_type: "profile_completed",
        event_source: "app",
        current_path: "/entrepreneurs/profil",
        metadata: { completion: completionOf(next), audit_id: auditId },
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setIndex((i) => i + 1);
    }
  }

  const draftValid = Boolean(normalizeContractorEntry(declaredName, "name")) && !(declaredWebsite && !normalizeContractorEntry(declaredWebsite, "website"));

  /** Saves the confirmed dossier, then continues one question at a time. */
  async function confirmDraft(targetIndex?: number) {
    if (!draftValid) return;
    const description = declaredDescription.trim().slice(0, 600);
    const next = {
      ...answers,
      company_website: declaredWebsite ? normalizeContractorEntry(declaredWebsite, "website")?.website : '',
      company_description: description,
      company_identity_provenance: 'declared',
    };
    // A completed profile stays completed when only the dossier is re-confirmed.
    const saved = await save(next, done && targetIndex === undefined, index);
    if (!saved) return;
    setAnswers(next);
    if (description) setDescriptionSource("saved");
    try { sessionStorage.setItem("unpro_entry350_declared_name", declaredName.trim()); } catch { /* server draft remains */ }
    if (typeof targetIndex === "number") { setIndex(targetIndex); setDone(false); }
    setReviewed(true);
    void logFunnelEvent({ event_type: 'registration_step_company', token: '', suppress_prospect_ref: true, metadata: { surface: 'simple_profile', has_website: Boolean(declaredWebsite) } });
  }

  async function goToNextActivation() {
    if (activationRouting) return;
    setActivationRouting(true);
    setActivationError(null);

    let verifiedEntitlement: FreeServiceEntitlement | null = null;
    try {
      verifiedEntitlement = await getMyFreeServiceEntitlement();
      setFounderEntitlement(verifiedEntitlement);
      setEntitlementCheckFailed(false);
    } catch {
      setEntitlementCheckFailed(true);
      if (cameFromFounderSignup || hasFreeYear) {
        setActivationError(
          "Votre adhésion gratuite n'a pas pu être vérifiée. Réessayez : nous ne vous redirigerons pas vers un forfait payant par erreur.",
        );
        setActivationRouting(false);
        return;
      }
    }

    if (isActiveFreeServiceEntitlement(verifiedEntitlement)) {
      void logFunnelEvent({
        event_type: "onboarding_resumed",
        event_source: "app",
        contractor_id: verifiedEntitlement?.contractor_id,
        current_path: "/entrepreneurs/profil",
        step: "calendar_setup_offered",
        metadata: {
          membership_id: verifiedEntitlement?.membership_id,
          founder_end: verifiedEntitlement?.founder_end,
          free_offer: true,
        },
      });
      navigate(postMatchingProfileDestination(verifiedEntitlement));
      return;
    }

    if (cameFromFounderSignup) {
      setActivationError(
        "Aucune adhésion gratuite active n'a été confirmée pour ce compte. Revenez à l'inscription ou contactez-nous avant de choisir un forfait.",
      );
      setActivationRouting(false);
      return;
    }

    void logFunnelEvent({
      event_type: "plans_viewed",
      event_source: "app",
      current_path: "/entrepreneurs/profil",
      metadata: { audit_id: auditId, outreach_token: activationToken },
    });
    const params = new URLSearchParams(sp);
    if (businessName) params.set("entreprise", businessName);
    if (city) params.set("ville", city);
    if (trade) params.set("metier", trade);
    if (auditId) params.set("audit", auditId);
    if (auditToken) params.set("audit_token", auditToken);
    if (activationToken) params.set("t", activationToken);
    if (affiliateRef) params.set("ref", affiliateRef);
    for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
      const v = sp.get(k);
      if (v) params.set(k, v);
    }
    try {
      const destination = await resumeContractorActivation(businessName ?? null);
      navigate(destination
        ? `${destination}${destination === "/pro" || !params.size ? "" : `?${params.toString()}`}`
        : simpleEntry ? `/entrepreneurs/activation-350?${new URLSearchParams({ ...Object.fromEntries(params), activate: "1" }).toString()}` : `/entrepreneur/devis-personnalise?${params.toString()}`);
    } catch {
      setActivationError("Impossible de retrouver votre activation. Vos réponses sont conservées. Réessayez.");
      setActivationRouting(false);
    }
  }

  return (
    <div className={`${simpleEntry ? "alex-immersive" : "audit-gold"} min-h-[100dvh] bg-background text-foreground`}>
      <Helmet>
        <title>{fr ? "Compléter mon profil professionnel | UNPRO" : "Complete my professional profile | UNPRO"}</title>
        <meta name="robots" content="noindex" />
      </Helmet>

      {simpleEntry ? <header className="mx-auto flex w-full max-w-xl items-center px-4 pt-5 sm:px-6"><UnproLogo size={92} variant="primary" tone="dark" animated={false} /></header> : <AuditProHeader onAuditClick={() => navigate("/entrepreneurs/audit-ia")} />}

      <main className="mx-auto w-full max-w-xl px-4 pb-32 pt-8 sm:px-6">
        {/* Progression — préparation du profil IA UNPRO (jamais un score OpenAI) */}
        <div className="mb-6">
          <div className="flex items-baseline justify-between">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              {fr ? "Préparation du profil IA UNPRO" : "UNPRO AI profile readiness"}
            </p>
            <span className="text-[13px] font-bold tabular-nums text-foreground">{completion}%</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${completion}%` }}
            />
          </div>
          {businessName && (
            <p className="mt-2 text-[12.5px] text-muted-foreground">
              {[businessName, city, trade].filter(Boolean).join(" · ")}
            </p>
          )}
        </div>

        {/* Continuité de l'audit : l'entreprise analysée reste affichée. */}
        {audit && (
          <section className="mb-5 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-start gap-3">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
              <div className="min-w-0">
                <p className="text-[13.5px] font-bold text-foreground">
                  {fr ? "Nous continuons avec" : "Continuing with"}{" "}
                  {audit.business_name ?? (fr ? "votre entreprise" : "your business")}
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                  {[audit.city, audit.trade].filter(Boolean).join(" · ")}
                  {typeof audit.readiness_score === "number"
                    ? `${audit.city || audit.trade ? " · " : ""}${
                        fr ? "Score de votre audit" : "Your audit score"
                      } : ${audit.readiness_score}/100`
                    : ""}
                </p>
              </div>
            </div>
          </section>
        )}

        {!simpleEntry && !loading && !authRequired && !audit && !businessName && !cameFromFounderSignup && (
          <section className="mb-5 rounded-2xl border border-border bg-card p-4 text-[13px] text-muted-foreground">
            {fr
              ? "Aucun audit n'est rattaché à cette session. Vos réponses sont conservées, et vous pouvez lancer votre audit gratuit pour rattacher votre entreprise."
              : "No audit is linked to this session. Your answers are kept, and you can run your free audit to link your business."}
            <button
              type="button"
              onClick={() => navigate("/entrepreneurs/audit-ia")}
              className="ml-1 font-semibold text-primary underline-offset-2 hover:underline"
            >
              {fr ? "Lancer mon audit gratuit" : "Run my free audit"}
            </button>
          </section>
        )}

        {hasFreeYear && (
          <section className="mb-5 rounded-2xl border border-success/40 bg-[hsl(152_69%_31%/0.06)] p-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
              <div>
                <p className="text-[14px] font-bold text-foreground">
                  {fr ? "Inscription gratuite active" : "Free membership active"}
                </p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">
                  {fr
                    ? "0 $ aujourd'hui · aucune carte requise · 1 agenda inclus"
                    : "$0 today · no card required · 1 calendar included"}
                  {founderEntitlement?.founder_end
                    ? ` · ${fr ? "jusqu'au" : "until"} ${new Date(
                        founderEntitlement.founder_end,
                      ).toLocaleDateString(fr ? "fr-CA" : "en-CA", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}`
                    : ""}
                </p>
              </div>
            </div>
          </section>
        )}

        {entitlementCheckFailed && cameFromFounderSignup && (
          <section className="mb-5 rounded-2xl border border-amber-500/35 bg-amber-500/5 p-4 text-[13px] text-muted-foreground">
            La vérification de votre adhésion sera relancée avant l'étape suivante. Votre profil peut être complété normalement.
          </section>
        )}

        {saveError && <p role="alert" className="mb-4 text-sm text-destructive">{saveError}</p>}
        {authRequired ? (
          <section className="rounded-xl border border-border bg-card p-4 text-sm">
            <h1 className="font-semibold">{fr ? "Reprendre votre profil" : "Resume your profile"}</h1>
            <p className="mt-2 text-muted-foreground">{fr ? "Connectez-vous pour retrouver votre profil et vos réponses enregistrées." : "Sign in to resume your profile and saved answers."}</p>
            <Button className="mt-3 min-h-11" onClick={() => openAuthOverlay({
              label: fr ? "Reprendre votre profil" : "Resume your profile",
              returnPath: window.location.pathname + window.location.search,
            })}>{fr ? "Se connecter pour continuer" : "Sign in to continue"}</Button>
          </section>
        ) : loadError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
            <p className="font-semibold text-destructive">{fr ? "Votre progression n’a pas été perdue." : "Your progress has been kept."}</p>
            <p className="mt-1 text-muted-foreground">{loadError}</p>
            <Button className="mt-3" variant="outline" onClick={() => window.location.reload()}>
              {fr ? "Réessayer" : "Try again"}
            </Button>
          </div>
        ) : loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {fr ? "Reprise de votre profil…" : "Resuming your profile…"}
          </div>
        ) : simpleEntry && !reviewed ? (
          <section className="space-y-5" data-testid="profile-draft-review">
            <h1 className="text-2xl font-semibold">{fr ? "Votre profil UNPRO" : "Your UNPRO profile"}</h1>
            <p className="text-sm text-muted-foreground">{fr ? "Confirmez le nom de votre entreprise, puis précisez les projets qui vous intéressent." : "Confirm your business name, then tell us which projects interest you."}</p>
            <div><label htmlFor="draft-company" className="mb-2 block text-sm">{fr ? "Entreprise" : "Business"}</label><Input id="draft-company" value={declaredName} maxLength={160} onChange={event => setDeclaredName(event.target.value)} /></div>
            <div><label htmlFor="draft-website" className="mb-2 block text-sm">{fr ? "Site Web" : "Website"}</label><Input id="draft-website" inputMode="url" value={declaredWebsite} onChange={event => setDeclaredWebsite(event.target.value)} /></div>
            <div>
              <label htmlFor="draft-description" className="mb-2 block text-sm">{fr ? "Description de l'entreprise" : "Business description"}</label>
              <Textarea id="draft-description" rows={3} maxLength={600} value={declaredDescription} onChange={event => { setDeclaredDescription(event.target.value); setDescriptionSource("saved"); }} placeholder={fr ? "Ce que vous faites, pour qui, et ce qui vous distingue." : "What you do, for whom, and what sets you apart."} />
              {descriptionSource === "account" && <p className="mt-1 text-xs text-muted-foreground">{fr ? "Reprise de votre compte UNPRO · à confirmer" : "From your UNPRO account · to confirm"}</p>}
            </div>
            <dl className="space-y-2 text-sm">{DOSSIER_KEYS.map(key => {
              const filled = Array.isArray(answers[key]) && (answers[key] as string[]).length > 0;
              const qIndex = questions.findIndex(item => item.key === key);
              return <div key={key} className="flex items-start justify-between gap-3 border-b border-border py-2"><div className="min-w-0"><dt className="font-medium">{key === 'services_wanted' ? (fr ? 'Travaux souhaités' : 'Preferred work') : key === 'services_refused' ? (fr ? 'Travaux à éviter' : 'Work to avoid') : (fr ? 'Territoires' : 'Service areas')}</dt><dd className="mt-1 break-words text-muted-foreground">{filled ? `${(answers[key] as string[]).join(', ')} · ${fr ? 'Déclaré' : 'Declared'}` : (fr ? 'À compléter' : 'Pending')}</dd></div>{qIndex >= 0 && <Button type="button" variant="outline" size="sm" className="min-h-11 shrink-0" disabled={saving || !draftValid} onClick={() => void confirmDraft(qIndex)}>{filled ? (fr ? 'Modifier' : 'Edit') : (fr ? 'Compléter' : 'Complete')}</Button>}</div>;
            })}</dl>
            <Button disabled={saving || !draftValid} className="h-auto min-h-12 w-full whitespace-normal" onClick={() => void confirmDraft()}>{saving ? (fr ? 'Sauvegarde…' : 'Saving…') : (fr ? 'Confirmer et compléter mon profil' : 'Confirm and complete my profile')}</Button>
            <ClaraWorkPanel fr={fr} draft={draftMeta ?? { savedAt: null, status: null, completedAt: null, missingKeys: null, website: normalizeContractorEntry(declaredWebsite, "website")?.website || null, trade }} />
          </section>
        ) : done ? (
          <div className="space-y-4">
            <section className="rounded-[24px] border border-success/40 bg-[hsl(152_69%_31%/0.06)] p-5 shadow-sm sm:p-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-card px-2.5 py-1 text-[11.5px] font-semibold text-success">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                {fr ? "Profil complété" : "Profile completed"}
              </span>
              <h1 className="mt-3 text-[26px] font-bold leading-tight text-foreground">
                {fr ? "Votre profil est prêt pour UNPRO" : "Your profile is ready for UNPRO"}
              </h1>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
                {fr
                  ? "Vos services, territoires et disponibilités sont maintenant structurés. Votre profil décrit les projets qui correspondent à votre entreprise."
                  : "Your services, territories and availability are now structured. Your profile describes the projects that fit your business."}
              </p>
              {!simpleEntry && <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
                {fr
                  ? "UNPRO ne garantit ni position ni recommandation dans ChatGPT. Aucune plateforme d'IA ne vend de classement."
                  : "UNPRO guarantees no placement or recommendation in ChatGPT. No AI platform sells ranking."}
              </p>}
            </section>

            {simpleEntry && <PresencePreview fr={fr} name={declaredName.trim() || businessName || ""} website={declaredWebsite} city={city} trade={trade} answers={answers} />}
            {simpleEntry && <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => setReviewed(false)}>{fr ? "Modifier mon dossier" : "Edit my dossier"}</Button>}
            {simpleEntry && !hasFreeYear && !cameFromFounderSignup && guaranteeOffer && <section className="border-y border-border py-5 text-sm" data-testid="profile-guarantee-offer"><h2 className="text-lg font-semibold">{GUARANTEE_COPY.headline}</h2><p className="mt-2 font-semibold">{GUARANTEE_COPY.conditions}</p><ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">{GUARANTEE_COPY.details.map((d) => <li key={d}>{d}</li>)}</ul></section>}
            {simpleEntry && !hasFreeYear && !cameFromFounderSignup && !guaranteeOffer && <section className="border-y border-border py-5 text-sm" data-testid="profile-activation-offer"><ActivationDailyPrice lang={fr ? "fr" : "en"} className="mb-4" /><h2 className="text-lg font-semibold">{fr ? "Profil + 12 mois de présence IA sur UNPRO" : "Profile + 12 months of UNPRO AI presence"}</h2><p className="mt-2 font-semibold">{fr ? "Activation de base : 350 $ CA + taxes, payable en un versement." : "Base activation: CAD350 + taxes, paid in one instalment."}</p><p className="mt-2" data-testid="profile-activation-appointments">{fr ? "Rendez-vous inclus dans l'activation de base : aucun." : "Appointments included in the base activation: none."}</p><p className="mt-2 text-muted-foreground">{fr ? "Une promotion ou un droit déjà accordé à votre compte est confirmé et affiché avant le paiement. Les options de rendez-vous restent distinctes." : "Any promotion or entitlement already granted to your account is confirmed and shown before payment. Appointment options remain separate."}</p></section>}
            {simpleEntry && <ClaraWorkPanel fr={fr} draft={draftMeta ?? { savedAt: null, status: null, completedAt: null, missingKeys: null, website: normalizeContractorEntry(declaredWebsite, "website")?.website || null, trade }} />}
            {!simpleEntry && <HowItWorksBlock lang={fr ? "fr" : "en"} />}

            <Button
              onClick={() => void goToNextActivation()}
              disabled={activationRouting}
              size="lg"
              className="h-14 w-full rounded-2xl border-0 text-[15px] font-bold hover:text-primary-foreground"
            >
              {activationRouting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                  {fr ? "Vérification…" : "Checking…"}
                </>
              ) : (
                <>
                  {hasFreeYear
                    ? fr
                      ? "Connecter mon agenda inclus"
                      : "Connect my included calendar"
                    : fr
                      ? "Voir mon activation UNPRO"
                      : "See my UNPRO activation"}
                  <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
                </>
              )}
            </Button>
            {activationError && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-[13px]">
                <p className="font-medium text-destructive">{activationError}</p>
                <button
                  type="button"
                  onClick={() => void goToNextActivation()}
                  className="mt-2 font-semibold text-primary underline-offset-2 hover:underline"
                >
                  Réessayer la vérification
                </button>
              </div>
            )}
          </div>
        ) : q ? (
          <div>
          {simpleEntry && <Button variant="link" className="mb-3" onClick={() => setReviewed(false)}>{fr ? "Revoir mon brouillon" : "Review my draft"}</Button>}
          <QuestionCard
            key={q.key}
            q={q}
            fr={fr}
            value={answers[q.key]}
            chipDraft={chipDraft}
            setChipDraft={setChipDraft}
            saving={saving}
            index={index}
            total={questions.length}
            onBack={index > 0 ? () => setIndex((i) => i - 1) : undefined}
            onCommit={commit}
          />
          </div>
        ) : null}
      </main>
    </div>
  );
}

function resolvedTrade(value: string | null | undefined): string | null {
  return value ?? null;
}

/** Server row → panel evidence. Unknown shapes stay unknown (null), never zero. */
function draftEvidenceOf(profile: Record<string, unknown>, trade: string | null): DraftEvidence {
  const answers = (profile.answers ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  return {
    savedAt: str(profile.updated_at) ?? str(profile.created_at),
    status: str(profile.status),
    completedAt: str(profile.completed_at),
    missingKeys: Array.isArray(profile.missing_matching_fields) ? (profile.missing_matching_fields as unknown[]).filter((k): k is string => typeof k === "string") : null,
    website: str(answers.company_website),
    trade,
  };
}

function isFilled(v: unknown): boolean {
  if (v === null || v === undefined) return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "string") return v.trim().length > 0;
  return true;
}

function QuestionCard({
  q,
  fr,
  value,
  chipDraft,
  setChipDraft,
  saving,
  index,
  total,
  onBack,
  onCommit,
}: {
  q: MatchingQuestion;
  fr: boolean;
  value: unknown;
  chipDraft: string;
  setChipDraft: (v: string) => void;
  saving: boolean;
  index: number;
  total: number;
  onBack?: () => void;
  onCommit: (v: unknown) => void;
}) {
  const [multi, setMulti] = useState<string[]>(Array.isArray(value) ? (value as string[]) : []);
  const [chips, setChips] = useState<string[]>(Array.isArray(value) ? (value as string[]) : []);

  const label = fr ? q.label : q.label_en;
  const help = fr ? q.help : q.help_en;

  return (
    <section className="rounded-[24px] border border-border bg-card p-5 shadow-sm sm:p-7">
      <p className="text-[11.5px] uppercase tracking-wide text-muted-foreground">
        {fr ? "Question" : "Question"} {index + 1}/{total}
      </p>
      <h1 className="mt-1.5 text-[22px] font-bold leading-tight text-foreground">{label}</h1>
      {help && <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{help}</p>}

      <div className="mt-5 space-y-2.5">
        {q.kind === "single" &&
          (q.options ?? []).map((o) => (
            <button
              key={o.value}
              type="button"
              disabled={saving}
              onClick={() => onCommit(o.value)}
              className="flex w-full items-center justify-between rounded-2xl border border-border bg-card px-4 py-4 text-left text-[15px] font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-secondary disabled:opacity-60"
            >
              {fr ? o.label : o.label_en}
              <ArrowRight className="h-4 w-4 text-muted-foreground" aria-hidden />
            </button>
          ))}

        {q.kind === "multi" && (
          <>
            {(q.options ?? []).map((o) => {
              const on = multi.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() =>
                    setMulti((m) => (on ? m.filter((x) => x !== o.value) : [...m, o.value]))
                  }
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-4 text-left text-[15px] font-medium transition-colors ${
                    on
                      ? "border-primary/60 bg-secondary text-foreground"
                      : "border-border bg-card text-foreground hover:border-primary/40"
                  }`}
                >
                  {fr ? o.label : o.label_en}
                  {on && <Check className="h-4 w-4 text-success" aria-hidden />}
                </button>
              );
            })}
            <Button
              disabled={multi.length === 0 || saving}
              onClick={() => onCommit(multi)}
              size="lg"
              className="gold-btn mt-2 h-12 w-full rounded-2xl border-0 font-bold hover:text-primary-foreground"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : fr ? "Continuer" : "Continue"}
            </Button>
          </>
        )}

        {q.kind === "chips" && (
          <>
            <div className="flex gap-2">
              <Input
                value={chipDraft}
                onChange={(e) => setChipDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && chipDraft.trim()) {
                    e.preventDefault();
                    setChips((c) => [...c, chipDraft.trim()]);
                    setChipDraft("");
                  }
                }}
                placeholder={q.placeholder}
                className="h-12 rounded-2xl text-[16px]"
              />
              <Button
                type="button"
                variant="outline"
                className="h-12 shrink-0 rounded-2xl"
                onClick={() => {
                  if (!chipDraft.trim()) return;
                  setChips((c) => [...c, chipDraft.trim()]);
                  setChipDraft("");
                }}
              >
                <Plus className="h-4 w-4" aria-hidden />
              </Button>
            </div>
            {chips.length > 0 && (
              <ul className="flex flex-wrap gap-2 pt-1">
                {chips.map((c, i) => (
                  <li key={`${c}-${i}`}>
                    <button
                      type="button"
                      onClick={() => setChips((prev) => prev.filter((_, j) => j !== i))}
                      className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-secondary px-3 py-1.5 text-[13px] font-medium text-foreground"
                    >
                      {c}
                      <X className="h-3 w-3 text-muted-foreground" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              disabled={chips.length === 0 || saving}
              onClick={() => onCommit(chips)}
              size="lg"
              className="gold-btn mt-2 h-12 w-full rounded-2xl border-0 font-bold hover:text-primary-foreground"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : fr ? "Continuer" : "Continue"}
            </Button>
          </>
        )}
      </div>

      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground underline underline-offset-4"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {fr ? "Retour" : "Back"}
        </button>
      )}
    </section>
  );
}
