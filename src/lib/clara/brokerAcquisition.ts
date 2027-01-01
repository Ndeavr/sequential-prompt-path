export const BROKER_ACQUISITION_PRICES = { buyer: 395, seller: 495, premium: 750 } as const;
export type BrokerAcquisitionTier = keyof typeof BROKER_ACQUISITION_PRICES;

export function simulateBrokerAcquisition(target: number, conversion: number, tier: BrokerAcquisitionTier) {
  if (!Number.isInteger(target) || target < 0 || target > 5000 ||
      !Number.isInteger(conversion) || conversion < 10 || conversion > 100 ||
      !Object.prototype.hasOwnProperty.call(BROKER_ACQUISITION_PRICES, tier)) return null;
  const meetings = Math.ceil(target * 100 / conversion);
  const yearly = meetings * BROKER_ACQUISITION_PRICES[tier];
  return { meetings, yearly, monthly: Math.round(yearly / 12), perMandate: target > 0 ? Math.round(yearly / target) : 0 };
}
