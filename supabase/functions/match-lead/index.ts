// PROTECTED FILE — Homeowner → Contractor matcher.
// Reads real UNPRO schema: contractors + contractor_service_areas + contractor_category_assignments.
// Filters to recommendation-eligible pros only, then ranks.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

import { evaluateInsulationRules } from "../_shared/insulationProject.ts";
import { ADDRESS_FIELD_MASK, effectiveTerritoryRules, needsAddressDetail, pickAddressHit, placesToHits, propertyPoint, territoryVerdict, type HomeownerLocation, type StoredTerritoryRule } from "../_shared/territoryRules.ts";
import { projectSizeFit, readDeclaredSizes, type DeclaredSize } from "../_shared/projectSizeFit.ts";
import { placesSearchTextRaw } from "../_shared/googleMapsConnector.ts";
import { atticMaterialSupported, atticServiceSupported, validateAtticPreview } from "../_shared/atticMatchPreview.ts";
import { rankPreferences, nonProduction } from "../_shared/profileAlignment.ts";
import { validateRenoPreview, resolveRenoCandidates } from "../_shared/renoMatchPreview.ts";

const atticPreviewWindows = new Map<string, { count: number; until: number }>();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface LeadRow {
  id: string;
  lead_type: "contractor" | "broker";
  city: string | null;
  project_category: string | null;
  specialty_needed: string | null;
  budget_min: number | null;
  budget_max: number | null;
  language: string | null;
  payload?: { project_context?: unknown };
}

interface ContractorRow {
  id: string;
  business_name: string | null;
  city: string | null;
  aipp_score: number | null;
  rating: number | null;
  review_count: number | null;
  years_experience: number | null;
  verification_status: string | null;
  // Derived from the canonical matching profile; not a contractors column.
  languages_spoken?: string[] | null;
}

export {
  canonicalCategorySlug,
  normCity,
  rbqGatePasses,
  servesCityGate,
  BAD_LICENCE_STATES,
  REFUSED_RESPONSE_STATES,
  assertQueryOk,
  categoryMatches,
} from "./gates.ts";
import {
  canonicalCategorySlug,
  normCity,
  rbqGatePasses,
  servesCityGate,
  BAD_LICENCE_STATES,
  REFUSED_RESPONSE_STATES,
  assertQueryOk,
  categoryMatches,
} from "./gates.ts";


function scoreContractor(
  c: ContractorRow,
  servesCity: boolean,
  matchesCategory: boolean,
  lead: LeadRow,
) {
  let score = 0;
  const reasons: string[] = [];

  if (servesCity) {
    score += 25;
    reasons.push("Dessert la zone");
  }
  if (matchesCategory) {
    score += 25;
    reasons.push("Catégorie exacte");
  }

  const aipp = c.aipp_score ?? 0;
  if (aipp > 0) {
    score += Math.round(aipp * 0.2); // up to +20
    reasons.push(`Score AIPP ${aipp}`);
  }

  const rating = c.rating ?? 0;
  const rc = c.review_count ?? 0;
  if (rating > 0 && rc > 0) {
    score += Math.min(Math.round(rating * 2), 10);
    reasons.push(`${rating.toFixed(1)}★ (${rc} avis)`);
  }

  const exp = c.years_experience ?? 0;
  if (exp > 0) {
    score += Math.min(exp, 10);
    reasons.push(`${exp} ans d'expérience`);
  }

  if (c.verification_status === "verified") {
    score += 5;
    reasons.push("Vérifié");
  }

  if (
    lead.language &&
    Array.isArray(c.languages_spoken) &&
    c.languages_spoken.map((l) => l.toLowerCase()).includes(lead.language.toLowerCase())
  ) {
    score += 5;
    reasons.push("Même langue");
  }

  return {
    id: c.id,
    business_name: c.business_name,
    plan: null,
    score: Math.min(score, 100),
    reasons,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAuth = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const token = authHeader.replace("Bearer ", "");
    // This pinned SDK exposes getUser, not getClaims. Verify the bearer
    // with Auth rather than trusting a decoded/client-supplied subject.
    const { data: authData, error: authError } =
      await supabaseAuth.auth.getUser(token);
    if (authError || !authData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerId = authData.user.id;
    if (!callerId) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const rawBody = await req.text();
    if (rawBody.length > 16000) return new Response(JSON.stringify({ error: "request_too_large" }), { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const body = JSON.parse(rawBody);
    const mcpPreview = body.action === "mcp_reno_preview";
    const renoPreview = validateRenoPreview(body);
    const previewProof = mcpPreview ? { external_geocode: false } : {};
    const atticPreview = body.action === "attic_preview" ? validateAtticPreview(body) : null;
    let preview: { address: string; city: string; project: Record<string, unknown> } | null = atticPreview;
    const leadId = typeof body.leadId === "string" ? body.leadId : null;
    if (!leadId && !preview && !renoPreview) {
      return new Response(JSON.stringify({ error: "leadId is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    if (renoPreview) {
      const { data: property, error } = await supabase.from("properties").select("id, city, address")
        .eq("id", renoPreview.propertyId).eq("user_id", callerId).eq("is_active", true).maybeSingle();
      if (error) throw Error("property_read_failed");
      if (!property || !/\d/.test(property.address ?? "") || !property.city) return new Response(JSON.stringify({ error: "property_required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      // Existing preview branch exits before all match/lead writes.
      preview = { address: property.address, city: property.city, project: renoPreview.project };
    }

    if (preview) {
      const now = Date.now();
      for (const [id, window] of atticPreviewWindows) if (window.until <= now) atticPreviewWindows.delete(id);
      const window = atticPreviewWindows.get(callerId) ?? { count: 0, until: now + 3600000 };
      if (window.count >= 30 || atticPreviewWindows.size >= 5000 && !atticPreviewWindows.has(callerId)) return new Response(JSON.stringify({ error: "preview_rate_limit" }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      window.count++; atticPreviewWindows.set(callerId, window);
    }
    const { data: lead, error: leadErr } = preview ? { data: {
      id: "", lead_type: "contractor", city: preview.city, project_category: renoPreview?.category ?? "isolation", specialty_needed: renoPreview ? String(renoPreview.project.surface ?? renoPreview.category) : "attic",
      ...(renoPreview ? { property_id: renoPreview.propertyId } : {}),
      budget_min: null, budget_max: null, language: preview.project.language, payload: { project_context: preview.project },
    }, error: null } : await supabase.from("leads").select("*").eq("id", leadId).single();

    if (leadErr || !lead) {
      return new Response(JSON.stringify({ error: "Lead introuvable" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Autorisation : le demandeur doit posséder la demande, ou être admin.
    const ownerId = (lead as any).owner_profile_id ?? null;
    let authorized = !!preview || !!ownerId && String(ownerId) === callerId;
    if (!authorized) {
      const { data: adminRole } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", callerId)
        .eq("role", "admin")
        .maybeSingle();
      authorized = !!adminRole;
    }
    if (!authorized) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const typedLead = lead as unknown as LeadRow;

    /**
     * Le rejeu ne doit jamais empiler des jumelages : on retire uniquement
     * les rangées recalculables (en attente). Un jumelage réellement accepté
     * ou répondu n'est jamais détruit.
     */
    const resetPendingMatches = async (exceptId?: string | null) => {
      let q = supabase
        .from("matches")
        .delete()
        .eq("lead_id", leadId)
        .eq("response_status", "pending");
      if (exceptId) q = q.neq("id", exceptId);
      const { error } = await q;
      if (error) throw new Error(`matches_cleanup_failed: ${error.message}`);
    };



    // ── Broker path (unchanged legacy) ─────────────────────────────────
    if (typedLead.lead_type === "broker") {
      await resetPendingMatches();
      const { data: brokers } = await supabase
        .from("broker_profiles")
        .select("id, city, service_areas, specialties, languages, years_experience");

      const scoredBrokers = (brokers ?? [])
        .map((b: any) => {
          let s = 0;
          const reasons: string[] = [];
          const areas = (b.service_areas as string[]) || [];
          const specs = (b.specialties as string[]) || [];
          if (
            typedLead.city &&
            (areas.map(normCity).includes(normCity(typedLead.city)) ||
              normCity(b.city) === normCity(typedLead.city))
          ) {
            s += 25;
            reasons.push("Dessert la zone");
          }
          if (typedLead.project_category && specs.includes(typedLead.project_category)) {
            s += 20;
            reasons.push("Spécialité correspondante");
          }
          return { id: b.id as string, score: s, reasons };
        })
        .filter((m) => m.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5);

      if (scoredBrokers.length > 0) {
        const rows = scoredBrokers.map((m, i) => ({
          lead_id: leadId,
          match_type: "broker",
          broker_id: m.id,
          score: m.score,
          rank_position: i + 1,
          reasons: m.reasons,
          status: i === 0 ? "primary" : "suggested",
          response_status: "pending",
        }));
        const { data: inserted } = await supabase.from("matches").insert(rows).select("id, rank_position");
        const primaryId = inserted?.find((m: any) => m.rank_position === 1)?.id ?? null;
        await supabase
          .from("leads")
          .update({ status: "matched", matching_status: "matched", assigned_match_id: primaryId })
          .eq("id", leadId);
      } else {
        await supabase
          .from("leads")
          .update({ status: "no_match", matching_status: "empty" })
          .eq("id", leadId);
      }

      return new Response(
        JSON.stringify({ ok: true, matches_count: scoredBrokers.length, matches: scoredBrokers }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ── Contractor path (real schema) ──────────────────────────────────
    // 1. Bassin strictement admissible : aucun entrepreneur en attente,
    //    licence RBQ vérifiée, active et non expirée.
    const poolRes = await supabase
      .from("contractors")
      .select(
        "id, slug, business_name, city, aipp_score, rating, review_count, years_experience, verification_status, rbq_number, rbq_compliance_status, rbq_verified_at, rbq_expiry_date",
      )
      .eq("account_status", "active")
      .eq("booking_enabled", true)
      .eq("is_accepting_appointments", true)
      .eq("verification_status", "verified")
      .eq("rbq_compliance_status", "verified")
      // Même gate public que Clara : un profil publié en attente de
      // vérification reste visible mais jamais recommandé.
      .eq("public_status", "verified_active")
      .not("rbq_number", "is", null)
      .not("rbq_verified_at", "is", null);
    const poolRaw = assertQueryOk<any[]>("contractors_pool_read", poolRes);

    let contractors = (poolRaw ?? []).filter((c: any) => rbqGatePasses(c) && !nonProduction(c));

    // Preuve plus forte : une licence explicitement invalide exclut le pro.
    if (contractors.length > 0) {
      const licencesRes = await supabase
        .from("contractor_licenses")
        .select("contractor_id, status, expiry_date")
        .in("contractor_id", contractors.map((c: any) => c.id));
      const licences = assertQueryOk<any[]>("contractor_licenses_read", licencesRes);
      const blocked = new Set<string>();
      for (const l of (licences ?? []) as any[]) {
        const status = String(l.status ?? "").toLowerCase();
        const expired = l.expiry_date && new Date(l.expiry_date).getTime() <= Date.now();
        if (BAD_LICENCE_STATES.has(status) || expired) blocked.add(String(l.contractor_id));
      }
      contractors = contractors.filter((c: any) => !blocked.has(String(c.id)));
    }

    const contractorIds = contractors.map((c: any) => c.id);
    if (contractorIds.length === 0) {
      if (preview) return new Response(JSON.stringify({ ok: true, preview: true, ...previewProof, matches: [], matches_count: 0, reason: "no_eligible_pool" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const { error: emptyPoolErr } = await supabase
        .from("leads")
        .update({
          status: "no_match",
          matching_status: "empty",
          assigned_match_id: null,
          assigned_contractor_id: null,
        })
        .eq("id", leadId);
      if (emptyPoolErr) throw new Error(`lead_update_failed: ${emptyPoolErr.message}`);
      return new Response(
        JSON.stringify({ ok: true, matches_count: 0, matches: [], reason: "no_eligible_pool" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Catégorie canonique réellement utilisée pour l'admissibilité.
    const canonicalCategory = canonicalCategorySlug(typedLead.project_category);

    // 2. Load service areas + category assignments + compatibility rules in parallel.
    //    Toute erreur est propagée : jamais de repli silencieux sur un tableau vide.
    const [areasRes, catsRes, catRowRes, compatRulesRes] = await Promise.all([
      supabase
        .from("contractor_service_areas")
        .select("contractor_id, city_name")
        .in("contractor_id", contractorIds),
      supabase
        .from("contractor_category_assignments")
        .select("contractor_id, category_id, service_categories!inner(slug)")
        .in("contractor_id", contractorIds),
      canonicalCategory
        ? supabase
            .from("service_categories")
            .select("id, slug")
            .eq("slug", canonicalCategory)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null } as any),

      supabase
        .from("contractor_matching_rules")
        .select("contractor_id, rule_type, rule_key, payload, source, confirmed_by_contractor")
        .in("contractor_id", contractorIds)
        .eq("is_active", true),
    ]);

    const areas = assertQueryOk<any[]>("contractor_service_areas_read", areasRes);
    const cats = assertQueryOk<any[]>("contractor_categories_read", catsRes);
    const catRow = assertQueryOk<any>("service_category_read", catRowRes);
    const compatRules = assertQueryOk<any[]>("contractor_matching_rules_read", compatRulesRes);
    // No product/attic evidence means no reason to read private plans or pay
    // for address detail. This early preview exit is strictly read-only.
    if (atticPreview || renoPreview?.project.insulation_zone === "attic") {
      const atticCandidates = contractors.filter((c: any) => atticServiceSupported((compatRules ?? []).filter((r: any) => r.contractor_id === c.id)));
      const supported = atticCandidates.filter((c: any) => atticMaterialSupported(String(preview?.project.preferred_material ?? "unknown"), (compatRules ?? []).filter((r: any) => r.contractor_id === c.id)));
      if (!supported.length) return new Response(JSON.stringify({ ok: true, preview: true, ...previewProof, matches: [], matches_count: 0,
        reason: atticCandidates.length ? "material_support_unconfirmed" : "attic_support_unconfirmed" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Territoires et tailles DÉCLARÉS par l'entrepreneur (profil de jumelage,
    // plan personnalisé). Erreur de lecture = échec explicite, jamais un repli.
    const [profilesRes, quotesRes] = await Promise.all([
      supabase.from("contractor_matching_profiles").select("contractor_id, answers, updated_at")
        .in("contractor_id", contractorIds).order("updated_at", { ascending: false }),
      supabase.from("contractor_pricing_quotes").select("contractor_id, input_payload, created_at")
        .in("contractor_id", contractorIds).not("input_payload->project_size_mix", "is", null)
        .order("created_at", { ascending: false }).limit(500),
    ]);
    const profiles = assertQueryOk<any[]>("contractor_matching_profiles_read", profilesRes);
    const sizeQuotes = assertQueryOk<any[]>("contractor_size_quotes_read", quotesRes);
    const languagesByContractor = new Map<string, string[]>();
    for (const p of profiles ?? []) {
      const id = String(p.contractor_id);
      if (languagesByContractor.has(id)) continue; // most recent profile wins
      const languages = p.answers?.languages;
      languagesByContractor.set(id, Array.isArray(languages)
        ? languages.filter((value: unknown): value is string => typeof value === "string")
        : []);
    }
    const territoryByContractor = new Map<string, StoredTerritoryRule[]>();
    for (const p of profiles ?? []) {
      const id = String(p.contractor_id);
      if (territoryByContractor.has(id)) continue; // plus récent d'abord
      // Inclusions : seulement si l'entrepreneur a confirmé ses préférences.
      // Exclusions : toujours appliquées (restreindre ne crée aucune couverture).
      territoryByContractor.set(id, effectiveTerritoryRules(p.answers));
    }
    // Tailles : profil de jumelage canonique d'abord (survit au devis), puis
    // dernier devis seulement pour les dossiers antérieurs à cette copie.
    const sizesByContractor = new Map<string, DeclaredSize[]>();
    for (const p of profiles ?? []) {
      const id = String(p.contractor_id);
      if (sizesByContractor.has(id)) continue;
      const fromProfile = readDeclaredSizes(p.answers);
      if (fromProfile.length) sizesByContractor.set(id, fromProfile);
    }
    for (const q of sizeQuotes ?? []) {
      const id = String(q.contractor_id);
      if (!sizesByContractor.has(id)) sizesByContractor.set(id, readDeclaredSizes(q.input_payload));
    }
    // Adresse du propriétaire : coordonnées de la fiche propriété, sinon adresse
    // géocodée sans ambiguïté (un seul résultat de niveau adresse). Le centre de
    // la ville n'établit JAMAIS un rayon. Lecture seule : rien n'est réécrit.
    let leadLocation: HomeownerLocation = { city: typedLead.city ?? null };
    if (!mcpPreview && atticPreview && [...territoryByContractor.values()].some(rules => needsAddressDetail(rules, leadLocation))) {
      try {
        const res = await placesSearchTextRaw(`${preview!.address}, Canada`, { maxResults: 3 }, ADDRESS_FIELD_MASK);
        const hit = pickAddressHit(placesToHits(res.places));
        leadLocation.point = hit?.point ?? null; leadLocation.areas = hit?.areas ?? null;
      } catch { /* Fail closed for radius and uncertain exclusions, exactly like existing matching. */ }
    }
    if ((lead as { property_id?: string | null }).property_id) {
      const { data: prop, error: propErr } = await supabase.from("properties")
        .select("latitude, longitude, neighborhood, full_address, normalized_address, postal_code, city")
        .eq("id", (lead as { property_id: string }).property_id).maybeSingle();
      if (propErr) throw new Error(`property_read: ${propErr.message}`);
      if (prop) {
        leadLocation = { city: typedLead.city ?? prop.city ?? null, neighborhood: prop.neighborhood ?? null, point: propertyPoint(prop) };
        const addr = prop.normalized_address || prop.full_address;
        const needsDetail = [...territoryByContractor.values()].some((rules) => needsAddressDetail(rules, leadLocation));
        if (!mcpPreview && needsDetail && addr) {
          try {
            const res = await placesSearchTextRaw(`${addr}${prop.postal_code ? `, ${prop.postal_code}` : ""}, Canada`, { maxResults: 3 }, ADDRESS_FIELD_MASK);
            const hit = pickAddressHit(placesToHits(res.places));
            if (!leadLocation.point) leadLocation.point = hit?.point ?? null;
            leadLocation.areas = hit?.areas ?? null;
          } catch { /* précision manquante : les exclusions non vérifiables restent bloquantes */ }
        }
      }
    }


    // Profil de compatibilité → règles appliquées au classement.
    // Les règles `inferred` n'excluent JAMAIS : elles modulent seulement le score.
    interface CompatRules {
      excludedServices: Set<string>;
      priorityServices: Set<string>;
      blockedCities: Set<string>;
      priorityCities: Set<string>;
      cityMin: Map<string, number>;
      floorCents: number | null;
      paused: boolean;
      softHits: number;
    }
    const rulesByContractor = new Map<string, CompatRules>();
    for (const r of (compatRules ?? []) as any[]) {
      const key = r.contractor_id as string;
      if (!rulesByContractor.has(key)) {
        rulesByContractor.set(key, {
          excludedServices: new Set(),
          priorityServices: new Set(),
          blockedCities: new Set(),
          priorityCities: new Set(),
          cityMin: new Map(),
          floorCents: null,
          paused: false,
          softHits: 0,
        });
      }
      const bucket = rulesByContractor.get(key)!;
      const hard = r.source !== "inferred" && r.confirmed_by_contractor === true;
      const p = (r.payload ?? {}) as any;
      if (r.rule_type === "hard_exclusion" && hard) {
        if (p.service_slug) bucket.excludedServices.add(String(p.service_slug));
        if (p.city_slug) bucket.blockedCities.add(normCity(String(p.city_slug)));
      } else if (r.rule_type === "priority") {
        if (p.service_slug) bucket.priorityServices.add(String(p.service_slug));
        if (p.city_slug) bucket.priorityCities.add(normCity(String(p.city_slug)));
      } else if (r.rule_type === "soft_preference") {
        bucket.softHits += 1;
        if (p.city_slug && typeof p.min_project_cents === "number") {
          bucket.cityMin.set(normCity(String(p.city_slug)), p.min_project_cents);
        }
        if (r.rule_key === "floor_project" && typeof p.min_project_cents === "number") {
          bucket.floorCents = p.min_project_cents;
        }
      } else if (r.rule_type === "capacity" && hard) {
        bucket.paused = p.paused === true;
      }
    }

    const areasByContractor = new Map<string, Set<string>>();
    (areas ?? []).forEach((a: any) => {
      const key = a.contractor_id as string;
      if (!areasByContractor.has(key)) areasByContractor.set(key, new Set());
      areasByContractor.get(key)!.add(normCity(a.city_name));
    });

    const catsByContractor = new Map<string, Set<string>>();
    (cats ?? []).forEach((c: any) => {
      const key = c.contractor_id as string;
      if (!catsByContractor.has(key)) catsByContractor.set(key, new Set());
      const slug = (c.service_categories?.slug as string) ?? "";
      if (slug) catsByContractor.get(key)!.add(slug);
    });

    const leadCitySlug = normCity(typedLead.city);
    const targetCategorySlug = (catRow as any)?.slug ?? (catRow as any)?.data?.slug ?? canonicalCategory;
    const wantedCat = targetCategorySlug;

    let scored = (contractors ?? [])
      .map((c: any) => {
        const atticProject = typedLead.payload?.project_context as Record<string, unknown> | undefined;
        if ((atticPreview || renoPreview?.project.insulation_zone === "attic") && !atticServiceSupported((compatRules ?? []).filter((r: any) => r.contractor_id === c.id))) {
          return { id: c.id, business_name: c.business_name, plan: null, score: 0, reasons: ["Compétence entretoit non confirmée"] };
        }
        if (atticProject?.insulation_zone === "attic" && typeof atticProject.preferred_material === "string" &&
          !atticMaterialSupported(atticProject.preferred_material, (compatRules ?? []).filter((r: any) => r.contractor_id === c.id))) {
          return { id: c.id, business_name: c.business_name, plan: null, score: 0, reasons: ["Compatibilité du matériau non confirmée"] };
        }
        const areaSet = areasByContractor.get(c.id) ?? new Set<string>();
        // Territoire : une rangée `contractor_service_areas` explicite est
        // obligatoire. La ville inscrite au profil ne qualifie jamais seule.
        // Exclusion déclarée prioritaire, puis zone explicite ou rayon prouvé.
        const territory = territoryVerdict(territoryByContractor.get(String(c.id)) ?? [], leadLocation);
        if (territory.verdict === "excluded") {
          return { id: c.id, business_name: c.business_name, plan: null, score: 0, reasons: [territory.reason] };
        }
        // Zone exclue non vérifiable (adresse imprécise) : jamais desservi.
        const servesCity = !territory.exclusionUncertain && (servesCityGate(areaSet, typedLead.city) || territory.verdict === "covered");
        const catSet = catsByContractor.get(c.id) ?? new Set<string>();
        const matchesCategory = categoryMatches(catSet, wantedCat, renoPreview?.project.paintingLocation ?? (typedLead.payload?.project_context as any)?.paintingLocation);
        // Admissibilité dure : catégorie canonique assignée ET territoire desservi.
        if (!matchesCategory || !servesCity) {
          return { id: c.id, business_name: c.business_name, plan: null, score: 0, reasons: [] };
        }
        const base = scoreContractor({ ...c, languages_spoken: languagesByContractor.get(String(c.id)) ?? [] }, servesCity, matchesCategory, typedLead);
        if (territory.verdict === "covered" && !servesCityGate(areaSet, typedLead.city)) base.reasons.push(territory.reason);
        const size = projectSizeFit(sizesByContractor.get(String(c.id)) ?? [], { min: typedLead.budget_min, max: typedLead.budget_max });
        if (size.fit === "refused") return { ...base, score: 0, reasons: [...base.reasons, size.reason as string] };
        if (size.fit === "preferred") { base.score = Math.min(100, base.score + 5); base.reasons.push(size.reason as string); }
        const projectFit = evaluateInsulationRules(typedLead.payload?.project_context, (compatRules ?? []).filter((r: any) => r.contractor_id === c.id));
        if (!projectFit.eligible) return { ...base, score: 0, reasons: projectFit.reasons };
        base.score = Math.min(100, base.score + projectFit.boost);
        base.reasons.push(...projectFit.reasons);


        // ── Profil de compatibilité ───────────────────────────────────
        const compat = rulesByContractor.get(c.id);
        if (!compat) return base;

        const wanted = wantedCat ?? typedLead.specialty_needed ?? null;
        const budget = typedLead.budget_max ?? typedLead.budget_min ?? null;
        const budgetCents = budget != null ? Math.round(Number(budget) * 100) : null;

        if (compat.paused) return { ...base, score: 0, reasons: [...base.reasons, "Agenda en pause"] };
        if (wanted && compat.excludedServices.has(wanted)) {
          return { ...base, score: 0, reasons: [...base.reasons, "Service non recherché"] };
        }
        if (leadCitySlug && compat.blockedCities.has(leadCitySlug)) {
          return { ...base, score: 0, reasons: [...base.reasons, "Territoire exclu"] };
        }

        let score = base.score;
        const reasons = [...base.reasons];
        if (wanted && compat.priorityServices.has(wanted)) {
          score += 15;
          reasons.push("Service prioritaire");
        }
        if (leadCitySlug && compat.priorityCities.has(leadCitySlug)) {
          score += 10;
          reasons.push("Territoire prioritaire");
        }
        const cityMin = leadCitySlug ? compat.cityMin.get(leadCitySlug) ?? null : null;
        const minRequired = Math.max(cityMin ?? 0, compat.floorCents ?? 0) || null;
        if (minRequired && budgetCents != null && budgetCents < minRequired) {
          score -= 25;
          reasons.push("Sous le minimum de projet déclaré");
        }
        return { ...base, score: Math.max(0, Math.min(score, 100)), reasons };
      })
      // catégorie canonique + territoire déjà exigés : score résiduel requis
      .filter((m) => m.score >= 50)
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

    // Use the verified property owner on preview and the stored owner on final matching.
    // Never accept a user or a preference vector from the request body.
    const preferenceOwner = preview ? callerId : ownerId;
    if (preferenceOwner && scored.length && !nonProduction(lead) &&
        !nonProduction(typedLead.payload) && !nonProduction(preview) &&
        !nonProduction({email:authData.user.email}) && !nonProduction(authData.user.user_metadata) && !nonProduction(authData.user.app_metadata)) {
      try {
        const preferences = () => supabase.from("profile_alignment_answers")
          .select("question_id,contractor_id,answer_code,alignment_questions!inner(is_active)")
          .eq("alignment_questions.is_active",true).eq("source","questionnaire")
          .is("property_id",null).in("answer_code",["A","B","C"]).order("updated_at");
        const {data:mine,error} = await preferences().eq("user_id",preferenceOwner).is("contractor_id",null);
        if(!error && mine?.length){
          const replies: {contractor_id:string|null;question_id:string;answer_code:string}[]=[];
          for(let i=0;i<scored.length;i+=30){
            const {data,error:readError} = await preferences().is("user_id",null)
              .in("contractor_id",scored.slice(i,i+30).map(c=>c.id))
              .in("question_id",mine.map(a=>a.question_id));
            if(readError)throw readError;
            replies.push(...(data??[]));
          }
          scored=rankPreferences(scored,mine,replies);
        }
      } catch { console.warn("Optional profile alignment unavailable"); }
    }

    if (renoPreview) {
      const resolved = resolveRenoCandidates(scored, compatRules ?? [], renoPreview.project.financingPreference);
      const winner = resolved.winner;
      const match = winner ? { id: winner.id, name: winner.business_name, slug: contractors.find((c: any) => c.id === winner.id)?.slug ?? null, score: winner.score } : null;
      return new Response(JSON.stringify({ ok: true, preview: true, ...previewProof, question: resolved.question, match, matches_count: match ? 1 : 0 }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (preview) {
      const matches = scored.slice(0, 3).map(m => ({ id: m.id, business_name: m.business_name,
        slug: contractors.find((c: any) => c.id === m.id)?.slug ?? null,
        reasons: m.reasons.filter(reason => !/AIPP|minimum de projet/i.test(reason)) }));
      return new Response(JSON.stringify({ ok: true, preview: true, matches, matches_count: matches.length,
        reason: matches.length ? null : preview.project.preferred_material === "unknown" ? "no_compatible_contractor" : "material_support_unconfirmed" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    // The saved final request uses the same preference as the read-only preview,
    // without changing scores or letting unknown financing bypass eligibility.
    scored = resolveRenoCandidates(scored, compatRules ?? [], (typedLead.payload?.project_context as Record<string, unknown> | undefined)?.financingPreference).ranked.slice(0, 5);
    const eligibleIds = new Set(scored.map((m) => String(m.id)));

    // ── Rejeu idempotent ───────────────────────────────────────────────
    // Un jumelage principal réel encore admissible n'est jamais recréé :
    // son identifiant reste stable et aucune rangée n'est empilée.
    const { data: existing, error: existingErr } = await supabase
      .from("matches")
      .select("id, contractor_id, status, response_status")
      .eq("lead_id", leadId);
    if (existingErr) throw new Error(`matches_read_failed: ${existingErr.message}`);

    const rows = (existing ?? []) as any[];
    const keeper =
      rows.find(
        (m) =>
          m.status === "primary" &&
          m.contractor_id &&
          (m.response_status !== "pending" || eligibleIds.has(String(m.contractor_id))) &&
          !REFUSED_RESPONSE_STATES.has(String(m.response_status ?? "").toLowerCase()),
      ) ?? null;

    if (keeper) {
      // On nettoie seulement les suggestions recalculables autour du principal.
      await resetPendingMatches(String(keeper.id));
      const { error: leadErr2 } = await supabase
        .from("leads")
        .update({
          status: "matched",
          matching_status: "matched",
          assigned_match_id: keeper.id,
          assigned_contractor_id: keeper.contractor_id,
          last_matched_at: new Date().toISOString(),
        })
        .eq("id", leadId);
      if (leadErr2) throw new Error(`lead_update_failed: ${leadErr2.message}`);

      return new Response(
        JSON.stringify({
          ok: true,
          reused: true,
          matches_count: 1,
          primary_match_id: keeper.id,
          eligible_pool: contractorIds.length,
          target_city: typedLead.city,
          target_category: targetCategorySlug,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    await resetPendingMatches();

    if (scored.length > 0) {
      const matchRows = scored.map((m, i) => ({
        lead_id: leadId,
        match_type: "contractor",
        contractor_id: m.id,
        broker_id: null,
        score: m.score,
        rank_position: i + 1,
        reasons: m.reasons,
        status: i === 0 ? "primary" : "suggested",
        response_status: "pending",
      }));

      const { data: insertedMatches, error: insertErr } = await supabase
        .from("matches")
        .insert(matchRows)
        .select("id, rank_position");
      if (insertErr) throw new Error(`matches_insert_failed: ${insertErr.message}`);

      const primaryMatchId =
        insertedMatches?.find((m: any) => m.rank_position === 1)?.id ?? null;

      const { error: leadErr3 } = await supabase
        .from("leads")
        .update({
          status: "matched",
          matching_status: "matched",
          assigned_match_id: primaryMatchId,
          assigned_contractor_id: scored[0].id,
          last_matched_at: new Date().toISOString(),
        })
        .eq("id", leadId);
      if (leadErr3) throw new Error(`lead_update_failed: ${leadErr3.message}`);
    } else {
      const { error: leadErr4 } = await supabase
        .from("leads")
        .update({
          status: "no_match",
          matching_status: "empty",
          assigned_match_id: null,
          assigned_contractor_id: null,
        })
        .eq("id", leadId);
      if (leadErr4) throw new Error(`lead_update_failed: ${leadErr4.message}`);
    }


    return new Response(
      JSON.stringify({
        ok: true,
        matches_count: scored.length,
        matches: scored,
        eligible_pool: contractorIds.length,
        target_city: typedLead.city,
        target_category: targetCategorySlug,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
