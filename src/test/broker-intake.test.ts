import { describe, it, expect } from "vitest";
import { nextBrokerQuestion, toBrokerProfileRow } from "@/lib/clara/brokerIntake";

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
});
