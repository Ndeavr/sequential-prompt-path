import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";

export const launchContactSchema = z.object({
  first_name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
});

/** Never retain query strings, bearers, addresses or arbitrary dynamic slugs. */
export function publicRecoverySource(path: string): string {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const known = /^\/(?:en\/)?(?:reno-bulles|maintenance|indisponible|unavailable|coming-soon)$/;
  return known.test(clean) ? clean : /^\/en(?:\/|$)/.test(clean) ? "/en/404" : "/404";
}

export async function captureLaunchNotification(contact: unknown, source: string, locale: "fr" | "en", consent: boolean, hp = "") {
  const parsed = launchContactSchema.parse(contact);
  if (consent !== true) throw new Error("consent_required");
  const { data, error } = await supabase.functions.invoke("process-form-submission", {
    body: { action: "capture_launch_notification", ...parsed, source_page: publicRecoverySource(source), locale, consent: true, hp },
  });
  if (error || data?.ok !== true || typeof data?.reference_code !== "string" || !data.reference_code) {
    throw new Error("capture_unconfirmed");
  }
  return { reference_code: data.reference_code as string };
}

const PREFILL_KEY = "unpro_free_profile_prefill";
export function saveFreeProfilePrefill(contact: unknown): void {
  const value = launchContactSchema.parse(contact);
  sessionStorage.setItem(PREFILL_KEY, JSON.stringify({ ...value, expires: Date.now() + 30 * 60_000 }));
}
export function readFreeProfilePrefill(): { first_name: string; email: string } | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(PREFILL_KEY) || "null");
    if (!raw || typeof raw.expires !== "number" || raw.expires <= Date.now()) {
      sessionStorage.removeItem(PREFILL_KEY);
      return null;
    }
    const parsed = launchContactSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}
export function clearFreeProfilePrefill() {
  try { sessionStorage.removeItem(PREFILL_KEY); } catch { /* storage unavailable */ }
}