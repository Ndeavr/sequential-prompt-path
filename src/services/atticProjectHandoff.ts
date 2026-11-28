import { supabase } from "@/integrations/supabase/client";
import { atticScope, readAtticSession } from "@/lib/atticSessionDraft";
import { buildAtticContext, type AtticDraft, type AtticLanguage } from "@/lib/atticIntelligence";
import { getCompleteDeclaredAddress, isUsableAddress, isVerified, type VerifiedAddress } from "@/types/address";

export function atticAddress(address: VerifiedAddress | null) {
  if (!isUsableAddress(address) || !address) return null;
  if (isVerified(address)) return { address: address.fullAddress, city: address.city, postalCode: address.postalCode, provenance: "verified" };
  const parts = getCompleteDeclaredAddress(address);
  return parts ? { address: address.raw, city: parts.city, postalCode: parts.postalCode, provenance: "declared" } : null;
}
/** Owner-filtered reads only; never treats a contractor's business profile as a home. */
export async function readKnownAtticAddress(userId: string): Promise<VerifiedAddress | null> {
  const { data: properties, error } = await supabase.from("properties")
    .select("address,full_address,city,province,postal_code").eq("user_id", userId).eq("is_active", true).limit(2);
  if (error) throw error;
  if (properties?.length === 1) {
    const p = properties[0];
    if (p.city && (p.full_address || p.address)) return { verified: false, raw: p.full_address || p.address,
      declared: { street: p.address, city: p.city, province: p.province || "QC", postalCode: p.postal_code || "" } };
  }
  if (properties?.length) return null; // Several properties: never silently choose one.
  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("address_line_1,city,province,postal_code,account_type").eq("user_id", userId).eq("account_type", "homeowner").maybeSingle();
  if (profileError) throw profileError;
  if (!profile?.address_line_1 || !profile.city) return null;
  return { verified: false, raw: [profile.address_line_1, profile.city, profile.province, profile.postal_code].filter(Boolean).join(", "),
    declared: { street: profile.address_line_1, city: profile.city, province: profile.province || "QC", postalCode: profile.postal_code || "" } };
}
export interface AtticMatch { id: string; business_name: string | null; slug: string | null; reasons: string[] }
export async function previewAtticMatches(draft: AtticDraft, lang: AtticLanguage, sourcePage: string, address: VerifiedAddress | null): Promise<{ matches: AtticMatch[]; reason: string | null }> {
  const location = atticAddress(address);
  if (!location) throw new Error("address_required");
  const { data, error } = await supabase.functions.invoke("match-lead", { body: { action: "attic_preview",
    address: { ...location, confirmed: true }, project_context: buildAtticContext(draft, lang, sourcePage) } });
  if (error || !data?.ok || data.preview !== true || !Array.isArray(data.matches)) throw new Error("matching_unavailable");
  return { matches: data.matches, reason: data.reason ?? null };
}
export function writeAtticBooking(slug: string, scope: string) {
  try {
    const state = readAtticSession(scope);
    sessionStorage.setItem(`unpro:clara:attic:${scope}:booking`, JSON.stringify({ slug, draft: state.draft, address: state.address, savedAt: Date.now() }));
  } catch { /* no private URL fallback */ }
}
export function readAtticBooking(slug: string | undefined, userId: string | undefined, lang: AtticLanguage) {
  const scope = atticScope(userId);
  try {
    const selection = JSON.parse(sessionStorage.getItem(`unpro:clara:attic:${scope}:booking`) ?? "null");
    if (!slug || selection?.slug !== slug || Date.now() - selection.savedAt > 86400000) return null;
    const saved = readAtticSession(scope), location = atticAddress(saved.address);
    if (!saved.confirmed || !location || JSON.stringify(saved.draft) !== JSON.stringify(selection.draft) || JSON.stringify(saved.address) !== JSON.stringify(selection.address)) return null;
    return { address: location.address, city: location.city,
      notes: (lang === "fr" ? "Améliorer l’isolation de mon entretoit — renseignements déclarés, à confirmer.\n" : "Improve my attic insulation — declared information, to confirm.\n") + JSON.stringify(buildAtticContext(saved.draft, lang, lang === "fr" ? "/subventions/renoclimat" : "/en/renoclimat")) };
  } catch { return null; }
}