import { describe, expect, it } from "vitest";
import { alertPlanPrice, formatCentsFr, latestQuotePerCompany } from "../../supabase/functions/contractor-relance-abandon/alertFormat";

describe("alerte interne d'abandon : montants en dollars, dernier devis par entreprise", () => {
  it("50000 cents = 500 $/mois, jamais 50000 $/mois", () => {
    expect(formatCentsFr(50000)).toBe("500 $");
    expect(alertPlanPrice({ recommended_monthly_price: 50000, guaranteed_appointments: 3 })).toBe("500 $/mois avant taxes · 3 RDV inclus/mois");
  });
  it("estimation non confirmée : montant exact et 0 RDV inclus explicite", () => {
    expect(alertPlanPrice({ recommended_monthly_price: 207247, guaranteed_appointments: 0 }))
      .toBe("2 072,47 $/mois avant taxes · estimation, volume non confirmé (0 RDV inclus)");
    expect(alertPlanPrice({ recommended_monthly_price: 0, guaranteed_appointments: 0 })).toBeUndefined();
  });
  it("plusieurs devis de la même entreprise : un seul dossier, sur le dernier devis", () => {
    const q = (id: string, contractor_id: string | null, created_at: string) => ({ id, contractor_id, recommended_monthly_price: 50000, created_at });
    const { latest, superseded } = latestQuotePerCompany([
      q("a", "c1", "2026-12-25T13:44:29Z"), q("b", "c1", "2026-12-25T14:46:18Z"), q("c", "c1", "2026-12-25T14:46:15Z"),
      q("d", "c2", "2026-12-25T10:00:00Z"), q("e", null, "2026-12-25T09:00:00Z"),
    ]);
    expect(latest.map((x) => x.id).sort()).toEqual(["b", "d", "e"]);
    expect(superseded.map((x) => x.id).sort()).toEqual(["a", "c"]);
  });
});
