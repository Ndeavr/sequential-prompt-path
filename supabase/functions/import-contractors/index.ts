import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "https://esm.sh/zod@3.25.76";
import { normalizeServiceCategory } from "../_shared/localServiceCategories.ts";
import { requireAdminCaller } from "../_shared/requireAdminCaller.ts";
import { resolveImportedLead } from "../enrich-official-website/qualifyImportedProspects.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const FUNCTION_NAME = "import-contractors";

const BodySchema = z.object({
  rows: z.array(z.record(z.any())).min(1).max(500),
  auto_send: z.boolean().default(false),
  /** Segment d'acquisition (ex. "debarras-ramassage") — traçabilité uniquement. */
  segment: z.string().max(80).optional(),
  /** Provenance publique par défaut, surchargeable ligne par ligne. */
  source_name: z.string().max(80).optional(),
  source_type: z.string().max(80).optional(),
  source_publisher: z.string().max(120).optional(),
});

function jsonResponse(body: Record<string, unknown>, status = 200) {
  const requestId = crypto.randomUUID();
  return new Response(JSON.stringify({ function: FUNCTION_NAME, request_id: requestId, ...body }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "x-request-id": requestId },
  });
}

function get(row: Record<string, unknown>, keys: string[]) {
  const normalized = Object.fromEntries(Object.entries(row).map(([k, v]) => [k.trim().toLowerCase(), v]));
  for (const key of keys) {
    const v = normalized[key.toLowerCase()];
    if (v !== undefined && v !== null && String(v).trim()) return String(v).trim();
  }
  return null;
}

function normalizePhone(raw: string | null) {
  if (!raw) return null;
  const d = raw.replace(/\D/g, "");
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  if (ten.length !== 10) return null;
  // NANP : indicatif et central commencent par 2-9 (ex. +1 169… est invalide).
  if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(ten)) return null;
  return `+1${ten}`;
}

function normalizeWebsite(raw: string | null) {
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw}`;
}

function qualityScore(input: { website: boolean; phone: boolean; email: boolean; city: boolean; category: boolean }) {
  return (input.website ? 20 : 0) + (input.phone ? 25 : 0) + (input.email ? 20 : 0) + (input.city ? 20 : 0) + (input.category ? 15 : 0);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const caller = await requireAdminCaller(req, corsHeaders, FUNCTION_NAME);
  if (!caller.ok) return caller.response;

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return jsonResponse({ ok: false, message: "Backend credentials missing" }, 500);

  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonResponse({ ok: false, message: "Invalid import payload", errors: parsed.error.flatten().fieldErrors }, 400);

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { rows, auto_send, segment } = parsed.data;
  const defaultSourceName = parsed.data.source_name ?? "manual";
  const defaultSourceType = parsed.data.source_type ?? null;
  const defaultSourcePublisher = parsed.data.source_publisher ?? null;
  const batchInsert = await supabase.from("acquisition_manual_import_batches").insert({
    status: "running",
    source: "manual",
    row_count: rows.length,
    started_at: new Date().toISOString(),
  }).select("id").single();
  if (batchInsert.error) return jsonResponse({ ok: false, message: batchInsert.error.message }, 500);

  const batchId = batchInsert.data.id;
  let imported = 0;
  let verified = 0;
  let queued = 0;
  let errors = 0;
  const results: Array<Record<string, unknown>> = [];

  // Resolve only through the existing qualification bridge. Imports never
  // create a second identity pipeline or grant consent.
  const reconcileLead = async (id: string): Promise<Record<string, unknown>> => {
    if (segment !== "laval_peintres") return {};
    try {
      const found = await resolveImportedLead(supabase, id);
      return {
        lead_reconciliation: found.reason ?? (found.lead_id ? "existing_lead" : "pending_qualification"),
        contractor_lead_id: found.lead_id,
        next_action: found.reason ? "human_review" : found.lead_id ? "check_commercial_email" : "qualify_commercial_email",
      };
    } catch {
      errors++;
      return { lead_reconciliation: "retryable_error", contractor_lead_id: null };
    }
  };

  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i];
    const company = get(raw, ["company", "entreprise", "business", "business_name", "name"]);
    const contact = get(raw, ["contact", "contact_name", "nom"]);
    const phone = get(raw, ["phone", "téléphone", "telephone", "tel"]);
    const email = get(raw, ["email", "courriel"]);
    const website = get(raw, ["website", "site", "site web", "website_url"]);
    const city = get(raw, ["city", "ville"]);
    const category = get(raw, ["category", "catégorie", "trade", "service"]);
    // Provenance publique EXACTE de la donnée de contact. Jamais inventée :
    // sans URL publique documentée, la fiche reste non contactable.
    const sourceUrl = get(raw, ["source_url", "provenance_url", "url_source"]);
    const sourceType = get(raw, ["source_type"]) ?? defaultSourceType;
    const sourcePublisher = get(raw, ["source_publisher"]) ?? defaultSourcePublisher;
    const region = get(raw, ["region", "région"]);
    const googlePlaceId = get(raw, ["google_place_id", "place_id"]);
    const googleBusinessUrl = get(raw, ["google_business_url"])
      ?? (sourceUrl && /google\.[a-z.]+\/maps|maps\.google\./i.test(sourceUrl) ? sourceUrl : null);
    // Catégorie canonique du segment « services résidentiels » : requise pour
    // que l'offre 12 mois gratuits puisse être résolue côté serveur.
    const serviceCategorySlug = normalizeServiceCategory(category ?? null);
    const phoneE164 = normalizePhone(phone);
    const websiteUrl = normalizeWebsite(website);
    const score = qualityScore({ website: !!websiteUrl || !!sourceUrl, phone: !!phoneE164, email: !!email, city: !!city, category: !!category });

    const rowBase = { batch_id: batchId, row_number: i + 1, company, contact, phone, email, website, city, category };
    if (!company) {
      errors += 1;
      await supabase.from("acquisition_manual_import_rows").insert({ ...rowBase, status: "failed", error: "company_missing" });
      results.push({ row: i + 1, status: "failed", error: "company_missing" });
      continue;
    }

    const prospectPayload = {
      business_name: company,
      legal_name: company,
      category,
      website_url: websiteUrl,
      phone_source_url: sourceUrl,
      google_place_id: googlePlaceId,
      google_business_url: googleBusinessUrl,
      service_category_slug: serviceCategorySlug,
      region,
      phone_primary: phoneE164 ?? phone,
      phone_e164: phoneE164,
      phone_line_type: "unknown",
      // Aucun Lookup fournisseur n'est appelé à l'import : le statut reste
      // « unverified » jusqu'à la vérification du numéro par le worker.
      phone_validation_status: "unverified",
      // A valid E.164 format does not prove that a number accepts SMS.
      // The phone worker must validate the channel before enabling outreach.
      sms_eligible: false,
      email: email?.toLowerCase() ?? null,
      city,
      // Fail-closed : une fiche sans provenance publique documentée n'est
      // jamais marquée "verified" et ne peut donc pas être contactée.
      verification_status: score >= 70 && !!phoneE164 && !!sourceUrl ? "verified" : "needs_enrichment",
      data_quality_score: score,
      source: defaultSourceName,
      source_urls: {
        manual_import_batch: batchId,
        contact,
        segment: segment ?? null,
        public_source_url: sourceUrl,
        public_source_type: sourceType,
        public_source_publisher: sourcePublisher,
      },
      verified_at: score >= 70 && !!phoneE164 && !!sourceUrl ? new Date().toISOString() : null,
      last_enriched_at: new Date().toISOString(),
      last_action_at: new Date().toISOString(),
      outreach_status: "none",
    };

    // Déduplication stricte : google_place_id → téléphone E.164 → courriel →
    // domaine → nom + ville. Une entreprise déjà connue n'est JAMAIS écrasée
    // (son historique de contact, son statut et sa provenance sont préservés).
    const findOne = async (col: string, op: "eq" | "ilike", val: string) => {
      const q = supabase.from("verified_contractor_prospects").select("id").limit(1);
      const r = op === "eq" ? await q.eq(col, val) : await q.ilike(col, val);
      return r.data?.[0]?.id ?? null;
    };
    const domain = websiteUrl ? websiteUrl.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split(/[/?#]/)[0].toLowerCase() : null;
    let dupId: string | null = null;
    let dupBy: string | null = null;
    if (!dupId && googlePlaceId) { dupId = await findOne("google_place_id", "eq", googlePlaceId); dupBy = "google_place_id"; }
    if (!dupId && phoneE164) { dupId = await findOne("phone_e164", "eq", phoneE164); dupBy = "phone_e164"; }
    if (!dupId && email) { dupId = await findOne("email", "eq", email.toLowerCase()); dupBy = "email"; }
    if (!dupId && domain) { dupId = await findOne("website_url", "ilike", `%${domain}%`); dupBy = "domain"; }
    if (!dupId && city) {
      const { data: byName } = await supabase.from("verified_contractor_prospects").select("id")
        .ilike("business_name", company).ilike("city", `${city}%`).limit(1);
      dupId = byName?.[0]?.id ?? null; dupBy = "name_city";
    }
    if (dupId) {
      await supabase.from("acquisition_manual_import_rows").insert({ ...rowBase, prospect_id: dupId, status: "duplicate", error: `duplicate_${dupBy}` });
      results.push({ row: i + 1, status: "duplicate", duplicate_by: dupBy, prospect_id: dupId, ...await reconcileLead(dupId) });
      continue;
    }
    const write = await supabase.from("verified_contractor_prospects").insert(prospectPayload).select("id,business_name,city,category,source,verification_status").single();

    if (write.error || !write.data) {
      errors += 1;
      await supabase.from("acquisition_manual_import_rows").insert({ ...rowBase, status: "failed", error: write.error?.message ?? "prospect_write_failed" });
      results.push({ row: i + 1, status: "failed", error: write.error?.message });
      continue;
    }

    imported += 1;
    if (write.data.verification_status === "verified") verified += 1;
    await supabase.from("acquisition_pipeline_events").insert({
      prospect_id: write.data.id,
      business_name: write.data.business_name,
      city: write.data.city,
      category: write.data.category,
      source: "manual",
      stage: "scraped",
      metadata: { import_batch: batchId },
    });

    let rowStatus = write.data.verification_status === "verified" ? "needs_review" : "imported";
    if (write.data.verification_status === "verified") {
      await supabase.from("acquisition_queue").upsert({
        prospect_id: write.data.id,
        // Public-source verification does not validate the carrier or CASL.
        // Senders must not see a ready_sms entry until validation is complete.
        state: "needs_enrichment",
        channel: null,
        next_action_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: "prospect_id" });
      // Deliberately not counted as an outbound-ready queue entry.
      rowStatus = "needs_review";
      await supabase.from("acquisition_pipeline_events").insert({
        prospect_id: write.data.id,
        business_name: write.data.business_name,
        city: write.data.city,
        category: write.data.category,
        source: "manual",
        stage: "verified",
        metadata: { import_batch: batchId, channel_validation_pending: true },
      });
    }

    await supabase.from("acquisition_manual_import_rows").insert({ ...rowBase, prospect_id: write.data.id, status: rowStatus, normalized: prospectPayload });
    results.push({ row: i + 1, status: rowStatus, prospect_id: write.data.id, ...await reconcileLead(write.data.id) });
  }

  let sendResult: any = auto_send
    ? { ok: true, sent: 0, blocked: true, reason: "channel_validation_required_before_outreach" }
    : null;
  if (auto_send && queued > 0 && segment !== "laval_peintres") {
    const res = await fetch(`${url}/functions/v1/send-verified-batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceKey}` },
      body: JSON.stringify({ dry_run: false, limit: Math.min(queued, 25) }),
    });
    sendResult = await res.json().catch(() => ({}));
  }

  const sent = Number(sendResult?.sent ?? 0);
  await supabase.from("acquisition_manual_import_batches").update({
    status: "completed",
    imported_count: imported,
    verified_count: verified,
    queued_count: queued,
    sent_count: sent,
    error_count: errors,
    completed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", batchId);

  await supabase.from("acquisition_source_health").upsert({
    source: "manual",
    status: imported > 0 ? "healthy" : "degraded",
    last_run_at: new Date().toISOString(),
    last_success_at: imported > 0 ? new Date().toISOString() : null,
    found_last_run: imported,
    found_24h: imported,
    consecutive_zero_runs: imported > 0 ? 0 : 1,
    updated_at: new Date().toISOString(),
  }, { onConflict: "source" });

  return jsonResponse({ ok: true, batch_id: batchId, imported, verified, queued, sent, errors, results, send_result: sendResult });
});
