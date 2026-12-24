import { supabase } from "@/integrations/supabase/client";

export interface ReferenceBroker {
  id: string;
  professional_name: string | null;
  agency_name: string | null;
  city: string | null;
  license_number: string | null;
  license_verified_at: string | null;
}

export interface ReferenceBrokerState {
  broker: ReferenceBroker | null;
  consented_at: string | null;
  eligible: boolean;
}

type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{
  data: unknown;
  error: { message: string } | null;
}>;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function brokerFromResponse(value: unknown): ReferenceBroker {
  if (!record(value) || typeof value.id !== "string" || !value.id) {
    throw new Error("invalid_reference_broker_response");
  }
  const field = (name: string) => typeof value[name] === "string" ? value[name] as string : null;
  return {
    id: value.id,
    professional_name: field("professional_name"),
    agency_name: field("agency_name"),
    city: field("city"),
    license_number: field("license_number"),
    license_verified_at: field("license_verified_at"),
  };
}

function stateFromResponse(value: unknown): ReferenceBrokerState {
  if (!record(value) || typeof value.eligible !== "boolean" || !("broker" in value)
    || !(value.consented_at === null || typeof value.consented_at === "string")) {
    throw new Error("invalid_reference_broker_response");
  }
  return {
    broker: value.broker === null ? null : brokerFromResponse(value.broker),
    consented_at: typeof value.consented_at === "string" ? value.consented_at : null,
    eligible: value.eligible,
  };
}

async function callRpc(name: string, args?: Record<string, unknown>) {
  // These RPCs expose only the caller's private choice and a bounded verified projection.
  // Keep generated database types untouched until the managed schema is regenerated.
  const { data, error } = await (supabase.rpc as unknown as Rpc)(name, args);
  if (error) throw error;
  return data;
}

export async function getMyReferenceBroker(): Promise<ReferenceBrokerState> {
  return stateFromResponse(await callRpc("get_my_reference_broker"));
}

export async function searchReferenceBrokers(query: string): Promise<ReferenceBroker[]> {
  const search = query.trim().slice(0, 80);
  if (search.length < 2) return [];
  const data = await callRpc("search_reference_brokers", { p_query: search });
  if (!Array.isArray(data)) throw new Error("invalid_reference_broker_response");
  return data.slice(0, 20).map(brokerFromResponse);
}

export async function setMyReferenceBroker(brokerId: string | null, consent: boolean): Promise<ReferenceBrokerState> {
  if ((brokerId !== null && !consent) || (brokerId === null && consent)) {
    throw new Error("reference_broker_explicit_consent_required");
  }
  const state = stateFromResponse(await callRpc("set_my_reference_broker", {
    p_broker_id: brokerId,
    p_consent: consent,
  }));
  // Do not report success unless the returned server state confirms the requested choice.
  if (brokerId === null ? state.broker !== null || state.consented_at !== null
    : state.broker?.id !== brokerId || !state.consented_at) {
    throw new Error("reference_broker_change_unconfirmed");
  }
  return state;
}
