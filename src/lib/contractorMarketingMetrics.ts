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

// ---- Single-metric calculators (CPA, CAC, marketing ROI, conversion rate) ----
// Same rules as above: one attributable cohort, amounts excluding sales taxes,
// null for an invalid entry, and a null ratio rather than a division by zero.
const amount = (value: number) => Number.isFinite(value) && value >= 0;
const count = (value: number) => Number.isSafeInteger(value) && value >= 0;
const divide = (numerator: number, denominator: number) => {
  const value = numerator / denominator;
  return denominator > 0 && Number.isFinite(value) ? value : null;
};

export type CpaAction = "lead" | "appointment" | "customer";
export interface CpaInputs { adSpend: number; leads: number; appointments: number; customers: number; action: CpaAction; scenarioActions: number }
/** CPA = advertising spend ÷ the action chosen. Advertising only: this is not the full CAC. */
export function calculateCpa(input: CpaInputs) {
  const { adSpend, leads, appointments, customers, action, scenarioActions } = input;
  if (!amount(adSpend) || ![leads, appointments, customers, scenarioActions].every(count)
    || appointments > leads || customers > appointments || !["lead", "appointment", "customer"].includes(action)) return null;
  const actions = action === "lead" ? leads : action === "appointment" ? appointments : customers;
  const cpa = divide(adSpend, actions);
  const scenarioCpa = divide(adSpend, scenarioActions);
  return {
    actions,
    cpa,
    costPerLead: divide(adSpend, leads),
    costPerAppointment: divide(adSpend, appointments),
    costPerCustomer: divide(adSpend, customers),
    scenarioCpa,
    scenarioChange: cpa !== null && scenarioCpa !== null ? scenarioCpa - cpa : null,
  };
}

export interface CacInputs {
  adSpend: number; toolCosts: number; agencyFees: number; qualificationCosts: number;
  salesHours: number; hourlyCost: number; travelCosts: number; customers: number; scenarioCustomers: number;
}
/** CAC = every attributable acquisition cost ÷ new customers of the same cohort. */
export function calculateCac(input: CacInputs) {
  const { adSpend, toolCosts, agencyFees, qualificationCosts, salesHours, hourlyCost, travelCosts, customers, scenarioCustomers } = input;
  if (![adSpend, toolCosts, agencyFees, qualificationCosts, salesHours, hourlyCost, travelCosts].every(amount)
    || !count(customers) || !count(scenarioCustomers)) return null;
  const salesCost = salesHours * hourlyCost;
  const totalCost = adSpend + toolCosts + agencyFees + qualificationCosts + salesCost + travelCosts;
  if (!Number.isFinite(totalCost)) return null;
  const cac = divide(totalCost, customers);
  const scenarioCac = divide(totalCost, scenarioCustomers);
  return {
    salesCost,
    totalCost,
    cac,
    adOnlyCostPerCustomer: divide(adSpend, customers),
    nonAdSharePercent: divide((totalCost - adSpend) * 100, totalCost),
    scenarioCac,
    scenarioChange: cac !== null && scenarioCac !== null ? scenarioCac - cac : null,
  };
}

export interface RoiInputs { realizedRevenue: number; contributionMarginPercent: number; acquisitionCosts: number; scenarioRevenue: number }
/** Marketing ROI on contribution = (revenue × margin − acquisition costs) ÷ acquisition costs × 100. */
export function calculateMarketingRoi(input: RoiInputs) {
  const { realizedRevenue, contributionMarginPercent, acquisitionCosts, scenarioRevenue } = input;
  if (![realizedRevenue, contributionMarginPercent, acquisitionCosts, scenarioRevenue].every(amount) || contributionMarginPercent > 100) return null;
  const margin = contributionMarginPercent / 100;
  const contribution = realizedRevenue * margin;
  const netContribution = contribution - acquisitionCosts;
  const scenarioNetContribution = scenarioRevenue * margin - acquisitionCosts;
  if (![contribution, netContribution, scenarioNetContribution].every(Number.isFinite)) return null;
  return {
    contribution,
    netContribution,
    roiPercent: divide(netContribution * 100, acquisitionCosts),
    breakEvenRevenue: divide(acquisitionCosts, margin),
    revenuePerAcquisitionDollar: divide(realizedRevenue, acquisitionCosts),
    scenarioNetContribution,
    scenarioRoiPercent: divide(scenarioNetContribution * 100, acquisitionCosts),
  };
}

export interface ConversionInputs { contacts: number; appointments: number; customers: number; targetAppointmentRate: number; monthlyCapacity: number }
/** Conversion rate = conversions ÷ previous step × 100, for contacts → attended appointments → new customers. */
export function calculateConversion(input: ConversionInputs) {
  const { contacts, appointments, customers, targetAppointmentRate, monthlyCapacity } = input;
  if (![contacts, appointments, customers, monthlyCapacity].every(count) || appointments > contacts || customers > appointments
    || !amount(targetAppointmentRate) || targetAppointmentRate > 100) return null;
  const closingRate = divide(customers * 100, appointments);
  // Hypothesis only: whole appointments, never beyond the declared capacity.
  const uncapped = Math.floor(contacts * targetAppointmentRate / 100 + 1e-9);
  const scenarioAppointments = Math.min(uncapped, monthlyCapacity);
  return {
    appointmentRate: divide(appointments * 100, contacts),
    closingRate,
    overallRate: divide(customers * 100, contacts),
    lostBeforeAppointment: contacts - appointments,
    lostAfterAppointment: appointments - customers,
    scenarioAppointments,
    capacityLimited: uncapped > monthlyCapacity,
    scenarioAppointmentChange: scenarioAppointments - appointments,
    scenarioCustomers: closingRate === null ? null : scenarioAppointments * closingRate / 100,
  };
}
