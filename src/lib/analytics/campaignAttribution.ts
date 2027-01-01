import { hasConsent } from "@/lib/cookieConsent";
import { sanitizeCampaignAttribution } from "../../../supabase/functions/_shared/campaignAttribution";
/** Consent checked at each handoff; reuse canonical first-touch storage. */
export function campaignForHandoff(search?: URLSearchParams): Record<string, string> {
  if (!hasConsent("analytics")) return {};
  try {
    const raw = JSON.parse(sessionStorage.getItem("unpro_funnel_attribution") || "{}");
    const stored = sanitizeCampaignAttribution(raw);
    if (stored.utm_source || stored.utm_campaign) return stored;
    const current = sanitizeCampaignAttribution(Object.fromEntries(search ?? new URLSearchParams(window.location.search)));
    if (Object.keys(current).length) sessionStorage.setItem("unpro_funnel_attribution", JSON.stringify({ ...raw, ...current }));
    return current;
  } catch { return {}; }
}
