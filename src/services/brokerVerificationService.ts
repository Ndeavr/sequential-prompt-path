import { supabase } from "@/integrations/supabase/client";

export interface BrokerVerificationRow {
  broker_id: string;
  professional_name: string | null;
  agency_name: string | null;
  license_number: string | null;
  license_verified_at: string | null;
  license_verification_status: string;
  promo_pending: boolean;
  promo_activated_at: string | null;
  promo_expires_at: string | null;
  updated_at: string;
}

export interface BrokerVerificationResult {
  status: "verified" | "revoked";
  promotion: { status: string; activated_at: string | null; expires_at: string | null } | null;
}

type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{
  data: unknown;
  error: { message: string } | null;
}>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const optionalText = (value: unknown) => typeof value === "string" ? value : null;

export const normalizeBrokerLicense = (license: string | null) =>
  (license ?? "").trim().toUpperCase().replace(/[\s-]+/g, "");

export function isOfficialBrokerSource(value: string): boolean {
  try {
    const source = value.trim();
    if (source.length > 1000 || !/^https:\/\/registre\.oaciq\.com(?:\/[^\s]*)?$/.test(source)) return false;
    const url = new URL(source);
    return url.protocol === "https:" && url.hostname === "registre.oaciq.com"
      && !url.username && !url.password && !url.port;
  } catch { return false; }
}

async function callRpc(name: string, args?: Record<string, unknown>) {
  // Temporary typed boundary until generated types include the managed migration.
  const { data, error } = await (supabase.rpc as unknown as Rpc)(name, args);
  if (error) throw new Error(error.message);
  return data;
}

export async function listBrokerVerifications(): Promise<BrokerVerificationRow[]> {
  const data = await callRpc("admin_list_broker_verifications");
  if (!Array.isArray(data)) throw new Error("invalid_broker_verification_response");
  return data.map(value => {
    if (!isRecord(value) || typeof value.broker_id !== "string"
      || typeof value.license_verification_status !== "string"
      || typeof value.updated_at !== "string" || !Number.isFinite(Date.parse(value.updated_at))) {
      throw new Error("invalid_broker_verification_response");
    }
    return {
      broker_id: value.broker_id,
      professional_name: optionalText(value.professional_name),
      agency_name: optionalText(value.agency_name),
      license_number: optionalText(value.license_number),
      license_verified_at: optionalText(value.license_verified_at),
      license_verification_status: value.license_verification_status,
      promo_pending: value.promo_pending === true || value.promo_pending === "AGENT01",
      promo_activated_at: optionalText(value.promo_activated_at),
      promo_expires_at: optionalText(value.promo_expires_at),
      updated_at: value.updated_at,
    };
  });
}

export async function verifyBrokerLicense(
  row: BrokerVerificationRow,
  input: { sourceUrl: string; note: string; verified: boolean },
): Promise<BrokerVerificationResult> {
  const license = normalizeBrokerLicense(row.license_number);
  const note = input.note.trim();
  if (!/^[A-Z0-9]{4,12}$/.test(license) || !isOfficialBrokerSource(input.sourceUrl) || note.length < 30 || note.length > 2000
    || !row.updated_at || !Number.isFinite(Date.parse(row.updated_at))) {
    throw new Error("broker_verification_evidence_required");
  }
  const data = await callRpc("admin_verify_broker_license", {
    p_broker_id: row.broker_id,
    p_license_number: license,
    p_source_url: input.sourceUrl.trim(),
    p_note: note,
    p_verified: input.verified,
    p_expected_updated_at: row.updated_at,
  });
  const expected = input.verified ? "verified" : "revoked";
  if (!isRecord(data) || data.status !== expected || !("promotion" in data)) {
    throw new Error("broker_verification_unconfirmed");
  }
  let promotion: BrokerVerificationResult["promotion"] = null;
  if (data.promotion !== null) {
    if (!isRecord(data.promotion) || typeof data.promotion.status !== "string") {
      throw new Error("broker_verification_unconfirmed");
    }
    promotion = {
      status: data.promotion.status,
      activated_at: optionalText(data.promotion.activated_at),
      expires_at: optionalText(data.promotion.expires_at),
    };
    if (promotion.status === "activated" && (!promotion.activated_at || !promotion.expires_at)) {
      throw new Error("broker_verification_unconfirmed");
    }
  }
  return { status: expected, promotion };
}
