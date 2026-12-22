import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./useAuth";
import { logBoot, withTimeout } from "@/lib/bootDebug";

export const useProfile = (strict = false) => {
  const { user } = useAuth();
  return useQuery({
    queryKey: strict ? ["profile", user?.id, "onboarding"] : ["profile", user?.id],
    queryFn: async () => {
      logBoot("PROFILE_FETCH_START", { uid: user?.id });
      try {
        const result = await withTimeout(
          (supabase.from("profiles").select("*").eq("user_id", user!.id).maybeSingle() as unknown) as PromiseLike<any>,
          strict ? 8000 : 2500,
          "profile",
        );
        const { data, error } = result as any;
        if (error) {
          logBoot("PROFILE_FETCH_ERROR", { error: error.message });
          if (strict) throw error;
          return null;
        }
        logBoot("PROFILE_FETCH_OK", { hasProfile: !!data });
        return data;
      } catch (e) {
        logBoot("PROFILE_FETCH_TIMEOUT", { error: String(e) });
        if (strict) throw e;
        return null;
      }
    },
    enabled: !!user?.id,
    refetchOnMount: strict ? "always" : true,
    retry: 1,
    staleTime: 30_000,
  });
};

export const useUpdateProfile = () => {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (updates: { salutation?: string; first_name?: string; last_name?: string; full_name?: string; phone?: string; avatar_url?: string }) => {
      const { data, error } = await supabase.from("profiles").update(updates).eq("user_id", user!.id).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profile"] }),
  });
};
