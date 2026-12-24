import { describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ContractorPublicExperience from "./ContractorPublicExperience";

const language = vi.hoisted(() => ({ lang: "fr" as "fr" | "en" }));
vi.mock("@/components/ui/LanguageToggle", () => ({ useLanguage: () => language }));
vi.mock("@/features/gold/useGold", () => ({ useGold: () => ({ data: null }) }));
vi.mock("@/contexts/AlexVoiceContext", () => ({ useAlexVoice: () => ({ openAlex: vi.fn() }) }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/hooks/usePublicContractors", () => ({ usePublicContractorReviews: () => ({ data: [] }) }));
vi.mock("@/hooks/useContractorPublicPage", () => ({
  useHomeownerContractorCompatibility: () => ({ data: null }),
  useContractorReviewSources: () => ({ data: [] }),
  useContractorPublicProjects: () => ({ data: [] }),
}));
vi.mock("@/components/compliance/ProfessionalVerificationsCard", () => ({ default: () => null }));
const targetId = "2bf0f030-e6ea-4e03-bf6e-5b6060179075";
function services(id: string, slug: string, lang: "fr" | "en") {
  cleanup();
  language.lang = lang;
  render(<MemoryRouter><ContractorPublicExperience profileData={{ contractor: {
    id, slug, business_name: "Entreprise synthétique", specialty: "Peinture intérieure",
  }, services: [
    { service_name_fr: "Service déclaré", service_name_en: "Declared service" },
    { service_name_fr: "Service déclaré", service_name_en: "Declared service" },
  ] }} /></MemoryRouter>);
  return within(screen.getByRole("region", { name: lang === "fr" ? "Services offerts" : "Services offered" }))
    .getAllByRole("listitem").map(item => item.textContent);
}
describe("public services presentation scope", () => {
  it("renders exactly the ten approved French lines", () => {
    expect(services(targetId, "la-boite-a-outils", "fr")).toEqual([
      "Peinture intérieure", "Réparation de plâtre", "Réparation de trous et de fissures",
      "Préparation et sablage des surfaces", "Peinture de murs et plafonds",
      "Peinture de portes, cadres et moulures", "Retouches et remise à neuf",
      "Tirage de joints", "Réparation de gypse", "Peinture commerciale",
    ]);
  });
  it("renders the ten English equivalents", () => {
    expect(services(targetId, "la-boite-a-outils", "en")).toEqual([
      "Interior painting", "Plaster repair", "Hole and crack repair",
      "Surface preparation and sanding", "Wall and ceiling painting",
      "Door, frame and trim painting", "Touch-ups and refinishing",
      "Drywall taping and joint finishing", "Drywall repair", "Commercial painting",
    ]);
  });
  it("preserves another contractor's declared services and deduplication", () => {
    expect(services("synthetic-other-id", "la-boite-a-outils", "fr")).toEqual(["Service déclaré"]);
    expect(services(targetId, "synthetic-other-slug", "en")).toEqual(["Declared service"]);
  });
});
