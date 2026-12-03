import { machineCaptureEmail } from "../_shared/caslFirstParty.ts";

// One canonical qualification worker, shared by the admin and existing loop.
export async function qualifyEmailBatch(sb: any, io: Parameters<typeof machineCaptureEmail>[3]) {
  const { data: policies, error: policyError } = await sb.from("casl_campaign_policies")
    .select("campaign_key,channel_scope").eq("active", true).eq("offer_operational", true);
  if (policyError) throw new Error("campaign_unreadable");
  const campaign = policies?.find((p: any) => p.channel_scope?.includes("email"))?.campaign_key;
  if (!campaign) return { ok: true, checked: 0, results: [], reason: "no_operational_email_campaign", sent: 0 };
  const { data: logs, error: logError } = await sb.from("agent_logs").select("metadata")
    .eq("agent_name", "casl-machine-email-capture").gte("created_at", new Date(Date.now() - 86400_000).toISOString()).limit(500);
  if (logError || !logs) throw new Error("agent_history_unreadable");
  const recent = new Set(logs.flatMap((l: any) => (l.metadata?.results ?? []).flatMap((r: any) => [r.id, r.evidence_id].filter(Boolean))));
  const { data: evidence, error: evidenceError } = await sb.from("casl_consent_evidence")
    .select("id,destination_normalized,contractor_prospect_id,outbound_company_id,created_at")
    .eq("destination_type", "email").is("reviewer_id", null).is("invalidated_at", null)
    .eq("refusal_statement_found", false).order("created_at", { ascending: true }).limit(500);
  if (evidenceError || !evidence) throw new Error("pending_evidence_unreadable");
  const { data: batch, error: batchError } = await sb.from("acquisition_manual_import_batches")
    .select("id").eq("source", "apchq_pdf_review_2026-10-12").maybeSingle();
  if (batchError) throw new Error("apchq_batch_unreadable");
  const imported = batch ? await sb.from("acquisition_manual_import_rows").select("id,email")
    .eq("batch_id", batch.id).order("row_number").limit(24) : { data: [], error: null };
  if (imported.error) throw new Error("apchq_rows_unreadable");
  const apchqEmails = new Set((imported.data ?? []).map((r: any) => String(r.email ?? "").trim().toLowerCase()));
  const candidates = evidence.filter((e: any) => !recent.has(e.id)).sort((a: any, b: any) =>
    Number(apchqEmails.has(b.destination_normalized)) - Number(apchqEmails.has(a.destination_normalized))).slice(0, 5);
  const results: any[] = [];
  for (const e of candidates) {
    try { results.push({ id: e.id, ...(await machineCaptureEmail(sb, e.id, campaign, io, false)) }); }
    catch (err) {
      const reason = err instanceof Error && /^[a-z_]{3,70}$/.test(err.message) ? err.message : "capture_failed";
      results.push({ id: e.id, decision: "needs_review", reason, sent: 0 });
    }
  }
  const missing = (imported.data ?? []).filter((r: any) => !evidence.some((e: any) => e.destination_normalized === String(r.email ?? "").trim().toLowerCase()));
  // Log is also the resume/cooldown ledger: never silently lose a completed batch.
  if (results.length) {
    const { error } = await sb.from("agent_logs").insert({ agent_name: "casl-machine-email-capture", log_type: "info",
      message: `Qualification courriel : ${results.length} dossiers; aucun envoi.`,
      metadata: { campaign_key: campaign, results, sent: 0 } });
    if (error) throw new Error("qualification_log_failed");
  }
  return { ok: true, checked: results.length, results, remaining: Math.max(0, evidence.filter((e: any) => !recent.has(e.id)).length - results.length),
    apchq_unlinked: missing.map((r: any) => ({ id: r.id, decision: "needs_review", reason: "verified_evidence_anchor_missing" })), sent: 0 };
}