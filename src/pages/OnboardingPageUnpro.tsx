/**
 * UNPRO — Unified Onboarding Page
 * Handles role selection, identity, property, intent, DNA for homeowner & contractor flows.
 * Auto-saves progress, resumes from last step.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { clearRoleIntent } from "@/services/auth/roleIntent";
import { useProfile } from "@/hooks/useProfile";
import { useContractorProfile } from "@/hooks/useContractor";
import { isContractorAgreementActive } from "@/lib/billing/contractorActivationState";
import { getKnownContractorContext } from "@/lib/contractorKnownContext";
import type { ContractorBusinessData } from "@/components/onboarding/FormContractorBusinessCore";
import { supabase } from "@/integrations/supabase/client";
import { getDefaultRedirectForRole } from "@/services/auth/authIntentService";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import OnboardingStepper from "@/components/onboarding/OnboardingStepper";
import FormRoleSelection from "@/components/onboarding/FormRoleSelection";
import FormIdentityCore from "@/components/onboarding/FormIdentityCore";
import FormPropertyQuickAdd from "@/components/onboarding/FormPropertyQuickAdd";
import FormHomeownerIntent from "@/components/onboarding/FormHomeownerIntent";
import FormHomeownerDNA from "@/components/onboarding/FormHomeownerDNA";
import FormContractorBusinessCore from "@/components/onboarding/FormContractorBusinessCore";
import FormContractorDNA from "@/components/onboarding/FormContractorDNA";
import AlexWelcomePanel from "@/components/onboarding/AlexWelcomePanel";
import UnproIcon from "@/components/brand/UnproIcon";

const HOMEOWNER_STEPS = ["Rôle", "Identité", "Propriété", "Besoin", "Préférences"];
const CONTRACTOR_STEPS = ["Rôle", "Identité", "Entreprise", "ADN", "Plan"];

const realEmail = (email?: string | null) => email && !/@phone\.unpro\.ca$/i.test(email) ? email : "";

export default function OnboardingPageUnpro() {
  const navigate = useNavigate();
  const { user, role: existingRole, activeRole, isLoading: authLoading } = useAuth();
  const { data: profile, isLoading: profileLoading, refetch: refetchProfile, isError: profileError, isFetching } = useProfile(true);
  const [step, setStep] = useState(0);
  const [selectedRole, setSelectedRole] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Determine flow based on role
  const role = selectedRole || existingRole;
  const isHomeowner = role === "homeowner" || role === "manager";
  const isContractor = role === "contractor";
  const steps = isContractor ? CONTRACTOR_STEPS : HOMEOWNER_STEPS;

  // Existing contractor record (owner-only read via RLS).
  const { data: contractor, isLoading: contractorLoading } = useContractorProfile();
  const contractorActive = isContractorAgreementActive(contractor as { activation_status?: string | null } | null);
  const known = getKnownContractorContext();
  const [teamSize, setTeamSize] = useState("");
  const resumed = useRef(false);

  // Paid & active contractor → straight to /pro, never replay onboarding/payment.
  useEffect(() => {
    if (!user?.id || contractorLoading || !contractorActive) return;
    if (profile && !profile.onboarding_completed) {
      supabase.from("profiles").update({ onboarding_completed: true } as any).eq("user_id", user.id).then(() => {});
    }
    navigate("/pro", { replace: true });
  }, [user?.id, contractorLoading, contractorActive, profile, navigate]);

  // Resume at the first step that still has missing data (once, never fights user edits).
  useEffect(() => {
    if (resumed.current || authLoading || profileLoading || contractorLoading || !profile) return;
    if (contractorActive) return;
    resumed.current = true;
    if (profile.onboarding_completed) {
      navigate(getDefaultRedirectForRole(activeRole ?? "homeowner"), { replace: true });
      return;
    }
    if (!existingRole) return;
    setSelectedRole(existingRole);
    const identityDone = !!(profile.first_name && profile.last_name && (realEmail(profile.email) || realEmail(user?.email)));
    if (!identityDone) return setStep(1);
    if (existingRole === "contractor") {
      const c = contractor as any;
      const businessDone = !!(c?.business_name && c?.specialty && (c?.service_areas?.length || c?.city));
      setStep(businessDone ? 3 : 2);
    } else {
      setStep(2);
    }
  }, [authLoading, profileLoading, contractorLoading, contractorActive, profile, contractor, existingRole, navigate, user?.email]);

  const handleRoleSelect = useCallback(async (r: string) => {
    console.info("[onboarding] role selected", { role: r, hasUser: !!user?.id });
    try { sessionStorage.setItem("unpro:pendingRole", r); } catch {}

    // Optimistic UI: advance immediately so the user gets instant feedback,
    // even if the network call below is slow or fails.
    setSelectedRole(r);
    setStep(1);

    if (!user?.id) {
      navigate(`/login?intent=onboarding&role=${encodeURIComponent(r)}`, {
        state: { from: "/onboarding", role: r },
      });
      return;
    }

    // Fire-and-forget upsert (idempotent thanks to ON CONFLICT)
    setSaving(true);
    try {
      const { error } = await supabase.from("user_roles").upsert(
        { user_id: user.id, role: r as any },
        { onConflict: "user_id,role" }
      );
      if (error) console.warn("[onboarding] role upsert error", error);
    } catch (err: any) {
      console.warn("[onboarding] role upsert exception", err);
    } finally {
      setSaving(false);
    }
  }, [user?.id, navigate]);

  const handleIdentitySave = useCallback(async (data: { first_name: string; last_name: string; email: string; phone: string }) => {
    if (!user?.id) {
      toast.error("Session expirée. Reconnectez-vous.");
      return;
    }
    setSaving(true);
    try {
      const updates: Record<string, any> = {
        first_name: data.first_name,
        last_name: data.last_name,
        full_name: `${data.first_name} ${data.last_name}`.trim(),
      };
      if (data.email) updates.email = data.email;
      if (data.phone) updates.phone = data.phone;

      // Upsert so a missing profile row never silently blocks onboarding.
      const upsertPromise = (supabase.from("profiles") as any)
        .upsert({ user_id: user.id, ...updates }, { onConflict: "user_id" })
        .select()
        .maybeSingle();

      const { error } = (await Promise.race([
        upsertPromise,
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 8000)),
      ])) as any;

      if (error) {
        console.error("[onboarding] identity upsert error", error);
        toast.error(error.message || "Erreur lors de l'enregistrement");
        return;
      }
      // Fire-and-forget refetch — never block the UI on it.
      refetchProfile().catch(() => {});
      setStep(2);
    } catch (err: any) {
      console.error("[onboarding] identity save exception", err);
      toast.error(err?.message === "timeout" ? "Connexion lente. Réessayez." : "Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }, [user?.id, refetchProfile]);

  const handlePropertySave = useCallback(async (data: { address_line_1: string; city: string; postal_code: string; property_type: string }) => {
    if (!user?.id || !profile?.id) return;
    setSaving(true);
    try {
      await (supabase.from("properties") as any).insert({
        owner_profile_id: profile.id,
        address: data.address_line_1,
        city: data.city,
        postal_code: data.postal_code,
        property_type: data.property_type,
      });
      setStep(3);
    } catch (err) {
      toast.error("Erreur lors de l'ajout de la propriété");
    } finally {
      setSaving(false);
    }
  }, [user?.id, profile?.id]);

  const handleIntentSave = useCallback(async (data: { project_intent: string; timeline: string; budget_range: string }) => {
    if (!user?.id || !profile?.id) return;
    setSaving(true);
    try {
      await (supabase.from("homeowner_profiles") as any).upsert({
        user_id: user.id,
        profile_id: profile.id,
        project_intent: data.project_intent,
        timeline: data.timeline,
        budget_range: data.budget_range,
      }, { onConflict: "user_id" });
      setStep(4);
    } catch (err) {
      toast.error("Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }, [user?.id, profile?.id]);

  const handleHomeownerDNASave = useCallback(async (data: Record<string, string>) => {
    if (!user?.id) return;
    setSaving(true);
    try {
      await (supabase.from("homeowner_profiles") as any).update({
        adn_score: data,
      }).eq("user_id", user.id);

      // Mark onboarding complete
      await supabase.from("profiles").update({ onboarding_completed: true } as any).eq("user_id", user.id);
      
      toast.success("Bienvenue sur UNPRO !");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error("Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }, [user?.id, navigate]);

  const handleContractorBusinessSave = useCallback(async (data: ContractorBusinessData) => {
    if (!user?.id) return;
    setSaving(true);
    try {
      // Only commercial fields; RBQ/verification columns are never written here.
      const row: Record<string, unknown> = { user_id: user.id, business_name: data.company_name };
      if (data.email) row.email = data.email;
      if (data.phone) row.phone = data.phone;
      if (data.website) row.website = data.website;
      if (data.main_category) row.specialty = data.main_category;
      if (data.service_areas.length) {
        row.service_areas = data.service_areas;
        row.city = data.service_areas[0];
      }
      const { error } = await (supabase.from("contractors") as any).upsert(row, { onConflict: "user_id" });
      if (error) throw error;
      setTeamSize(data.team_size);
      setStep(3);
    } catch (err) {
      console.error("[onboarding] contractor save error", err);
      toast.error("Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }, [user?.id]);

  const handleContractorDNASave = useCallback(async (data: Record<string, string | string[]>) => {
    if (!user?.id) return;
    setSaving(true);
    try {
      // Get contractor id
      const { data: contractor } = await (supabase.from("contractors") as any)
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (contractor) {
        const traits = teamSize ? { ...data, team_size: teamSize } : data;
        await (supabase.from("contractor_dna_profiles") as any).upsert({
          contractor_id: contractor.id,
          dna_type: "onboarding",
          dna_label_fr: "Profil ADN initial",
          dna_label_en: "Initial DNA profile",
          scores: traits,
          traits,
          generated_by: "onboarding",
        }, { onConflict: "contractor_id" });
      }

      // Mark complete
      await supabase.from("profiles").update({ onboarding_completed: true } as any).eq("user_id", user.id);
      
      toast.success("Bienvenue sur UNPRO !");
      navigate("/pro", { replace: true });
    } catch (err) {
      toast.error("Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }, [user?.id, navigate, teamSize]);

  const recover = (
    <button type="button" className="min-h-12 px-4 rounded-xl bg-blue-700 text-white font-semibold"
      onClick={async () => {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) return toast.error("Déconnexion impossible. Réessayez.");
        clearRoleIntent();
        try { sessionStorage.removeItem("unpro:pendingRole"); } catch { /* unavailable */ }
        window.location.replace("/login?existing=1");
      }}>
      Changer de compte par courriel
    </button>
  );

  if (user && profileError && !profile) {
    return <main className="min-h-screen grid place-content-center gap-4 p-6 text-center">
      <h1 className="text-xl font-bold">Votre profil n’a pas pu être chargé</h1>
      <button className="min-h-12 underline" disabled={isFetching} onClick={() => void refetchProfile()}>
        {isFetching ? "Chargement…" : "Réessayer"}
      </button>
      {recover}
    </main>;
  }

  if (authLoading || profileLoading || contractorLoading || contractorActive) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-pulse text-muted-foreground text-sm">Chargement…</div>
          <a
            href="/"
            className="text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
          >
            ← Retour à l'accueil
          </a>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen pb-20"
      style={{ background: "linear-gradient(180deg, hsl(var(--background)) 0%, hsl(220 40% 96%) 100%)" }}
    >
      {/* Header */}
      <div className="flex items-center justify-center py-6">
        <UnproIcon size={40} variant="primary" />
      </div>

      {user?.email?.endsWith("@phone.unpro.ca") && (
        <div className="mx-auto mb-5 max-w-md text-center px-4 space-y-2">
          <p>Déjà un compte avec votre courriel?</p>
          {recover}
        </div>
      )}
      {/* Stepper - show after role selected */}
      {step > 0 && (
        <div className="px-4 pb-6">
          <OnboardingStepper steps={steps} currentStep={step} />
        </div>
      )}

      {/* Content */}
      <div className="max-w-md mx-auto px-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.3 }}
          >
            {/* Step 0: Role Selection */}
            {step === 0 && (
              <FormRoleSelection onSelect={handleRoleSelect} loading={saving} />
            )}

            {/* Step 1: Identity */}
            {step === 1 && (
              <FormIdentityCore
                initialData={{
                  first_name: profile?.first_name || "",
                  last_name: profile?.last_name || "",
                  email: realEmail(profile?.email) || realEmail(user?.email),
                  phone: profile?.phone || user?.phone || "",
                }}
                onSave={handleIdentitySave}
                loading={saving}
              />
            )}

            {/* Homeowner Flow */}
            {isHomeowner && step === 2 && (
              <FormPropertyQuickAdd onSave={handlePropertySave} loading={saving} />
            )}
            {isHomeowner && step === 3 && (
              <FormHomeownerIntent onSave={handleIntentSave} loading={saving} />
            )}
            {isHomeowner && step === 4 && (
              <FormHomeownerDNA onSave={handleHomeownerDNASave} loading={saving} />
            )}

            {/* Contractor Flow */}
            {isContractor && step === 2 && (
              <FormContractorBusinessCore
                initialData={{
                  company_name: (contractor as any)?.business_name || known.businessName || "",
                  email: (contractor as any)?.email || realEmail(profile?.email) || realEmail(user?.email),
                  phone: (contractor as any)?.phone || profile?.phone || user?.phone || "",
                  website: (contractor as any)?.website || known.website || "",
                  main_category: (contractor as any)?.specialty || known.trade || "",
                  service_areas: (contractor as any)?.service_areas?.length
                    ? (contractor as any).service_areas
                    : known.serviceAreas.length ? known.serviceAreas
                    : [(contractor as any)?.city || known.city].filter(Boolean) as string[],
                }}
                onSave={handleContractorBusinessSave}
                loading={saving}
              />
            )}
            {isContractor && step === 3 && (
              <FormContractorDNA onSave={handleContractorDNASave} loading={saving} />
            )}

            {/* Partners/managers → simple completion */}
            {!isHomeowner && !isContractor && step >= 2 && (
              <div className="text-center space-y-4 py-8">
                <h2 className="text-xl font-bold text-foreground">C'est tout pour le moment !</h2>
                <p className="text-sm text-muted-foreground">
                  Votre profil sera complété sous peu. Clara vous guidera.
                </p>
                <button
                  onClick={async () => {
                    await supabase.from("profiles").update({ onboarding_completed: true } as any).eq("user_id", user?.id);
                    navigate("/dashboard", { replace: true });
                  }}
                  className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-medium"
                >
                  Accéder à mon espace
                </button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Clara Panel - subtle at bottom */}
      {step > 0 && (
        <div className="fixed bottom-0 left-0 right-0 px-4 pb-4 pointer-events-none">
          <div className="max-w-md mx-auto pointer-events-auto">
            <AlexWelcomePanel
              role={role}
              step={step}
              firstName={profile?.first_name}
            />
          </div>
        </div>
      )}
    </div>
  );
}
