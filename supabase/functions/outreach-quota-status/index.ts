/**
 * outreach-quota-status — admin-only outreach budget + sales-agent gateway.
 * Actions: status (default) · candidates · check · claim_email · settle_email.
 * claim/settle are limited to the OUTREACH_SENDER_EMAIL account (single sender).
 * Never sends a message. The external Gmail agent (via the app MCP server,
 * OAuth as an admin) records an atomic reservation through the
 * canonical `claim_outreach_email`, sends from Gmail, then settles here.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "https://esm.sh/zod@3.25.76";
import { requireAdminCaller } from "../_shared/requireAdminCaller.ts";
import {
  businessHoursOpen, candidatePage, claimKey, contactHistory, decideEmailClaim, duplicateLeadBlock, evaluateGmailAgentGate, isDesignatedSender, leadEmailBlock, normalizeEmail, POSTAL_ADDRESS, priorityTier, sharedUsage, type AgentLead,
} from "../_shared/outreachAgent.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const Campaign = z.string().regex(/^[a-z0-9_-]{3,64}$/);
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("status") }).strict(),
  z.object({ action: z.literal("candidates"), limit: z.number().int().min(1).max(25).optional(), campaign: Campaign.optional(), offset: z.number().int().min(0).max(10000000).optional(), include_blocked: z.boolean().optional() }).strict(),
  z.object({ action: z.literal("check"), lead_id: z.string().uuid(), campaign: Campaign }).strict(),
  z.object({ action: z.literal("claim_email"), lead_id: z.string().uuid(), campaign: Campaign }).strict(),
  z.object({
    action: z.literal("settle_email"), lead_id: z.string().uuid(), campaign: Campaign,
    status: z.enum(["sent", "failed_retryable", "failed_final"]), provider_message_id: z.string().max(200).optional(),
    error: z.string().max(300).optional(),
  }).strict(),
]);

const LEAD_COLS = "id, company_name, business_name, city, trade, category_primary, source_type, source_label, metadata_json, email, do_not_contact, unsubscribed_at, archived_at, compliance_review_required, last_sms_at, last_email_at, last_contacted_at, personal_sms_sent_at, opened_at, clicked_at, onboarding_started_at, payment_started_at, priority_score";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const caller = await requireAdminCaller(req, cors, "outreach-quota-status");
  if (!caller.ok) return caller.response;

  let raw: unknown = { action: "status" };
  if (req.method === "POST") { try { raw = await req.json(); } catch { return json({ ok: false, error: "invalid_json" }, 400); } }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return json({ ok: false, error: "invalid_body", fields: parsed.error.flatten().fieldErrors }, 400);
  const body = parsed.data;

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const now = new Date();
  const audit = async (result: unknown, leadId?: string) => {
    try {
      await sb.from("admin_action_logs").insert({
        actor_user_id: caller.userId, action_type: `outreach_agent_${body.action}`,
        payload_json: { lead_id: leadId ?? null, campaign: (body as any).campaign ?? null, result },
      });
    } catch (_) { /* audit is best-effort; never leaks contacts */ }
  };
  const isSuppressed = async (email: string) => {
    const { data, error } = await sb.rpc("is_email_suppressed", { p_email: email });
    if (error || data !== false) return true;
    const { data: s, error: e2 } = await sb.from("suppressed_emails").select("email").eq("email", email).limit(1);
    return !!e2 || (s ?? []).length > 0;
  };
  const caslBasis = async (email: string, campaign: string) => {
    const { data, error } = await sb.rpc("casl_send_basis", { p_destination_type: "email", p_destinations: [email], p_campaign_key: campaign });
    if (error) return { ok: false, reason: "check_failed" };
    return data as { ok: boolean; basis?: string; reason?: string };
  };
  const loadLead = async (id: string) => {
    const { data, error } = await sb.from("contractor_leads").select(LEAD_COLS).eq("id", id).maybeSingle();
    if (error) throw error;
    const lead = (data as AgentLead | null) ?? null;
    const email = normalizeEmail(lead?.email);
    if (!lead || !email) return lead;
    // Inspect all matching recipient rows, including archived/contacted/opted-out siblings.
    const escaped = email.replace(/[\\%_]/g, "\\$&");
    const { data: siblings, error: siblingError } = await sb.from("contractor_leads").select(LEAD_COLS).ilike("email", escaped).order("id").limit(1001);
    if (siblingError || !siblings || siblings.length > 1000) throw new Error("duplicate_history_unreadable");
    const block = duplicateLeadBlock(lead, siblings as AgentLead[]);
    if (block) return { ...lead, internal_block: block };
    return lead;
  };

  // Sends are reserved to the single designated Gmail sales agent (fail-closed).
  if (body.action === "claim_email" || body.action === "settle_email") {
    let callerEmail: string | null = null;
    if (caller.kind === "admin" && caller.userId) {
      const { data: u, error: ue } = await sb.auth.admin.getUserById(caller.userId);
      if (ue) return json({ ok: false, error: "sender_check_failed" }, 503);
      callerEmail = u?.user?.email ?? null;
    }
    if (!isDesignatedSender(callerEmail, Deno.env.get("OUTREACH_SENDER_EMAIL"))) {
      await audit({ refused: "not_designated_sender" }, (body as any).lead_id);
      return json({ ok: false, refused: "not_designated_sender" }, 403);
    }
  }

  try {
    if (body.action === "status") {
      const since = new Date(now.getTime() - 48 * 3600_000).toISOString();
      const { data: claims, error: ce } = await sb.from("outreach_email_claims").select("created_at, updated_at, status")
        .or(`created_at.gte.${since},updated_at.gte.${since},status.eq.sending`);
      if (ce) return json({ ok: false, error: "claims_unreadable" }, 503);
      const usage0 = sharedUsage(claims ?? [], 0, now);
      const { count: smsCount, error: re } = await sb.from("outreach_daily_sms_reservations").select("id", { count: "exact", head: true }).eq("day_local", usage0.day_local);
      if (re) return json({ ok: false, error: "reservations_unreadable" }, 503);
      const gate = evaluateGmailAgentGate(
        Deno.env.get("GMAIL_AGENT_OUTREACH_ENABLED"),
        Deno.env.get("OUTREACH_SENDER_EMAIL"),
      );
      return json({
        ok: true, ...sharedUsage(claims ?? [], smsCount ?? 0, now),
        sms_cap: null,
        outreach_open: gate.allowed, outreach_reason: gate.allowed ? null : gate.reason,
        gmail_window_open: businessHoursOpen(now), timezone: "America/Toronto",
      });
    }

    if (body.action === "candidates") {
      let campaign = body.campaign;
      if (!campaign) {
        const { data: policies, error: pe } = await sb.from("casl_campaign_policies").select("campaign_key,channel_scope")
          .eq("active", true).eq("offer_operational", true).order("campaign_key");
        if (pe) return json({ ok: false, error: "campaign_unreadable" }, 503);
        const emailPolicies = (policies ?? []).filter((p) => p.channel_scope?.includes("email"));
        if (emailPolicies.length !== 1) return json({ ok: false, error: "explicit_email_campaign_required" }, 409);
        campaign = emailPolicies[0].campaign_key;
      }
      const offset = body.offset ?? 0;
      const { data, error } = await sb.from("contractor_leads").select(LEAD_COLS)
        .not("email", "is", null).is("archived_at", null).is("unsubscribed_at", null)
        .is("last_sms_at", null).is("last_email_at", null).is("last_contacted_at", null).is("personal_sms_sent_at", null)
        .or("do_not_contact.is.null,do_not_contact.eq.false").or("compliance_review_required.is.null,compliance_review_required.eq.false")
        .order("priority_score", { ascending: false, nullsFirst: false }).order("id").range(offset, offset + 100);
      if (error) return json({ ok: false, error: "leads_unreadable" }, 503);
      const rows = (data ?? []) as AgentLead[];
      const page = await candidatePage(rows, offset, body.limit ?? 10, async (l) => {
        const canonical = await loadLead(l.id);
        const block = leadEmailBlock(canonical);
        if (block) return { ok: false, reason: block };
        const email = normalizeEmail(canonical?.email);
        if (!email) return { ok: false, reason: "no_email" };
        if (await isSuppressed(email)) return { ok: false, reason: "suppressed" };
        const b = await caslBasis(email, campaign ?? "");
        return { ok: b.ok, reason: b.ok ? `casl_${b.basis}` : b.reason ?? "no_basis" };
      }, body.include_blocked ?? false);
      await audit({ returned: page.candidates.length, scanned: page.scanned, blockers: page.blockers });
      return json({ ok: true, campaign, tiers: { 1: "warm", 2: "institutional_partner", 3: "laval_painter", 4: "other" }, ...page });
    }

    if (body.action === "check") {
      const lead = await loadLead(body.lead_id);
      const block = leadEmailBlock(lead);
      let result: Record<string, unknown>;
      if (block) result = { email_status: block === "lead_not_found" ? "inconnu" : "exclu", reason: block };
      else {
        const email = normalizeEmail(lead?.email);
        if (!email) return json({ ok: false, error: "no_email" }, 409);
        if (await isSuppressed(email)) result = { email_status: "exclu", reason: "suppressed" };
        else {
          const b = await caslBasis(email, body.campaign);
          result = { email_status: b.ok ? "admissible" : "a_revoir", reason: b.ok ? `casl_${b.basis}` : (b.reason ?? "no_basis") };
        }
      }
      const { data: c } = await sb.from("outreach_email_claims").select("status").eq("idempotency_key", claimKey(body.lead_id, body.campaign)).maybeSingle();
      const out = { ok: true, lead_id: body.lead_id, priority_tier: lead ? priorityTier(lead) : null, ...result, history: contactHistory(lead, (c?.status as string) ?? null) };
      await audit(result, body.lead_id);
      return json(out);
    }

    if (body.action === "claim_email") {
      const r = await decideEmailClaim(body.lead_id, body.campaign, {
        now, loadLead, isSuppressed, caslBasis,
        outreachAllowed: async () => evaluateGmailAgentGate(
          Deno.env.get("GMAIL_AGENT_OUTREACH_ENABLED"),
          Deno.env.get("OUTREACH_SENDER_EMAIL"),
        ),
        claim: async (key, email, campaign) => {
          const { data, error } = await sb.rpc("claim_outreach_email", { p_key: key, p_recipient: email, p_campaign: campaign });
          if (error) throw error;
          return String(data);
        },
      });
      if (!r.ok) { await audit({ refused: r.reason }, body.lead_id); return json({ ok: false, refused: r.reason }, 409); }
      // Unsubscribe link (reuses an unused token ≤60 days, same as the Resend sender).
      const since = new Date(now.getTime() - 60 * 86400_000).toISOString();
      const { data: existing } = await sb.from("email_unsubscribe_tokens").select("token").eq("email", r.email).is("used_at", null)
        .gte("created_at", since).order("created_at", { ascending: false }).limit(1).maybeSingle();
      let token = existing?.token as string | undefined;
      if (!token) {
        token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
        const { error } = await sb.from("email_unsubscribe_tokens").insert({ token, email: r.email });
        if (error) {
          await sb.rpc("settle_outreach_email", { p_key: r.key, p_status: "failed_retryable", p_provider_id: null, p_error: "unsubscribe_token_failed" });
          await audit({ refused: "unsubscribe_token_failed" }, body.lead_id);
          return json({ ok: false, refused: "unsubscribe_token_failed" }, 503);
        }
      }
      await audit({ claimed: r.status, basis: r.basis }, body.lead_id);
      return json({
        ok: true, status: r.status, lead_id: body.lead_id, campaign: body.campaign, recipient: r.email, casl_basis: r.basis,
        required_footer: { sender_identity: "UNPRO", postal_address: POSTAL_ADDRESS, unsubscribe_url: `https://unpro.ca/unsubscribe?token=${token}` },
        next: "Send exactly one email from the approved Gmail sender, then call settle_email with the result.",
      });
    }

    if (body.action === "settle_email") {
      const key = claimKey(body.lead_id, body.campaign);
      const { data: claim, error } = await sb.from("outreach_email_claims").select("status").eq("idempotency_key", key).maybeSingle();
      if (error) return json({ ok: false, error: "claims_unreadable" }, 503);
      if (!claim) return json({ ok: false, refused: "no_claim" }, 409);
      if (claim.status !== "sending") return json({ ok: false, refused: `already_${claim.status}` }, 409);
      const { error: se } = await sb.rpc("settle_outreach_email", {
        p_key: key, p_status: body.status, p_provider_id: body.provider_message_id ?? null, p_error: body.error ?? null,
      });
      if (se) return json({ ok: false, error: "settle_failed" }, 503);
      if (body.status === "sent") {
        await sb.from("contractor_leads").update({ last_email_at: now.toISOString(), last_contacted_at: now.toISOString() }).eq("id", body.lead_id);
      }
      await audit({ settled: body.status }, body.lead_id);
      return json({ ok: true, settled: body.status });
    }
    return json({ ok: false, error: "unknown_action" }, 400);
  } catch (_) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
});
