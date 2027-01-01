import { describe, it, expect } from "vitest";
import { brokerPrompt, normalizeAnnualMandateTarget, prefillAnnualMandateGoal, toBrokerProfileRow } from "./brokerIntake";
import { parseBrokerListingUrl } from "./brokerListingUrl";

describe("broker annual mandate target", () => {
  it("validates a nonnegative whole number without inferring mandates", () => {
    expect(normalizeAnnualMandateTarget("20")).toBe("20");
    expect(normalizeAnnualMandateTarget(0)).toBe("0");
    for (const bad of ["", "-1", "1.5", "5001", "3e2", null, {}, "abc"]) expect(normalizeAnnualMandateTarget(bad)).toBeNull();
  });
  it("does not overwrite preexisting saved development goals", () => {
    expect(prefillAnnualMandateGoal({ goals: "Prior objective", annualTransactions: "12" }, "20")).toEqual({ goals: "Prior objective", annualTransactions: "12" });
  });
  it("maps the number to growth_goals, separately from realized transactions", () => {
    const answers = prefillAnnualMandateGoal({ annualTransactions: "12" }, "25");
    expect(toBrokerProfileRow(answers).growth_goals).toBe("25");
    expect(toBrokerProfileRow(answers).annual_transactions).toBe(12);
    expect(brokerPrompt("goals", "fr")).toContain("nouveaux mandats annuels");
    expect(brokerPrompt("goals", "en")).toContain("new mandates");
  });
});

describe("authorized listing-link preparation", () => {
  it("validates existing HTTPS real estate portals only", () => {
    expect(parseBrokerListingUrl("https://www.centris.ca/fr/maison~12345678")).toBe("https://www.centris.ca/fr/maison~12345678");
    expect(parseBrokerListingUrl("https://www.realtor.ca/real-estate/12345678")).not.toBeNull();
    for (const bad of ["http://www.centris.ca/fr/12345678","https://www.centris.ca.evil.test/fr/12345678","https://user@www.centris.ca/fr/12345678","https://example.test/12345678","https://www.centris.ca/"]) expect(parseBrokerListingUrl(bad)).toBeNull();
  });
});
