// @vitest-environment node
import { describe, expect, it } from "vitest";
import { sanitizeCampaignAttribution } from "../../supabase/functions/_shared/campaignAttribution";
describe("UNPRO campaign attribution", () => {
  it("retains Microsoft and Pinterest UTM labels only", () => {
    for (const source of ["microsoft", "pinterest"]) {
      expect(sanitizeCampaignAttribution({utm_source: source, utm_medium: "cpc", utm_campaign: "entry350", utm_content: "fr-01", msclkid: "private", epik: "private", email: "person@example.com", token: "private"}))
        .toEqual({utm_source: source, utm_medium: "cpc", utm_campaign: "entry350", utm_content: "fr-01"});
    }
  });
  it("rejects control characters, email-like values, oversize and non-strings", () => {
    expect(sanitizeCampaignAttribution({utm_source: "a\nb", utm_medium: 1, utm_campaign: "x".repeat(121), utm_term: "name@example.com"})).toEqual({});
    expect(sanitizeCampaignAttribution(null)).toEqual({});
  });
});
