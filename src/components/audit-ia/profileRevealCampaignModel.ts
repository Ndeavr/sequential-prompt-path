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
