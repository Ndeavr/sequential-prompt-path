// UNPRO — Finalisation du profil de compatibilité : matérialise les règles de matching.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import {
  compatCors,
  mergeAnswers,
  computeCompletion,
  buildSummary,
  materialize,
} from "../_shared/contractorCompatibility.ts";

import { validateCompatibilityPack } from "../_shared/compatibilityPackPolicy.ts";
import { scopeCompatibilityAnswers, hasOutOfDomainAnswers } from "../_shared/compatibilityAnswerScope.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...compatCors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: compatCors });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const authClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: userData, error: userErr } = await authClient.auth.getUser();
    const userId = userData?.user?.id;
    if (userErr || !userId) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const requestedId: string | null = typeof body?.contractor_id === "string" ? body.contractor_id : null;

    const { data: own } = await admin.from("contractors").select("id").eq("user_id", userId).maybeSingle();
    let contractorId = own?.id ?? null;
    let actorIsAdmin = false;
    if (requestedId && requestedId !== own?.id) {
      const { data: isAdmin } = await admin.rpc("has_role", { _user_id: userId, _role: "admin" });
      actorIsAdmin = !!isAdmin;
      if (!actorIsAdmin) return json({ error: "Forbidden" }, 403);
      contractorId = requestedId;
    }
    if (!contractorId) return json({ error: "Aucune fiche entrepreneur rattachée à ce compte." }, 404);

    const { data: existing, error: existingError } = await admin
      .from("contractor_compatibility_profiles")
      .select("answers, trade_pack")
      .eq("contractor_id", contractorId)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing === undefined) throw new Error("compatibility_profile_read_failed");
    const { data: domain, error: domainError } = await admin.from("contractors").select("specialty").eq("id", contractorId).single();
    if (domainError) throw domainError;
    const { data: domainServices, error: servicesError } = await admin.from("contractor_services").select("service_name_fr").eq("contractor_id", contractorId).eq("is_active", true);
    if (servicesError) throw servicesError;
    let tradePack: string;
    try { tradePack = validateCompatibilityPack(body?.trade_pack, existing?.trade_pack, domain?.specialty, (domainServices ?? []).map((s: { service_name_fr: string }) => s.service_name_fr), actorIsAdmin); }
    catch (e) { return json({ error: e instanceof Error ? e.message : "invalid_trade_pack" }, 400); }
    const serviceNames = (domainServices ?? []).map((s: { service_name_fr: string }) => s.service_name_fr);
    const original = mergeAnswers({}, existing?.answers);
    const scopedOriginal = scopeCompatibilityAnswers(original, tradePack, domain?.specialty, serviceNames);
    if (hasOutOfDomainAnswers(original, scopedOriginal)) return json({ error: "domain_review_required" }, 409);
    const merged = mergeAnswers(scopedOriginal, body?.answers);
    const answers = scopeCompatibilityAnswers(merged, tradePack, domain?.specialty, serviceNames);
    if (hasOutOfDomainAnswers(merged, answers)) return json({ error: "trade_answer_not_authorized" }, 400);
    const completion = computeCompletion(answers);
    const summary = buildSummary(answers);
    const now = new Date().toISOString();

    const { error: upErr } = await admin.from("contractor_compatibility_profiles").upsert(
      {
        contractor_id: contractorId,
        trade_pack: tradePack,
        status: "completed",
        completion_pct: completion,
        current_step: 6,
        answers,
        summary,
        floor_project_cents: answers.money?.floor_project_cents ?? null,
        ideal_project_min_cents: answers.money?.ideal_min_cents ?? null,
        ideal_project_max_cents: answers.money?.ideal_max_cents ?? null,
        volume_preference: answers.money?.volume_preference ?? null,
        critical_notes: (answers.critical_notes ?? []).filter(Boolean),
        completed_at: now,
        last_updated_by: userId,
        updated_at: now,
      },
      { onConflict: "contractor_id" },
    );
    if (upErr) return json({ error: upErr.message }, 400);

    await materialize(admin, contractorId, answers, { finalize: true });

    await admin.from("admin_action_logs").insert({
      actor_user_id: userId,
      contractor_id: contractorId,
      action_type: "questionnaire_completed",
      notes: `Profil de compatibilité complété (${completion}%)${actorIsAdmin ? " — édition admin" : ""}`,
      payload_json: { completion, summary },
    });

    return json({ ok: true, completion_pct: completion, summary });
  } catch (e) {
    return json({ ok: false, error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
