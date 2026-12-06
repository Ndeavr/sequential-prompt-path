import { machineCaptureEmail } from "../_shared/caslFirstParty.ts";
import { POLICY_COLS, campaignForAnchor } from "../_shared/campaignSelection.ts";

// One canonical qualification worker, shared by the admin and existing loop.
export async function qualifyEmailBatch(sb: any, io: Parameters<typeof machineCaptureEmail>[3], options: { offset?: number; readOnly?: boolean } = {}) {
  const { data: policies, error: policyError } = await sb.from("casl_campaign_policies")
    .select(POLICY_COLS).eq("active", true).eq("offer_operational", true);
  if (policyError) throw new Error("campaign_unreadable");
  if (!(policies ?? []).some((p: any) => p.channel_scope?.includes("email"))) return { ok: true, checked: 0, results: [], reason: "no_operational_email_campaign", sent: 0 };
  const { data: logs, error: logError } = await sb.from("agent_logs").select("metadata")
    .eq("agent_name", "casl-machine-email-capture").gte("created_at", new Date(Date.now() - 86400_000).toISOString()).order("created_at", { ascending: false }).limit(501);
  if (logError || !logs) throw new Error("agent_history_unreadable");
  if (logs.length > 500) throw new Error("qualification_history_scan_required");
  const offset = options.offset ?? Number(logs[0]?.metadata?.next_offset ?? 0);
  const recent = new Set(logs.flatMap((l: any) => (l.metadata?.results ?? []).flatMap((r: any) => [r.id, r.evidence_id].filter(Boolean))));
  const { data: evidence, error: evidenceError, count: totalPending } = await sb.from("casl_consent_evidence")
    .select("id,destination_normalized,contractor_prospect_id,outbound_company_id,created_at", { count: "exact" })
    .eq("destination_type", "email").is("reviewer_id", null).is("invalidated_at", null)
    .eq("refusal_statement_found", false).order("created_at", { ascending: true }).order("id").range(offset, offset + 499);
  if (evidenceError || !evidence) throw new Error("pending_evidence_unreadable");
  const { data: batch, error: batchError } = await sb.from("acquisition_manual_import_batches")
    .select("id").eq("source", "apchq_pdf_review_2026-10-12").maybeSingle();
  if (batchError) throw new Error("apchq_batch_unreadable");
  const imported = batch ? await sb.from("acquisition_manual_import_rows").select("id,email")
    .eq("batch_id", batch.id).order("row_number").limit(24) : { data: [], error: null };
  if (imported.error) throw new Error("apchq_rows_unreadable");
  const apchqEmails = new Set((imported.data ?? []).map((r: any) => String(r.email ?? "").trim().toLowerCase()));
  const ready = evidence.filter((e: any) => !recent.has(e.id) && (e.contractor_prospect_id || e.outbound_company_id));
  const unique = new Map<string, any>();
  for (const e of ready) if (!unique.has(e.destination_normalized)) unique.set(e.destination_normalized, e);
  const candidates = [...unique.values()].sort((a: any, b: any) =>
    Number(apchqEmails.has(b.destination_normalized)) - Number(apchqEmails.has(a.destination_normalized))).slice(0, 5);
  const results: any[] = [];
  for (const e of options.readOnly ? [] : candidates) {
    try {
      const sel = await campaignForAnchor(sb, policies ?? [], e.contractor_prospect_id);
      if (sel.ok === false) { results.push({ id: e.id, decision: "blocked", reason: sel.reason, sent: 0 }); continue; }
      results.push({ id: e.id, campaign_key: sel.campaign_key, ...(await machineCaptureEmail(sb, e.id, sel.campaign_key, io, false)) });
    }
    catch (err) {
      const reason = err instanceof Error && /^[a-z_]{3,70}$/.test(err.message) ? err.message : "capture_failed";
      results.push({ id: e.id, decision: "needs_review", reason, sent: 0 });
    }
  }
  // APCHQ diagnosis is global, never inferred from a truncated evidence page.
  const { data: anchors, error: anchorError } = apchqEmails.size
    ? await sb.from("casl_consent_evidence").select("destination_normalized,contractor_prospect_id,outbound_company_id")
      .eq("destination_type", "email").in("destination_normalized", [...apchqEmails]).is("invalidated_at", null)
    : { data: [], error: null };
  if (anchorError || !anchors) throw new Error("apchq_anchor_unreadable");
  const missing = (imported.data ?? []).filter((r: any) => !anchors.some((e: any) =>
    e.destination_normalized === String(r.email ?? "").trim().toLowerCase() && (e.contractor_prospect_id || e.outbound_company_id)));
  const unanchored = evidence.filter((e: any) => !e.contractor_prospect_id && !e.outbound_company_id).length;
  const cooldown = evidence.filter((e: any) => recent.has(e.id)).length;
  const remaining = Math.max(0, unique.size - results.length);
  const hasMore = totalPending != null ? offset + evidence.length < totalPending : evidence.length === 500;
  // Persist pagination even when this page is entirely blocked or on cooldown.
  const nextOffset = remaining > 0 ? offset : hasMore ? offset + evidence.length : 0;
  // Log is also the resume/cooldown ledger: never silently lose a completed batch.
  if (!options.readOnly) {
    const { error } = await sb.from("agent_logs").insert({ agent_name: "casl-machine-email-capture", log_type: "info",
      message: `Qualification courriel : ${results.length} dossiers; aucun envoi.`,
      metadata: { campaign_key: "per_prospect", results, next_offset: nextOffset, sent: 0 } });
    if (error) throw new Error("qualification_log_failed");
  }
  return { ok: true, checked: results.length, results, remaining, pending_total: totalPending ?? null,
    scanned: evidence.length, next_offset: hasMore || remaining > 0 ? nextOffset : null,
    queue_exhausted: (totalPending ?? evidence.length) === 0,
    reason: candidates.length ? (options.readOnly ? "qualification_available" : null)
      : hasMore ? "continue_scan" : unanchored ? "verified_evidence_anchor_missing"
      : cooldown ? "qualification_cooldown" : "no_pending_evidence",
    blockers: { unanchored, cooldown, apchq_unlinked: missing.length }, read_only: options.readOnly ?? false,
    apchq_unlinked: missing.map((r: any) => ({ id: r.id, decision: "needs_review", reason: "verified_evidence_anchor_missing" })), sent: 0 };
}