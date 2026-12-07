/**
 * enrich-official-website
 *
 * Structured crawl of a contractor's OFFICIAL website (never a directory
 * or social profile), with field-level provenance. Writes append-only
 * evidence to `official_site_enrichment_evidence` and a single row to
 * `official_site_crawl_runs`.
 *
 * Contractor identity data (phone/email) on the parent row is updated
 * ONLY when the incoming trust state is >= the current trust state
 * (see `shouldOverride`). Missing_contact_after_crawl becomes true only
 * after a COMPLETE crawl found nothing.
 *
 * Discovery ≠ consent. This function does not, and must never, mark a
 * lead as commercially reachable. The commercial-send-gate still runs.
 *
 * Input (POST JSON):
 *   { lead_id?, prospect_id?, website_url?, dry_run?, max_pages? }
 * At least one of lead_id, prospect_id or website_url is required.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import {
  crawlOfficialSite,
  resolveOfficialDomain,
  shouldOverride,
  type TrustState,
} from "../_shared/officialSiteCrawler.ts";
import { sanitizeEmail } from "../_shared/emailHygiene.ts";
import { requireAdminCaller } from "../_shared/requireAdminCaller.ts";
import { POLICY_COLS, campaignForAnchor } from "../_shared/campaignSelection.ts";
import { qualifyImportedProspects } from "./qualifyImportedProspects.ts";
import { captureFirstPartyPhone, machineCaptureEmail, recheckCasl } from "./caslFirstParty.ts";
import { runAgentEvidenceBatch } from "./agentEvidenceBatch.ts";
import { pinnedPublicFetch, PINNED_TLS_TRANSPORT_VERSION } from "./pinnedPublicFetch.ts";
import { z } from "https://esm.sh/zod@3.25.76";
import { qualifyEmailBatch } from "./qualifyEmailBatch.ts";

const FN = "enrich-official-website";

function jr(body: Record<string, unknown>, status = 200, rid = crypto.randomUUID()) {
  return new Response(JSON.stringify({ function: FN, request_id: rid, ...body }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "x-request-id": rid },
  });
}

async function sha256(s: string): Promise<string> {
  const b = new TextEncoder().encode(s);
  const h = await crypto.subtle.digest("SHA-256", b);
  return Array.from(new Uint8Array(h)).map(x => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const rid = crypto.randomUUID();
  if (req.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "x-unpro-transport-version": PINNED_TLS_TRANSPORT_VERSION } });

  try {
    const caller = await requireAdminCaller(req, corsHeaders);
    if (!caller.ok) return caller.response;
    if (req.method !== "POST") return jr({ ok: false, code: "method_not_allowed" }, 405, rid);
    const url = Deno.env.get("SUPABASE_URL");
    const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !svc) return jr({ ok: false, code: "missing_backend_credentials" }, 500, rid);
    const supabase = createClient(url, svc);

    const body = await req.json().catch(() => ({}));
    if (body.action === "qualify_commercial_email" || body.action === "agent_machine_capture_email") {
      if (body.action === "qualify_commercial_email" && caller.kind !== "admin") return jr({ ok: false, code: "admin_session_required", sent: 0 }, 403, rid);
      if (body.action === "agent_machine_capture_email" && caller.kind !== "service") return jr({ ok: false, code: "service_role_required", sent: 0 }, 403, rid);
      const parsed = z.object({ action: z.enum(["qualify_commercial_email", "agent_machine_capture_email"]), source: z.literal("autonomy-loop").optional(), offset: z.number().int().min(0).max(10000000).optional(), read_only: z.boolean().optional(), prospect_ids: z.array(z.string().uuid()).min(1).max(5).optional(), campaign_key: z.string().min(3).max(80).optional() }).strict().safeParse(body);
      if (!parsed.success) return jr({ ok: false, code: "invalid_qualification_request", sent: 0 }, 400, rid);
      const qio = { fetch: pinnedPublicFetch, resolve: async (host: string) => { try { return await Deno.resolveDns(host, "A"); } catch { return []; } } };
      if (parsed.data.prospect_ids) {
        if (caller.kind !== "admin") return jr({ ok: false, code: "admin_session_required", sent: 0 }, 403, rid);
        try { return jr(await qualifyImportedProspects(supabase, parsed.data.prospect_ids, qio, parsed.data.read_only ?? false, parsed.data.campaign_key ?? null), 200, rid); }
        catch (e) { return jr({ ok: false, code: e instanceof Error && /^[a-z_]{3,70}$/.test(e.message) ? e.message : "qualification_failed", sent: 0 }, 503, rid); }
      }
      try {
        return jr(await qualifyEmailBatch(supabase, { fetch: pinnedPublicFetch, resolve: async (host: string) => { try { return await Deno.resolveDns(host, "A"); } catch { return []; } } }, { offset: parsed.data.offset, readOnly: parsed.data.read_only }), 200, rid);
      } catch (e) {
        return jr({ ok: false, code: e instanceof Error && /^[a-z_]{3,70}$/.test(e.message) ? e.message : "qualification_failed", sent: 0 }, 503, rid);
      }
    }
    // Agent autonome : ne signe aucune preuve et ne contacte aucun prospect.
    // Service-only: cron de l'orchestrateur existant, jamais navigateur public.
    if (body.action === "agent_capture_firstparty_casl") {
      if (caller.kind !== "service") return jr({ ok: false, code: "service_role_required", sent: 0 }, 403, rid);
      const schema = z.object({
        action: z.literal("agent_capture_firstparty_casl"),
        dry_run: z.boolean().default(true),
        limit: z.number().int().min(1).max(2).default(1),
        source: z.literal("autonomy-loop").optional(),
      }).strict();
      const parsed = schema.safeParse(body);
      if (!parsed.success) return jr({ ok: false, code: "invalid_agent_batch_request", sent: 0 }, 400, rid);
      try {
        const result = await runAgentEvidenceBatch(supabase, {
          fetch: pinnedPublicFetch,
          resolve: async (host) => { try { return await Deno.resolveDns(host, "A"); } catch { return []; } },
        }, parsed.data);
        return jr(result, 200, rid);
      } catch (e) {
        const code = e instanceof Error && /^[a-z_]{3,70}$/.test(e.message) ? e.message : "agent_capture_unavailable";
        return jr({ ok: false, code, sent: 0, legal_consent_established: false }, 503, rid);
      }
    }
    if (body.action === "capture_phone_casl") {
      if (caller.kind !== "admin") return jr({ ok: false, code: "admin_session_required" }, 403, rid);
      const parsed = z.object({ action: z.literal("capture_phone_casl"), contractor_prospect_id: z.string().uuid(), dry_run: z.boolean().default(true) }).strict().safeParse(body);
      if (!parsed.success) return jr({ ok: false, code: "invalid_phone_capture_request" }, 400, rid);
      try {
        const result = await captureFirstPartyPhone(supabase, parsed.data.contractor_prospect_id, {
          fetch: pinnedPublicFetch,
          resolve: async (host) => { try { return await Deno.resolveDns(host, "A"); } catch { return []; } },
        }, parsed.data.dry_run);
        return jr({ ok: true, ...result }, 200, rid);
      } catch (err) {
        return jr({ ok: false, code: err instanceof Error ? err.message : "phone_capture_failed", sent: 0, legal_consent_established: false }, 422, rid);
      }
    }
    // casl-machine-v1: real official-site email capture → append-only evidence
    // → public.casl_machine_evaluate decides. Never signs, never sends.
    if (body.action === "machine_capture_email") {
      const parsed = z.object({ action: z.literal("machine_capture_email"), evidence_ids: z.array(z.string().uuid()).min(1).max(25), campaign_key: z.string().min(3).max(80), dry_run: z.boolean().default(true) }).strict().safeParse(body);
      if (!parsed.success) return jr({ ok: false, code: "invalid_machine_capture_request", sent: 0 }, 400, rid);
      const io = { fetch: pinnedPublicFetch, resolve: async (host: string) => { try { return await Deno.resolveDns(host, "A"); } catch { return []; } } };
      const results: Record<string, unknown>[] = [];
      for (const id of parsed.data.evidence_ids) {
        try { results.push({ id, ...(await machineCaptureEmail(supabase, id, parsed.data.campaign_key, io, parsed.data.dry_run)) }); }
        catch (e) { results.push({ id, decision: "error", reason: e instanceof Error && /^[a-z_]{3,70}$/.test(e.message) ? e.message : "capture_failed", sent: 0 }); }
      }
      await supabase.from("agent_logs").insert({ agent_name: "casl-machine-email-capture", log_type: "info",
        message: `Capture machine courriel : ${results.length} preuve(s) examinée(s); aucun envoi.`,
        metadata: { campaign_key: parsed.data.campaign_key, dry_run: parsed.data.dry_run, results: results.map(r => ({ id: r.id, decision: r.decision, reason: (r as any).reason ?? null, evidence_id: (r as any).evidence_id ?? null })), sent: 0 } });
      return jr({ ok: true, dry_run: parsed.data.dry_run, results, sent: 0 }, 200, rid);
    }
    if (body.action === "verify_casl") {
      const parsed = z.object({ action: z.literal("verify_casl"), evidence_id: z.string().uuid(), dry_run: z.boolean().default(false) }).strict().safeParse(body);
      if (!parsed.success) return jr({ ok: false, code: "invalid_casl_request" }, 400, rid);
      // Authentic email evidence anchored to a prospect → casl_machine_evaluate decides (never signs, never sends).
      const { data: ev, error: evErr } = await supabase.from("casl_consent_evidence").select("destination_type,contractor_prospect_id").eq("id", parsed.data.evidence_id).maybeSingle();
      if (evErr) return jr({ ok: false, code: "evidence_lookup_failed", sent: 0 }, 503, rid);
      if (ev?.destination_type === "email") {
        const { data: pol, error: polErr } = await supabase.from("casl_campaign_policies").select(POLICY_COLS).eq("active", true).eq("offer_operational", true);
        if (polErr) return jr({ ok: false, code: "campaign_unreadable", sent: 0 }, 503, rid);
        const sel = await campaignForAnchor(supabase, pol ?? [], ev.contractor_prospect_id);
        if (sel.ok === false) return jr({ ok: true, blocked: true, reason: sel.reason, sent: 0 }, 200, rid);
        const campaign = sel.campaign_key;
        const io = { fetch: pinnedPublicFetch, resolve: async (host: string) => { try { return await Deno.resolveDns(host, "A"); } catch { return []; } } };
        try { return jr({ ok: true, machine: await machineCaptureEmail(supabase, parsed.data.evidence_id, campaign, io, parsed.data.dry_run), dry_run: parsed.data.dry_run, sent: 0 }, 200, rid); }
        catch (e) { return jr({ ok: false, code: e instanceof Error && /^[a-z_]{3,70}$/.test(e.message) ? e.message : "capture_failed", sent: 0 }, 422, rid); }
      }
      const observation = await recheckCasl(supabase, parsed.data.evidence_id, {
        fetch: pinnedPublicFetch,
        resolve: async (host) => {
          try { return await Deno.resolveDns(host, "A"); } catch { return []; }
        },
      }, parsed.data.dry_run);
      return jr({ ok: true, observation, dry_run: parsed.data.dry_run, sent: 0 }, 200, rid);
    }
    const { lead_id, prospect_id, website_url, dry_run = false, max_pages } = body ?? {};
    if (!lead_id && !prospect_id && !website_url) {
      return jr({ ok: false, code: "missing_target", message: "lead_id, prospect_id or website_url required" }, 400, rid);
    }

    // 1. Load target + candidate domain
    let candidateDomain: string | null = website_url ?? null;
    let lead: any = null;
    let prospect: any = null;

    if (lead_id) {
      const { data, error } = await supabase.from("contractor_leads").select("*").eq("id", lead_id).maybeSingle();
      if (error) throw new Error(`lead_lookup_failed: ${error.message}`);
      if (!data) return jr({ ok: false, code: "lead_not_found" }, 404, rid);
      lead = data;
      candidateDomain ??= data.official_domain ?? data.website_url ?? null;
    }
    if (prospect_id) {
      const { data, error } = await supabase.from("verified_contractor_prospects").select("*").eq("id", prospect_id).maybeSingle();
      if (error) throw new Error(`prospect_lookup_failed: ${error.message}`);
      if (!data) return jr({ ok: false, code: "prospect_not_found" }, 404, rid);
      prospect = data;
      candidateDomain ??= data.website_url ?? null;
    }

    if (!candidateDomain) {
      let runId: string | null = null;
      if (!dry_run) {
        const { data: run } = await supabase.from("official_site_crawl_runs").insert({
          contractor_lead_id: lead_id ?? null,
          prospect_id: prospect_id ?? null,
          canonical_domain: "",
          status: "no_official_domain",
          reason: "no_website_on_record",
          finished_at: new Date().toISOString(),
        }).select("id").maybeSingle();
        runId = run?.id ?? null;
        if (lead_id) {
          await supabase.from("contractor_leads").update({
            official_site_status: "no_official_domain",
            official_site_checked_at: new Date().toISOString(),
          }).eq("id", lead_id);
        }
      }
      return jr({ ok: true, run_id: runId, status: "no_official_domain", dry_run: !!dry_run }, 200, rid);
    }

    const resolved = resolveOfficialDomain(candidateDomain);
    if (!resolved.canonical) {
      const status = resolved.is_blocked ? "blocked" : "no_official_domain";
      let runId: string | null = null;
      if (!dry_run) {
        const { data: run } = await supabase.from("official_site_crawl_runs").insert({
          contractor_lead_id: lead_id ?? null,
          prospect_id: prospect_id ?? null,
          canonical_domain: resolved.host ?? candidateDomain,
          status,
          reason: resolved.reason ?? "unresolvable",
          finished_at: new Date().toISOString(),
        }).select("id").maybeSingle();
        runId = run?.id ?? null;
        if (lead_id) {
          await supabase.from("contractor_leads").update({
            official_site_status: status,
            official_site_checked_at: new Date().toISOString(),
          }).eq("id", lead_id);
        }
      }
      return jr({ ok: true, run_id: runId, status, canonical_domain: resolved.host, dry_run: !!dry_run }, 200, rid);
    }

    // 2. Crawl
    const runStart = new Date().toISOString();
    if (!dry_run && lead_id) {
      await supabase.from("contractor_leads").update({
        official_site_status: "crawling",
        official_domain: resolved.canonical,
      }).eq("id", lead_id);
    }

    const summary = await crawlOfficialSite(resolved.canonical, { maxPages: max_pages });
    const finishedAt = new Date().toISOString();

    // 3. Classify status
    const hasContact = summary.fields.some(f => f.kind === "phone" || f.kind === "email");
    let status: string;
    if (summary.ok_pages.length === 0 && summary.had_transient_failure) status = "retryable";
    else if (summary.ok_pages.length === 0) status = "failed";
    else if (!summary.complete && summary.had_transient_failure) status = "retryable";
    else if (hasContact) status = "complete_with_contact";
    else status = "complete_no_contact";

    // 4. Insert crawl run
    const pageFailures = summary.pages_attempted
      .filter(p => !p.ok)
      .map(p => ({ url: p.url, status: p.status, reason: p.reason }));

    let run: { id: string } | null = null;
    if (!dry_run) {
      const { data: runData, error: runErr } = await supabase.from("official_site_crawl_runs").insert({
        contractor_lead_id: lead_id ?? null,
        prospect_id: prospect_id ?? null,
        canonical_domain: resolved.canonical,
        status,
        pages_attempted: summary.pages_attempted.length,
        pages_ok: summary.ok_pages.length,
        had_transient_failure: summary.had_transient_failure,
        page_failures: pageFailures,
        summary: { field_count: summary.fields.length, methods: [...new Set(summary.fields.map(f => f.method))] },
        started_at: runStart,
        finished_at: finishedAt,
      }).select("id").maybeSingle();
      if (runErr) throw new Error(`run_insert_failed: ${runErr.message}`);
      run = runData ?? null;
    }

    // 5. Insert evidence rows (dedup by (kind, normalized_value, method))
    const evidenceRows: any[] = [];
    const seen = new Set<string>();
    for (const f of summary.fields) {
      const key = `${f.kind}|${f.normalized ?? f.raw}|${f.method}|${f.source_url}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const snippet = f.snippet ?? f.raw.slice(0, 200);
      evidenceRows.push({
        contractor_lead_id: lead_id ?? null,
        prospect_id: prospect_id ?? null,
        canonical_domain: resolved.canonical,
        source_url: f.source_url,
        field_kind: f.kind,
        raw_value: f.raw.slice(0, 500),
        normalized_value: f.normalized,
        extraction_method: f.method,
        trust_state: f.kind === "rbq" ? "pending_verification" : "source_confirmed",
        snippet,
        content_hash: await sha256(`${f.kind}|${f.normalized ?? f.raw}|${f.source_url}`),
      });
    }
    if (!dry_run && evidenceRows.length > 0) {
      const { error: evErr } = await supabase.from("official_site_enrichment_evidence").insert(evidenceRows);
      if (evErr) console.error(`[${rid}] evidence insert failed`, evErr);
    }

    // 6. Update lead — trust-precedence guarded
    if (!dry_run && lead_id && lead) {
      const upd: Record<string, unknown> = {
        official_site_status: status,
        official_site_checked_at: finishedAt,
        official_domain: resolved.canonical,
      };
      const phones = summary.fields.filter(f => f.kind === "phone" && f.normalized);
      const emails = summary.fields.filter(f => f.kind === "email" && f.normalized);
      const incomingTrust: TrustState = "source_confirmed";

      if (phones.length > 0 && shouldOverride(lead.phone_trust_state as TrustState | null, incomingTrust)) {
        upd.phone = phones[0].normalized;
        upd.phone_e164 = phones[0].normalized;
        upd.phone_source_url = phones[0].source_url;
        upd.phone_trust_state = "source_confirmed";
      }
      if (emails.length > 0 && shouldOverride(lead.email_trust_state as TrustState | null, incomingTrust)) {
        upd.email = emails[0].normalized;
        upd.email_source_url = emails[0].source_url;
        upd.email_trust_state = "source_confirmed";
      }
      // Only mark missing_contact_after_crawl once we've COMPLETED a crawl and truly found nothing.
      if (status === "complete_no_contact") {
        upd.missing_contact_after_crawl = true;
      } else if (status === "complete_with_contact") {
        upd.missing_contact_after_crawl = false;
      }

      const { error: updErr } = await supabase.from("contractor_leads").update(upd).eq("id", lead_id);
      if (updErr) console.error(`[${rid}] lead update failed`, updErr);
    }

    // 6b. Update verified prospect — same trust rules, real provenance only.
    // The crawled official domain IS the public source, so phone/email found
    // there carry a real, verifiable `*_source_url`. Nothing is invented: when
    // the crawl finds nothing, no contact field is touched.
    if (!dry_run && prospect_id && prospect) {
      const pupd: Record<string, unknown> = {
        website_url: prospect.website_url ?? resolved.canonical,
        last_enriched_at: finishedAt,
      };
      const phones = summary.fields.filter(f => f.kind === "phone" && f.normalized);
      const emails = summary.fields.filter(f => f.kind === "email" && f.normalized);
      const rbqs = summary.fields.filter(f => f.kind === "rbq" && f.normalized);

      if (phones.length > 0) {
        const candidatePhone = phones[0].normalized;
        // Keep the original owner identity; public crawling must never
        // transfer a number between company records.
        if (prospect.phone_e164 && prospect.phone_e164 !== candidatePhone) {
          return jr({ ok: false, code: "prospect_phone_change_requires_review", status: "needs_review", run_id: run?.id, sent: 0 }, 409, rid);
        }
        const { data: owners, error: ownerError } = await supabase
          .from("verified_contractor_prospects").select("id")
          .eq("phone_e164", candidatePhone).neq("id", prospect_id).limit(1);
        if (ownerError || !owners) {
          return jr({ ok: false, code: "prospect_phone_lookup_failed", status: "retryable", run_id: run?.id, sent: 0 }, 503, rid);
        }
        if (owners.length > 0) {
          return jr({ ok: false, code: "prospect_phone_collision", status: "needs_review", run_id: run?.id, sent: 0 }, 409, rid);
        }
        pupd.phone_e164 = phones[0].normalized;
        pupd.phone_primary = phones[0].normalized;
        pupd.phone_source_url = phones[0].source_url;
      }
      // Hygiène : on ne persiste qu'une adresse réellement plausible, avec sa
      // provenance exacte. Une valeur malformée est ignorée, jamais corrigée
      // par invention.
      const cleanEmail = emails
        .map((e) => ({ value: sanitizeEmail(e.normalized), source_url: e.source_url }))
        .find((e) => !!e.value);
      if (cleanEmail?.value) {
        pupd.email = cleanEmail.value;
        pupd.email_source_url = cleanEmail.source_url;
      }
      if (rbqs.length > 0 && !prospect.rbq_number) {
        pupd.rbq_number = rbqs[0].normalized;
        pupd.rbq_source_url = rbqs[0].source_url;
      }
      pupd.source_urls = {
        ...(prospect.source_urls ?? {}),
        official_site: resolved.canonical,
      };
      // Promotion is earned only by a completed crawl of the official domain
      // that actually produced a contact point with provenance.
      if (status === "complete_with_contact" && (phones.length > 0 || emails.length > 0)) {
        pupd.verification_status = "verified";
        pupd.verified_at = finishedAt;
        pupd.eligibility_reason = "official_site_crawl_confirmed";
      }

      let prospectUpdate = supabase.from("verified_contractor_prospects")
        .update(pupd).eq("id", prospect_id);
      // Compare-and-set protects against changes since this prospect was loaded.
      // The unique index remains the authoritative concurrent-owner constraint.
      if (phones.length > 0) {
        prospectUpdate = prospect.phone_e164
          ? prospectUpdate.eq("phone_e164", prospect.phone_e164)
          : prospectUpdate.is("phone_e164", null);
      }
      const { data: updatedProspects, error: pErr } = await prospectUpdate.select("id");
      if (pErr) {
        const collision = pErr.code === "23505";
        console.error(`[${rid}] prospect update failed`, { code: pErr.code });
        return jr({ ok: false, code: collision ? "prospect_unique_collision" : "prospect_update_failed", status: collision ? "needs_review" : "retryable", run_id: run?.id, sent: 0 }, collision ? 409 : 503, rid);
      }
      if (!updatedProspects || updatedProspects.length !== 1) {
        return jr({ ok: false, code: "prospect_changed_during_enrichment", status: "needs_review", run_id: run?.id, sent: 0 }, 409, rid);
      }
    }


    return jr({
      ok: true,
      run_id: run?.id,
      status,
      canonical_domain: resolved.canonical,
      pages_attempted: summary.pages_attempted.length,
      pages_ok: summary.ok_pages.length,
      field_count: summary.fields.length,
      extracted: {
        phones: [...new Set(summary.fields.filter(f => f.kind === "phone").map(f => f.normalized))],
        emails: [...new Set(summary.fields.filter(f => f.kind === "email").map(f => f.normalized))],
        rbq: [...new Set(summary.fields.filter(f => f.kind === "rbq").map(f => f.normalized))],
        postal: [...new Set(summary.fields.filter(f => f.kind === "postal_code").map(f => f.normalized))],
        org_name: [...new Set(summary.fields.filter(f => f.kind === "org_name").map(f => f.normalized))],
        addresses: [...new Set(summary.fields.filter(f => f.kind === "address").map(f => f.normalized))],
      },
      dry_run: !!dry_run,
    }, 200, rid);
  } catch (e) {
    console.error(`[${rid}] ${FN} failed`, e);
    return jr({ ok: false, code: "function_error", message: (e as Error).message }, 500, rid);
  }
});
