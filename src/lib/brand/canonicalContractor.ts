/**
 * Canonical contractor identity + alias guard.
 * Isolation Solution Royal (ISR) is the ONLY correct rendering.
 */

export const CANONICAL_CONTRACTORS: Record<string, { name: string; short: string; website: string }> = {
  "isolation-solution-royal": {
    name: "Isolation Solution Royal",
    short: "ISR",
    website: "https://isroyal.ca",
  },
};

/** Owner-approved public copy only; never changes contractor identity or booking rules. */
export function requestedContractorDisplay(contractor: {
  slug?: string | null; business_name?: string | null; specialty?: string | null; phone?: string | null;
}) {
  const painting = contractor.slug === "la-boite-a-outils";
  return {
    name: painting ? "Peinture intérieure — Jean-Édouard Fanfan" : contractor.business_name,
    specialty: contractor.slug === "isolation-solution-royal"
      ? "Isolation d’entretoit — laine en fibre de verre soufflée" : contractor.specialty,
    phone: painting ? "4388364629" : contractor.phone,
    phoneDisplay: painting ? "438 836-4629" : contractor.phone,
  };
}

/** Lien d'avis Google accepté seulement s'il pointe vers Google Maps (source vérifiable). */
export function validatedGoogleMapsUrl(value: string | null | undefined): string | undefined {
  if (!value?.startsWith("https://www.google.com/maps/")) return undefined;
  try {
    const url = new URL(value);
    return url.origin === "https://www.google.com" && url.pathname.startsWith("/maps/")
      && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function requestedContractorCopy(slug: string | null | undefined, text: string | null | undefined) {
  return slug === "isolation-solution-royal"
    ? text?.replace(/laine minérale/gi, "laine en fibre de verre soufflée") : text;
}

const BLOCKED_ALIASES = [
  "Isolation Royal",
  "Royal Isolation",
  "Isolations Royal",
];

export function normalizeContractorName(input: string | null | undefined): string {
  const raw = (input ?? "").trim();
  if (!raw) return "";
  // If it matches a blocked alias exactly (and isn't the canonical), rewrite.
  const isBlocked = BLOCKED_ALIASES.some(
    (a) => raw.toLowerCase() === a.toLowerCase(),
  );
  if (isBlocked) return "Isolation Solution Royal";
  return raw;
}

export function isBlockedContractorAlias(name: string | null | undefined): boolean {
  const raw = (name ?? "").trim().toLowerCase();
  return BLOCKED_ALIASES.some((a) => a.toLowerCase() === raw);
}

/** Runtime guard: throws if visible copy contains placeholder tokens. */
export function assertNoPlaceholderTokens(text: string): void {
  const forbidden = [
    "{nom_entreprise}",
    "contractor.company_name",
    "/Lovable",
    "Replace:",
    "Button:",
    "Remove:",
  ];
  for (const t of forbidden) {
    if (text.includes(t)) {
      throw new Error(`Public UI contains implementation placeholder: ${t}`);
    }
  }
}
