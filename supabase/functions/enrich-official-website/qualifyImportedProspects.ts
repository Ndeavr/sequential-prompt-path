import { captureProspectEmail } from "../_shared/caslFirstParty.ts";
import { POLICY_COLS, prospectTradeSlug, selectEmailCampaign } from "../_shared/campaignSelection.ts";

const host = (u: string) => { try { return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };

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
        .select("id,business_name,email,website_url,category,service_category_slug,city,outreach_status,verification_status").eq("id", id).maybeSingle();
      if (error || !v) { r.decision = "blocked"; r.reason = "prospect_not_found"; continue; }
      r.previous_outreach_status = v.outreach_status ?? null;
      const slug = prospectTradeSlug([v.service_category_slug, v.category]);
      r.trade_slug = slug; r.trade = v.category ?? null;
      const sel = selectEmailCampaign(policies ?? [], { slug, text: `${v.category ?? ""} ${v.service_category_slug ?? ""}` }, requestedCampaign);
      if (sel.ok === false) { r.decision = "blocked"; r.reason = sel.reason; r.applicable_campaigns = sel.applicable; r.next_action = "no_approved_campaign_for_trade"; continue; }
      const campaign = sel.campaign_key; r.campaign_key = campaign;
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
      if (readOnly) { r.decision = "ready_for_capture"; r.anchor_id = anchor?.id ?? null; continue; }
      if (!anchor) {
        const { data: ins, error: iErr } = await sb.from("contractor_prospects").insert({
          business_name: v.business_name, email, email_normalized: email, website_url: `https://${domain}/`, normalized_domain: domain,
          has_website: true, city: v.city, trade: v.category ?? null, category_slug: slug, source: "verified_import", source_record_id: v.id, source_url: v.website_url,
        }).select("id,email").single();
        if (iErr || !ins) throw new Error("anchor_insert_failed");
        anchor = ins;
      } else if (!anchor.email) {
        const { error: uErr } = await sb.from("contractor_prospects").update({ email, email_normalized: email }).eq("id", anchor.id).is("email", null);
        if (uErr) throw new Error("anchor_update_failed");
      }
      await fillImportedAnchorTrade(sb, anchor, v, slug);
      r.anchor_id = anchor.id;
      const cap = await captureProspectEmail(sb, {
        id: null, destination_type: "email", destination_normalized: email, outbound_company_id: null,
        source_url: v.website_url, business_relevance_explanation: `Prospect vérifié importé (${v.category ?? v.service_category_slug ?? "service résidentiel"}); site officiel ${v.website_url}.`,
      }, anchor.id, campaign, io, false);
      r.decision = cap.decision; r.reason = (cap as any).reason ?? null; r.evidence_id = cap.evidence_id ?? null;
      if (!cap.evidence_id) continue;
      const { data: leads, error: lErr } = await sb.from("contractor_leads").select("id").eq("email_normalized", email).limit(2);
      if (lErr) throw new Error("lead_unreadable");
      if ((leads ?? []).length > 1) { r.decision = "needs_review"; r.reason = "lead_ambiguous"; continue; }
      if (leads?.length) r.lead_id = leads[0].id;
      else {
        const { data: lead, error: liErr } = await sb.from("contractor_leads").insert({
          company_name: v.business_name, business_name: v.business_name, email, email_normalized: email, email_source_url: v.website_url, website_url: v.website_url, official_domain: domain,
          city: v.city, category_primary: v.category, trade: v.category ?? null, source_type: "verified_import", source_label: "sales_agent_mcp", source_prospect_id: anchor.id,
          metadata_json: { verified_prospect_id: v.id, contractor_prospect_id: anchor.id, trade_slug: slug, campaign_key: campaign },
        }).select("id").single();
        if (liErr || !lead) throw new Error("lead_insert_failed");
        r.lead_id = lead.id;
      }
      r.verified_prospect_id = v.id;
      r.next_action = r.decision === "auto_validated" ? `claim_email(lead_id, campaign=${campaign})` : "human_review_at_/admin/commercial-eligibility";
    } catch (e) {
      r.decision = "needs_review"; r.reason = e instanceof Error && /^[a-z_]{3,70}$/.test(e.message) ? e.message : "capture_failed";
    }
  }
  if (!readOnly) await sb.from("agent_logs").insert({ agent_name: "casl-machine-email-capture", log_type: "info",
    message: `Qualification ciblée : ${results.length} prospect(s) importé(s); aucun envoi.`, metadata: { requested_campaign: requestedCampaign, targeted: true, results, sent: 0 } });
  return { ok: true, targeted: true, read_only: readOnly, results, sent: 0 };
}
