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

import { calculateCac, calculateConversion, calculateCpa, calculateMarketingRoi } from "./contractorMarketingMetrics";

describe("CPA: advertising spend per defined action", () => {
  const base = { adSpend: 2000, leads: 40, appointments: 20, customers: 5, action: "appointment" as const, scenarioActions: 25 };
  it("divides spend by the chosen action and compares a hypothesis", () => {
    expect(calculateCpa(base)).toMatchObject({ actions: 20, cpa: 100, costPerLead: 50, costPerAppointment: 100, costPerCustomer: 400, scenarioCpa: 80, scenarioChange: -20 });
    expect(calculateCpa({ ...base, action: "lead" })?.cpa).toBe(50);
    expect(calculateCpa({ ...base, action: "customer" })?.cpa).toBe(400);
  });
  it("is not calculable with zero actions and rejects impossible cohorts", () => {
    expect(calculateCpa({ ...base, leads: 0, appointments: 0, customers: 0, scenarioActions: 0 })).toMatchObject({ cpa: null, costPerLead: null, scenarioCpa: null, scenarioChange: null });
    for (const o of [{ appointments: 41 }, { customers: 21 }, { leads: 40.5 }, { adSpend: -1 }, { adSpend: NaN }, { scenarioActions: 2.5 }, { action: "click" as never }]) expect(calculateCpa({ ...base, ...o })).toBeNull();
  });
});

describe("CAC: every acquisition cost per new customer", () => {
  const base = { adSpend: 2000, toolCosts: 150, agencyFees: 500, qualificationCosts: 200, salesHours: 20, hourlyCost: 45, travelCosts: 250, customers: 5, scenarioCustomers: 8 };
  it("adds sales time and other costs to advertising", () => {
    expect(calculateCac(base)).toMatchObject({ salesCost: 900, totalCost: 4000, cac: 800, adOnlyCostPerCustomer: 400, nonAdSharePercent: 50, scenarioCac: 500, scenarioChange: -300 });
  });
  it("is not calculable with zero customers or zero cost, and rejects invalid entries", () => {
    expect(calculateCac({ ...base, customers: 0, scenarioCustomers: 0 })).toMatchObject({ totalCost: 4000, cac: null, scenarioCac: null, scenarioChange: null });
    expect(calculateCac({ ...base, adSpend: 0, toolCosts: 0, agencyFees: 0, qualificationCosts: 0, salesHours: 0, travelCosts: 0 })).toMatchObject({ totalCost: 0, cac: 0, nonAdSharePercent: null });
    for (const o of [{ customers: 2.5 }, { salesHours: -1 }, { hourlyCost: Infinity }, { travelCosts: NaN }]) expect(calculateCac({ ...base, ...o })).toBeNull();
  });
});

describe("Marketing ROI on contribution", () => {
  const base = { realizedRevenue: 30000, contributionMarginPercent: 30, acquisitionCosts: 4000, scenarioRevenue: 24000 };
  it("deducts direct job costs and acquisition costs before dividing", () => {
    const r = calculateMarketingRoi(base)!;
    expect(r).toMatchObject({ contribution: 9000, netContribution: 5000, roiPercent: 125, revenuePerAcquisitionDollar: 7.5, scenarioNetContribution: 3200, scenarioRoiPercent: 80 });
    expect(r.breakEvenRevenue).toBeCloseTo(13333.33, 2);
  });
  it("shows a loss, and no ratio when costs or margin are zero", () => {
    expect(calculateMarketingRoi({ ...base, realizedRevenue: 10000 })).toMatchObject({ netContribution: -1000, roiPercent: -25 });
    expect(calculateMarketingRoi({ ...base, acquisitionCosts: 0 })).toMatchObject({ roiPercent: null, revenuePerAcquisitionDollar: null, scenarioRoiPercent: null });
    expect(calculateMarketingRoi({ ...base, contributionMarginPercent: 0 })?.breakEvenRevenue).toBeNull();
    for (const o of [{ contributionMarginPercent: 101 }, { realizedRevenue: -1 }, { acquisitionCosts: NaN }]) expect(calculateMarketingRoi({ ...base, ...o })).toBeNull();
  });
});

describe("Conversion rate by funnel step", () => {
  const base = { contacts: 40, appointments: 20, customers: 5, targetAppointmentRate: 60, monthlyCapacity: 22 };
  it("divides each step by the previous one and caps the hypothesis at capacity", () => {
    expect(calculateConversion(base)).toMatchObject({ appointmentRate: 50, closingRate: 25, overallRate: 12.5, lostBeforeAppointment: 20, lostAfterAppointment: 15, scenarioAppointments: 22, capacityLimited: true, scenarioAppointmentChange: 2, scenarioCustomers: 5.5 });
    expect(calculateConversion({ ...base, monthlyCapacity: 30 })).toMatchObject({ scenarioAppointments: 24, capacityLimited: false, scenarioCustomers: 6 });
  });
  it("is not calculable from an empty step and rejects impossible funnels", () => {
    expect(calculateConversion({ ...base, contacts: 0, appointments: 0, customers: 0 })).toMatchObject({ appointmentRate: null, closingRate: null, overallRate: null, scenarioAppointments: 0, scenarioCustomers: null });
    for (const o of [{ appointments: 41 }, { customers: 21 }, { contacts: 39.5 }, { targetAppointmentRate: 101 }, { targetAppointmentRate: -1 }, { monthlyCapacity: 1.5 }]) expect(calculateConversion({ ...base, ...o })).toBeNull();
  });
});
