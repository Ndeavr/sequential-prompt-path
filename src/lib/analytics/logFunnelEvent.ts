/**
 * UNPRO — Contractor Funnel Event Logger (append-only)
 * Every capture point (SMS, landing, onboarding, checkout, activation) MUST call this.
 * Never overwrites — one row per event.
 */
import { supabase } from "@/integrations/supabase/client";
import { readAttribution } from "@/config/contractorFunnel";
import { isEmbedPath } from "@/features/connect/embedPath";

export type FunnelEventType =
  | "call_cta_clicked"
  | "sms_queued"
  | "sms_sent"
  | "sms_delivered"
  | "sms_failed"
  | "sms_clicked"
  | "landing_view"
  | "registration_started"
  | "registration_step_company"
  | "registration_step_services"
  | "registration_step_territories"
  | "registration_step_reviews"
  | "registration_step_pricing"
  | "registration_completed"
  | "stripe_checkout_started"
  | "stripe_checkout_opened"
  | "stripe_payment_success"
  | "stripe_payment_failed"
  | "activation_started"
  | "activation_completed"
  // Landing "Visibilité IA pour entrepreneurs" (/visibilite-ia-entrepreneurs)
  | "ai_visibility_page_view"
  | "ai_visibility_cta_hero"
  | "ai_visibility_call_click"
  | "ai_visibility_form_start"
  | "ai_visibility_form_error"
  | "ai_visibility_form_submitted"
  | "ai_visibility_cta_final"
  // Parcours « trouvé par l'IA et UNPRO » (audit → profil de matching → forfaits)
  | "ai_audit_viewed"
  | "company_recognized"
  | "profile_started"
  | "matching_field_completed"
  | "profile_completed"
  | "plans_viewed"
  | "checkout_started"
  | "payment_completed"
  | "recommendation_eligible"
  // Parcours canonique P0 (activation entrepreneur sans paiement)
  | "cta_click"
  | "auth_started"
  | "otp_sent"
  | "otp_verified"
  | "auth_completed"
  | "contractor_account_created"
  | "offer_eligible"
  | "activation_link_opened"
  | "activation_page_viewed"
  | "activation_page_rendered"
  | "activation_cta_clicked"
  | "otp_requested"
  | "account_created"
  | "profile_claimed"
  | "onboarding_started"
  | "onboarding_completed"
  | "profile_activated"
  | "activation_error"
  | "contractor_profile_created"

  // Parcours « 1 an gratuit » — entreprises de services résidentiels locaux
  | "prospect_qualified"
  | "outreach_sent"
  | "outreach_delivered"
  | "landing_viewed"
  | "claim_cta_clicked"
  | "profile_enrichment_started"
  | "profile_enrichment_completed"
  | "calendar_connected"
  | "recommendation_ready"
  | "free_year_entitlement_created"
  | "free_year_unavailable"
  | "free_activation_started"

  // Parcours entrepreneur — points d'abandon mesurables (une seule table)
  | "home_contractor_click"
  | "contractor_analysis_started"
  | "contractor_analysis_completed"
  | "contractor_goals_completed"

  // Calculateur de rénovation (propriétaires) — /calculateur-renovation
  | "estimator_view"
  | "estimator_category_selected"
  | "estimator_details_completed"
  | "estimator_result_viewed"
  | "estimator_save_started"
  | "estimator_clara_clicked"
  | "otp_completed"
  | "project_created"
  | "matching_started"
  | "booking_clicked"
  | "video_started"
  | "video_completed"

  | "onboarding_resumed"
  | "free_offer_accepted"
  | "plan_requested"
  // Entrée affiliée /:slug — échec de lecture (jamais silencieux)
  | "affiliate_entry_lookup_failed"
  // Offre de repli — crédit UNPRO 350 $
  | "fallback_350_shown"
  | "fallback_350_clicked"
  | "entry_350_shown"
  | "entry_350_clicked"
  | "entry_350_checkout_failed"
  | "fallback_350_checkout_created"
  | "fallback_350_payment_success"
  | "fallback_350_payment_failed"
  | "fallback_350_declined"
  | "sales_team_page_view"
  | "sales_team_step"
  | "sales_team_submitted"
  | "sales_team_shared"
  // Recrutement représentants (/carrieres/representants-construction) — jamais vente.
  // /plus-de-contrats — attribution facebook_public_requests.
  | "pdc_page_view"
  | "pdc_cta_clicked"
  | "rep_page_view"
  | "rep_cta_clicked"
  | "rep_form_started"
  | "rep_form_error"
  | "rep_application_submitted"
  | "rep_contractor_cta_clicked"
  // « Montrez vos réalisations » (palier gratuit) — jamais compté comme vente.
  // project_submitted / project_approved sont écrits côté serveur (RPC).
  | "project_form_started"
  | "minimal_account_created"
  | "project_submitted"
  | "project_approved"
  | "project_viewed"
  | "owner_interest"
  // Swipe d'inspiration (accueil) — signaux d'intérêt, jamais RDV ni vente.
  | "swipe_passed"
  | "swipe_liked"
  | "open_clara_from_project"
  | "inspiration_sort_changed"
  | "photo_type_set"
  | "activation_checkout_started"
  | "appointment_plan_interest"
  // Landing /entrepreneurs/realisations — points d'abandon (jamais vente).
  // Le paiement confirmé est écrit UNIQUEMENT par le webhook Stripe signé
  // (`entry_350_payment_success`); aucun type client ne peut le simuler.
  | "photo_selected"
  | "mandate_preferences_saved"
  | "free_project_submitted"
  | "moderation_pending"
  | "upgrade_viewed"
  | "paid";

export type FunnelEventSource =
  | "twilio"
  | "resend"
  | "stripe"
  | "app"
  | "webhook"
  | "edge";

export interface LogFunnelEventInput {
  event_type: FunnelEventType;
  event_source?: FunnelEventSource;
  contractor_id?: string | null;
  phone?: string | null;
  email?: string | null;
  current_path?: string | null;
  step?: string | null;
  metadata?: Record<string, unknown>;
  /**
   * Attribution explicite : indispensable quand le jeton vit dans le CHEMIN
   * (`/unpro/activate/:token`) et non dans les paramètres d'URL.
   */
  prospect_id?: string | null;
  token?: string | null;
  /** Omit inherited non-UUID prospect refs from this event\'s metadata. */
  suppress_prospect_ref?: boolean;
  /** Marque explicitement l'événement comme QA/test (exclu des vues de production). */
  is_test?: boolean;
  /**
   * Clé d'idempotence. L'index unique partiel
   * `contractor_funnel_events_dedupe_key_uidx` garantit qu'un rejeu (webhook
   * fournisseur, nouvelle tentative réseau) ne crée jamais un doublon.
   */
  dedupe_key?: string | null;
}

/** Écriture refusée conservée en mémoire pour un état de reprise explicite. */
export interface FunnelEventFailure {
  event_type: string;
  message: string;
  at: string;
}

const failures: FunnelEventFailure[] = [];

/** Échecs d'écriture observés depuis le chargement de la page (jamais silencieux). */
export function getFunnelEventFailures(): FunnelEventFailure[] {
  return [...failures];
}

export function clearFunnelEventFailures(): void {
  failures.length = 0;
}


const ATTRIBUTION_KEY = "unpro_funnel_attribution";

/** Une colonne uuid n'accepte qu'un uuid : toute autre référence part en métadonnées. */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Attribution première-touche : capturée une fois, conservée pour toute la session. */
export function getFunnelAttribution(): Record<string, string> {
  try {
    const stored = sessionStorage.getItem(ATTRIBUTION_KEY);
    const current = readAttribution();
    if (stored) {
      const parsed = JSON.parse(stored) as Record<string, string>;
      // Une nouvelle arrivée attribuée écrase seulement si la session n'avait rien.
      if (Object.keys(parsed).length > 0) return parsed;
    }
    if (Object.keys(current).length > 0) {
      sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(current));
    }
    return current;
  } catch {
    return {};
  }
}

/** Vrai si la session est marquée QA (jamais comptée dans les vues de production). */
export function isQaSession(): boolean {
  try {
    if (sessionStorage.getItem("unpro_qa_session") === "1") return true;
    const params = new URLSearchParams(window.location.search);
    if (params.get("qa") === "1") {
      sessionStorage.setItem("unpro_qa_session", "1");
      return true;
    }
  } catch { /* noop */ }
  return false;
}

let sessionIdCache: string | null = null;
function getSessionId(): string {
  if (sessionIdCache) return sessionIdCache;
  try {
    const key = "unpro_funnel_session_id";
    const stored = sessionStorage.getItem(key);
    if (stored) {
      sessionIdCache = stored;
      return stored;
    }
    const id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
    sessionIdCache = id;
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function getDevice(): string {
  try {
    const w = window.innerWidth;
    if (w < 768) return "mobile";
    if (w < 1024) return "tablet";
    return "desktop";
  } catch {
    return "unknown";
  }
}

/** Enregistre un échec d'écriture : jamais avalé en silence. */
function recordFailure(event_type: string, message: string) {
  failures.push({ event_type, message, at: new Date().toISOString() });
  if (failures.length > 50) failures.shift();
  // eslint-disable-next-line no-console
  console.error("[logFunnelEvent] écriture refusée", event_type, message);
}

/**
 * Motif interne : trafic qui ne doit jamais compter comme demande réelle.
 * Résolu côté serveur (compte admin, acteur interne enregistré) ou par la
 * session QA explicite. Jamais deviné, jamais supprimé — seulement marqué.
 */
const internalCache = new Map<string, string | null>();

export async function resolveInternalReason(
  userId: string | null,
): Promise<string | null> {
  if (isQaSession()) return "qa_session";
  if (!userId) return null;
  if (internalCache.has(userId)) return internalCache.get(userId) ?? null;

  let reason: string | null = null;
  try {
    const { data: isAdmin } = await supabase.rpc("has_role" as never, {
      _user_id: userId,
      _role: "admin",
    } as never);
    if (isAdmin === true) reason = "admin_account";

    if (!reason) {
      const { data } = await supabase
        .from("funnel_internal_actors")
        .select("reason")
        .eq("user_id", userId)
        .eq("is_active", true)
        .maybeSingle();
      const row = data as { reason?: string } | null;
      if (row?.reason) reason = row.reason;
    }
  } catch {
    reason = null;
  }
  internalCache.set(userId, reason);
  return reason;
}

/**
 * Fire-and-forget côté UX (ne lance jamais), mais TOUTE écriture refusée est
 * enregistrée et exposée via `getFunnelEventFailures()`.
 */
export async function logFunnelEvent(input: LogFunnelEventInput): Promise<void> {
  // UNPRO Connect: a calculator shown on another website never feeds the funnel.
  if (typeof window !== "undefined" && isEmbedPath(window.location.pathname)) return;
  try {
    const { data: { user } } = await supabase.auth.getUser();
    const internalReason = await resolveInternalReason(user?.id ?? null);
    const currentPath =
      input.current_path ??
      (typeof window !== "undefined" ? window.location.pathname + window.location.search : null);

    const attribution = getFunnelAttribution();

    // `prospect_id` est une colonne uuid : une référence non-uuid (lien SMS
    // raccourci, identifiant partenaire) ne doit JAMAIS faire échouer
    // l'événement — elle est conservée dans les métadonnées.
    const rawProspect =
      input.prospect_id ?? attribution.prospect_id ?? attribution.prospect ?? null;
    const prospectId = rawProspect && UUID_RE.test(rawProspect) ? rawProspect : null;
    const prospectRef = rawProspect && !prospectId && !input.suppress_prospect_ref ? rawProspect : null;

    const { error } = await supabase.from("contractor_funnel_events").insert({
      dedupe_key: input.dedupe_key ?? null,
      prospect_id: prospectId,
      token: input.token ?? attribution.token ?? attribution.t ?? null,

      affiliate_code: attribution.aff ?? attribution.affiliate ?? attribution.ref ?? null,
      utm_source: attribution.utm_source ?? null,
      utm_medium: attribution.utm_medium ?? null,
      utm_campaign: attribution.utm_campaign ?? null,
      is_test: input.is_test ?? isQaSession(),
      internal_reason: internalReason,
      session_id: getSessionId(),
      user_id: user?.id ?? null,
      contractor_id: input.contractor_id ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      event_type: input.event_type,
      event_source: input.event_source ?? "app",
      step: input.step ?? input.event_type,
      current_path: currentPath,
      metadata: prospectRef
        ? { ...(input.metadata ?? {}), prospect_ref: prospectRef }
        : (input.metadata ?? {}),
      source: input.event_source ?? "app",
      device: getDevice(),
    } as never);

    if (error) {
      // 23505 = rejeu idempotent d'un même `dedupe_key` : comportement voulu.
      const duplicate = error.code === "23505";
      if (!duplicate) recordFailure(input.event_type, `${error.code ?? "?"}: ${error.message}`);
    }
  } catch (e) {
    recordFailure(input.event_type, e instanceof Error ? e.message : String(e));
  }
}
