/** Campaign labels only: never forward click IDs or arbitrary request fields. */
export const CAMPAIGN_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
export function sanitizeCampaignAttribution(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const input = raw as Record<string, unknown>;
  const output: Record<string, string> = {};
  for (const key of CAMPAIGN_KEYS) {
    const value = input[key];
    if (typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/.test(value) && !/^\d+$/.test(value)) output[key] = value;
  }
  return output;
}
