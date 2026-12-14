import { describe, it, expect } from "vitest";
import { brokerAnswerError, brokerAnswersFromProfile, brokerPrompt, nextBrokerQuestion, sanitizeBrokerAnswers, toBrokerProfileRow } from "@/lib/clara/brokerIntake";

describe("Clara broker intake", () => {
  it("asks identity first", () => expect(nextBrokerQuestion({})?.field).toBe("identity"));
  it("never re-asks known info", () =>
    expect(nextBrokerQuestion({ identity: "Marie, Agence X", territories: "Laval" })?.field).toBe("brokerageTypes"));
  it("skips buyers/sellers for commercial-only", () =>
    expect(nextBrokerQuestion({ identity: "a", brokerageTypes: "commercial", territories: "Laval" })?.field).toBe("propertyTypes"));
  it("maps license and numbers", () => {
    const r = toBrokerProfileRow({ license: " j12345 ", yearsExperience: "12 ans", annualTransactions: "environ 30" });
    expect(r.license_number).toBe("J12345"); expect(r.years_experience).toBe(12); expect(r.annual_transactions).toBe(30);
  });
  it("does not skip client focus for mixed commercial and residential brokerage in English", () => {
    expect(nextBrokerQuestion({ identity: "Example", brokerageTypes: "commercial and residential", territories: "Example city" })?.field).toBe("clientFocus");
  });
  it("rejects invalid numbers while accepting a new broker's zero experience", () => {
    expect(brokerAnswerError("yearsExperience", "-5", "fr")).toBeTruthy();
    expect(brokerAnswerError("annualTransactions", "many", "en")).toBeTruthy();
    expect(brokerAnswerError("yearsExperience", "0", "fr")).toBeNull();
  });
  it("keeps declared answers without accepting arbitrary properties or verification flags", () => {
    expect(sanitizeBrokerAnswers({ identity: " Example ", license_verified_at: "now", goals: 12 })).toEqual({ identity: "Example" });
    expect(brokerPrompt("private customer data", "fr")).toBeNull();
  });
  it("preserves exact matching answers and maps websites consistently with the save RPC", () => {
    expect(brokerAnswersFromProfile({ professional_name: "Example", agency_name: "Example Agency", intake_answers: { identity: "Example chez Example Agency" } }).identity).toBe("Example chez Example Agency");
    expect(toBrokerProfileRow({ contact: "example@example.com" }).website).toBeNull();
    expect(toBrokerProfileRow({ contact: "example.com" }).website).toBeNull();
    expect(toBrokerProfileRow({ contact: "https://example.com, weekdays" }).website).toBe("https://example.com");
    expect(brokerAnswersFromProfile({ bio: "Long professional biography", agency_name: "Example agency" }).identity).toBeUndefined();
  });
  it("keeps current profile identity and licence when legacy edits leave stale intake answers", () => {
    const restored = brokerAnswersFromProfile({ professional_name: "Current Example", agency_name: "Current Agency", license_number: "Z54321", intake_answers: { identity: "Old Example, Old Agency", license: "J12345", goals: "Support my clients" } });
    expect(restored.identity).toBe("Current Example, Current Agency");
    expect(restored.license).toBe("Z54321");
    expect(restored.goals).toBe("Support my clients");
    expect(brokerAnswersFromProfile({ license_number: null, intake_answers: { license: "J12345" } }).license).toBeUndefined();
  });
});
