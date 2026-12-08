/**
 * outreach-quota-status — admin-only outreach budget + sales-agent gateway.
 * Actions: status (default) · candidates · check · claim_email · settle_email.
 * claim/settle are limited to the OUTREACH_SENDER_EMAIL account (single sender).
 * Never sends a message. The external Gmail agent (via the app MCP server,
 * OAuth as an admin) records an atomic reservation through the
 * canonical `claim_outreach_email`, sends from Gmail, then settles here.
 */
import { FREE_OFFER_CODE, POLICY_COLS, prospectTradeSlug, selectEmailCampaign } from "../_shared/campaignSelection.ts";
import { localServiceFreeYearEmailHtml, localServiceFreeYearEmailSubject } from "../_shared/offerCopy.ts";
import { categoryName } from "../_shared/localServiceCategories.ts";
import { previewEmail } from "../_shared/outreachExperiment.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "https://esm.sh/zod@3.25.76";
import { requireAdminCaller } from "../_shared/requireAdminCaller.ts";
import {
  businessHoursOpen, candidatePage, claimKey, contactHistory, decideEmailClaim, duplicateLeadBlock, evaluateGmailAgentGate, isDesignatedSender, leadEmailBlock, normalizeEmail, POSTAL_ADDRESS, priorityTier, settlementBlock, type AgentLead,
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
  // Accept a verified_contractor_prospects id (returned by import-contractors) and resolve it
  // to its canonical bridged contractor_leads id. Unbridged or ambiguous ids stay refused.
  let resolvedFrom: string | null = null;
  if ("lead_id" in body && typeof (body as any).lead_id === "string") {
    const id = (body as any).lead_id as string;
    const { data: direct, error: dErr } = await sb.from("contractor_leads").select("id").eq("id", id).maybeSingle();
    if (dErr) return json({ ok: false, error: "leads_unreadable" }, 503);
    if (!direct) {
      const { data: linked, error: lErr } = await sb.from("contractor_leads").select("id").eq("metadata_json->>verified_prospect_id", id).limit(2);
      if (lErr) return json({ ok: false, error: "leads_unreadable" }, 503);
      if ((linked ?? []).length > 1) return json({ ok: false, refused: "lead_ambiguous", verified_prospect_id: id }, 409);
      if (linked?.length === 1) { resolvedFrom = id; (body as any).lead_id = linked[0].id; }
      else {
        const { data: vp } = await sb.from("verified_contractor_prospects").select("id").eq("id", id).maybeSingle();
        if (vp) return json({ ok: false, refused: "verified_prospect_not_bridged", verified_prospect_id: id, next_action: "qualify_commercial_email_batch(prospect_ids=[id])" }, 409);
      }
    }
  }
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
      const { data: usage, error: ue } = await sb.rpc("outreach_budget_snapshot");
      if (ue || !usage) return json({ ok: false, error: "budget_unreadable" }, 503);
      const gate = evaluateGmailAgentGate(
        Deno.env.get("GMAIL_AGENT_OUTREACH_ENABLED"),
        Deno.env.get("OUTREACH_SENDER_EMAIL"),
      );
      return json({
        ok: true, ...usage,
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
      const out = { ok: true, lead_id: body.lead_id, resolved_from_verified_prospect_id: resolvedFrom, priority_tier: lead ? priorityTier(lead) : null, ...result, history: contactHistory(lead, (c?.status as string) ?? null) };
      await audit(result, body.lead_id);
      return json(out);
    }

    if (body.action === "claim_email") {
      // The campaign must apply to this lead's trade (free-year trades never get the 350 offer).
      const pre = await loadLead(body.lead_id);
      if (!pre) return json({ ok: false, refused: "lead_not_found" }, 409);
      const { data: pols, error: pe2 } = await sb.from("casl_campaign_policies").select(POLICY_COLS).eq("active", true).eq("offer_operational", true);
      if (pe2) return json({ ok: false, error: "campaign_unreadable" }, 503);
      const meta = (pre.metadata_json ?? {}) as Record<string, unknown>;
      const slug = prospectTradeSlug([meta.trade_slug as string, pre.category_primary, pre.trade]);
      const sel = selectEmailCampaign(pols ?? [], { slug, text: `${pre.category_primary ?? ""} ${pre.trade ?? ""}` }, body.campaign);
      if (sel.ok === false) { await audit({ refused: sel.reason, applicable: sel.applicable }, body.lead_id); return json({ ok: false, refused: sel.reason, applicable_campaigns: sel.applicable }, 409); }
      const isFree = (pols ?? []).find((p: any) => p.campaign_key === body.campaign)?.offer_code === FREE_OFFER_CODE;
      let free: { vpId: string; city: string; slug: string; cap: number; remaining: number } | null = null;
      if (isFree) {
        const vpId = typeof meta.verified_prospect_id === "string" ? meta.verified_prospect_id : null;
        const city = String(pre.city ?? "").trim();
        if (!vpId || !city || !slug) return json({ ok: false, refused: !city ? "free_offer_city_missing" : "free_offer_prospect_unlinked" }, 409);
        const { data: st, error: se0 } = await sb.rpc("local_service_offer_status", { p_city: city, p_category_slug: slug });
        const row = Array.isArray(st) ? st[0] : st;
        if (se0 || !row || row.eligible !== true || Number(row.remaining ?? 0) <= 0) return json({ ok: false, refused: "free_offer_not_available" }, 409);
        free = { vpId, city, slug, cap: Number(row.cap ?? 0), remaining: Number(row.remaining ?? 0) };
      }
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
      let offer: Record<string, unknown> | null = null;
      if (free) {
        // Validated free path: /unpro/activate/:token → activation-claim → claim_local_service_free_year (server-side place).
        const atoken = crypto.randomUUID().replace(/-/g, "").slice(0, 22);
        const { error: te } = await sb.from("verified_prospect_tokens").insert({ token: atoken, prospect_id: free.vpId, acquisition_origin: "ai_agent", agent_name: "gmail-sales-agent", first_touch_source: "ai_agent", last_touch_source: "ai_agent" });
        if (te) {
          await sb.rpc("settle_outreach_email", { p_key: r.key, p_status: "failed_retryable", p_provider_id: null, p_error: "activation_token_failed" });
          return json({ ok: false, refused: "activation_token_failed" }, 503);
        }
        const link = `https://unpro.ca/unpro/activate/${atoken}?utm_campaign=${encodeURIComponent(body.campaign)}`;
        const ctx = { businessName: String(pre.business_name ?? pre.company_name ?? ""), city: free.city, categoryName: categoryName(free.slug) ?? free.slug, link, cap: free.cap, remaining: free.remaining };
        offer = { offer_code: FREE_OFFER_CODE, activation_url: link, email_subject: localServiceFreeYearEmailSubject(ctx), email_html: localServiceFreeYearEmailHtml(ctx), price: "0 $ pendant 12 mois" };
      }
      let experiment: ReturnType<typeof previewEmail> | null = null;
      let experimentTrade: string | null = null;
      if (!isFree && body.campaign === "entry350-hiver-2026") {
        const { data: assignment, error: ae } = await sb.from("outreach_email_claims").select("ab_variant,trade_slug").eq("idempotency_key",r.key).maybeSingle();
        if (ae || !assignment || !["A", "B"].includes(String(assignment.ab_variant))) {
          await sb.rpc("settle_outreach_email", { p_key: r.key, p_status: "failed_retryable", p_provider_id: null, p_error: "experiment_assignment_unreadable" });
          return json({ ok: false, refused: "experiment_assignment_unreadable" }, 503);
        }
        experiment = previewEmail(assignment.ab_variant as "A" | "B", `https://unpro.ca/unsubscribe?token=${token}`);
        experimentTrade = assignment.trade_slug;
      }
      await audit({ claimed: r.status, basis: r.basis }, body.lead_id);
      return json({ ...(offer ? { offer } : {}),
        ...(experiment ? { message: experiment, trade: experimentTrade } : {}),
        ok: true, status: r.status, lead_id: body.lead_id, campaign: body.campaign, recipient: r.email, casl_basis: r.basis,
        required_footer: { sender_identity: "UNPRO", postal_address: POSTAL_ADDRESS, unsubscribe_url: `https://unpro.ca/unsubscribe?token=${token}` },
        next: "Send exactly one email from the approved Gmail sender, then call settle_email with the result.",
      });
    }

    if (body.action === "settle_email") {
      const receiptBlock = settlementBlock(body.status, body.provider_message_id);
      if (receiptBlock) return json({ ok: false, refused: receiptBlock }, 400);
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
