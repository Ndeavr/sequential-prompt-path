import { describe, expect, it } from "vitest";
import { BROKER_ACQUISITION_PRICES, simulateBrokerAcquisition } from "./brokerAcquisition";

describe("broker acquisition pilot calculator", () => {
  it("uses the approved three proposed prices", () => {
    expect(BROKER_ACQUISITION_PRICES).toEqual({ buyer: 395, seller: 495, premium: 750 });
  });
  it("calculates the seller scenario", () => {
    expect(simulateBrokerAcquisition(12, 50, "seller")).toEqual({ meetings: 24, yearly: 11880, monthly: 990, perMandate: 990 });
  });
  it("rounds meetings upward and supports all tiers", () => {
    expect(simulateBrokerAcquisition(7, 30, "buyer")?.yearly).toBe(9480);
    expect(simulateBrokerAcquisition(7, 30, "premium")?.yearly).toBe(18000);
  });
  it("handles zero without division and maximum valid goal", () => {
    expect(simulateBrokerAcquisition(0, 50, "seller")).toEqual({meetings:0,yearly:0,monthly:0,perMandate:0});
    expect(simulateBrokerAcquisition(5000, 10, "premium")?.yearly).toBe(37500000);
  });
  it("rejects invalid or nonfinite input", () => {
    for (const n of [-1, 5001, 1.25, NaN, Infinity]) expect(simulateBrokerAcquisition(n, 50, "seller")).toBeNull();
    for (const n of [0, 9, 101, NaN, 20.5]) expect(simulateBrokerAcquisition(12, n, "seller")).toBeNull();
  });
});
