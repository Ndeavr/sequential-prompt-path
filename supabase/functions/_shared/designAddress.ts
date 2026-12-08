export type DesignAddress = {
  address: string; city: string; postal_code: string | null;
  latitude: number | null; longitude: number | null;
  property_id: string | null;
  provenance: "manual" | "profile" | "google_places";
  geocode_status: "pending" | "geocoded";
  confirmed: true;
  normalized_address?: string | null;
};

const record = (v: unknown): Record<string, unknown> | null => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
const text = (v: unknown, max: number) => typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
export function normalizeDesignAddress(input: unknown): DesignAddress | null {
  const a = record(input);
  if (!a) return null;
  const address = text(a.address, 300), city = text(a.city, 120);
  const postal = text(a.postalCode ?? a.postal_code, 12);
  if (!address || !/^\d+[\p{L}\d -]*[ ,]+\p{L}/u.test(address) || !city || city.length < 2) return null;
  if (postal && !/^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i.test(postal)) return null;
  const lat = a.lat ?? a.latitude, lng = a.lng ?? a.longitude;
  const point = a.provenance !== "manual" && typeof lat === "number" && Number.isFinite(lat) && Math.abs(lat) <= 90 && typeof lng === "number" && Number.isFinite(lng) && Math.abs(lng) <= 180;
  return { address, city, postal_code: postal?.toUpperCase() ?? null,
    latitude: point ? lat : null, longitude: point ? lng : null,
    property_id: null, provenance: point && a.provenance !== "manual" ? "google_places" : "manual",
    geocode_status: point ? "geocoded" : "pending", confirmed: true };
}

/** An incoming property id never establishes ownership: read the owned row. */
export async function resolveDesignAddress(input: unknown, userId: string | null, db: any): Promise<DesignAddress | null> {
  const a = record(input);
  const id = text(a?.propertyId ?? a?.property_id, 80);
  if (!id) return normalizeDesignAddress(input);
  if (!userId || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db.from("properties").select("id,address,city,postal_code,latitude,longitude,normalized_address").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error || !data) return null;
  const address = normalizeDesignAddress(data);
  return address ? { ...address, property_id: data.id, provenance: "profile", normalized_address: data.normalized_address ?? null } : null;
}