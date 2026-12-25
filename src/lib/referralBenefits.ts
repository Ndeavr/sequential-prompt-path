import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { Program } from "./benefitIntent";
export type Claim = {
  reference: string;
  kind: Program;
  status: "pending" | "approved" | "rejected" | "redeemed";
  appointment_id?: string;
  platform?: string;
  valuation_basis?: "local" | "category" | "median";
  credit_cents?: number;
  reason: string;
  decision?: string;
};
export type Overview = {
  eligible: boolean;
  appointments: {
    id: string;
    scheduled_at: string;
    project_category: string;
  }[];
  claims: Claim[];
};
export async function benefitCall(
  action: "overview" | "request" | "approve" | "reject" | "redeem",
  reference = "",
  fields: Record<string, string | number> = {},
) {
  const { data, error } = await supabase.rpc(
    "referral_benefit" as never,
    { p_action: action, p_reference: reference, p_data: fields } as never,
  );
  const result: unknown = data;
  if (
    error ||
    !result ||
    typeof result !== "object" ||
    "error" in result ||
    ("ok" in result && result.ok === false)
  )
    throw new Error(error?.message ?? "unavailable");
  if (
    action === "overview" &&
    (!("claims" in result) ||
      !Array.isArray(result.claims) ||
      !("appointments" in result) ||
      !Array.isArray(result.appointments))
  )
    throw Error("unavailable");
  return result as Overview;
}
export function useBenefits() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["referral-benefits", user?.id],
    queryFn: () => benefitCall("overview"),
    enabled: !!user?.id,
    retry: false,
    staleTime: 0,
  });
}
