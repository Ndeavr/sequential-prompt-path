import { normalizeServiceCategory } from "./localServiceCategories.ts";

// Picks the email campaign that actually applies to one prospect's trade.
// A trade covered by an exact-slug free offer (offer_code free_small_service)
// is never sold the paid campaign; an unmatched trade gets campaign_not_applicable.
export type CampaignPolicy = { campaign_key: string; channel_scope?: string[] | null; season_services?: string[] | null; offer_code?: string | null };
export const FREE_OFFER_CODE = "free_small_service";

export function prospectTradeSlug(raw: Array<string | null | undefined>): string | null {
  for (const r of raw) { const s = normalizeServiceCategory(r ?? null); if (s) return s; }
  return null;
}

export function selectEmailCampaign(policies: CampaignPolicy[], trade: { slug: string | null; text: string }, requested?: string | null):
  { ok: true; campaign_key: string } | { ok: false; reason: "campaign_not_applicable" | "no_operational_email_campaign"; applicable: string[] } {
  const email = policies.filter((p) => (p.channel_scope ?? []).includes("email"));
  if (!email.length) return { ok: false, reason: "no_operational_email_campaign", applicable: [] };
  const text = trade.text.toLowerCase();
  // The free-service normalizer intentionally excludes painting. Recognize
  // generic, explicitly declared painting trades only for a paid policy that
  // already authorizes "peintre"; never alter the free-service slug.
  const genericPainting = /^(?:peinture|peintres?|painters?|painting)(?:\s+(?:peinture|peintres?|painters?|painting))*$/.test(text.trim());
  const exactFree = email.filter((p) => p.offer_code === FREE_OFFER_CODE && !!trade.slug && (p.season_services ?? []).includes(trade.slug));
  const applicable = exactFree.length ? exactFree : email.filter((p) => p.offer_code !== FREE_OFFER_CODE &&
    (p.season_services ?? []).some((s) => s && (s === trade.slug || text.includes(s.toLowerCase()) || (genericPainting && s.toLowerCase() === "peintre"))));
  const keys = applicable.map((p) => p.campaign_key).sort();
  if (requested) return keys.includes(requested) ? { ok: true, campaign_key: requested } : { ok: false, reason: "campaign_not_applicable", applicable: keys };
  return keys.length === 1 ? { ok: true, campaign_key: keys[0] } : { ok: false, reason: "campaign_not_applicable", applicable: keys };
}

export const POLICY_COLS = "campaign_key,channel_scope,season_services,offer_code";

/** Campaign for an evidence row's canonical anchor (contractor_prospects), from its declared trade. */
export async function campaignForAnchor(sb: any, policies: CampaignPolicy[], anchorId: string | null) {
  if (!anchorId) return { ok: false as const, reason: "campaign_not_applicable" as const, applicable: [] };
  const { data: p, error } = await sb.from("contractor_prospects").select("trade,trade_category,category_slug").eq("id", anchorId).maybeSingle();
  if (error) throw new Error("company_lookup_failed");
  const slug = prospectTradeSlug([p?.category_slug, p?.trade, p?.trade_category]);
  return selectEmailCampaign(policies, { slug, text: `${p?.trade ?? ""} ${p?.trade_category ?? ""} ${p?.category_slug ?? ""}` });
}
