/** All inputs cover the same attributable cohort and exclude sales taxes. */
export interface MarketingInputs {
  adSpend: number;
  otherAcquisitionCosts: number;
  leads: number;
  appointments: number;
  customers: number;
  averageRevenue: number;
  contributionMarginPercent: number;
}

export const DEFAULT_MARKETING_INPUTS: MarketingInputs = {
  adSpend: 2000,
  otherAcquisitionCosts: 400,
  leads: 40,
  appointments: 20,
  customers: 5,
  averageRevenue: 6000,
  contributionMarginPercent: 30,
};

export function calculateMarketingMetrics(input: MarketingInputs) {
  const { adSpend, otherAcquisitionCosts, leads, appointments, customers, averageRevenue, contributionMarginPercent } = input;
  if (Object.values(input).some(value => !Number.isFinite(value) || value < 0)
    || ![leads, appointments, customers].every(Number.isSafeInteger)
    || appointments > leads || customers > appointments || contributionMarginPercent > 100) {
    return null;
  }
  const revenue = customers * averageRevenue;
  const acquisitionCost = adSpend + otherAcquisitionCosts;
  const margin = contributionMarginPercent / 100;
  const contribution = revenue * margin;
  const netContribution = contribution - acquisitionCost;
  if (![revenue, acquisitionCost, contribution, netContribution].every(Number.isFinite)) return null;
  const ratio = (numerator: number, denominator: number) => {
    const value = numerator / denominator;
    return denominator > 0 && Number.isFinite(value) ? value : null;
  };
  return {
    revenue,
    acquisitionCost,
    contribution,
    netContribution,
    roas: ratio(revenue, adSpend),
    costPerLead: ratio(adSpend, leads),
    costPerAppointment: ratio(acquisitionCost, appointments),
    cac: ratio(acquisitionCost, customers),
    marketingRoi: ratio(netContribution * 100, acquisitionCost),
    appointmentRate: ratio(appointments * 100, leads),
    closingRate: ratio(customers * 100, appointments),
    breakEvenRoas: ratio(acquisitionCost, margin * adSpend),
    breakEvenCac: averageRevenue * margin,
  };
}
