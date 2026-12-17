export const PROFILE_REVEAL_PATH = "/entrepreneurs/decouvrir-mon-profil";

export type RevealScope = { service: string; other: string; city: string };
export const EMPTY_SCOPE: RevealScope = { service: "", other: "", city: "" };

export const REVEAL_SERVICES = [
  "Isolation d’entretoit", "Toiture", "Plomberie", "Peinture intérieure", "Électricité",
  "Rénovation générale", "Thermopompes", "Excavation", "Construction", "Portes et fenêtres",
  "Paysagement", "Maçonnerie", "Fondations", "Décontamination", "Gouttières", "Clôtures",
  "Entretien ménager", "Déneigement", "Ramonage", "Autre spécialité",
] as const;

export function profileRevealHeadline(variant: string | null): string {
  switch (variant?.toLowerCase()) {
    case "b": return "La vérité sur votre entreprise. Que sait l’IA de vous?";
    case "c": return "ChatGPT recommande-t-il votre entreprise… ou vos compétiteurs?";
    case "d": return "Et si votre prochain client demandait à l’IA qui appeler?";
    case "e": return "Votre entreprise est-elle visible à l’ère de l’IA?";
    default: return "Avez-vous vu votre profil sur UNPRO?";
  }
}

// Only existing public business facts may appear in the unauthenticated campaign.
export type RevealFact = { key: string; value: string; provenance?: string; source?: string };
export type RevealPublicDetails = {
  rating: number | null;
  reviewCount: number | null;
  reviewLabel: string;
  website: string | null;
  googleProfile: boolean;
  areas: string | null;
  rbq: string | null;
  rbqVerified: boolean;
  neq: string | null;
  legalName: string | null;
};

export function revealPublicDetails(facts: RevealFact[] = []): RevealPublicDetails {
  const fact = (key: string) => facts.find(item => item.key === key && item.provenance !== "pending" && item.value?.trim());
  const value = (key: string) => fact(key)?.value.trim() || null;
  const review = fact("reviews");
  const countAndRating = review?.value.match(/^([0-9]+)\s+avis(?:\s*·\s*([0-9]+(?:[.,][0-9]+)?)\/5)?$/i);
  const count = countAndRating ? Number(countAndRating[1]) : null;
  const rawRating = countAndRating?.[2] ? Number(countAndRating[2].replace(",", ".")) : null;
  const rating = rawRating !== null && Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5 ? rawRating : null;
  const website = value("website");
  return {
    rating,
    reviewCount: count && Number.isSafeInteger(count) && count > 0 ? count : null,
    reviewLabel: review?.source === "Google" ? "Avis Google" : "Avis publics",
    website: website && /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(website) ? website : null,
    googleProfile: Boolean(value("gmb")),
    areas: value("areas"),
    rbq: value("rbq"),
    rbqVerified: fact("rbq")?.provenance === "verified",
    neq: value("neq"),
    legalName: value("legal_name"),
  };
}
