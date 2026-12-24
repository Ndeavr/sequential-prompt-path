import { useEffect, useState, useCallback } from "react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { pickDefaultRole, readChosenActiveRole, resolveActiveRole } from "@/services/auth/activeRole";
import { forceClearAuthSession, useAuthSession } from "@/stores/authSessionStore";

const ensuredProfiles = new Set<string>();

export const useAuth = () => {
  const queryClient = useQueryClient();
  const { session, loading } = useAuthSession();
  const [roleTimedOut, setRoleTimedOut] = useState(false);

  useEffect(() => {
    setRoleTimedOut(false);
    if (!session?.user?.id) return;
    const t = setTimeout(() => setRoleTimedOut(true), 8000);
    return () => clearTimeout(t);
  }, [session?.user?.id]);

  useEffect(() => {
    if (!session?.user?.id) return;
    if (ensuredProfiles.has(session.user.id)) return;
    ensuredProfiles.add(session.user.id);

    let cancelled = false;
    const ensureProfile = async () => {
      const { data: profile, error: fetchError } = await supabase
        .from("profiles")
        .select("id,user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

      if (cancelled || profile || fetchError) {
        if (fetchError) console.error("[useAuth] profile fetch error", fetchError);
        return;
      }

      const { error: insertError } = await supabase.from("profiles").insert({
        user_id: session.user.id,
        email: session.user.email ?? null,
        phone: session.user.phone ?? null,
        full_name: session.user.user_metadata?.full_name ?? null,
      });
      if (insertError) console.error("[useAuth] profile auto-create error", insertError);
    };

    ensureProfile();
    return () => { cancelled = true; };
    // Ensure once per identity: a metadata refresh must not cancel the pending lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user?.id]);

  const roleQuery = useQuery({
    queryKey: ["user-role", session?.user?.id],
    queryFn: async () => {
      if (!session?.user?.id) return null;
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", session.user.id);
      console.log("[useAuth] role fetch result", { roles: data, error });
      if (error) {
        console.error("[useAuth] Supabase role fetch error", error);
        throw error;
      }
      if (!data || data.length === 0) return { primary: null as string | null, all: [] as string[] };
      const all = data.map((r) => r.role as string);
      return { primary: pickDefaultRole(all) as string, all };
    },
    enabled: !!session?.user?.id,
    // All consumers share the same user-scoped query. Mounting another
    // component must not invalidate the role for every existing consumer.
    // Keep unresolved roles fresh during signup; explicit role changes still
    // invalidate this query immediately, and the server remains authoritative.
    staleTime: query => query.state.data?.primary ? 1000 : 0,
  });

  const role = roleQuery.data?.primary ?? null;
  const roles = roleQuery.data?.all ?? [];
  const isRoleLoading = !!session?.user?.id && !roleQuery.isFetched && !roleTimedOut;
  const isAuthLoading = loading || isRoleLoading;

  const signOut = useCallback(async () => {
    // Targeted removal — do NOT call queryClient.clear() here.
    // clear() unmounts every observer mid-render and triggers
    // "Should have a queue. This is likely a bug in React."
    queryClient.removeQueries({ queryKey: ["user-role"], exact: false });
    ensuredProfiles.clear();
    forceClearAuthSession();
    await supabase.auth.signOut({ scope: "local" });
  }, [queryClient]);

  return {
    user: session?.user ?? null,
    session,
    isLoading: isAuthLoading,
    isRoleLoading,
    hasResolvedRole: !session?.user || roleQuery.isFetched || roleTimedOut,
    roleError: roleQuery.error ?? null,
    roleTimedOut,
    isAuthenticated: !!session?.user,
    role: role as string | null,
    roles,
    /** Space to open: this user's explicit choice, else the priority default. Not an access check. */
    activeRole: resolveActiveRole(roles, readChosenActiveRole(session?.user?.id)),
    isAdmin: roles.includes("admin"),
    signOut,
  };
};
