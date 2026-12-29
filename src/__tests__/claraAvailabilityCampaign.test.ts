import { describe, expect, it } from "vitest";
import { qualificationMatchingAnswers } from "@/services/clara/claraQualificationPersistence";

describe("organic availability campaign", () => {
  it.each(["this_week", "2_weeks", "1_month", "next_season"])("maps supported availability %s", (availability) => {
    const result = qualificationMatchingAnswers({ availability, service_areas: ["Laval"] });
    expect(result.availability).toBe(availability);
    expect(result.territories).toEqual(["Laval"]);
  });
  it("never maps unrecognized free text to matching availability", () => {
    expect(qualificationMatchingAnswers({ availability: "maybe" })).not.toHaveProperty("availability");
  });
  it("keeps purpose-specific consent without inventing outreach consent", () => {
    const consent = { purpose: "matching_profile", source: "dites_le_a_clara", version: 1, accepted_at: "2026-12-29T18:00:00Z" } as const;
    const result = qualificationMatchingAnswers({ availability: "this_week", availability_consent: consent });
    expect(result.clara_qualification).toMatchObject({ availability_consent: consent });
    expect(result).not.toHaveProperty("marketing_consent");
  });
});
