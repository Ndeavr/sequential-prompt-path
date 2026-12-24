import { assertEquals } from "jsr:@std/assert@1";
import { selectEmailCampaign } from "./campaignSelection.ts";
const P = [
  { campaign_key: "entry350-hiver-2026", channel_scope: ["email"], season_services: ["ventilation"], offer_code: "entry_activation_350" },
  { campaign_key: "petits-services-gratuit-2026", channel_scope: ["email"], season_services: ["nettoyage-conduits"], offer_code: "free_small_service" },
];
Deno.test("duct cleaning gets the free-year campaign, never the 350 one", () => {
  assertEquals(selectEmailCampaign(P, { slug: "nettoyage-conduits", text: "Nettoyage de conduits de ventilation" }), { ok: true, campaign_key: "petits-services-gratuit-2026" });
  assertEquals(selectEmailCampaign(P, { slug: "nettoyage-conduits", text: "ventilation" }, "entry350-hiver-2026").ok, false);
});
Deno.test("painters are not covered by any approved campaign", () => {
  const r = selectEmailCampaign(P, { slug: null, text: "peintre" });
  assertEquals(r.ok ? "" : r.reason, "campaign_not_applicable");
});
Deno.test("ventilation installer keeps the 350 campaign", () => {
  assertEquals(selectEmailCampaign(P, { slug: null, text: "installation ventilation" }), { ok: true, campaign_key: "entry350-hiver-2026" });
});
