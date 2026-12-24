import type { PublicContractorRow } from "./claimEntry";

/** Copy only the public preview fields. Ownership is read separately under auth. */
export function publicClaimProjection(payload: unknown): PublicContractorRow | null {
  if (!payload || typeof payload !== "object" || !("contractor" in payload)) return null;
  const c = payload.contractor;
  if (!c || typeof c !== "object" || !("id" in c) || typeof c.id !== "string" || !("business_name" in c) || typeof c.business_name !== "string" || !c.business_name.trim()) return null;
  const field = (key: string) => key in c && typeof c[key as keyof typeof c] === "string" ? c[key as keyof typeof c] as string : null;
  return { id: c.id, business_name: c.business_name, city: field("city"), specialty: field("specialty"), public_status: field("public_status") };
}