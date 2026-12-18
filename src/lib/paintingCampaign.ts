// ChatGPT Ads: deliberately scoped to the approved UNPRO painting flight.
export const PAINTING_PIXEL_ID = "BjpJ6LA3yYfmXwms1R78La";
export function isPaintingAdLanding(params: URLSearchParams): boolean {
  return params.get("utm_source") === "chatgpt" &&
    params.get("utm_medium") === "paid" &&
    params.get("utm_campaign") === "peinture_interieure";
}
// Resolve explicit homeowner intent before mounting Clara's saved contractor session.
export function isPaintingHomeownerLanding(params: URLSearchParams): boolean {
  if (isPaintingAdLanding(params)) return true;
  const query = (params.get("q") ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[\s-]+/g, " ");
  return /^(peinture interieure|peintre interieur|interior painting|interior painter)s?$/.test(query);
}
export function isPaintingContractor(name: string): boolean {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
  return /^(la )?boite a outils?$/.test(normalized);
}
const PAINTING_FSAS = new Set("H1B H1G H1H H2Y H2Z H3A H3B H3G H3H H3X H3Y H3Z H4W H4X H7N H7R J4G J4H J4J J4K J4L J4M J4N".split(" "));
export function isPaintingPostalCode(value: string): boolean {
  const normalized = value.trim().toUpperCase().replace(/\s+/g, "");
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(normalized) && PAINTING_FSAS.has(normalized.slice(0, 3));
}
export function confirmedBookingId(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const value = result as Record<string, unknown>;
  return value.status === "confirmed" && typeof value.booking_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.booking_id)
    ? value.booking_id : null;
}
export function paintingTypeIsEligible(type: {
  is_active: boolean; is_free: boolean; price_amount: number; supports_alex_booking: boolean;
  requires_manual_approval: boolean; requires_deposit: boolean; requires_documents: boolean;
  requires_photos: boolean; requires_prequalification: boolean;
}): boolean {
  return type.is_active && type.is_free && type.price_amount === 0 && type.supports_alex_booking &&
    !type.requires_manual_approval && !type.requires_deposit && !type.requires_documents &&
    !type.requires_photos && !type.requires_prequalification;
}
type Pixel = ((...args: unknown[]) => void) & { q?: unknown[][] };
type PixelWindow = Window & { oaiq?: Pixel };
const measured = new Set<string>();
let initialized = false;

// Do not request the third-party SDK before explicit marketing consent.
export function syncPaintingPixelConsent(allowed: boolean): void {
  if (typeof window === "undefined") return;
  const w = window as PixelWindow;
  if (!allowed) {
    if (initialized) w.oaiq?.("consent", false);
    return;
  }
  if (!initialized) {
    if (!w.oaiq) {
      const q: Pixel = (...args) => { q.q!.push(args); };
      q.q = [];
      w.oaiq = q;
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://bzrcdn.openai.com/sdk/oaiq.min.js";
      document.head.appendChild(script);
    }
    w.oaiq("consent", false);
    w.oaiq("init", { pixelId: PAINTING_PIXEL_ID });
    initialized = true;
  }
  w.oaiq?.("consent", true);
}
// Only call with an actual response from booking-confirm-slot, never from a chat confirmation.
export function measurePaintingAppointment(result: unknown, allowed: boolean): boolean {
  const id = confirmedBookingId(result);
  if (!allowed || !id || measured.has(id) || typeof window === "undefined") return false;
  try {
    syncPaintingPixelConsent(true);
    const q = (window as PixelWindow).oaiq;
    if (!q) return false;
    q("measure", "appointment_scheduled", { type: "customer_action" }, { event_id: "appointment:" + id });
    measured.add(id);
    return true;
  } catch {
    return false;
  }
}

// Manual requests are a different standard event from a scheduled appointment.
// A provider acknowledgement proves the SMS was sent to the provider, not delivered.
export function sentPaintingRequestId(result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  const v = result as Record<string, unknown>;
  return v.is_test !== true && v.status === "pending" && v.notification === "provider_accepted" && typeof v.request_id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.request_id) ? v.request_id : null;
}
export function measurePaintingRequest(result: unknown, allowed: boolean): boolean {
  const id = sentPaintingRequestId(result);
  const eventId = id ? "painting-request:" + id : "";
  if (!allowed || !id || measured.has(eventId) || typeof window === "undefined") return false;
  try {
    syncPaintingPixelConsent(true);
    const q = (window as PixelWindow).oaiq;
    if (!q) return false;
    q("measure", "lead_created", { type: "customer_action" }, { event_id: eventId });
    measured.add(eventId);
    return true;
  } catch { return false; }
}
