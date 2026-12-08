import { getCompleteDeclaredAddress, isVerified, type VerifiedAddress } from "@/types/address";

export type DesignAddressConfirmation = {
  address: string; city?: string; postalCode?: string;
  lat?: number | null; lng?: number | null;
  propertyId?: string; provenance?: "manual" | "profile" | "google_places";
};
export function designAddressConfirmation(value: VerifiedAddress): DesignAddressConfirmation | null {
  if (isVerified(value)) return { address: value.fullAddress, city: value.city, postalCode: value.postalCode, lat: value.latitude, lng: value.longitude, provenance: "google_places" };
  const declared = getCompleteDeclaredAddress(value);
  if (!declared || !/^\d+[\p{L}\d -]*[ ,]+\p{L}/u.test(declared.street)) return null;
  return { address: [declared.street, declared.unit ? `app. ${declared.unit}` : null].filter(Boolean).join(", "), city: declared.city, postalCode: declared.postalCode, provenance: "manual" };
}