import { describe, expect, it } from "vitest";
import { normalizeDesignAddress, resolveDesignAddress } from "../../supabase/functions/_shared/designAddress";
import { designAddressConfirmation } from "@/lib/design/address";

describe("design address contract", () => {
  it("accepts a structured manually confirmed address without inventing geocoding", () => {
    const input = designAddressConfirmation({ verified: false, raw: "", declared: { street: "123 rue Exemple", city: "Montréal", province: "QC", postalCode: "H2X 1Y4" } });
    expect(input).toEqual({ address: "123 rue Exemple", city: "Montréal", postalCode: "H2X 1Y4", provenance: "manual" });
    expect(normalizeDesignAddress(input)).toMatchObject({ confirmed: true, provenance: "manual", geocode_status: "pending", latitude: null, longitude: null });
  });
  it("rejects incomplete streets and malformed postcodes", () => {
    expect(normalizeDesignAddress({ address: "Montréal", city: "Montréal" })).toBeNull();
    expect(normalizeDesignAddress({ address: "123 rue Exemple", city: "Laval", postalCode: "12345" })).toBeNull();
  });
  it("failed geocoding leaves the confirmed address pending, not back at address capture", () => {
    expect(normalizeDesignAddress({ address: "123 rue Exemple", city: "Laval", lat: null, lng: null })).toMatchObject({ confirmed: true, geocode_status: "pending" });
  });
  it("reads profile address only for its owner and ignores incoming replacement fields", async () => {
    const filters: unknown[] = [];
    const db = { from: () => ({ select: () => ({ eq: (key: string, value: string) => { filters.push([key, value]); return { eq: (key: string, value: string) => { filters.push([key,value]); return { maybeSingle: async () => ({ data: { id: "11111111-1111-1111-1111-111111111111", address: "123 rue Exemple", city: "Laval" }, error: null }) }; } }; } }) }) };
    const input = { propertyId: "11111111-1111-1111-1111-111111111111", address: "999 autre rue", city: "Autre" };
    expect(await resolveDesignAddress(input, "owner", db)).toMatchObject({ address: "123 rue Exemple", city: "Laval", provenance: "profile", geocode_status: "pending" });
    expect(filters).toContainEqual(["user_id", "owner"]);
    expect(await resolveDesignAddress(input, null, db)).toBeNull();
  });
});