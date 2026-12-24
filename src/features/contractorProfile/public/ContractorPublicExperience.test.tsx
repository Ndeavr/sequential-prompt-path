import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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


describe("targeted work photo preview", () => {
  beforeEach(() => {
    cleanup(); language.lang = "fr"; vi.useFakeTimers();
    class TestPointerEvent extends MouseEvent {
      pointerId: number; isPrimary: boolean;
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init); this.pointerId = init.pointerId ?? 1; this.isPrimary = init.isPrimary ?? true;
      }
    }
    vi.stubGlobal("PointerEvent", TestPointerEvent);
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  function photos(id = targetId, slug = "la-boite-a-outils") {
    render(<MemoryRouter><ContractorPublicExperience profileData={{ contractor: {
      id, slug, business_name: "Entreprise synthétique", logo_url: "/logo.png",
    }, projects: [{ id: "synthetic-project", title: "Projet synthétique", before_url: "/before.png", after_url: "/after.png" }],
    media: [{ media_type: "video", public_url: "/video.mp4" }] }} /></MemoryRouter>);
    return screen.getByAltText("Avant — Projet synthétique");
  }
  const press = (photo: HTMLElement) => fireEvent.pointerDown(photo, { pointerId: 1, button: 0, clientX: 20, clientY: 20 });
  const release = () => fireEvent.pointerUp(window, { pointerId: 1 });
  it("brief tap lasts 1.5 seconds and ignores subsequent synthetic clicks", () => {
    const photo = photos(); press(photo); release();
    expect(screen.getByRole("dialog", { name: "Aperçu de la photo" })).toBeTruthy();
    act(() => vi.advanceTimersByTime(1499)); expect(screen.queryByRole("dialog")).not.toBeNull();
    act(() => vi.advanceTimersByTime(1)); expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(photo); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("holds beyond two seconds then closes on release outside the photo", () => {
    press(photos()); act(() => vi.advanceTimersByTime(2200));
    expect(screen.getByRole("dialog")).toBeTruthy(); release();
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => vi.advanceTimersByTime(2000)); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it.each(["pointercancel", "blur", "scroll"])("cancels on %s without reopening on release", event => {
    press(photos()); act(() => vi.advanceTimersByTime(300));
    fireEvent(window, new Event(event)); release();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("movement preserves native scrolling and cancels both pending and held gestures", () => {
    const photo = photos(); expect(photo.style.touchAction).toBe("pan-y pinch-zoom");
    press(photo); fireEvent.pointerMove(window, { pointerId: 1, clientX: 20, clientY: 60 }); release();
    act(() => vi.advanceTimersByTime(300)); expect(screen.queryByRole("dialog")).toBeNull();
    press(photo); act(() => vi.advanceTimersByTime(300));
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 60, clientY: 20 }); release();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("keyboard opens, Escape closes and context menu is prevented", () => {
    const photo = photos(); fireEvent.keyDown(photo, { key: "Enter" });
    expect(screen.getByRole("dialog")).toBeTruthy(); fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fireEvent.contextMenu(photo)).toBe(false);
    expect(screen.getByAltText(/Logo/).getAttribute("role")).toBeNull();
  });
  it("cleans timers on unmount", () => {
    press(photos()); cleanup(); expect(vi.getTimerCount()).toBe(0);
  });
  it("does not enable previews on other contractor IDs or slugs", () => {
    photos("synthetic-other"); expect(screen.queryByRole("button", { name: "Avant — Projet synthétique" })).toBeNull();
    cleanup(); photos(targetId, "synthetic-other-slug");
    expect(screen.queryByRole("button", { name: "Avant — Projet synthétique" })).toBeNull();
  });
});
