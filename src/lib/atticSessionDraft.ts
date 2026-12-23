import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_ATTIC_DRAFT, ATTIC_MATERIALS, type AtticDraft } from "./atticIntelligence";
import type { VerifiedAddress } from "@/types/address";

const PREFIX = "unpro:clara:attic:";
const material = z.enum([...ATTIC_MATERIALS.map(m => m.id), "unknown", "mixed", "vermiculite", "foil", "other"]);
const short = z.string().max(60);
const draftSchema = z.object({ areaMethod: z.enum(["satellite", "roll"]).optional(), area: short, currentR: short, targetR: short, dwelling: z.enum(["house", "multi"]),
  currentMaterial: material, thickness: short, thicknessUnit: z.enum(["in", "cm"]), currentRSource: z.enum(["entered", "estimated"]),
  preferredMaterial: material, cost: short, illustration: z.boolean() });
const addressSchema = z.discriminatedUnion("verified", [
  z.object({ verified: z.literal(false), raw: z.string().max(500), declared: z.object({ street: z.string().max(300), unit: z.string().max(30).optional(), city: z.string().max(120), province: z.string().max(20), postalCode: z.string().max(12) }).optional() }),
  z.object({ verified: z.literal(true), placeId: z.string().max(300), fullAddress: z.string().max(500), streetNumber: z.string().max(30), streetName: z.string().max(300), unit: z.string().max(30).optional(), city: z.string().max(120), province: z.string().max(50), postalCode: z.string().max(12), country: z.string().max(50), latitude: z.number().finite().nullable(), longitude: z.number().finite().nullable() }),
]);
export interface AtticSessionDraft { draft: AtticDraft; address: VerifiedAddress | null; confirmed: boolean; view: "list" | "bubbles"; searching: boolean; handoffId: string }
// sessionStorage is already tab-scoped. Clara creating its canonical token must not rotate this draft.
export function atticScope(userId?: string) { return userId ? `user:${userId}` : "guest:tab"; }
export function readAtticSession(scope: string): AtticSessionDraft {
  const initial: AtticSessionDraft = { draft: { ...DEFAULT_ATTIC_DRAFT }, address: null, confirmed: false, view: "list", searching: false, handoffId: crypto.randomUUID() };
  try {
    const raw = JSON.parse(sessionStorage.getItem(PREFIX + scope) ?? "null");
    if (!raw || typeof raw.savedAt !== "number" || Date.now() - raw.savedAt > 86400000) return initial;
    const parsed = draftSchema.safeParse(raw.draft);
    if (!parsed.success) return initial;
    const parsedAddress = addressSchema.safeParse(raw.address);
    const address: VerifiedAddress | null = !parsedAddress.success ? null : parsedAddress.data.verified === true
      ? { ...parsedAddress.data, latitude: parsedAddress.data.latitude ?? null, longitude: parsedAddress.data.longitude ?? null }
      : parsedAddress.data;
    return { ...initial, draft: parsed.data, address, confirmed: !!address && raw.confirmed === true,
      view: raw.view === "bubbles" ? "bubbles" : "list", searching: raw.searching === true,
      handoffId: typeof raw.handoffId === "string" && raw.handoffId.length < 100 ? raw.handoffId : initial.handoffId };
  } catch { return initial; }
}
export function writeAtticSession(scope: string, data: AtticSessionDraft) {
  try { sessionStorage.setItem(PREFIX + scope, JSON.stringify({ ...data, savedAt: Date.now() })); } catch { /* tab-only state remains usable */ }
}
export function clearAtticSessions() {
  try { for (const key of Object.keys(sessionStorage)) if (key.startsWith(PREFIX)) sessionStorage.removeItem(key); } catch { /* private mode */ }
}
// One module-lifetime cleanup; credentials remain in the existing auth singleton.
supabase.auth.onAuthStateChange(event => { if (event === "SIGNED_OUT") clearAtticSessions(); });