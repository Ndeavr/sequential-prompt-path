import { describe, expect, it } from "vitest";
import { requestedContractorCopy, requestedContractorDisplay } from "@/lib/brand/canonicalContractor";

describe("requested contractor display scope", () => {
  it("uses the owner's direct painting number, even when the source has an older number", () => {
    const display = requestedContractorDisplay({ slug: "la-boite-a-outils", phone: "5145550100" });
    expect(display.phone).toBe("4388364629");
    expect(display.phoneDisplay?.replace(/\D/g, "")).toBe(display.phone);
  });
  it("preserves ISR's existing phone and replaces only its material", () => {
    expect(requestedContractorDisplay({ slug: "isolation-solution-royal", phone: "+15145550100" }).phone).toBe("+15145550100");
    expect(requestedContractorCopy("isolation-solution-royal", "Inspection — laine minérale")).toBe("Inspection — laine en fibre de verre soufflée");
  });
  it("does not change any other contractor or a general comparison", () => {
    const other = { slug: "synthetic-other", business_name: "Entreprise témoin", specialty: "laine minérale", phone: "5145550100" };
    expect(requestedContractorDisplay(other)).toEqual({ name: other.business_name, specialty: other.specialty, phone: other.phone, phoneDisplay: other.phone });
    expect(requestedContractorCopy(other.slug, other.specialty)).toBe(other.specialty);
    expect(requestedContractorCopy(undefined, other.specialty)).toBe(other.specialty);
  });
});