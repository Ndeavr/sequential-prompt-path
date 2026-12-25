// Analyse gratuite /scan-ia — recherche d'entreprise par nom ou licence RBQ.
// LECTURE SEULE : aucune écriture, aucun prospect, aucun service payant, aucun journal de la requête.
// Sources : fiches UNPRO vérifiées et publiées + listes officielles ouvertes déjà importées.
// Ne renvoie jamais téléphone, courriel, adresse, site Web, ni donnée CRM (contractors_prospects n'est pas lu).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { z } from "https://esm.sh/zod@3.23.8";
import {
  classifyScanQuery, cleanList, isPresentableBusinessName, matchesTokens, normalizeCompanyName,
  SCAN_MAX_RESULTS, type ScanCompanyResult,
} from "../_shared/scanIaCompany.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

const Body = z.object({ q: z.string().trim().min(2).max(80) }).strict();

async function opaqueKey(seed: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed));
  return Array.from(new Uint8Array(d)).slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, error: "invalid", fields: parsed.error.flatten().fieldErrors }, 400);
  const query = classifyScanQuery(parsed.data.q);
  if (query.kind === "invalid") return json({ ok: false, error: query.reason }, 400);

  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return json({ ok: false, error: "unavailable" }, 503);
  const db = createClient(url, key, { auth: { persistSession: false } });

  try {
    // 1) Listes officielles ouvertes (RBQ licences actives, Novoclimat), non bloquées.
    let official = db.from("official_source_records")
      .select("id, source_kind, source_name, business_name, city, municipality, region, rbq_license, fetched_at")
      .eq("eligibility_status", "eligible").in("source_kind", ["rbq", "novoclimat"]);
    if (query.kind === "rbq") official = official.eq("rbq_license", query.formatted);
    else for (const t of query.tokens) official = official.ilike("business_name_norm", `%${t}%`);
    // 2) Fiches UNPRO vérifiées et publiées (volume restreint : filtrage en mémoire, accents ignorés).
    const profiles = db.from("contractors")
      .select("id, slug, business_name, city, specialty, rbq_number, service_areas")
      .eq("public_status", "verified_active").order("business_name").limit(500);

    const [o, c] = await Promise.all([official.order("business_name").limit(12), profiles]);
    if (o.error || c.error) return json({ ok: false, error: "unavailable" }, 503);

    const results: ScanCompanyResult[] = [];
    for (const r of c.data ?? []) {
      if (!isPresentableBusinessName(r.business_name)) continue;
      const digits = String(r.rbq_number ?? "").replace(/\D/g, "");
      const hit = query.kind === "rbq" ? digits === query.digits : matchesTokens(r.business_name, query.tokens);
      if (!hit) continue;
      results.push({
        key: await opaqueKey(`c:${r.id}`), name: r.business_name.trim(), city: r.city?.trim() || null, region: null,
        rbq: digits.length === 10 ? `${digits.slice(0, 4)}-${digits.slice(4, 8)}-${digits.slice(8)}` : null,
        specialties: cleanList(r.specialty), territory: cleanList(r.service_areas),
        source: "unpro_profile", source_date: null, profile_path: r.slug ? `/entrepreneur/${r.slug}` : null,
      });
    }
    const seen = new Set(results.map((r) => normalizeCompanyName(r.name)));
    for (const r of o.data ?? []) {
      if (!isPresentableBusinessName(r.business_name) || seen.has(normalizeCompanyName(r.business_name))) continue;
      const novo = r.source_kind === "novoclimat";
      results.push({
        key: await opaqueKey(`o:${r.id}`), name: r.business_name.trim(),
        city: (r.city || r.municipality)?.trim() || null, region: r.region?.trim() || null,
        rbq: r.rbq_license?.trim() || null,
        specialties: novo && r.source_name ? [String(r.source_name).replace(/^Entrepreneurs Novoclimat\s*—\s*/i, "Novoclimat : ")] : [],
        territory: [], source: novo ? "novoclimat_registry" : "rbq_registry",
        source_date: r.fetched_at ? String(r.fetched_at).slice(0, 10) : null, profile_path: null,
      });
    }
    const wanted = query.kind === "name" ? query.tokens.join(" ") : "";
    results.sort((a, b) =>
      Number(normalizeCompanyName(b.name) === wanted) - Number(normalizeCompanyName(a.name) === wanted) || a.name.localeCompare(b.name, "fr"));
    return json({ ok: true, mode: query.kind, results: results.slice(0, SCAN_MAX_RESULTS) });
  } catch {
    return json({ ok: false, error: "unavailable" }, 503);
  }
});
