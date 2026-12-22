import { resumeProject, needsSpaceChoice } from "@/services/auth/projectResume";
/**
 * UNPRO — useAuthReturn
 * Resolves and navigates to the post-login destination.
 * Waits for the account roles (bounded by the role timeout in useAuth) so a
 * multi-role account is never sent to the homeowner space by default.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthSession } from "@/stores/authSessionStore";
import { useAuth } from "@/hooks/useAuth";
import { clearReturnPath, resolveReturnDestination } from "@/lib/authReturn";
import { resolveAuthIntentOnce } from "@/services/auth/authIntentOrchestrator";

interface Options {
  /** Auto-redirect once authenticated. Default true. */
  auto?: boolean;
  /** Delay before redirecting (ms) — lets success animation render. Default 350, max 500. */
  delayMs?: number;
}

export function useAuthReturn(opts: Options = {}) {
  const { auto = true, delayMs = 350 } = opts;
  const navigate = useNavigate();
  const { session, loading: sessionLoading } = useAuthSession();
  // Explicit choice of this user if any, otherwise admin > contractor > homeowner > affiliate.
  const { roles, activeRole: role, isAdmin, hasResolvedRole } = useAuth();
  const rolesKey = roles.join(",");

  const isAuthenticated = !!session?.user;

  const [destination, setDestination] = useState<string>(() =>
    typeof window === "undefined" ? "/dashboard" : resolveReturnDestination({ role: null, isAdmin: false })
  );
  const [redirected, setRedirected] = useState(false);
  const [showFallback, setShowFallback] = useState(false);
  const fallbackTimer = useRef<number | null>(null);
  const didNavigateRef = useRef(false);

  const goNow = useCallback(async () => {
    // A delayed SMS callback may still hold the anonymous render.
    // Wait for the authenticated render and its resolved role list.
    if (!session?.user || !hasResolvedRole || didNavigateRef.current) return;
    if (resumeProject()) return;
    let intentRole: string | null = null;
    let intentReturnPath: string | null = null;
    if (session?.user) {
      const outcome = await resolveAuthIntentOnce({ id: session.user.id, email: session.user.email });
      if (outcome.failed) {
        setShowFallback(true);
        return;
      }
      intentRole = outcome.applied ? outcome.role : null;
      intentReturnPath = outcome.returnPath;
    }
    const next = intentReturnPath ?? resolveReturnDestination({ role: intentRole ?? role, isAdmin });
    const dest = !intentRole && !intentReturnPath && (roles.includes("affiliate") || needsSpaceChoice(roles)) && ["/admin", "/affiliate", "/affiliate/crm", "/dashboard", "/pro", "/join/profile"].includes(next) ? "/espaces" : next;
    setDestination(dest);
    didNavigateRef.current = true;
    setRedirected(true);
    try {
      navigate(dest, { replace: true });
      // Clear ONLY after successful navigation
      setTimeout(() => clearReturnPath(), 50);
    } catch (err) {
      console.error("[useAuthReturn] manual navigate failed", err);
      setShowFallback(true);
    }
  }, [navigate, role, isAdmin, session, rolesKey, hasResolvedRole]);

  useEffect(() => {
    if (!auto) return;
    if (sessionLoading) return;
    if (!isAuthenticated) return;
    if (!hasResolvedRole) return;
    if (didNavigateRef.current) return;

    const safeDelay = Math.min(Math.max(delayMs, 0), 500);

    const t = window.setTimeout(async () => {
      if (didNavigateRef.current) return;
      try {
        if (resumeProject()) return;
        let intentRole: string | null = null;
        let intentReturnPath: string | null = null;
        if (session?.user) {
          const outcome = await resolveAuthIntentOnce({ id: session.user.id, email: session.user.email });
          if (outcome.failed) {
            setShowFallback(true);
            return;
          }
          intentRole = outcome.applied ? outcome.role : null;
          intentReturnPath = outcome.returnPath;
        }
        const next = intentReturnPath ?? resolveReturnDestination({ role: intentRole ?? role, isAdmin });
    const dest = !intentRole && !intentReturnPath && (roles.includes("affiliate") || needsSpaceChoice(roles)) && ["/admin", "/affiliate", "/affiliate/crm", "/dashboard", "/pro", "/join/profile"].includes(next) ? "/espaces" : next;
        setDestination(dest);
        didNavigateRef.current = true;
        setRedirected(true);
        navigate(dest, { replace: true });
        setTimeout(() => clearReturnPath(), 50);
      } catch (err) {
        console.error("[useAuthReturn] redirect failed", err);
        setShowFallback(true);
      }
    }, safeDelay);

    // Safety: if still on /login after 1500ms, expose fallback CTA
    fallbackTimer.current = window.setTimeout(() => {
      if (typeof window !== "undefined" && window.location.pathname.startsWith("/login")) {
        setShowFallback(true);
      }
    }, 1500);

    return () => {
      window.clearTimeout(t);
      if (fallbackTimer.current) window.clearTimeout(fallbackTimer.current);
    };
  }, [auto, sessionLoading, isAuthenticated, hasResolvedRole, role, rolesKey, isAdmin, delayMs, navigate, session]);

  return { destination, goNow, showFallback, redirected };
}
