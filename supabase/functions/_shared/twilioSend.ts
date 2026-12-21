// PROTECTED — Single canonical Twilio sender. ALL outbound SMS must route through sendSms().
// Writes a full audit row to sms_events_v2 before/after the Twilio call so we never lose visibility.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { validateBeforeSend } from "./smsGuard.ts";
import { assertSendAllowed, isFounderModeActive } from "./sendWindow.ts";
import { classifyMessage } from "./smsMessageClass.ts";
import { assertCommercialOutreachAllowed, isTransactionalMessageType } from "./outreachGate.ts";
import { validateSmsBody } from "./smsGreeting.ts";
import { prepareColdOutreachSms, smsSegmentInfo, toGsm7 } from "./smsEncoding.ts";

// Map sendSms message_type to the central send-window MessageClass.
const TWILIO_ACCOUNT_SID = Deno.env.get("TWILIO_ACCOUNT_SID") ?? "";
const TWILIO_AUTH_TOKEN = Deno.env.get("TWILIO_AUTH_TOKEN") ?? "";
// Disable MessagingServiceSid path: we must enforce a specific QC sender.
const TWILIO_MESSAGING_SERVICE_SID = "";
// CANONICAL production sender. Hard-coded so a misconfigured env var cannot
// silently fall back to the US (574) number with messaging disabled.
const CANONICAL_FROM_NUMBER = "+14503286776";
const TWILIO_FROM_NUMBER = (Deno.env.get("TWILIO_FROM_NUMBER") ?? "").trim();
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
// Lovable connector-gateway fallback (used when direct creds absent)
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY") ?? "";
const TWILIO_API_KEY = Deno.env.get("TWILIO_API_KEY") ?? "";
const SMS_STATUS_CALLBACK_SECRET = Deno.env.get("SMS_STATUS_CALLBACK_SECRET") ?? "";
const GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio";

const STATUS_CALLBACK_URL = `${SUPABASE_URL}/functions/v1/twilio-status-v2`;
const SIGNED_STATUS_CALLBACK_URL = SMS_STATUS_CALLBACK_SECRET
  ? `${STATUS_CALLBACK_URL}?token=${encodeURIComponent(SMS_STATUS_CALLBACK_SECRET)}`
  : "";
const TWILIO_MESSAGE_BASE = TWILIO_ACCOUNT_SID
  ? `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages`
  : "";

export type SendSmsInput = {
  to: string;
  body: string;
  message_type: "onboarding" | "reengagement" | "outreach" | "otp" | "founder" | "test" | "other" | string;
  template_key?: string;
  lead_id?: string;
  prospect_id?: string;
  contractor_id?: string;
  campaign_id?: string;
  /** 80/20 allocation of the shared daily cap: free-offer invitations vs paid 350 lane. */
  offer_lane?: "paid" | "free";
  metadata?: Record<string, unknown>;
  attempt_number?: number;
  /**
   * Strict admin override — ONLY passed by admin/test edge functions.
   * When true AND destination is in ADMIN_SMS_ALLOWLIST, smsGuard bypasses
   * mobile-enforcement Lookup and returns phone_type=mobile_override.
   * Never set by production prospect outreach paths.
   */
  strict_admin_override?: boolean;
  /**
   * Admin-only escape hatch: completely bypasses smsGuard (opt-out and prospect
   * mobile-enforcement Lookup). Requires `strict_admin_override: true`. Used
   * exclusively by `sms-admin-test` so a Twilio health probe never depends on
   * a prospect's `phone_type` value. `to` MUST already be E.164 formatted.
   */
  bypass_guard?: boolean;
  /**
   * Transactional customer notice (own booking, number supplied by the customer). Honoured only for a
   * transactional message type; see smsGuard: opt-out, suppression and explicit non-mobile still refuse.
   */
  customer_transactional?: boolean;
  /**
   * The text carries private links: the journal keeps `log_preview` (or nothing) instead of the text,
   * and the provider's echo of the text is dropped from stored responses.
   */
  private_body?: boolean;
  log_preview?: string;
};

export type SendSmsResult = {
  event_id: string;
  status: string;
  twilio_sid: string | null;
  error_code?: string;
  error_message?: string;
};

async function hashBody(body: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  return Array.from(new Uint8Array(buf)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sendSms(input: SendSmsInput): Promise<SendSmsResult> {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Send-window gate (skipped for transactional, OTP, founder bypass).
  const messageClass = classifyMessage(input.message_type, input.template_key);

  // P0 2026-10-12 — final body validation BEFORE any other gate or provider
  // call. Applies to every caller (old templates, LLM output, workers).
  // Logs issue codes + body hash only (no phone, no body text).
  const bodyCheck = validateSmsBody(input.body, { commercial: !isTransactionalMessageType(input.message_type) });
  if (!bodyCheck.ok) {
    const reason = `invalid_body:${bodyCheck.issues.join(",")}`;
    const { data: inv } = await supabase.from("sms_events_v2").insert({
      lead_id: input.lead_id ?? null,
      contractor_id: input.contractor_id ?? null,
      campaign_id: input.campaign_id ?? null,
      template_key: input.template_key ?? null,
      message_type: input.message_type,
      raw_phone: null,
      normalized_phone: null,
      from_number: TWILIO_FROM_NUMBER || null,
      message_preview: null,
      body_hash: await hashBody(String(input.body ?? "")),
      attempt_number: input.attempt_number ?? 1,
      status: "blocked",
      error_code: reason,
      error_message: "Envoi bloqué : message invalide (salutation vide, placeholder ou affirmation non vérifiée).",
      status_callback_url: STATUS_CALLBACK_URL,
      metadata: { prospect_id: input.prospect_id ?? null, body_issues: bodyCheck.issues },
    }).select("id").maybeSingle();
    return { event_id: inv?.id ?? "", status: "blocked", twilio_sid: null, error_code: reason };
  }

  // GSM-7 provider copy (original text stays stored untouched). Commercial texts are converted
  // only when needed; cold outreach must fit ONE 160-septet segment including identity,
  // opt-out and URL, otherwise it is rejected (never truncated).
  const isCommercial = !isTransactionalMessageType(input.message_type);
  let sendBody = input.body;
  let encodingMeta: Record<string, unknown> = {};
  if (isCommercial && messageClass === "prospection") {
    const cold = prepareColdOutreachSms(input.body);
    encodingMeta = { septets: cold.septets, segments: cold.segments, transliterated: cold.transliterated };
    if (!cold.ok) {
      const reason = `cold_sms_rejected:${cold.issues.join(",")}`;
      const { data: rej } = await supabase.from("sms_events_v2").insert({
        lead_id: input.lead_id ?? null, contractor_id: input.contractor_id ?? null, campaign_id: input.campaign_id ?? null,
        template_key: input.template_key ?? null, message_type: input.message_type, raw_phone: null, normalized_phone: null,
        from_number: TWILIO_FROM_NUMBER || null, message_preview: null, body_hash: await hashBody(input.body),
        attempt_number: input.attempt_number ?? 1, status: "blocked", error_code: reason,
        error_message: "Envoi bloqué : SMS de prospection hors limite d'un segment GSM-7 (identification, STOP et lien inclus).",
        status_callback_url: STATUS_CALLBACK_URL,
        metadata: { prospect_id: input.prospect_id ?? null, sms_encoding: encodingMeta, issues: cold.issues },
      }).select("id").maybeSingle();
      return { event_id: rej?.id ?? "", status: "blocked", twilio_sid: null, error_code: reason };
    }
    sendBody = cold.send_body;
  } else if (isCommercial) {
    const conv = toGsm7(input.body);
    if (conv.gsm7) sendBody = conv.text;
    encodingMeta = { ...smsSegmentInfo(sendBody), transliterated: conv.gsm7 && conv.changed };
  }

  // P0 fail-closed kill switch — prospection/follow-up may never reach a
  // provider while OUTREACH_ENABLED is false, missing or unreadable.
  // Transactional traffic (OTP, admin test, founder alert) is unaffected.
  // Admin monitoring test (caller enforces admin role + admin whitelist):
  // never tied to a prospect/lead, so it is not prospection.
  const isAdminMonitoringTest = input.message_type === "test" &&
    input.strict_admin_override === true && input.bypass_guard === true &&
    !input.prospect_id && !input.lead_id && !input.campaign_id;
  if (!isTransactionalMessageType(input.message_type) && !isAdminMonitoringTest) {
    const gate = await assertCommercialOutreachAllowed(supabase as any);
    if (!gate.allowed) {
      const body_hash_gate = await hashBody(input.body);
      const { data: gated } = await supabase
        .from("sms_events_v2")
        .insert({
          lead_id: input.lead_id ?? null,
          contractor_id: input.contractor_id ?? null,
          campaign_id: input.campaign_id ?? null,
          template_key: input.template_key ?? null,
          message_type: input.message_type,
          raw_phone: input.to,
          normalized_phone: input.to,
          from_number: TWILIO_FROM_NUMBER || null,
          message_preview: input.body.slice(0, 160),
          body_hash: body_hash_gate,
          attempt_number: input.attempt_number ?? 1,
          status: "blocked_outreach_disabled",
          error_code: gate.reason,
          error_message: "Envoi bloqué : interrupteur global de prospection désactivé.",
          status_callback_url: STATUS_CALLBACK_URL,
          metadata: { ...(input.metadata ?? {}), prospect_id: input.prospect_id ?? null, outreach_gate: gate },
        })
        .select("id")
        .maybeSingle();
      return {
        event_id: gated?.id ?? "",
        status: "blocked_outreach_disabled",
        twilio_sid: null,
        error_code: gate.reason,
        error_message: "Envoi bloqué : interrupteur global de prospection désactivé.",
      };
    }
  }

  // Hard compliance gate (Yan 2026-10-06): every commercial SMS needs a
  // stored, valid, unexpired lawful-contact basis for this exact number,
  // with source URL + retrieval timestamp, and no refusal statement.
  // Fail-closed: unreadable evidence never reaches the provider.
  if (!isTransactionalMessageType(input.message_type) && !isAdminMonitoringTest) {
    const { data: ev, error: evErr } = await supabase
      .from("casl_consent_evidence")
      .select("id, lawful_basis, source_url, retrieved_at, expires_at, refusal_statement_found")
      .in("destination_type", ["phone_sms", "phone"])
      .in("destination_normalized", [input.to, input.to.replace(/\D/g, ""), input.to.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")])
      .eq("is_valid", true)
      // Auto-captured evidence is not a legal review: require a human reviewer decision.
      .not("reviewer_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const okEvidence = !evErr && ev && ev.lawful_basis && ev.source_url && ev.retrieved_at &&
      ev.refusal_statement_found !== true &&
      (!ev.expires_at || new Date(ev.expires_at) > new Date());
    if (!okEvidence) {
      const reason = evErr ? "casl_evidence_unreadable" : "no_valid_casl_evidence_for_destination";
      const { data: c } = await supabase.from("sms_events_v2").insert({
        lead_id: input.lead_id ?? null,
        contractor_id: input.contractor_id ?? null,
        campaign_id: input.campaign_id ?? null,
        template_key: input.template_key ?? null,
        message_type: input.message_type,
        raw_phone: input.to,
        normalized_phone: input.to,
        from_number: TWILIO_FROM_NUMBER || null,
        message_preview: input.body.slice(0, 160),
        body_hash: await hashBody(input.body),
        attempt_number: input.attempt_number ?? 1,
        status: "blocked",
        error_code: reason,
        error_message: "Envoi bloqué : aucune base légale de contact enregistrée pour ce numéro.",
        status_callback_url: STATUS_CALLBACK_URL,
        metadata: { ...(input.metadata ?? {}), prospect_id: input.prospect_id ?? null },
      }).select("id").maybeSingle();
      return { event_id: c?.id ?? "", status: "blocked", twilio_sid: null, error_code: reason };
    }
  }

  const founderBypass = await isFounderModeActive();
  const windowCheck = await assertSendAllowed({
    channel: "sms",
    messageClass,
    founderBypass,
  });
  if (!windowCheck.ok) {
    const body_hash_block = await hashBody(input.body);
    const { data: blocked } = await supabase
      .from("sms_events_v2")
      .insert({
        lead_id: input.lead_id ?? null,
        contractor_id: input.contractor_id ?? null,
        campaign_id: input.campaign_id ?? null,
        template_key: input.template_key ?? null,
        message_type: input.message_type,
        raw_phone: input.to,
        normalized_phone: input.to,
        from_number: TWILIO_FROM_NUMBER || null,
        message_preview: input.body.slice(0, 160),
        body_hash: body_hash_block,
        attempt_number: input.attempt_number ?? 1,
        status: "deferred_window",
        error_code: "OUT_OF_WINDOW",
        error_message: `Hors fenêtre — reprise prévue ${windowCheck.next_send_at}`,
        status_callback_url: STATUS_CALLBACK_URL,
        metadata: { ...(input.metadata ?? {}), prospect_id: input.prospect_id ?? null, next_send_at: windowCheck.next_send_at, send_window_blocked: true },
      })
      .select("id")
      .single();
    return {
      event_id: blocked?.id ?? "",
      status: "deferred_window",
      twilio_sid: null,
      error_code: "OUT_OF_WINDOW",
      error_message: `next_send_at=${windowCheck.next_send_at}`,
    };
  }

  // Systemic delivery failure pause: when recent commercial sends fail massively
  // (e.g. 30006 landline/unreachable, 30034 unregistered sender), stop sending. Fail-closed.
  if (isCommercial && !isAdminMonitoringTest) {
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { data: recent, error: recentErr } = await supabase.from("sms_events_v2")
      .select("status, error_code")
      .in("message_type", ["outreach", "onboarding", "reengagement", "other"])
      .not("twilio_sid", "is", null).gte("created_at", since).limit(500);
    const total = recent?.length ?? 0;
    const failed = (recent ?? []).filter((r: { status: string | null; error_code: string | null }) =>
      ["failed", "undelivered", "contact_required"].includes(String(r.status)) || /^300(03|05|06|07|08|34)$/.test(String(r.error_code ?? ""))).length;
    const systemic = !!recentErr || (total >= 10 && failed / total >= 0.3);
    if (systemic) {
      const reason = recentErr ? "delivery_health_unreadable" : "systemic_delivery_failure_pause";
      const { data: paused } = await supabase.from("sms_events_v2").insert({
        lead_id: input.lead_id ?? null, contractor_id: input.contractor_id ?? null, campaign_id: input.campaign_id ?? null,
        template_key: input.template_key ?? null, message_type: input.message_type, raw_phone: input.to, normalized_phone: input.to,
        from_number: TWILIO_FROM_NUMBER || null, message_preview: input.body.slice(0, 160), body_hash: await hashBody(input.body),
        attempt_number: input.attempt_number ?? 1, status: "blocked", error_code: reason,
        error_message: "Envoi suspendu : taux d'échec de livraison anormal sur 24 h.",
        status_callback_url: STATUS_CALLBACK_URL,
        metadata: { prospect_id: input.prospect_id ?? null, recent_total: total, recent_failed: failed },
      }).select("id").maybeSingle();
      return { event_id: paused?.id ?? "", status: "blocked", twilio_sid: null, error_code: reason };
    }
  }

  // Combined new-company ceiling (100/day Toronto), all dispatchers, race-safe.
  // an unreadable reservation never reaches the provider.
  if (!isTransactionalMessageType(input.message_type) && !isAdminMonitoringTest) {
    const lane = input.offer_lane ?? (/hiver|free|gratuit|offert/i.test(`${input.template_key ?? ""} ${input.campaign_id ?? ""}`) ? "free" : "paid");
    const { data: slot, error: slotErr } = await supabase.rpc("reserve_outreach_sms_slot", {
      p_dedupe_key: input.to,
      p_prospect_id: input.prospect_id ?? null,
      p_lane: messageClass === "followup" ? `followup_${lane}` : lane,
    });
    const granted = !slotErr && (slot as { granted?: boolean } | null)?.granted === true;
    if (!granted) {
      const reason = slotErr ? "cap_unreadable" : String((slot as { reason?: string } | null)?.reason ?? "daily_cap_reached");
      const { data: capped } = await supabase.from("sms_events_v2").insert({
        lead_id: input.lead_id ?? null,
        contractor_id: input.contractor_id ?? null,
        campaign_id: input.campaign_id ?? null,
        template_key: input.template_key ?? null,
        message_type: input.message_type,
        raw_phone: input.to,
        normalized_phone: input.to,
        from_number: TWILIO_FROM_NUMBER || null,
        message_preview: input.body.slice(0, 160),
        body_hash: await hashBody(input.body),
        attempt_number: input.attempt_number ?? 1,
        status: "blocked_daily_cap",
        error_code: reason,
        error_message: "Envoi bloqué : plafond quotidien partagé atteint.",
        status_callback_url: STATUS_CALLBACK_URL,
        metadata: { ...(input.metadata ?? {}), prospect_id: input.prospect_id ?? null, daily_cap: slot ?? null },
      }).select("id").maybeSingle();
      return { event_id: capped?.id ?? "", status: "blocked_daily_cap", twilio_sid: null, error_code: reason, error_message: "daily_cap" };
    }
  }

  const bypassGuard = input.bypass_guard === true && input.strict_admin_override === true;
  const guard = bypassGuard
    ? {
        ok: true as const,
        normalized: input.to,
        area_code: null as string | null,
        country_code: input.to.startsWith("+1") ? "1" : null,
        phone_type: "admin_test_bypass",
        sms_guard_reason: "admin_test_bypass",
      }
    : await validateBeforeSend({
        supabase,
        phone: input.to,
        lead_id: input.lead_id ?? null,
        prospect_id: input.prospect_id ?? null,
        strict_admin_override: input.strict_admin_override === true,
        customer_transactional: input.customer_transactional === true && isTransactionalMessageType(input.message_type),
      });
  const body_hash = await hashBody(input.body);
  const message_preview = input.private_body === true ? (input.log_preview ?? null) : input.body.slice(0, 160);


  // Insert audit row up-front so we always have a trace.
  const baseRow = {
    lead_id: input.lead_id ?? null,
    contractor_id: input.contractor_id ?? null,
    campaign_id: input.campaign_id ?? null,
    template_key: input.template_key ?? null,
    message_type: input.message_type,
    raw_phone: input.to,
    normalized_phone: guard.ok ? guard.normalized : guard.normalized,
    country_code: guard.ok ? guard.country_code : null,
    area_code: guard.ok ? guard.area_code : null,
    from_number: TWILIO_FROM_NUMBER || null,
    message_preview,
    body_hash,
    attempt_number: input.attempt_number ?? 1,
    status_callback_url: STATUS_CALLBACK_URL,
    metadata: {
      ...(input.metadata ?? {}),
      prospect_id: input.prospect_id ?? null,
      ...(guard.ok && (guard as any).phone_type ? { phone_type: (guard as any).phone_type } : {}),
      ...(guard.ok && (guard as any).sms_guard_reason ? { sms_guard_reason: (guard as any).sms_guard_reason } : {}),
      ...(Object.keys(encodingMeta).length ? { sms_encoding: encodingMeta } : {}),
    },
  };

  if (!guard.ok) {
    const { data: row } = await supabase
      .from("sms_events_v2")
      .insert({ ...baseRow, status: guard.reason, error_message: guard.detail, failed_at: new Date().toISOString() })
      .select("id")
      .single();
    // Admin alert (best-effort)
    try {
      await supabase.from("admin_notifications").insert({
        type: "sms_blocked",
        title: "SMS blocked",
        body: `Phone ${input.to} → ${guard.reason} (${guard.detail})`,
        severity: "warning",
        payload_json: { event_id: row?.id, reason: guard.reason, phone: input.to },
      });
    } catch (_) { /* swallow */ }
    return { event_id: row?.id ?? "", status: guard.reason, twilio_sid: null, error_message: guard.detail };
  }

  const { data: queued, error: qErr } = await supabase
    .from("sms_events_v2")
    .insert({ ...baseRow, status: "queued" })
    .select("id")
    .single();
  if (qErr || !queued) {
    return { event_id: "", status: "failed", twilio_sid: null, error_message: `audit_insert_failed: ${qErr?.message}` };
  }

  // ── HARD BLOCK: sender must match canonical QC number ────────────────
  if (TWILIO_FROM_NUMBER !== CANONICAL_FROM_NUMBER) {
    const msg = `Wrong Twilio sender configured. Expected ${CANONICAL_FROM_NUMBER}. Current: ${TWILIO_FROM_NUMBER || "(unset)"}`;
    await supabase.from("sms_events_v2").update({
      status: "failed", error_code: "WRONG_SENDER", error_message: msg, failed_at: new Date().toISOString(),
      provider_response: { blocked: true, expected_from: CANONICAL_FROM_NUMBER, env_from: TWILIO_FROM_NUMBER },
    }).eq("id", queued.id);
    return { event_id: queued.id, status: "failed", twilio_sid: null, error_code: "WRONG_SENDER", error_message: msg };
  }
  if (!SIGNED_STATUS_CALLBACK_URL || !STATUS_CALLBACK_URL.includes("/functions/v1/twilio-status-v2")) {
    const msg = "SMS delivery tracking is not configured. Fix Twilio status webhook before sending.";
    await supabase.from("sms_events_v2").update({
      status: "failed", error_code: "STATUS_CALLBACK_MISSING", error_message: msg, failed_at: new Date().toISOString(),
      provider_response: { blocked: true, status_callback_url: STATUS_CALLBACK_URL },
    }).eq("id", queued.id);
    return { event_id: queued.id, status: "failed", twilio_sid: null, error_code: "STATUS_CALLBACK_MISSING", error_message: msg };
  }

  // Prefer the managed Twilio connection. Historical direct credentials caused
  // provider authentication failures; direct credentials are fallback only.
  const useGateway = Boolean(LOVABLE_API_KEY && TWILIO_API_KEY);
  const hasDirectCredentials = Boolean(TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN);
  if (!useGateway && !hasDirectCredentials) {
    await supabase.from("sms_events_v2").update({
      status: "failed", error_code: "config", error_message: "twilio_not_configured", failed_at: new Date().toISOString(),
      provider_response: { blocked: true, reason: "missing_twilio_credentials" },
    }).eq("id", queued.id);
    return { event_id: queued.id, status: "failed", twilio_sid: null, error_message: "twilio_not_configured" };
  }

  const form = new URLSearchParams({ To: guard.normalized, Body: sendBody, StatusCallback: SIGNED_STATUS_CALLBACK_URL });
  form.set("From", CANONICAL_FROM_NUMBER);

  const url = useGateway
    ? `${GATEWAY_URL}/Messages.json`
    : `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`;
  const headers: Record<string, string> = useGateway
    ? { Authorization: `Bearer ${LOVABLE_API_KEY}`, "X-Connection-Api-Key": TWILIO_API_KEY, "Content-Type": "application/x-www-form-urlencoded" }
    : { Authorization: `Basic ${btoa(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`)}`, "Content-Type": "application/x-www-form-urlencoded" };

  let twResp: Response;
  try {
    twResp = await fetch(url, { method: "POST", headers, body: form.toString() });
  } catch (e) {
    await supabase.from("sms_events_v2").update({
      status: "failed", error_code: "network", error_message: String(e), failed_at: new Date().toISOString(),
      provider_response: { network_error: String(e), status_callback_url: STATUS_CALLBACK_URL },
    }).eq("id", queued.id);
    return { event_id: queued.id, status: "failed", twilio_sid: null, error_message: String(e) };
  }

  const tw = await twResp.json().catch(() => ({}));
  if (input.private_body === true && tw && typeof tw === "object") delete (tw as Record<string, unknown>).body;
  if (!twResp.ok) {
    await supabase.from("sms_events_v2").update({
      status: "failed",
      error_code: String(tw.code ?? twResp.status),
      error_message: tw.message ?? `HTTP ${twResp.status}`,
      failed_at: new Date().toISOString(),
      provider_response: { http_status: twResp.status, body: tw, status_callback_url: STATUS_CALLBACK_URL },
    }).eq("id", queued.id);
    return { event_id: queued.id, status: "failed", twilio_sid: null, error_code: String(tw.code ?? twResp.status), error_message: tw.message };
  }

  await supabase.from("sms_events_v2").update({
    status: "sending",
    twilio_sid: tw.sid,
    sent_at: new Date().toISOString(),
    provider_response: { http_status: twResp.status, body: tw, status_callback_url: STATUS_CALLBACK_URL },
    twilio_status_url: tw.sid && TWILIO_MESSAGE_BASE ? `${TWILIO_MESSAGE_BASE}/${tw.sid}.json` : null,
  }).eq("id", queued.id);

  try {
    await supabase.from("message_events").insert({
      channel: "sms",
      provider: "twilio",
      provider_message_id: tw.sid ?? null,
      message_event_type: "api_accepted",
      status: tw.status ?? "queued",
      source_table: "sms_events_v2",
      source_row_id: queued.id,
      payload: { to: guard.normalized, from: CANONICAL_FROM_NUMBER, status_callback_url: STATUS_CALLBACK_URL, twilio_response: tw },
    });
  } catch (_) { /* best effort */ }

  // Founder BCC mirror — outreach SMS only, best-effort, never blocks primary.
  if (input.message_type === "outreach") {
    try {
      const { data: bccPhone } = await supabase.rpc("consume_founder_bcc_sms");
      if (typeof bccPhone === "string" && bccPhone.startsWith("+") && bccPhone !== guard.normalized) {
        const mirrorForm = new URLSearchParams({
          To: bccPhone,
          From: CANONICAL_FROM_NUMBER,
          Body: `[UNPRO BCC → ${guard.normalized}]\n${sendBody}`.slice(0, 1500),
        });
        await fetch(url, { method: "POST", headers, body: mirrorForm.toString() }).catch(() => {});
      }
    } catch (_) { /* mirror is best-effort */ }
  }

  return { event_id: queued.id, status: "sending", twilio_sid: tw.sid ?? null };
}

