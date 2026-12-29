import { describe, expect, it } from "vitest";
import { calculateMarketingMetrics, DEFAULT_MARKETING_INPUTS } from "./contractorMarketingMetrics";

describe("contractor marketing metrics", () => {
  it("distinguishes advertising revenue from contribution and full acquisition cost", () => {
    const m = calculateMarketingMetrics(DEFAULT_MARKETING_INPUTS)!;
    expect(m).toMatchObject({ revenue: 30000, acquisitionCost: 2400, contribution: 9000, netContribution: 6600, roas: 15, costPerLead: 50, costPerAppointment: 120, cac: 480, marketingRoi: 275, appointmentRate: 50, closingRate: 25, breakEvenRoas: 4, breakEvenCac: 1800 });
  });
  it("returns null ratios when a denominator is zero", () => {
    const m = calculateMarketingMetrics({ ...DEFAULT_MARKETING_INPUTS, adSpend: 0, otherAcquisitionCosts: 0, leads: 0, appointments: 0, customers: 0 })!;
    expect(m).toMatchObject({ roas: null, cac: null, marketingRoi: null, costPerLead: null, costPerAppointment: null, breakEvenRoas: null, closingRate: null, appointmentRate: null });
  });
  it("shows negative net contribution rather than conflating revenue with profit", () => {
    const m = calculateMarketingMetrics({ ...DEFAULT_MARKETING_INPUTS, contributionMarginPercent: 5 })!;
    expect(m.netContribution).toBe(-900);
    expect(m.marketingRoi).toBe(-37.5);
  });
  it("rejects impossible funnel counts and out-of-range values", () => {
    for (const override of [{ customers: 21 }, { appointments: 41 }, { leads: 4.5 }, { contributionMarginPercent: 101 }, { adSpend: -1 }, { averageRevenue: NaN }]) {
      expect(calculateMarketingMetrics({ ...DEFAULT_MARKETING_INPUTS, ...override })).toBeNull();
    }
  });
  it("does not calculate a break-even advertising revenue ratio at zero margin", () => {
    expect(calculateMarketingMetrics({ ...DEFAULT_MARKETING_INPUTS, contributionMarginPercent: 0 })?.breakEvenRoas).toBeNull();
  });
});
