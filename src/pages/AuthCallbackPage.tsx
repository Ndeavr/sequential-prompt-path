import { resumeProject, needsSpaceChoice } from "@/services/auth/projectResume";
/**
 * UNPRO — Auth Callback Handler
 * Processes OAuth/magic-link redirects, creates profile if needed, redirects appropriately.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { clearAuthIntent, peekAuthIntent, getDefaultRedirectForRole } from "@/services/auth/authIntentService";
import { readChosenActiveRole, resolveActiveRole } from "@/services/auth/activeRole";
import { isGenericRoleHome, roleHomePath } from "@/services/navigation/roleHome";
import { motion } from "framer-motion";
import UnproIcon from "@/components/brand/UnproIcon";
import { authDebug } from "@/services/auth/authDebugBus";
import { readRoleIntent } from "@/services/auth/roleIntent";
import { resolveAuthIntentOnce } from "@/services/auth/authIntentOrchestrator";

type CallbackState = "processing" | "creating_profile" | "redirecting" | "error";

export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<CallbackState>("processing");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Detect provider error in URL early
    const search = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const errParam = search.get("error") || hash.get("error");
    const errDesc = search.get("error_description") || hash.get("error_description");
    if (errParam) {
      setState("error");
      setError(errDesc || errParam);
      return;
    }

    handleCallback();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCallback() {
    // Read intent FIRST (before any awaits) so it survives storage races
    // when sessionStorage gets cleared by Supabase auth handshake.
    const intent = peekAuthIntent();
    const roleIntent = readRoleIntent();
    const preloginRole = roleIntent?.role ?? null;


    authDebug.set({
      auth_step: "callback_processing",
      auth_method: "oauth",
      prelogin_role: preloginRole,
      intent_path: intent?.returnPath ?? null,
      last_error: null,
      last_error_step: null,
    });

    try {
      // Wait for auth session to be established
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) throw sessionError;
      if (!session?.user) {
        // Try to exchange code if present in URL
        const hashParams = new URLSearchParams(window.location.hash.substring(1));
        const searchParams = new URLSearchParams(window.location.search);
        const code = searchParams.get("code");
        
        if (code) {
          authDebug.set({ auth_step: "exchange_code" });
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) throw exchangeError;
        } else if (hashParams.get("access_token")) {
          // Token in hash, session should be set by onAuthStateChange
          await new Promise(resolve => setTimeout(resolve, 1000));
        } else {
          throw new Error("Aucune session trouvée");
        }
      }

      // Re-check session
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!currentSession?.user) throw new Error("Session invalide");

      const user = currentSession.user;
      authDebug.set({ auth_step: "session_resolved", provider: user.app_metadata?.provider ?? null });
      authDebug.setSession({ id: user.id, email: user.email });

      // Honor explicit ?next= override (e.g. private slug magic link → /partenaire/dashboard)
      const nextParam = new URLSearchParams(window.location.search).get("next");
      if (nextParam && /^\/[^/]/.test(nextParam) && !/^\/(login|signup|auth\/callback)\b/.test(nextParam)) {
        setState("redirecting");
        authDebug.set({ auth_step: "redirecting", redirect_target: nextParam });
        navigate(nextParam, { replace: true });
        clearAuthIntent();
        return;
      }

      // Check if profile exists
      setState("creating_profile");
      authDebug.set({ auth_step: "creating_profile" });
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, onboarding_completed")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!profile) {
        // Create profile
        await supabase.from("profiles").insert({
          user_id: user.id,
          email: user.email,
          full_name: user.user_metadata?.full_name || user.user_metadata?.name || null,
          first_name: user.user_metadata?.given_name || null,
          last_name: user.user_metadata?.family_name || null,
          avatar_url: user.user_metadata?.avatar_url || null,
          phone: user.phone || null,
        });
      }

      if (resumeProject()) { clearAuthIntent(); return; }

      // Check role
      const { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id);

      let roleList = (roles ?? []).map((r) => r.role as string);
      authDebug.set({ auth_step: "roles_resolved", roles: roleList });

      // Canonical orchestrator: consumes the cross-device server intent (?ri=)
      // or the local one, exactly once. Never applied twice, never silent.
      authDebug.set({ auth_step: "applying_prelogin_role" });
      const outcome = await resolveAuthIntentOnce({ id: user.id, email: user.email });
      if (outcome.failed) {
        authDebug.error(new Error(outcome.error || "role_activation_failed"), "applying_prelogin_role");
        throw new Error(outcome.error || "role_activation_failed");
      }
      if (outcome.applied && outcome.role && !roleList.includes(outcome.role)) {
        roleList = [...roleList, outcome.role];
        authDebug.set({ roles: roleList });
      }
      const rawReturnPath = outcome.returnPath ?? intent?.returnPath ?? null;
      // A remembered bare role home never overrides the active role.
      const intentReturnPath = isGenericRoleHome(rawReturnPath) ? null : rawReturnPath;
      // Explicit choice of this user, else admin > contractor > homeowner > affiliate.
      const activeRole = resolveActiveRole(roleList, readChosenActiveRole(user.id));


      setState("redirecting");

      const hasRole = roleList.length > 0;
      const isAdmin = roleList.includes("admin");
      const onboardingDone = profile?.onboarding_completed;

      if (!intentReturnPath && !outcome.applied && (roleList.includes("affiliate") || needsSpaceChoice(roleList))) {
        clearAuthIntent();
        navigate("/espaces", { replace: true });
        return;
      }

      // Admin always wins — go straight to intent or /admin, ignore onboarding.
      if (isAdmin) {
        const target =
          intentReturnPath && !/^\/(login|signup|auth\/callback)\b/.test(intentReturnPath)
            ? intentReturnPath
            : roleHomePath(activeRole ?? "admin");
        authDebug.set({ auth_step: "redirecting", redirect_target: target });
        navigate(target, { replace: true });
        clearAuthIntent();
        return;
      }

      // Honor explicit return path
      if (intentReturnPath && hasRole && !/^\/(login|signup|auth\/callback)\b/.test(intentReturnPath)) {
        authDebug.set({ auth_step: "redirecting", redirect_target: intentReturnPath });
        navigate(intentReturnPath, { replace: true });
        clearAuthIntent();
        return;
      }

      if (!hasRole) {
        authDebug.set({ auth_step: "redirecting", redirect_target: "/onboarding" });
        navigate("/onboarding", { replace: true });
        clearAuthIntent();
        return;
      }

      // Determine primary role (admin already handled above)
      const primaryRole: string | null = activeRole;

      // Contractors: jump straight into the voice onboarding flow
      if (primaryRole === "contractor") {
        const target = onboardingDone ? "/pro" : "/join/profile";
        authDebug.set({ auth_step: "redirecting", redirect_target: target });
        navigate(target, { replace: true });
        clearAuthIntent();
        return;
      }

      if (!onboardingDone) {
        authDebug.set({ auth_step: "redirecting", redirect_target: "/onboarding" });
        navigate("/onboarding", { replace: true });
        clearAuthIntent();
        return;
      }

      const target = getDefaultRedirectForRole(primaryRole);
      authDebug.set({ auth_step: "redirecting", redirect_target: target });
      navigate(target, { replace: true });
      clearAuthIntent();

    } catch (err: unknown) {
      console.error("Auth callback error:", err);
      authDebug.error(err, "callback_processing");
      setState("error");
      setError(err instanceof Error ? err.message : "Erreur d'authentification");
    }
  }

  const messages: Record<CallbackState, string> = {
    processing: "Vérification en cours…",
    creating_profile: "Préparation de votre compte…",
    redirecting: "Redirection…",
    error: error || "Une erreur est survenue",
  };

  return (
    <div
      className="flex min-h-screen items-center justify-center px-4"
      style={{ background: "linear-gradient(180deg, hsl(var(--background)) 0%, hsl(220 40% 96%) 100%)" }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex flex-col items-center gap-4"
      >
        <UnproIcon size={64} variant="primary" />
        
        {state !== "error" && (
          <div className="h-1 w-48 bg-muted rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-primary rounded-full"
              initial={{ width: "10%" }}
              animate={{ width: state === "redirecting" ? "100%" : "60%" }}
              transition={{ duration: 1.5, ease: "easeInOut" }}
            />
          </div>
        )}

        <p className={`text-sm ${state === "error" ? "text-destructive" : "text-muted-foreground"}`}>
          {messages[state]}
        </p>

        {state === "error" && (
          <button
            onClick={() => navigate("/login", { replace: true })}
            className="text-sm text-primary hover:underline mt-2"
          >
            Retour à la connexion
          </button>
        )}
      </motion.div>
    </div>
  );
}
