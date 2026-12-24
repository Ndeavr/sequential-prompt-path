import { captureProspectEmail } from "../_shared/caslFirstParty.ts";
import { POLICY_COLS, prospectTradeSlug, selectEmailCampaign } from "../_shared/campaignSelection.ts";

const host = (u: string) => { try { return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };

/** Use recorded first-party contact provenance without changing the official website.
 * The observer still enforces pinned fetch, robots, limits, identity and refusal checks. */
export function importedEmailSource(v: {
  website_url?: string | null;
  email_source_url?: string | null;
  source_urls?: { public_source_url?: unknown } | null;
}): string {
  const fallback = String(v.website_url ?? "");
  let official: URL;
  try { official = new URL(/^https?:\/\//i.test(fallback) ? fallback : `https://${fallback}`); }
  catch { return fallback; }
  for (const raw of [v.email_source_url, v.source_urls?.public_source_url]) {
    if (typeof raw !== "string") continue;
    try {
      const source = new URL(raw);
      if (source.protocol === "https:" && source.origin === official.origin &&
          !source.username && !source.password && !source.port) return raw;
    } catch { /* Invalid provenance is never fetched; retain the official-site fallback. */ }
  }
  return fallback;
}

export async function fillImportedAnchorTrade(sb: any, anchor: any, imported: any, slug: string | null) {
  if (anchor.source_record_id !== imported.id) return;
  // Each field is filled independently with a conditional write. A populated
  // category must not prevent repairing a missing trade, or vice versa.
  for (const [field, value] of [["trade", imported.category], ["category_slug", slug]] as const) {
    if (anchor[field] != null || !value) continue;
    const { error } = await sb.from("contractor_prospects").update({ [field]: value })
      .eq("id", anchor.id).eq("source_record_id", imported.id).is(field, null);
    if (error) throw new Error("anchor_trade_update_failed");
  }
}

// Links verified imports (verified_contractor_prospects) to the canonical
// capture anchor (contractor_prospects) and claimable record (contractor_leads),
// then runs the existing official-site capture. Never signs, never sends,
// never overwrites an existing email, suppression or consent.
export async function qualifyImportedProspects(sb: any, ids: string[], io: any, readOnly = false, requestedCampaign: string | null = null) {
  const { data: policies, error: pErr } = await sb.from("casl_campaign_policies")
    .select(POLICY_COLS).eq("active", true).eq("offer_operational", true);
  if (pErr) throw new Error("campaign_unreadable");
  const results: any[] = [];
  for (const id of ids) {
    const r: any = { prospect_id: id, campaign_key: null, sent: 0, human_signature_claimed: false };
    results.push(r);
    try {
      const { data: v, error } = await sb.from("verified_contractor_prospects")
        .select("id,business_name,email,website_url,email_source_url,source_urls,category,service_category_slug,city,outreach_status,verification_status").eq("id", id).maybeSingle();
      if (error || !v) { r.decision = "blocked"; r.reason = "prospect_not_found"; continue; }
      r.previous_outreach_status = v.outreach_status ?? null;
      const slug = prospectTradeSlug([v.service_category_slug, v.category]);
      r.trade_slug = slug; r.trade = v.category ?? null;
      const email = String(v.email ?? "").trim().toLowerCase();
      const domain = host(String(v.website_url ?? ""));
      if (v.verification_status !== "verified") { r.decision = "needs_review"; r.reason = "prospect_not_verified"; continue; }
      if (!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/.test(email)) { r.decision = "needs_review"; r.reason = "email_missing"; continue; }
      if (!domain) { r.decision = "needs_review"; r.reason = "official_website_missing"; continue; }
      if (email.split("@")[1] !== domain) { r.decision = "needs_review"; r.reason = "email_domain_differs_from_official_site"; r.next_action = "human_review_or_official_domain_email"; continue; }
      const { data: sup, error: sErr } = await sb.from("suppressed_emails").select("email").eq("email", email).limit(1);
      if (sErr) throw new Error("suppression_unreadable");
      if (sup?.length) { r.decision = "blocked"; r.reason = "suppressed"; continue; }
      const { data: anchors, error: aErr } = await sb.from("contractor_prospects")
        .select("id,email,trade,category_slug,source_record_id,do_not_contact,suppression_reason").eq("normalized_domain", domain).limit(3);
      if (aErr) throw new Error("anchor_unreadable");
      if ((anchors ?? []).length > 1) { r.decision = "needs_review"; r.reason = "anchor_ambiguous"; continue; }
      let anchor = anchors?.[0];
      if (anchor && anchor.email && String(anchor.email).toLowerCase() !== email) { r.decision = "needs_review"; r.reason = "anchor_email_conflict"; r.anchor_id = anchor.id; continue; }
      if (anchor && (anchor.do_not_contact || anchor.suppression_reason)) { r.decision = "blocked"; r.reason = "opted_out_or_suppressed"; continue; }
      const sel = selectEmailCampaign(policies ?? [], { slug, text: `${v.category ?? ""} ${v.service_category_slug ?? ""}` }, requestedCampaign);
      const campaign = sel.ok === false ? null : sel.campaign_key; r.campaign_key = campaign;
      if (readOnly) {
        r.anchor_id = anchor?.id ?? null; r.lead_id = (await findBridgedLead(sb, v.id, email)).lead_id;
        if (sel.ok === false) { r.decision = "blocked"; r.reason = sel.reason; r.applicable_campaigns = sel.applicable; r.next_action = "no_approved_campaign_for_trade"; }
        else r.decision = "ready_for_capture";
        continue;
      }
      if (!anchor) {
        const { data: ins, error: iErr } = await sb.from("contractor_prospects").insert({
          business_name: v.business_name, email, email_normalized: email, website_url: `https://${domain}/`, normalized_domain: domain,
          has_website: true, city: v.city, trade: v.category ?? null, category_slug: slug, source: "verified_import", source_record_id: v.id, source_url: v.website_url,
        }).select("id,email,source_record_id").single();
        if (iErr || !ins) throw new Error("anchor_insert_failed");
        anchor = ins;
      } else if (!anchor.email) {
        const { error: uErr } = await sb.from("contractor_prospects").update({ email, email_normalized: email }).eq("id", anchor.id).is("email", null);
        if (uErr) throw new Error("anchor_update_failed");
      }
      if (!anchor.source_record_id) {
        const { error: srErr } = await sb.from("contractor_prospects").update({ source_record_id: v.id }).eq("id", anchor.id).is("source_record_id", null);
        if (srErr) throw new Error("anchor_update_failed");
        anchor.source_record_id = v.id;
      }
      await fillImportedAnchorTrade(sb, anchor, v, slug);
      r.anchor_id = anchor.id;
      // Bridge to the claimable record first (idempotent); a lead row is never consent.
      const bridged = await bridgeImportedLead(sb, v, anchor.id, email, domain, slug, campaign);
      r.verified_prospect_id = v.id; r.lead_id = bridged.lead_id;
      if (bridged.reason) { r.decision = "needs_review"; r.reason = bridged.reason; continue; }
      if (sel.ok === false) { r.decision = "blocked"; r.reason = sel.reason; r.applicable_campaigns = sel.applicable; r.next_action = "no_approved_campaign_for_trade"; continue; }
      const cap = await captureProspectEmail(sb, {
        id: null, destination_type: "email", destination_normalized: email, outbound_company_id: null,
        source_url: importedEmailSource(v), business_relevance_explanation: `Prospect vérifié importé (${v.category ?? v.service_category_slug ?? "service résidentiel"}); site officiel ${v.website_url}.`,
      }, anchor.id, sel.campaign_key, io, false);
      r.decision = cap.decision; r.reason = (cap as any).reason ?? null; r.evidence_id = cap.evidence_id ?? null;
      if (!cap.evidence_id) { r.next_action = "human_review_at_/admin/commercial-eligibility"; continue; }
      r.next_action = r.decision === "auto_validated" ? `claim_email(lead_id, campaign=${campaign})` : "human_review_at_/admin/commercial-eligibility";
    } catch (e) {
      r.decision = "needs_review"; r.reason = e instanceof Error && /^[a-z_]{3,70}$/.test(e.message) ? e.message : "capture_failed";
    }
  }
  if (!readOnly) await sb.from("agent_logs").insert({ agent_name: "casl-machine-email-capture", log_type: "info",
    message: `Qualification ciblée : ${results.length} prospect(s) importé(s); aucun envoi.`, metadata: { requested_campaign: requestedCampaign, targeted: true, results, sent: 0 } });
  return { ok: true, targeted: true, read_only: readOnly, results, sent: 0 };
}

/** Read-only resolution for safe reimports; qualification remains the only bridge writer. */
export async function resolveImportedLead(sb: any, verifiedId: string) {
  const { data: prospect, error } = await sb.from("verified_contractor_prospects")
    .select("email").eq("id", verifiedId).single();
  if (error || !prospect) throw new Error("imported_prospect_unreadable");
  return findBridgedLead(sb, verifiedId, String(prospect.email ?? "").trim().toLowerCase());
}

/** Lead bridged to a verified import: metadata link first, then unique recipient email. */
export async function findBridgedLead(sb: any, verifiedId: string, email: string): Promise<{ lead_id: string | null; reason?: string; row?: any }> {
  const { data: byLink, error: e1 } = await sb.from("contractor_leads").select("id,metadata_json,source_prospect_id,trade,category_primary,city,website_url,official_domain")
    .eq("metadata_json->>verified_prospect_id", verifiedId).limit(2);
  if (e1) throw new Error("lead_unreadable");
  if ((byLink ?? []).length > 1) return { lead_id: null, reason: "lead_ambiguous" };
  if (byLink?.length) return { lead_id: byLink[0].id, row: byLink[0] };
  if (!email) return { lead_id: null };
  const { data: byEmail, error: e2 } = await sb.from("contractor_leads").select("id,metadata_json,source_prospect_id,trade,category_primary,city,website_url,official_domain")
    .eq("email_normalized", email).limit(2);
  if (e2) throw new Error("lead_unreadable");
  if ((byEmail ?? []).length > 1) return { lead_id: null, reason: "lead_ambiguous" };
  return byEmail?.length ? { lead_id: byEmail[0].id, row: byEmail[0] } : { lead_id: null };
}

/** Idempotent bridge: reuse the canonical lead and fill only empty fields; never touches
 * opt-outs, consent, contact history or attribution. Creates the lead only when none exists. */
export async function bridgeImportedLead(sb: any, v: any, anchorId: string, email: string, domain: string, slug: string | null, campaign: string | null) {
  const found = await findBridgedLead(sb, v.id, email);
  if (found.reason) return found;
  if (found.row) {
    const row = found.row; const md = row.metadata_json ?? {};
    if (!md.verified_prospect_id) {
      const { error } = await sb.from("contractor_leads").update({ metadata_json: { ...md, verified_prospect_id: v.id, contractor_prospect_id: md.contractor_prospect_id ?? anchorId } }).eq("id", row.id);
      if (error) throw new Error("lead_update_failed");
    }
    const fill: Record<string, unknown> = { source_prospect_id: anchorId, trade: v.category, category_primary: v.category, city: v.city, website_url: v.website_url, official_domain: domain };
    for (const [k, val] of Object.entries(fill)) {
      if (val == null || row[k] != null) continue;
      const { error } = await sb.from("contractor_leads").update({ [k]: val }).eq("id", row.id).is(k, null);
      if (error) throw new Error("lead_update_failed");
    }
    return { lead_id: row.id as string };
  }
  const { data: lead, error } = await sb.from("contractor_leads").insert({
    company_name: v.business_name, business_name: v.business_name, email, email_normalized: email, email_source_url: v.website_url, website_url: v.website_url, official_domain: domain,
    city: v.city, category_primary: v.category, trade: v.category ?? null, source_type: "verified_import", source_label: "sales_agent_mcp", source_prospect_id: anchorId,
    metadata_json: { verified_prospect_id: v.id, contractor_prospect_id: anchorId, trade_slug: slug, campaign_key: campaign },
  }).select("id").single();
  if (error || !lead) throw new Error("lead_insert_failed");
  return { lead_id: lead.id as string };
}
