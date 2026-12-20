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
import { validatedGoogleMapsUrl } from "@/lib/brand/canonicalContractor";
import { readFileSync as readSource } from "node:fs";

describe("note Google et aperçu de la fiche", () => {
  it("n'accepte qu'un lien Google Maps vérifiable", () => {
    expect(validatedGoogleMapsUrl("https://www.google.com/maps/place/x")).toBe("https://www.google.com/maps/place/x");
    for (const bad of [null, "", "http://www.google.com/maps/x", "https://www.google.com.evil.test/maps/x", "https://www.google.com/maps/../search"]) {
      expect(validatedGoogleMapsUrl(bad)).toBeUndefined();
    }
  });

  it("n'affiche la note Google qu'avec une note réelle et un lien vérifié", () => {
    const source = readSource("src/features/contractorProfile/public/ContractorPublicExperience.tsx", "utf8");
    expect(source).toContain("Number(contractor.rating) > 0 && Number(contractor.review_count) > 0 ? validatedGoogleMapsUrl(contractor.google_business_url)");
  });

  it("réserve la fiche d'une autre entreprise aux administrateurs, sans création", () => {
    const editor = readSource("src/pages/pro/ProProfile.tsx", "utf8");
    const hooks = readSource("src/hooks/useContractor.ts", "utf8");
    expect(editor).toContain("const adminTargetId = isAdmin && requested");
    expect(hooks).toMatch(/if \(adminTargetId\) \{[\s\S]*?\.update\(profile\)\.eq\("id", adminTargetId\)\.select\(\)\.single\(\)/);
  });
});
