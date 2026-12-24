import { describe, expect, it } from "vitest";
import { FREE_OFFER_CODE, selectEmailCampaign, prospectTradeSlug } from "../../supabase/functions/_shared/campaignSelection";

const paid = { campaign_key: "paid", channel_scope: ["email"], offer_code: "entry_activation_350", season_services: ["peintre", "peinture commerciale", "ventilation"] };
const free = { campaign_key: "free", channel_scope: ["email"], offer_code: FREE_OFFER_CODE, season_services: ["nettoyage-gouttieres"] };

describe("paid campaign exact generic painting aliases", () => {
  it.each(["peinture", "PEINTURE", "painter", "painters", "painting", "peinture peinture", "peinture painting"])("recognizes %s without modifying free-service normalization", (text) => {
    expect(selectEmailCampaign([paid, free], { slug: prospectTradeSlug([text]), text }, "paid")).toEqual({ ok: true, campaign_key: "paid" });
  });
  it("does not invent an approved paid painting policy", () => {
    expect(selectEmailCampaign([{ ...paid, season_services: ["ventilation"] }], { slug: null, text: "painting" }, "paid").ok).toBe(false);
  });
  it("preserves an exact free-offer match and rejects a requested paid campaign", () => {
    const trade = { slug: "nettoyage-gouttieres", text: "peinture" };
    expect(selectEmailCampaign([paid, free], trade)).toEqual({ ok: true, campaign_key: "free" });
    expect(selectEmailCampaign([paid, free], trade, "paid").ok).toBe(false);
  });
  it.each(["unknown", "painting equipment retailer", "plomberie"])("does not grant a new alias to %s", (text) => {
    expect(selectEmailCampaign([paid, free], { slug: null, text }, "paid").ok).toBe(false);
  });
  it("does not treat SMS-only policy as an email campaign", () => {
    expect(selectEmailCampaign([{ ...paid, channel_scope: ["phone_sms"] }], { slug: null, text: "painting" }, "paid")).toEqual({ ok: false, reason: "no_operational_email_campaign", applicable: [] });
  });
});
