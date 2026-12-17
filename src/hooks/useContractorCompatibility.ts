/**
 * UNPRO — État du Profil de compatibilité (excavation / fondations / drainage).
 * Autosave debounce vers l'edge function `contractor-compatibility-save`
 * (le contractor_id est résolu et validé côté serveur, jamais accepté du client seul).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { toast } from "sonner";
import { scopeCompatibilityAnswers, hasOutOfDomainAnswers } from "../../supabase/functions/_shared/compatibilityAnswerScope";
import { resolveCompatibilityPack } from "../../supabase/functions/_shared/compatibilityPackPolicy";
import {
  TOTAL_COMPAT_STEPS,
  type PrequalLevel,
  type Stance,
  type TerritoryTier,
  type TriAnswer,
} from "@/config/compatibilityExcavation";

export interface TerritoryPref {
  city_name: string;
  city_slug: string;
  tier: TerritoryTier;
  min_project_cents?: number | null;
}

export interface CompatibilityAnswers {
  services: Record<
    string,
    {
      /** « unsorted » = À classer : aucun effet sur le matching tant que l'entrepreneur n'a pas tranché. */
      stance: Stance | "unsorted";
      min_project_cents?: number | null;
      label?: string;
      source?: "verified" | "google" | "website" | "declared";
      order?: number;
      pending_review?: boolean;
    }
  >;
  projects: Record<string, { answer: TriAnswer; condition_note?: string }>;
  money: {
    floor_project_cents?: number | null;
    ideal_min_cents?: number | null;
    ideal_max_cents?: number | null;
    volume_preference?: string;
  };
  territories: TerritoryPref[];
  capacity: {
    projects_per_month?: number | null;
    lead_time_weeks?: number | null;
    accepts_emergency?: boolean;
    responds_24_48?: boolean;
    weekend?: boolean;
    winter?: boolean;
    paused?: boolean;
  };
  prequal: Record<string, PrequalLevel>;
  critical_notes: string[];
  learning_opt_in: boolean;
}

export const EMPTY_ANSWERS: CompatibilityAnswers = {
  services: {},
  projects: {},
  money: {},
  territories: [],
  capacity: {},
  prequal: {},
  critical_notes: ["", "", ""],
  learning_opt_in: true,
};

function mergeAnswers(raw: unknown): CompatibilityAnswers {
  const a = (raw ?? {}) as Partial<CompatibilityAnswers>;
  return {
    ...EMPTY_ANSWERS,
    ...a,
    services: a.services ?? {},
    projects: a.projects ?? {},
    money: a.money ?? {},
    territories: a.territories ?? [],
    capacity: a.capacity ?? {},
    prequal: a.prequal ?? {},
    critical_notes: a.critical_notes?.length ? a.critical_notes : ["", "", ""],
  };
}

interface Options {
  /** Admin : édition d'une fiche entrepreneur précise. */
  contractorId?: string;
}

export function useContractorCompatibility(options: Options = {}) {
  const { contractorId } = options;
  const { user } = useAuth();
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<CompatibilityAnswers>(EMPTY_ANSWERS);
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydrated = useRef(false);

  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ["contractor-compatibility", contractorId ?? user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      if (!user?.id) throw new Error("authentication_required");
      let cid = contractorId ?? null;
      const { data: domain, error: domainError } = await supabase.from("contractors").select("id, specialty").eq(contractorId ? "id" : "user_id", contractorId ?? user.id).maybeSingle();
      if (domainError) throw domainError;
      if (!cid) {
        const { data: c } = await supabase
          .from("contractors")
          .select("id, city, service_areas")
          .eq("user_id", user.id)
          .maybeSingle();
        cid = c?.id ?? null;
      }
      if (!cid) return { contractor_id: null, profile: null, areas: [] as any[], trade_pack: undefined, specialty: null, serviceNames: [] as string[], domainReviewRequired: false };

      const [profileResult, areasResult, servicesResult] = await Promise.all([
        supabase
          .from("contractor_compatibility_profiles")
          .select("*")
          .eq("contractor_id", cid)
          .maybeSingle(),
        supabase
          .from("contractor_service_areas")
          .select("id, city_name")
          .eq("contractor_id", cid),
        supabase.from("contractor_services").select("service_name_fr").eq("contractor_id", cid).eq("is_active", true),
      ]);
      if (profileResult.error) throw profileResult.error;
      if (areasResult.error) throw areasResult.error;
      if (servicesResult.error) throw servicesResult.error;
      const specialty = domain?.specialty ?? null;
      const serviceNames = (servicesResult.data ?? []).map(s => s.service_name_fr).filter((s): s is string => !!s);
      const trade_pack = resolveCompatibilityPack(profileResult.data?.trade_pack, specialty, serviceNames);
      const raw = mergeAnswers(profileResult.data?.answers);
      const scoped = scopeCompatibilityAnswers(raw, trade_pack, specialty, serviceNames);
      const domainReviewRequired = hasOutOfDomainAnswers(raw, scoped);
      return { contractor_id: cid, profile: profileResult.data, areas: areasResult.data ?? [], trade_pack, specialty, serviceNames, domainReviewRequired };

    },
  });

  useEffect(() => {
    if (!data || hydrated.current) return;
    hydrated.current = true;
    if (data.profile) {
      setAnswers(scopeCompatibilityAnswers(mergeAnswers(data.profile.answers), data.trade_pack ?? "metier_specifique", data.specialty, data.serviceNames));
      setStep(data.domainReviewRequired ? 1 : Math.min(Math.max(data.profile.current_step ?? 1, 1), TOTAL_COMPAT_STEPS));
    }
  }, [data]);

  const persist = useCallback(
    async (next: CompatibilityAnswers, nextStep: number, finalize = false) => {
      setSaving(true);
      try {
        const { data: res, error } = await supabase.functions.invoke(
          finalize ? "contractor-compatibility-finalize" : "contractor-compatibility-save",
          { body: { contractor_id: contractorId ?? null, trade_pack: data?.trade_pack, answers: next, current_step: nextStep } },
        );
        if (error || !res?.ok) throw error ?? new Error("save_failed");
        setSavedAt(new Date());
        if (finalize) {
          qc.invalidateQueries({ queryKey: ["contractor-compatibility"] });
        }
        return res as { ok: boolean; completion_pct: number; summary?: any };
      } catch (e: any) {
        toast.error("Sauvegarde impossible pour l'instant. Vos réponses restent à l'écran.");
        return null;
      } finally {
        setSaving(false);
      }
    },
    [contractorId, data?.trade_pack, qc],
  );

  /** Mise à jour + autosave debounce (1,2 s). */
  const update = useCallback(
    (patch: Partial<CompatibilityAnswers> | ((a: CompatibilityAnswers) => CompatibilityAnswers)) => {
      setAnswers((prev) => {
        const next = typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void persist(next, step), 1200);
        return next;
      });
    },
    [persist, step],
  );

  const goToStep = useCallback(
    async (n: number) => {
      const clamped = Math.min(Math.max(n, 1), TOTAL_COMPAT_STEPS);
      setStep(clamped);
      if (timer.current) clearTimeout(timer.current);
      await persist(answers, clamped);
    },
    [answers, persist],
  );

  const finalize = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    return persist(answers, step, true);
  }, [answers, step, persist]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return {
    contractorId: data?.contractor_id ?? null,
    profile: data?.profile ?? null,
    tradePack: data?.trade_pack,
    specialty: data?.specialty,
    serviceNames: data?.serviceNames ?? [],
    domainReviewRequired: data?.domainReviewRequired ?? false,
    loadError,
    existingAreas: (data?.areas ?? []) as { id: string; city_name: string }[],
    answers,
    update,
    step,
    goToStep,
    finalize,
    saving,
    savedAt,
    isLoading,
  };
}

/** Lecture seule — utilisée par l'admin et par la carte du tableau de bord pro. */
export function useCompatibilitySnapshot(contractorId?: string | null) {
  return useQuery({
    queryKey: ["contractor-compatibility-snapshot", contractorId],
    enabled: !!contractorId,
    queryFn: async () => {
      const [profile, services, projects, territories, prequal, rules, domain, activeServices] = await Promise.all([
        supabase.from("contractor_compatibility_profiles").select("*").eq("contractor_id", contractorId!).maybeSingle(),
        supabase.from("contractor_service_preferences").select("*").eq("contractor_id", contractorId!),
        supabase.from("contractor_project_preferences").select("*").eq("contractor_id", contractorId!),
        supabase.from("contractor_territory_preferences").select("*").eq("contractor_id", contractorId!),
        supabase.from("contractor_prequalification_requirements").select("*").eq("contractor_id", contractorId!),
        supabase.from("contractor_matching_rules").select("*").eq("contractor_id", contractorId!).eq("is_active", true),
        supabase.from("contractors").select("specialty").eq("id", contractorId!).single(),
        supabase.from("contractor_services").select("service_name_fr").eq("contractor_id", contractorId!).eq("is_active", true),
      ]);
      if (domain.error || activeServices.error || profile.error) throw domain.error ?? activeServices.error ?? profile.error;
      const specialty = domain.data?.specialty ?? null;
      const serviceNames = (activeServices.data ?? []).map(s => s.service_name_fr).filter((s): s is string => !!s);
      const tradePack = resolveCompatibilityPack(profile.data?.trade_pack, specialty, serviceNames);
      const original = mergeAnswers(profile.data?.answers);
      const scoped = scopeCompatibilityAnswers(original, tradePack, specialty, serviceNames);
      return {
        specialty, serviceNames, tradePack, domainReviewRequired: hasOutOfDomainAnswers(original, scoped),
        profile: profile.data,
        services: services.data ?? [],
        projects: projects.data ?? [],
        territories: territories.data ?? [],
        prequal: prequal.data ?? [],
        rules: rules.data ?? [],
      };
    },
  });
}

/** Admin — correction ciblée d'une fiche (journalisée champ par champ côté serveur). */
export function useCompatibilityAdminPatch(contractorId?: string | null) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);

  const patch = useCallback(
    async (answers: Partial<CompatibilityAnswers>) => {
      if (!contractorId) return null;
      setSaving(true);
      try {
        const { data, error } = await supabase.functions.invoke("contractor-compatibility-save", {
          body: { contractor_id: contractorId, answers, mode: "admin_patch" },
        });
        if (error) throw error;
        qc.invalidateQueries({ queryKey: ["contractor-compatibility-snapshot", contractorId] });
        qc.invalidateQueries({ queryKey: ["contractor-compatibility-audit", contractorId] });
        toast.success(
          (data as any)?.changes
            ? `${(data as any).changes} modification(s) enregistrée(s)`
            : "Aucun changement à enregistrer",
        );
        return data as { ok: boolean; changes: number; completion_pct: number };
      } catch {
        toast.error("Modification impossible pour l'instant.");
        return null;
      } finally {
        setSaving(false);
      }
    },
    [contractorId, qc],
  );

  return { patch, saving };
}

/** Admin — journal d'audit granulaire des changements de compatibilité. */
export function useCompatibilityAuditLog(contractorId?: string | null) {
  return useQuery({
    queryKey: ["contractor-compatibility-audit", contractorId],
    enabled: !!contractorId,
    queryFn: async () => {
      const { data } = await supabase
        .from("admin_action_logs")
        .select("id, action_type, notes, payload_json, created_at, actor_user_id")
        .eq("contractor_id", contractorId!)
        .in("action_type", [
          "contractor_compatibility_field_changed",
          "contractor_profile_preferences_updated",
        ])
        .order("created_at", { ascending: false })
        .limit(50);
      return data ?? [];
    },
  });
}

/** Admin / entrepreneur — résultats réels vs préférences déclarées. */
export function useCompatibilityOutcomes(contractorId?: string | null) {
  return useQuery({
    queryKey: ["contractor-compatibility-outcomes", contractorId],
    enabled: !!contractorId,
    queryFn: async () => {
      const [{ data: summary }, { data: recent }] = await Promise.all([
        supabase
          .from("v_contractor_preference_vs_outcome")
          .select("*")
          .eq("contractor_id", contractorId!)
          .maybeSingle(),
        supabase
          .from("contractor_recommendation_outcomes")
          .select("id, stage, service_slug, city_slug, project_value_cents, occurred_at")
          .eq("contractor_id", contractorId!)
          .order("occurred_at", { ascending: false })
          .limit(10),
      ]);
      return { summary: summary ?? null, recent: recent ?? [] };
    },
  });
}
