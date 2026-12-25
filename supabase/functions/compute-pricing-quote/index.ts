// UNPRO — Personalized Contractor Pricing Quote (v2026.08-growth / pricing_v3)
// Deterministic, server-side pricing engine. SINGLE canonical engine.
// Single source of truth: public.pricing_config (weights) + public.plans (catalog)
// Market factors: public.market_demand, public.city_service_demand_grid,
//                 public.territory_availability(trade, city)
// Capacity truth: public.market_capacity + public.market_capacity_commitments
// Appointment value: public.appointment_values (configurable, provenance-tagged)
// Never invents market data: when signals are missing, factors stay neutral (1.00)
// and data_status downgrades to "declared" or "insufficient".
// Never displays scarcity that is not proven by real remaining positions.


import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import {
  evaluateMargin,
  marginConfigFrom,
  solveBudget,
  solvePack,
  resolveTierCommitment,
  budgetEntryTier,
  sanitizeBudgetFallback,
  PACK_350_TOTAL_CENTS,
  PACK_350_MAX_APPOINTMENTS,
  PACK_350_DURATION_MONTHS,
  type ModeOutcome,
  type PricingMode,
} from "../_shared/pricingModes.ts";
import { readDeclaredSizes } from "../_shared/projectSizeFit.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface Input {
  trade_primary: string;
  trade_secondary?: string | null;
  service_categories?: string[];
  city: string;
  service_cities?: string[];
  service_radius_km?: number;
  /** "goal" = appointments in → budget out. "budget" = budget in → guarantee out. */
  pricing_mode?: PricingMode;
  personalized_volume?: boolean;
  /** Optional manual entry-tier choice (whitelisted cents). */
  entry_tier_cents?: number;
  /** Required when pricing_mode = "budget" (CAD cents). */
  monthly_budget_cents?: number;
  /** Required when pricing_mode = "pack" — one-time amount (CAD cents). */
  total_price_cents?: number;
  /** Delivery window of the pack guarantee (months). */
  guarantee_duration_months?: number;
  /** Rendez-vous exclusifs réellement souhaités par mois (jamais un objectif de contrats). */
  target_monthly_appointments: number;
  /** Objectif de contrats — distinct des rendez-vous et de la capacité. */
  contract_goal_value?: number;
  contract_goal_unit?: "month" | "year";
  average_project_value: number; // CAD dollars
  monthly_capacity: number;
  close_rate_estimate: number; // 0..1 or 0..100
  business_objective?:
    | "visibility"
    | "few_projects"
    | "grow"
    | "expand_territory"
    | "dominate"
    | "exclusivity";
  wants_exclusivity?: boolean;
  preferred_project_types?: string[];
  seasonal_priority?: "spring" | "summer" | "fall" | "winter" | "all";
  current_ai_visibility_score?: number; // 0..100
  rbq_number?: string | null;
  company_name?: string | null;
  website_url?: string | null;
  contractor_id?: string | null;
  session_id?: string | null;
  /** Growth calculator context (persisted, never invented). */
  annual_revenue?: number; // CAD dollars
  gross_margin_percent?: number; // 0..100
  growth_mode?: "percent" | "amount";
  growth_value?: number;
  billing_interval?: "month" | "year";
  source?: string;
}


interface PlanRow {
  code: string;
  name: string;
  monthly_price: number; // cents
  appointments_included: number | null;
  tier_rank: number;
  stripe_monthly_price_id: string | null;
}

const DEFAULT_WEIGHTS = {
  demand_factor_min: 0.9,
  demand_factor_max: 1.25,
  competition_factor_min: 0.9,
  competition_factor_max: 1.2,
  capacity_factor_min: 0.85,
  capacity_factor_max: 1.15,
  exclusivity_multiplier: 1.45,
  territory_multiplier_per_extra_city: 0.12,
  territory_multiplier_cap: 1.6,
  objective_multipliers: {
    visibility: 0.85,
    few_projects: 1.0,
    grow: 1.15,
    expand_territory: 1.25,
    dominate: 1.4,
    exclusivity: 1.45,
  } as Record<string, number>,
};

const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
const round2 = (n: number) => Math.round(n * 100) / 100;
const slug = (s: string) =>
  (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function seasonNow(month: number) {
  if (month >= 2 && month <= 4) return "spring";
  if (month >= 5 && month <= 7) return "summer";
  if (month >= 8 && month <= 10) return "fall";
  return "winter";
}

function seasonalityFor(priority: string | undefined, month: number): number {
  const season = seasonNow(month);
  if (!priority || priority === "all") {
    return season === "summer"
      ? 1.1
      : season === "spring"
        ? 1.08
        : season === "fall"
          ? 1.0
          : 0.95;
  }
  return priority === season ? 1.15 : 0.98;
}

/** Deterministic plan selection driven by required volume + objective. */
/**
 * Plan selection — CAPACITY FIRST, then at most ONE tier of uplift for
 * exclusivity / domination objectives.
 *
 * GUARD: an objective alone can never jump a contractor to the most expensive
 * plan. Only a contractor whose real appointment demand already reaches the
 * top tier (or is one tier below it) can be offered the top tier. This is the
 * defect that offered Domination ($1,499/mo) to an 8-appointment contractor.
 */
function pickPlan(
  input: Input,
  plans: PlanRow[],
  capacityCeiling: number | null,
): { plan: PlanRow; capped: boolean } {
  const ordered = [...plans].sort((a, b) => a.tier_rank - b.tier_rank);
  const target = Math.max(0, input.target_monthly_appointments ?? 0);
  const objective = input.business_objective ?? "grow";

  if (objective === "visibility" && target <= 1) return { plan: ordered[0], capped: false };

  // Smallest plan whose included appointments cover the real target.
  const fitIndex = ordered.findIndex((p) => (p.appointments_included ?? 0) >= target);
  let index = fitIndex >= 0 ? fitIndex : ordered.length - 1;

  const wantsTopEnd =
    input.wants_exclusivity || objective === "exclusivity" || objective === "dominate";
  if (wantsTopEnd) index = Math.min(index + 1, ordered.length - 1);

  // Hard cap: no automatic jump to the priciest plan on objective alone.
  if (index === ordered.length - 1 && fitIndex >= 0 && fitIndex < ordered.length - 2) {
    index = ordered.length - 2;
  }

  // CAPACITY GUARD — never sell guaranteed appointments beyond what the market
  // can actually deliver. Downgrade to the richest plan the market supports.
  let capped = false;
  if (capacityCeiling !== null) {
    while (
      index > 0 &&
      (ordered[index].appointments_included ?? 0) > capacityCeiling
    ) {
      index--;
      capped = true;
    }
    if ((ordered[index].appointments_included ?? 0) > capacityCeiling) capped = true;
  }
  return { plan: ordered[index], capped };
}


function aippFee(score: number | undefined | null): number {
  const s = Number(score ?? 0);
  if (!s) return 0;
  if (s >= 70) return 0;
  if (s >= 50) return 4900;
  if (s >= 30) return 9900;
  return 14900;
}

/** Rabais de volume EXPLICITE sur les rendez-vous supplémentaires (jamais un plafond caché). */
interface VolumeTier {
  min_appointments: number;
  rate: number;
}

const DEFAULT_VOLUME_TIERS: VolumeTier[] = [
  { min_appointments: 10, rate: 0.05 },
  { min_appointments: 25, rate: 0.1 },
  { min_appointments: 50, rate: 0.15 },
  { min_appointments: 100, rate: 0.2 },
];

function volumeTiersFrom(w: any): VolumeTier[] {
  const raw = Array.isArray(w?.volume_discount_tiers) ? w.volume_discount_tiers : null;
  if (!raw?.length) return DEFAULT_VOLUME_TIERS;
  return raw
    .map((t: any) => ({
      min_appointments: Math.max(1, Math.round(Number(t?.min_appointments ?? 0))),
      rate: clamp(Number(t?.rate ?? 0), 0, 0.5),
    }))
    .filter((t: VolumeTier) => Number.isFinite(t.min_appointments) && t.rate > 0)
    .sort((a: VolumeTier, b: VolumeTier) => a.min_appointments - b.min_appointments);
}

function volumeDiscountRate(appointments: number, tiers: VolumeTier[]): number {
  let rate = 0;
  for (const t of tiers) if (appointments >= t.min_appointments) rate = t.rate;
  return rate;
}

/**
 * Prix d'UN rendez-vous exclusif supplémentaire pour CE métier / CE marché.
 *
 * Source 1 (canonique) : `appointment_pricing_benchmarks` (métier × marché,
 * dérivé du coût réel d'acquisition). Un rendez-vous en tonte de pelouse ne
 * vaut pas un rendez-vous en toiture : aucun tarif universel n'est appliqué.
 * Source 2 : moyenne du métier sur les autres marchés.
 * Source 3 : économie déclarée (valeur moyenne × taux de fermeture × part).
 * Sinon : indisponible — jamais un tarif inventé.
 */
async function resolveAppointmentUnitPrice(
  svc: any,
  body: Input,
  close: number,
  w: any,
  tradeSlug: string,
  citySlug: string,
): Promise<{ price_cents: number | null; status: string; basis: Record<string, unknown> }> {
  const share = Number(w.appointment_value_share ?? 0.08);
  const minCents = Number(w.extra_appointment_min_cents ?? 4900);
  const maxCents = Number(w.extra_appointment_max_cents ?? 99900);
  const basis: Record<string, unknown> = {
    trade_slug: tradeSlug,
    city_slug: citySlug,
    close_rate: round2(close),
  };

  const { data: benchRows, error: benchErr } = await svc
    .from("appointment_pricing_benchmarks")
    .select("category_slug,market_slug,final_appointment_price_cents,data_source")
    .eq("category_slug", tradeSlug)
    .eq("is_active", true);

  if (benchErr) {
    basis.benchmark_error = benchErr.message;
  } else if (Array.isArray(benchRows) && benchRows.length) {
    const exact = benchRows.find((r: any) => r.market_slug === citySlug);
    if (exact && Number(exact.final_appointment_price_cents) > 0) {
      basis.benchmark = { market: exact.market_slug, source: exact.data_source };
      return {
        price_cents: Math.round(Number(exact.final_appointment_price_cents)),
        status: "benchmark_trade_market",
        basis,
      };
    }
    const values = benchRows
      .map((r: any) => Number(r.final_appointment_price_cents))
      .filter((v: number) => Number.isFinite(v) && v > 0);
    if (values.length) {
      const avg = Math.round(values.reduce((a: number, b: number) => a + b, 0) / values.length);
      basis.benchmark = { markets: benchRows.length, averaged: true };
      return { price_cents: avg, status: "benchmark_trade", basis };
    }
  }

  // Aucun repère métier : on retombe sur l'économie déclarée du dossier.
  let projectValue = Number(body.average_project_value ?? 0);
  let status = "calculated";
  basis.share = share;

  const { data: bands, error } = await svc
    .from("appointment_values")
    .select("project_size,label_fr,estimated_value_min,estimated_value_max,conversion_rate,value_status")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) {
    basis.appointment_values_error = error.message;
  } else if (Array.isArray(bands) && bands.length) {
    const band = bands.find(
      (b: any) =>
        projectValue >= Number(b.estimated_value_min ?? 0) &&
        projectValue <= Number(b.estimated_value_max ?? 0),
    );
    if (band) {
      status = band.value_status ?? "configured";
      basis.band = { size: band.project_size, label: band.label_fr };
    } else if (!projectValue) {
      const mid = bands[Math.floor(bands.length / 2)];
      projectValue =
        (Number(mid.estimated_value_min ?? 0) + Number(mid.estimated_value_max ?? 0)) / 2;
      status = "inferred";
      basis.band = { size: mid.project_size, label: mid.label_fr, inferred: true };
    }
  }

  if (!projectValue || !Number.isFinite(projectValue)) {
    return { price_cents: null, status: "unavailable", basis };
  }

  const raw = Math.round(projectValue * close * share * 100);
  const price = clamp(raw, minCents, maxCents);
  basis.raw_cents = raw;
  basis.clamped = raw !== price;
  basis.project_value = Math.round(projectValue);
  return { price_cents: price, status, basis };
}



/** Approved entry ladder (founder decision 2026-10-07), monthly CAD cents before tax. */
export const ENTRY_TIERS = [
  { cents: 10000, label: "Commencer" },
  { cents: 20000, label: "Développer" },
  { cents: 35000, label: "Accélérer" },
  { cents: 50000, label: "Croissance" },
] as const;
/** Smallest tier >= computed price, capped at the top tier. */
export function snapToEntryTier(computedCents: number): { cents: number; label: string } {
  const c = Number.isFinite(computedCents) ? computedCents : 0;
  return ENTRY_TIERS.find((t) => t.cents >= c) ?? ENTRY_TIERS[ENTRY_TIERS.length - 1];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const SUPA_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPA_SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const SUPA_ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    const userClient = createClient(SUPA_URL, SUPA_ANON, {
      global: { headers: { Authorization: authHeader } },
    });
    const svc = createClient(SUPA_URL, SUPA_SVC, { auth: { persistSession: false } });

    const { data: userData } = await userClient.auth.getUser();
    const user = userData?.user ?? null;

    const body = (await req.json()) as Input & { action?: string; quote_id?: string; affiliate_proposal_token?: string; affiliate_proposal_id?: string; affiliate_ref?: string; affiliate_prospect_id?: string };
    // Attribution is resolved server-side, never accepted from supplied IDs.
    delete body.affiliate_proposal_id;
    delete body.affiliate_ref;
    delete body.affiliate_prospect_id;
    let proposalContext: Record<string, unknown> | null = null;
    if (body.affiliate_proposal_token !== undefined) {
      if (typeof body.affiliate_proposal_token !== "string" || !/^[0-9a-f]{64}$/.test(body.affiliate_proposal_token)) return new Response(JSON.stringify({ error: "invalid_proposal" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const { data: context, error } = await svc.rpc("resolve_affiliate_proposal_context", { _token: body.affiliate_proposal_token });
      if (error || !context || context.offer_type !== "personnalise") return new Response(JSON.stringify({ error: "invalid_proposal" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      if (user) {
        const { data: affiliate, error: affiliateError } = await svc.from("affiliates").select("user_id").eq("id", context.affiliate_entity_id).single();
        if (affiliateError || !affiliate || affiliate.user_id === user.id) return new Response(JSON.stringify({ error: "client_confirmation_required" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      proposalContext = context;
      body.company_name = context.company_name;
    }

    /**
     * Lecture d'un devis invité. Un entrepreneur arrivé par SMS n'a pas encore
     * de compte : sans cette lecture, son plan calculé lui est inaccessible.
     * Fail-closed : seul un devis SANS propriétaire est renvoyé, et uniquement
     * si l'identifiant exact (UUID non devinable) est fourni. Un devis
     * rattaché à un compte reste protégé par la RLS.
     */
    if (body?.action === "get") {
      const quoteId = typeof body.quote_id === "string" ? body.quote_id.trim() : "";
      if (!/^[0-9a-f-]{36}$/i.test(quoteId)) {
        return new Response(JSON.stringify({ error: "quote_id_required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: quoteRow, error: quoteError } = await svc
        .from("contractor_pricing_quotes")
        .select("*")
        .eq("id", quoteId)
        .is("user_id", null)
        .maybeSingle();
      if (quoteError) {
        return new Response(JSON.stringify({ error: "quote_lookup_failed" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ quote: quoteRow ?? null }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (
      !body?.trade_primary ||
      !body?.city ||
      !Number.isFinite(
        body.pricing_mode === "budget"
          ? (body.monthly_budget_cents ?? NaN)
          : body.pricing_mode === "pack"
            ? (body.total_price_cents ?? NaN)
            : body.target_monthly_appointments,
      ) ||
      !Number.isFinite(body.average_project_value) ||
      !Number.isFinite(body.monthly_capacity)
    ) {
      return new Response(
        JSON.stringify({ error: "Champs requis manquants pour calculer le devis." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---------- Config ----------
    const { data: cfgRow } = await svc
      .from("pricing_config")
      .select("pricing_version,weights,min_monthly_cents,trial_price_cents,trial_days,default_plan_code")
      .eq("active", true)
      .maybeSingle();

    const w = { ...DEFAULT_WEIGHTS, ...((cfgRow?.weights as any) ?? {}) };
    w.objective_multipliers = {
      ...DEFAULT_WEIGHTS.objective_multipliers,
      ...(((cfgRow?.weights as any)?.objective_multipliers) ?? {}),
    };
    const pricingVersion = cfgRow?.pricing_version ?? "v2026.08-growth";
    const minCents = cfgRow?.min_monthly_cents ?? 4900;

    // AUCUN plafond mensuel n'existe plus dans la chaîne de prix :
    // `max_monthly_cents` n'est ni lu ni appliqué. Un volume réellement
    // demandé se facture à son vrai prix, avec rabais de volume explicite.


    // ---------- Growth settings (profile fee, annual discount, caps) ----------
    const { data: growthCfg } = await svc
      .from("pricing_growth_settings")
      .select(
        "profile_fee_cents,annual_months_charged,guaranteed_appointments_cap,entry_pack_total_cents,entry_pack_duration_months,default_close_rate",
      )
      .eq("active", true)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const profileFeeCents = Math.max(0, Math.round(Number(growthCfg?.profile_fee_cents ?? 35000)));
    // Annual pricing rule is canonical (20 % off 12 months); growth config no longer drives it.
    const entryPackTotalCents = Math.max(
      0,
      Math.round(Number(growthCfg?.entry_pack_total_cents ?? PACK_350_TOTAL_CENTS)),
    );
    const entryPackDurationMonths = Math.max(
      1,
      Math.round(Number(growthCfg?.entry_pack_duration_months ?? PACK_350_DURATION_MONTHS)),
    );
    const guaranteeCap = Math.max(
      1,
      Math.round(Number(growthCfg?.guaranteed_appointments_cap ?? PACK_350_MAX_APPOINTMENTS)),
    );


    // ---------- Catalog ----------
    const { data: planRows } = await svc
      .from("plans")
      .select("code,name,monthly_price,appointments_included,tier_rank,stripe_monthly_price_id")
      .eq("audience", "contractor")
      .eq("active", true)
      .order("tier_rank", { ascending: true });

    const plans = (planRows ?? []) as PlanRow[];
    if (!plans.length) {
      return new Response(JSON.stringify({ error: "Catalogue de plans introuvable." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const close =
      body.close_rate_estimate > 1
        ? body.close_rate_estimate / 100
        : body.close_rate_estimate || 0.3;

    const declaredRevenuePotential = Math.round(
      (body.target_monthly_appointments ?? 0) * close * body.average_project_value,
    );

    // ---------- Market signals (never invented) ----------
    const citySlug = slug(body.city);
    const tradeSlug = slug(body.trade_primary);

    // ---------- Admin territory / trade override (manual validation layer) ----------
    const { data: territoryOverride } = await svc
      .from("pricing_territory_overrides")
      .select("price_multiplier,min_monthly_cents,max_guaranteed_appointments,manually_validated,notes")
      .eq("service_slug", tradeSlug)
      .eq("city_slug", citySlug)
      .eq("active", true)
      .maybeSingle();

    const overrideMultiplier = clamp(Number(territoryOverride?.price_multiplier ?? 1), 0.5, 3);
    const overrideFloorCents = Math.max(
      0,
      Math.round(Number(territoryOverride?.min_monthly_cents ?? 0)),
    );

    const sources: Record<string, unknown> = {};
    // Signal read failures must be visible, not swallowed. Every missing signal
    // is reported so the quote's confidence can be judged.
    const signalErrors: Record<string, string> = {};
    let signalCount = 0;

    let demandFactor = 1.0;
    let competitionFactor = 1.0;

    const { data: md, error: mdErr } = await svc
      .from("market_demand")
      .select("total_projects,supply_count,gap_score,pressure_score")
      .ilike("city", body.city)
      .ilike("category", body.trade_primary)
      .maybeSingle();
    if (mdErr) {
      signalErrors.market_demand = mdErr.message;
      console.error("[compute-pricing-quote] market_demand read failed:", mdErr.message);
    }

    if (md) {
      signalCount++;
      sources.market_demand = md;
      const pressure = Number((md as any).pressure_score ?? 0);
      const gap = Number((md as any).gap_score ?? 0);
      if (pressure > 0) {
        demandFactor = clamp(
          1 + (pressure - 50) / 200,
          w.demand_factor_min,
          w.demand_factor_max,
        );
      }
      if (gap !== 0) {
        // High gap (demand >> supply) = less competition pressure on price down.
        competitionFactor = clamp(
          1 + gap / 400,
          w.competition_factor_min,
          w.competition_factor_max,
        );
      }
    }

    const { data: grid, error: gridErr } = await svc
      .from("city_service_demand_grid")
      .select("demand_score,supply_score,gap_score")
      .eq("city_slug", citySlug)
      .eq("trade_slug", tradeSlug)
      .maybeSingle();
    if (gridErr) {
      signalErrors.city_service_demand_grid = gridErr.message;
      console.error("[compute-pricing-quote] demand grid read failed:", gridErr.message);
    }

    if (grid) {
      signalCount++;
      sources.demand_grid = grid;
      const d = Number((grid as any).demand_score ?? 0);
      const s = Number((grid as any).supply_score ?? 0);
      if (d > 0) {
        const ratio = s > 0 ? d / s : 1.2;
        demandFactor = clamp(
          (demandFactor + clamp(ratio, 0.6, 1.8)) / 2,
          w.demand_factor_min,
          w.demand_factor_max,
        );
      }
    }

    // ---------- Cluster pricing multiplier (city::trade) ----------
    // Canonical column is `value_multiplier` (NOT `multiplier`).
    let clusterMultiplier = 1.0;
    const clusterKey = `${citySlug}::${tradeSlug}`;
    const { data: clusterRow, error: clusterErr } = await svc
      .from("cluster_pricing_multipliers")
      .select("cluster_key,cluster_value_tier,value_multiplier,scarcity_override_multiplier,demand_score")
      .eq("cluster_key", clusterKey)
      .eq("is_active", true)
      .maybeSingle();
    if (clusterErr) {
      signalErrors.cluster_pricing_multipliers = clusterErr.message;
      console.error("[compute-pricing-quote] cluster multiplier read failed:", clusterErr.message);
    } else if (clusterRow) {
      signalCount++;
      sources.cluster_pricing = clusterRow;
      const raw = Number(
        (clusterRow as any).scarcity_override_multiplier ??
          (clusterRow as any).value_multiplier ??
          1,
      );
      if (Number.isFinite(raw) && raw > 0) clusterMultiplier = clamp(raw, 0.8, 1.5);
    } else {
      sources.cluster_pricing = { status: "no_row", cluster_key: clusterKey };
    }

    // ---------- Territory availability + scarcity ----------
    let availability: Record<string, unknown> = {};
    let saturated = false;
    // Neutral until real configured capacity is found (never invent scarcity).
    let scarcityMultiplier = 1.0;
    try {
      const { data: avail } = await svc.rpc("territory_availability", {
        _trade: tradeSlug,
        _city: body.city,
      });
      if (avail) {
        availability = avail as Record<string, unknown>;
        sources.territory = avail;
        if ((avail as any).status === "verified") {
          signalCount++;
          const raw = Number((avail as any).scarcity_multiplier ?? 1);
          if (Number.isFinite(raw) && raw > 0) scarcityMultiplier = clamp(raw, 1, 1.35);
        }
        saturated =
          (avail as any).lock_status === "locked" ||
          Number((avail as any).remaining_slots ?? 1) <= 0;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      signalErrors.territory_availability = msg;
      console.error("[compute-pricing-quote] territory_availability rpc failed:", msg);
      availability = { status: "insufficient_data", error: msg };
    }

    // ---------- Market capacity (service x city) — inventory truth ----------
    // No guaranteed appointment is ever sold beyond real market capacity, and
    // no scarcity is displayed unless remaining positions prove it.
    let capacityAvailability: Record<string, unknown> = {
      status: "unknown",
      market_open: true,
      remaining_positions: null,
      capacity_status: null,
      appointment_ceiling: null,
    };
    let capacityCeiling: number | null = null;
    let marketClosed = false;

    const { data: mc, error: mcErr } = await svc
      .from("market_capacity")
      .select(
        "service_slug,city_slug,max_contractors,active_contractors,committed_appointments,estimated_monthly_demand,remaining_positions,capacity_score,capacity_status,market_open",
      )
      .eq("service_slug", tradeSlug)
      .eq("city_slug", citySlug)
      .maybeSingle();
    if (mcErr) {
      signalErrors.market_capacity = mcErr.message;
      console.error("[compute-pricing-quote] market_capacity read failed:", mcErr.message);
    } else if (mc) {
      signalCount++;
      sources.market_capacity = mc;
      const remaining = Number((mc as any).remaining_positions ?? 0);
      const open = (mc as any).market_open === true && remaining > 0;
      marketClosed = !open;
      // Demand actually available to a new contractor this month.
      const demand = Number((mc as any).estimated_monthly_demand ?? 0);
      const committed = Number((mc as any).committed_appointments ?? 0);
      capacityCeiling = demand > 0 ? Math.max(0, demand - committed) : null;
      capacityAvailability = {
        status: "verified",
        market_open: open,
        remaining_positions: remaining,
        max_contractors: Number((mc as any).max_contractors ?? 0),
        active_contractors: Number((mc as any).active_contractors ?? 0),
        committed_appointments: committed,
        estimated_monthly_demand: demand > 0 ? demand : null,
        capacity_status: (mc as any).capacity_status ?? null,
        capacity_score: Number((mc as any).capacity_score ?? 0),
        appointment_ceiling: capacityCeiling,
      };
    } else {
      capacityAvailability = {
        status: "not_configured",
        market_open: true,
        remaining_positions: null,
        capacity_status: null,
        appointment_ceiling: null,
        service_slug: tradeSlug,
        city_slug: citySlug,
      };
    }

    // ---------- Exclusivity inventory ----------
    let exclusivityAvailability: Record<string, unknown> = { status: "unknown" };
    if (body.wants_exclusivity) {
      const { data: exclusiveHeld, error: exErr } = await svc
        .from("market_capacity_commitments")
        .select("id,contractor_id")
        .eq("service_slug", tradeSlug)
        .eq("city_slug", citySlug)
        .eq("exclusive", true)
        .eq("status", "active")
        .maybeSingle();
      if (exErr) {
        signalErrors.exclusivity = exErr.message;
        exclusivityAvailability = { status: "unknown", error: exErr.message };
      } else if (exclusiveHeld) {
        exclusivityAvailability = {
          status: "taken",
          held_by_self: exclusiveHeld.contractor_id === (body.contractor_id ?? null),
        };
      } else {
        exclusivityAvailability = { status: "available" };
      }
    } else {
      exclusivityAvailability = { status: "not_requested" };
    }
    const exclusivityGranted =
      !!body.wants_exclusivity &&
      (exclusivityAvailability as any).status === "available" &&
      !marketClosed;

    // (capacity factor is computed per appointment target inside priceChain)



    // ---------- Territory breadth ----------
    const extraCities = Math.max(0, (body.service_cities?.length ?? 1) - 1);
    const territoryMultiplier = clamp(
      1 + extraCities * w.territory_multiplier_per_extra_city,
      1,
      w.territory_multiplier_cap,
    );

    const seasonality = seasonalityFor(body.seasonal_priority, new Date().getMonth());
    const objective = body.business_objective ?? "grow";
    const objectiveMultiplier = w.objective_multipliers[objective] ?? 1.0;

    // ---------- Extra appointment price (trade × market, never plan ÷ included) ----------
    const extra = await resolveAppointmentUnitPrice(svc, body, close, w, tradeSlug, citySlug);
    const volumeTiers = volumeTiersFrom(w);
    const aipp = aippFee(body.current_ai_visibility_score);

    /**
     * THE canonical price chain, expressed as a pure function of the appointment
     * target. Both pricing modes (goal / budget) resolve THIS function — there is
     * no second formula anywhere.
     */
    function priceChain(target: number) {
      const t = Math.max(0, Math.round(target));
      const picked = pickPlan({ ...body, target_monthly_appointments: t }, plans, capacityCeiling);
      const p = picked.plan;
      const base = p.monthly_price;

      /**
       * AUCUN tarif universel. Le prix d'un rendez-vous vient de la grille du
       * métier (marché exact → moyenne métier → économie déclarée du dossier).
       * Si aucune base fiable n'existe, UNPRO ne vend AUCUN volume : seul
       * l'abonnement est proposé, jamais un tarif inventé.
       */
      const unitPrice = typeof extra.price_cents === "number" && extra.price_cents > 0
        ? extra.price_cents
        : null;
      const extraAppointments = unitPrice === null
        ? 0
        : Math.max(0, t - (p.appointments_included ?? 0));
      const apptPkg = extraAppointments * (unitPrice ?? 0);
      // Rabais de volume EXPLICITE : jamais un plafond invisible.
      const discountRate = apptPkg > 0 ? volumeDiscountRate(t, volumeTiers) : 0;
      const volumeDiscount = -Math.round(apptPkg * discountRate);


      // Exclusivity is only charged when the inventory can actually grant it.
      const exclusivity = exclusivityGranted
        ? Math.round(base * (w.exclusivity_multiplier - 1))
        : 0;

      const utilizationT = clamp(t / Math.max(1, body.monthly_capacity ?? 1), 0, 2);
      const capacityFactorT = clamp(
        0.85 + utilizationT * 0.25,
        w.capacity_factor_min,
        w.capacity_factor_max,
      );

      const subtotal = base + apptPkg + volumeDiscount + exclusivity + aipp;
      // Compounding six factors can double the price; the blended multiplier is
      // clamped so the personalized price stays within a defensible band of the
      // plan's published price.
      const marketMultiplier = round2(
        clamp(
          demandFactor *
            competitionFactor *
            capacityFactorT *
            territoryMultiplier *
            seasonality *
            objectiveMultiplier *
            clusterMultiplier *
            scarcityMultiplier,
          0.85,
          1.45,
        ),
      );

      // Prix réel de la chaîne. AUCUN plafond mensuel universel : un volume
      // élevé se paie à son vrai prix, réduit uniquement par le rabais de
      // volume affiché ci-dessus. Seuls les planchers (minimum de service et
      // plancher territorial validé) s'appliquent.
      const rawPriceCents = Math.round(subtotal * marketMultiplier * overrideMultiplier);
      const boundedPriceCents = Math.max(overrideFloorCents, minCents, rawPriceCents);

      return {
        target: t,
        plan: p,
        plan_code: p.code,
        capacity_capped: picked.capped,
        base,
        appointment_unit_price_cents: unitPrice,
        extra_appointments: extraAppointments,
        volume_discount_rate: discountRate,
        volume_discount_cents: volumeDiscount,
        appointment_package_fee: apptPkg,
        exclusivity_fee: exclusivity,
        aipp_fee: aipp,
        subtotal,
        market_multiplier: marketMultiplier,
        raw_price_cents: rawPriceCents,
        monthly_price_cents: boundedPriceCents,
      };
    }

    // ---------- Mode resolution (goal ⇄ budget, same chain) ----------
    const marginCfg = marginConfigFrom((cfgRow?.weights as any) ?? {});
    const pricingMode: PricingMode =
      body.pricing_mode === "budget"
        ? "budget"
        : body.pricing_mode === "pack"
          ? "pack"
          : "goal";
    const packTotalCents =
      pricingMode === "pack"
        ? Math.max(0, Math.round(Number(body.total_price_cents ?? PACK_350_TOTAL_CENTS)))
        : null;
    const packDurationMonths =
      pricingMode === "pack"
        ? Math.max(1, Math.round(Number(body.guarantee_duration_months ?? PACK_350_DURATION_MONTHS)))
        : null;
    const offerKind =
      pricingMode === "pack" && (packTotalCents ?? 0) <= PACK_350_TOTAL_CENTS
        ? "pack_350"
        : pricingMode === "pack"
          ? "pack"
          : "subscription";
    const monthlyBudgetCents =
      pricingMode === "budget"
        ? Math.max(0, Math.round(Number(body.monthly_budget_cents ?? 0)))
        : null;

    let effectiveTarget = Math.max(0, Math.round(body.target_monthly_appointments ?? 0));
    let modeOutcome: ModeOutcome = "goal_resolved";
    let budgetSolve: Record<string, unknown> | null = null;

    let packSolve: Record<string, unknown> | null = null;

    if (pricingMode === "pack") {
      const solved = solvePack(
        {
          total_price_cents: packTotalCents ?? PACK_350_TOTAL_CENTS,
          duration_months: packDurationMonths ?? PACK_350_DURATION_MONTHS,
          market_ceiling: capacityCeiling,
          contractor_capacity: Math.max(0, Math.round(body.monthly_capacity ?? 0)),
          market_unavailable: saturated || marketClosed,
          margin: marginCfg,
        },
        (t) => {
          const c = priceChain(t);
          return {
            target: c.target,
            plan_code: c.plan_code,
            monthly_price_cents: c.monthly_price_cents,
            capacity_capped: c.capacity_capped,
          };
        },
      );
      modeOutcome = solved.outcome;
      effectiveTarget = solved.guaranteed_appointments;
      packSolve = {
        total_price_cents: solved.total_price_cents,
        duration_months: solved.duration_months,
        guaranteed_appointments: solved.guaranteed_appointments,
        resolved_before_cap: solved.resolved_before_cap,
        capped_by_offer: solved.capped_by_offer,
        offer_max_appointments: solved.offer_max_appointments,
        market_ceiling: solved.market_ceiling,
        contractor_capacity: solved.contractor_capacity,
        margin_ok: solved.margin?.meets_minimum ?? false,
        outcome: solved.outcome,
      };
    } else if (pricingMode === "budget") {
      const solved = solveBudget(
        {
          monthly_budget_cents: monthlyBudgetCents ?? 0,
          market_ceiling: capacityCeiling,
          contractor_capacity: Math.max(0, Math.round(body.monthly_capacity ?? 0)),
          market_unavailable: saturated || marketClosed,
          margin: marginCfg,
        },
        (t) => {
          const c = priceChain(t);
          return {
            target: c.target,
            plan_code: c.plan_code,
            monthly_price_cents: c.monthly_price_cents,
            capacity_capped: c.capacity_capped,
          };
        },
      );
      modeOutcome = solved.outcome;
      effectiveTarget = solved.guaranteed_appointments;
      budgetSolve = {
        monthly_budget_cents: monthlyBudgetCents,
        guaranteed_appointments: solved.guaranteed_appointments,
        budget_affordable_appointments: solved.budget_affordable_appointments,
        market_ceiling: solved.market_ceiling,
        contractor_capacity: solved.contractor_capacity,
        unused_budget_cents: solved.unused_budget_cents,
        margin_ok: solved.margin?.meets_minimum ?? false,
        outcome: solved.outcome,
      };
    } else if (saturated || marketClosed) {
      modeOutcome = "market_unavailable";
    } else if (capacityCeiling !== null && effectiveTarget > capacityCeiling) {
      modeOutcome = "capacity_limited";
    }

    // ---------- Final price for the resolved target ----------
    const chain = priceChain(effectiveTarget);
    const plan = chain.plan;
    const capacityCapped = chain.capacity_capped;
    const base = chain.base;
    const apptPkg = chain.appointment_package_fee;
    const exclusivity = chain.exclusivity_fee;
    const subtotal = chain.subtotal;
    const marketMultiplier = chain.market_multiplier;
    const extraAppointments = Math.max(0, effectiveTarget - (plan.appointments_included ?? 0));
    const utilization = clamp(effectiveTarget / Math.max(1, body.monthly_capacity ?? 1), 0, 2);
    const capacityFactor = clamp(
      0.85 + utilization * 0.25,
      w.capacity_factor_min,
      w.capacity_factor_max,
    );

    let finalPrice = chain.monthly_price_cents;
    let finalPlanCode = plan.code;
    let status: string = "offered";

    // Market saturated OR no remaining position: never sell guaranteed capacity.
    if (saturated || marketClosed) {
      status = "waitlisted";
      const entry = plans[0];
      finalPlanCode = entry.code;
      finalPrice = entry.monthly_price;
    }

    // Pack mode: the contractor pays the fixed one-time amount, never the
    // monthly chain price. The chain only resolves HOW MANY appointments the
    // amount can really guarantee.
    if (pricingMode === "pack") {
      finalPrice = packTotalCents ?? PACK_350_TOTAL_CENTS;
      if (modeOutcome === "analysis_required" || modeOutcome === "budget_below_floor") {
        status = "analysis_required";
      } else if (status !== "waitlisted") {
        status = "offered";
      }
    }

    // Budget mode with no guaranteeable appointment: fall back to the entry plan
    // (Présence) and never display an invented guarantee.
    if (pricingMode === "budget" && modeOutcome === "budget_below_floor" && status !== "waitlisted") {
      const entry = plans[0];
      finalPlanCode = entry.code;
      finalPrice = entry.monthly_price;
      status = "offered";
    }

    // Only the personalized editor opts into the canonical monthly chain.
    // Never substitute a smaller commitment for a full-volume price.
    const personalized = pricingMode === "goal" && body.personalized_volume === true &&
      body.entry_tier_cents == null && !proposalContext;
    const missingUnit = effectiveTarget > (plan.appointments_included ?? 0) &&
      chain.appointment_unit_price_cents === null;
    if (personalized && status === "offered") {
      const territoryLimit = territoryOverride?.max_guaranteed_appointments;
      if (effectiveTarget < 1 || effectiveTarget > body.monthly_capacity) {
        modeOutcome = "contractor_capacity_limited";
      } else if (capacityCeiling === null || missingUnit || !Number.isSafeInteger(finalPrice) ||
          finalPrice <= 0 || !evaluateMargin(finalPrice, effectiveTarget, marginCfg).meets_minimum) {
        modeOutcome = "analysis_required";
      } else if (effectiveTarget > capacityCeiling ||
          (territoryLimit != null && effectiveTarget > territoryLimit)) {
        modeOutcome = "capacity_limited";
      }
    }

    const internalTargetCents = finalPrice;
    let entryTier: { cents: number; label: string } | null = null;
    if (pricingMode === "budget" && status === "offered") {
      // Budget de repli (Clara) : jamais au-dessus du budget déclaré. Aucun
      // palier ne tient dans le budget → aucun forfait RDV payable.
      entryTier = budgetEntryTier(monthlyBudgetCents ?? 0, ENTRY_TIERS, body.entry_tier_cents);
      if (entryTier) {
        finalPrice = entryTier.cents;
        const eligible = plans.filter((p) => p.monthly_price <= entryTier!.cents);
        finalPlanCode = (eligible[eligible.length - 1] ?? plans[0]).code;
      } else {
        modeOutcome = "budget_below_floor";
      }
    } else if (!personalized && pricingMode !== "pack" && status === "offered") {
      const requested = ENTRY_TIERS.find((t) => t.cents === Number(body.entry_tier_cents));
      entryTier = requested ?? snapToEntryTier(finalPrice);
      finalPrice = entryTier.cents;
      const eligible = plans.filter((p) => p.monthly_price <= entryTier!.cents);
      finalPlanCode = (eligible[eligible.length - 1] ?? plans[0]).code;
    }

    // P0 2026-11-09 : un forfait mensuel de rendez-vous payant porte toujours
    // un volume POSITIF de RDV qualifiés exclusifs inclus par mois, résolu par
    // le solveur canonique (chaîne de prix + plafond marché + capacité + marge).
    // Sans engagement positif, le forfait reste « à confirmer » et non payable.
    const tierCommitment = entryTier
      ? resolveTierCommitment(
          {
            tier_cents: entryTier.cents,
            target_monthly_appointments: Math.max(0, Math.round(body.target_monthly_appointments ?? 0)),
            market_ceiling: capacityCeiling,
            contractor_capacity: Math.max(0, Math.round(body.monthly_capacity ?? 0)),
            market_unavailable: saturated || marketClosed,
            margin: marginCfg,
          },
          (t) => {
            const c = priceChain(t);
            return { target: c.target, plan_code: c.plan_code, monthly_price_cents: c.monthly_price_cents, capacity_capped: c.capacity_capped };
          },
        )
      : null;

    const guaranteedAppointments = personalized
      ? (status === "offered" && modeOutcome === "goal_resolved" ? effectiveTarget : 0)
      : entryTier ? (tierCommitment?.monthly_appointments ?? 0) :
      status === "waitlisted" ||
      status === "analysis_required" ||
      modeOutcome === "analysis_required" ||
      modeOutcome === "budget_below_floor"
        ? 0
        : pricingMode === "pack"
          ? effectiveTarget
          : pricingMode === "budget"
          ? effectiveTarget
          : Math.min(
              effectiveTarget,
              capacityCeiling ?? effectiveTarget,
              plan.appointments_included ?? effectiveTarget,
            );

    const marginEval = evaluateMargin(finalPrice, guaranteedAppointments, marginCfg);

    // Revenue potential always reflects what is REALLY guaranteed (budget mode)
    // or what the contractor declared targeting (goal mode).
    const revenuePotential =
      pricingMode === "budget" || pricingMode === "pack"
        ? Math.round(guaranteedAppointments * close * body.average_project_value)
        : declaredRevenuePotential;



    // ---------- Data confidence ----------
    const dataStatus =
      signalCount >= 2 ? "verified" : signalCount === 1 ? "declared" : "insufficient";

    const minPrice = Math.round(finalPrice * 0.9);
    const maxPrice = Math.round(finalPrice * 1.12);
    const roiEstimate =
      finalPrice > 0 ? Number((revenuePotential / (finalPrice / 100)).toFixed(2)) : 0;

    // Scarcity is exposed as a first-class factor (v2).
    const factors = {
      demand_factor: round2(demandFactor),
      competition_factor: round2(competitionFactor),
      capacity_factor: round2(capacityFactor),
      territory_multiplier: round2(territoryMultiplier),
      seasonality_multiplier: round2(seasonality),
      objective_multiplier: round2(objectiveMultiplier),
      cluster_multiplier: round2(clusterMultiplier),
      scarcity_multiplier: round2(scarcityMultiplier),
      scarcity_level: (availability as any)?.scarcity_level ?? "unknown",
      remaining_slots: (availability as any)?.remaining_slots ?? null,
      market_multiplier: marketMultiplier,

      utilization: round2(utilization),
      extra_appointments: extraAppointments,
      signal_count: signalCount,
      sources,
      signal_errors: signalErrors,
      degraded: Object.keys(signalErrors).length > 0,
    };

    const CALCULATION_VERSION = "pricing_v3.capacity";

    const breakdown = {
      base_platform_fee: base,
      appointment_package_fee: apptPkg,
      exclusivity_fee: exclusivity,
      aipp_optimization_fee: aipp,
      subtotal,
      market_multiplier: marketMultiplier,
      final_monthly_price: finalPrice,
      /**
       * IDENTITÉ TARIFAIRE — le détail affiché doit être vérifiable :
       * (abonnement + rendez-vous supplémentaires − rabais de volume
       * + exclusivité + visibilité IA) × multiplicateur + ajustement
       * = prix mensuel final.
       * AUCUN plafond mensuel universel : un volume élevé se facture à son
       * vrai prix. Seuls le plancher de service, un plancher territorial
       * validé, le budget mensuel explicitement choisi ou un forfait fixe
       * peuvent créer un ajustement — et il est toujours affiché.
       */
      price_identity: {
        target_appointments: effectiveTarget,
        requested_appointments: Math.max(0, Math.round(body.target_monthly_appointments ?? 0)),
        base_platform_cents: base,
        appointment_unit_price_cents: chain.appointment_unit_price_cents,
        appointment_unit_status: extra.status,
        extra_appointments: chain.extra_appointments,
        volume_discount_rate: chain.volume_discount_rate,
        volume_discount_cents: chain.volume_discount_cents,
        appointment_package_cents: apptPkg,
        exclusivity_cents: exclusivity,
        aipp_cents: aipp,
        subtotal_cents: subtotal,
        market_multiplier: marketMultiplier,
        override_multiplier: overrideMultiplier,
        raw_price_cents: chain.raw_price_cents,
        bounds: {
          min_cents: minCents,
          floor_cents: overrideFloorCents,
          monthly_cap_applied: false,
        },
        adjustment_cents: finalPrice - chain.raw_price_cents,
        adjustment_reason:
          finalPrice === chain.raw_price_cents
            ? null
            : pricingMode === "pack"
              ? "forfait_fixe"
              : status === "waitlisted"
                ? "marche_indisponible"
                : pricingMode === "budget"
                  ? "budget_mensuel_choisi"
                  : chain.raw_price_cents < minCents || finalPrice === overrideFloorCents
                    ? "plancher_plan_personnalise"
                    : "ajustement_plan_personnalise",
        final_price_cents: finalPrice,
      },
      extra_appointment_price: extra.price_cents,
      extra_appointment_status: extra.status,
      extra_appointment_basis: extra.basis,
      trial: {
        price_cents: cfgRow?.trial_price_cents ?? 100,
        days: cfgRow?.trial_days ?? 7,
      },
      plan: {
        code: finalPlanCode,
        name: plan.name,
        appointments_included: plan.appointments_included ?? 0,
        stripe_monthly_price_id: plan.stripe_monthly_price_id,
      },
    };

    // Human-readable, evidence-only explanation (no invented scarcity).
    /**
     * OBJECTIF ≠ RENDEZ-VOUS ≠ CAPACITÉ ≠ BUDGET.
     * Un objectif de 100 contrats par année n'est pas 100 rendez-vous par mois.
     * On calcule le nombre de rendez-vous nécessaire pour atteindre l'objectif
     * déclaré, borné par la capacité réelle de l'entrepreneur.
     */
    const contractGoalMonthly = (() => {
      const v = Number(body.contract_goal_value ?? 0);
      if (!Number.isFinite(v) || v <= 0) return null;
      return body.contract_goal_unit === "year" ? v / 12 : v;
    })();
    const appointmentRecommendation = contractGoalMonthly
      ? {
          contract_goal_value: Number(body.contract_goal_value),
          contract_goal_unit: body.contract_goal_unit ?? "month",
          contracts_per_month: round2(contractGoalMonthly),
          close_rate: round2(close),
          appointments_needed: Math.ceil(contractGoalMonthly / Math.max(0.01, close)),
          contractor_capacity: Math.max(0, Math.round(body.monthly_capacity ?? 0)),
          recommended_appointments: Math.max(
            1,
            Math.min(
              Math.ceil(contractGoalMonthly / Math.max(0.01, close)),
              Math.max(1, Math.round(body.monthly_capacity ?? 0)),
            ),
          ),
        }
      : null;

    const pricingExplanation = {
      calculation_version: CALCULATION_VERSION,
      pricing_mode: pricingMode,
      mode_outcome: modeOutcome,
      entry_tier: entryTier,
      entry_tiers: entryTier || personalized ? ENTRY_TIERS : null,
      personalized_volume: personalized,
      volume_estimate_available: personalized && !missingUnit && status === "offered",
      appointment_commitment: tierCommitment
        ?? (pricingMode === "pack" ? null : {
          status: guaranteedAppointments > 0 ? "resolved" : "unresolved",
          monthly_appointments: guaranteedAppointments,
          period: "month",
          outcome: modeOutcome,
          source: "price_chain",
        }),
      appointment_recommendation: appointmentRecommendation,
      appointment_unit_price_cents: chain.appointment_unit_price_cents,
      appointment_unit_status: extra.status,
      appointment_unit_basis: extra.basis,
      volume_discount_rate: chain.volume_discount_rate,
      volume_discount_cents: chain.volume_discount_cents,
      monthly_cap_applied: false,

      monthly_budget_cents: monthlyBudgetCents,
      guaranteed_appointments: guaranteedAppointments,
      budget_solve: budgetSolve,
      offer_kind: offerKind,
      pack_solve: packSolve,
      offer_max_appointments:
        pricingMode === "pack" && (packTotalCents ?? 0) <= PACK_350_TOTAL_CENTS
          ? PACK_350_MAX_APPOINTMENTS
          : null,
      margin: {
        meets_minimum: marginEval.meets_minimum,
        meets_target: marginEval.meets_target,
        margin_ratio: marginEval.margin_ratio,
      },
      plan_reason: capacityCapped
        ? "capacity_capped"
        : status === "waitlisted"
          ? "market_unavailable"
          : "objective_and_volume_fit",
      capacity_capped: capacityCapped,
      market_status: (capacityAvailability as any).capacity_status ?? "unknown",
      remaining_positions: (capacityAvailability as any).remaining_positions ?? null,
      scarcity_provable:
        (capacityAvailability as any).status === "verified" &&
        Number((capacityAvailability as any).remaining_positions ?? 0) > 0 &&
        Number((capacityAvailability as any).remaining_positions ?? 0) <= 3,
      extra_appointment: {
        price_cents: extra.price_cents,
        status: extra.status,
      },
      exclusivity: exclusivityAvailability,
      data_status: dataStatus,
      degraded: Object.keys(signalErrors).length > 0,
    };

    // ---------- Growth calculator layer (annual, profile fee, entry pack) ----------
    // CANONICAL ANNUAL RULE: exactly 20 % off 12 months, floored to the dollar.
    // No ×10 months, no 15 %, no configurable variant.
    const YEARLY_DISCOUNT_RATE = 0.2;
    const annualPriceCents = Math.floor((finalPrice * 12 * (1 - YEARLY_DISCOUNT_RATE)) / 100) * 100;
    const annualSavingsCents = Math.max(0, finalPrice * 12 - annualPriceCents);

    const competitionLevel =
      competitionFactor >= 1.12 ? "faible" : competitionFactor >= 0.98 ? "moyenne" : "forte";
    const billingInterval: "month" | "year" = body.billing_interval === "year" ? "year" : "month";

    // Companion entry pack: same chain, never a second formula.
    const entryPackSolved = solvePack(
      {
        total_price_cents: entryPackTotalCents,
        duration_months: entryPackDurationMonths,
        market_ceiling: capacityCeiling,
        contractor_capacity: Math.max(0, Math.round(body.monthly_capacity ?? 0)),
        market_unavailable: saturated || marketClosed,
        margin: marginCfg,
      },
      (t) => {
        const c = priceChain(t);
        return {
          target: c.target,
          plan_code: c.plan_code,
          monthly_price_cents: c.monthly_price_cents,
          capacity_capped: c.capacity_capped,
        };
      },
    );
    const overrideApptCap = territoryOverride?.max_guaranteed_appointments ?? null;
    const entryPackAppointments = Math.min(
      guaranteeCap,
      overrideApptCap ?? guaranteeCap,
      Math.max(0, entryPackSolved.guaranteed_appointments),
    );
    const entryPack = {
      total_price_cents: entryPackTotalCents,
      duration_months: entryPackDurationMonths,
      max_appointments: guaranteeCap,
      guaranteed_appointments: entryPackAppointments,
      outcome: entryPackSolved.outcome,
      requires_confirmation:
        entryPackAppointments <= 0 ||
        entryPackSolved.outcome === "analysis_required" ||
        saturated ||
        marketClosed,
    };

    const growthAmountCents = (() => {
      const rev = Math.max(0, Math.round(Number(body.annual_revenue ?? 0)));
      if (!rev || body.growth_value == null) return null;
      const v = Math.max(0, Number(body.growth_value));
      return body.growth_mode === "amount"
        ? Math.round(v * 100)
        : Math.round(rev * (v / 100) * 100);
    })();

    const growth = {
      profile_fee_cents: profileFeeCents,
      billing_interval: billingInterval,
      monthly_price_cents: finalPrice,
      annual_price_cents: annualPriceCents,
      annual_savings_cents: annualSavingsCents,
      annual_months_charged: 12,
      annual_discount_rate: YEARLY_DISCOUNT_RATE,

      due_today_cents:
        (billingInterval === "year" ? annualPriceCents : finalPrice) + profileFeeCents,
      growth_amount_cents: growthAmountCents,
      competition_level: competitionLevel,
      territory_override: territoryOverride
        ? {
            price_multiplier: overrideMultiplier,
            manually_validated: !!territoryOverride.manually_validated,
          }
        : null,
      entry_pack: entryPack,
    };



    // IDENTITÉ CANONIQUE : le devis porte l'entreprise du compte connecté.
    // Un contractor_id fourni par le client n'est jamais cru sur parole : il
    // doit appartenir à l'appelant. Aucun repli vers une autre entreprise.
    let resolvedContractorId: string | null = null;
    if (user) {
      const { data: owned } = await svc
        .from("contractors").select("id").eq("user_id", user.id)
        .order("created_at", { ascending: true }).limit(1).maybeSingle();
      resolvedContractorId = (owned?.id as string | undefined) ?? null;
      if (body.contractor_id && body.contractor_id !== resolvedContractorId) {
        console.warn("[compute-pricing-quote] contractor_id client refusé (non détenu)");
      }
    }
    // Invité : le devis reste sans entreprise et sera rattaché au paiement,
    // quand le compte et son entreprise sont confirmés côté serveur.

    const quotePayload: Record<string, unknown> = {
      user_id: user?.id ?? null,
      contractor_id: resolvedContractorId,
      company_name: body.company_name ?? null,
      trade_primary: body.trade_primary,
      city: body.city,
      service_cities: body.service_cities ?? [body.city],
      business_objective: objective,
      wants_exclusivity: !!body.wants_exclusivity,
      territory_cluster: `${citySlug}::${tradeSlug}`,
      pricing_mode: pricingMode,
      offer_kind: offerKind,
      total_price_cents: pricingMode === "pack" ? finalPrice : null,
      guarantee_duration_months: packDurationMonths,
      monthly_budget: monthlyBudgetCents,
      guaranteed_appointments: guaranteedAppointments,
      contractor_capacity: Math.max(0, Math.round(body.monthly_capacity ?? 0)),
      market_capacity_snapshot: capacityAvailability,
      target_monthly_appointments:
        pricingMode === "budget" ? effectiveTarget : body.target_monthly_appointments,
      average_project_value: Math.round(body.average_project_value),
      estimated_close_rate: round2(close),
      estimated_monthly_revenue_potential: revenuePotential,
      base_platform_fee: base,
      appointment_package_fee: apptPkg,
      territory_competition_multiplier: round2(
        clamp(demandFactor * competitionFactor, 0.5, 9.99),
      ),
      seasonality_multiplier: round2(seasonality),
      exclusivity_fee: exclusivity,
      aipp_optimization_fee: aipp,
      recommended_plan: finalPlanCode,
      recommended_monthly_price: finalPrice,
      min_monthly_price: minPrice,
      max_monthly_price: maxPrice,
      roi_estimate: Math.min(roiEstimate, 999999),
      pricing_status: status,
      pricing_version: pricingVersion,
      data_status: dataStatus,
      factors,
      availability,
      capacity_availability: capacityAvailability,
      exclusivity_availability: exclusivityAvailability,
      pricing_explanation: pricingExplanation,
      calculation_version: CALCULATION_VERSION,
      extra_appointment_price: extra.price_cents,
      expires_at: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString(),
      annual_revenue: body.annual_revenue != null ? Math.round(body.annual_revenue) : null,
      gross_margin_percent: body.gross_margin_percent ?? null,
      growth_mode: body.growth_mode ?? null,
      growth_value: body.growth_value ?? null,
      growth_amount: growthAmountCents,
      profile_fee_cents: profileFeeCents,
      billing_interval: billingInterval,
      annual_price_cents: annualPriceCents,
      annual_savings_cents: annualSavingsCents,
      competition_level: competitionLevel,
      source: body.source ?? null,
      input_payload: { ...body, affiliate_proposal_token: undefined, budget_fallback: pricingMode === "budget" ? sanitizeBudgetFallback((body as unknown as Record<string, unknown>).budget_fallback, monthlyBudgetCents) : undefined, ...(proposalContext ? { affiliate_proposal_id: proposalContext.id, affiliate_ref: proposalContext.ref, affiliate_prospect_id: proposalContext.prospect_id } : {}) },

      breakdown,
    };

    const { data: saved, error: saveErr } = await svc
      .from("contractor_pricing_quotes")
      .insert(quotePayload)
      .select("id")
      .single();

    if (saveErr) {
      console.error("[compute-pricing-quote] save failed", saveErr);
      return new Response(
        JSON.stringify({ error: "Impossible d'enregistrer votre plan personnalisé." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Répartition des tailles DÉCLARÉE : copiée au profil de jumelage canonique
    // pour survivre à l'expiration/suppression du devis. Propriétaire seulement;
    // aucun profil créé, aucune autre clé touchée. Échec = signalé, jamais masqué.
    let sizeMixPersisted: boolean | null = null;
    const declaredSizes = readDeclaredSizes({ project_size_mix: (body as unknown as Record<string, unknown>).project_size_mix }).slice(0, 6);
    if (resolvedContractorId && declaredSizes.length) {
      sizeMixPersisted = false;
      const { data: prof, error: profErr } = await svc.from("contractor_matching_profiles")
        .select("id, answers").eq("contractor_id", resolvedContractorId)
        .order("updated_at", { ascending: false }).limit(1).maybeSingle();
      if (!profErr && prof) {
        const mix = (body as unknown as Record<string, unknown>).project_size_mix as Record<string, unknown>;
        const { data: upd, error: updErr } = await svc.from("contractor_matching_profiles")
          .update({ answers: { ...((prof.answers as Record<string, unknown>) ?? {}), project_size_mix: {
            provenance: "declared", share_unit: mix.share_unit ?? null, sizes: declaredSizes,
            saved_at: new Date().toISOString(), source_quote_id: saved.id,
          } } })
          .eq("id", prof.id).select("id").maybeSingle();
        sizeMixPersisted = !updErr && Boolean(upd);
      }
      if (!sizeMixPersisted) console.error("[compute-pricing-quote] size mix not persisted to matching profile", { quote: saved.id, code: profErr?.code ?? null });
    }

    await svc.from("pricing_audit_log").insert({
      event_type:
        pricingMode === "pack"
          ? "pack_quote_computed"
          : pricingMode === "budget"
            ? "budget_quote_computed"
            : "quote_computed",
      actor_id: user?.id ?? null,
      actor_role: user ? "contractor" : "guest",
      contractor_id: resolvedContractorId,
      quote_id: saved.id,
      service_slug: tradeSlug,
      city_slug: citySlug,
      new_state: {
        pricing_mode: pricingMode,
        mode_outcome: modeOutcome,
        monthly_budget_cents: monthlyBudgetCents,
        guaranteed_appointments: guaranteedAppointments,
        plan: finalPlanCode,
        price_cents: finalPrice,
        entry_tier_cents: entryTier?.cents ?? null,
        appointment_commitment: pricingExplanation.appointment_commitment,
        internal_target_cents: entryTier ? internalTargetCents : null,
        status,
        capacity: capacityAvailability,
        extra_appointment_price: extra.price_cents,
      },
      reason: pricingExplanation.plan_reason,
      calculation_version: CALCULATION_VERSION,
    });

    return new Response(
      JSON.stringify({
        quote_id: saved.id,
        size_mix_persisted: sizeMixPersisted,
        pricing_version: pricingVersion,
        calculation_version: CALCULATION_VERSION,
        data_status: dataStatus,
        pricing_mode: pricingMode,
        offer_kind: offerKind,
        mode_outcome: modeOutcome,
        total_price_cents: pricingMode === "pack" ? finalPrice : null,
        guarantee_duration_months: packDurationMonths,
        offer_max_appointments:
          pricingMode === "pack" && (packTotalCents ?? 0) <= PACK_350_TOTAL_CENTS
            ? PACK_350_MAX_APPOINTMENTS
            : null,
        pack_solve: packSolve,
        monthly_budget: monthlyBudgetCents,
        guaranteed_appointments: guaranteedAppointments,
        contractor_capacity: Math.max(0, Math.round(body.monthly_capacity ?? 0)),
        budget_solve: budgetSolve,
        recommended_plan: finalPlanCode,
        plan_name: plan.name,
        recommended_monthly_price: finalPrice,
        min_monthly_price: minPrice,
        max_monthly_price: maxPrice,
        estimated_monthly_revenue_potential: revenuePotential,
        roi_estimate: roiEstimate,
        pricing_status: status,
        trial: breakdown.trial,
        availability,
        capacity_availability: capacityAvailability,
        exclusivity_availability: exclusivityAvailability,
        pricing_explanation: pricingExplanation,
        extra_appointment_price: extra.price_cents,
        growth,
        factors,

        breakdown,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );

  } catch (e) {
    console.error("[compute-pricing-quote] error", e);
    return new Response(
      JSON.stringify({ error: "Erreur lors du calcul de votre plan." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
