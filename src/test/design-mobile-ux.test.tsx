import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DesignUpload, {
  HERO_CAROUSEL_INTERVAL_MS,
  HERO_CAROUSEL_TRANSITION_S,
} from "@/components/design/DesignUpload";
import DesignCanvas from "@/components/design/DesignCanvas";
import BeforeAfterComparator, {
  DIRECTION_LOCK_THRESHOLD_PX,
} from "@/components/design/BeforeAfterComparator";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: null, isAuthenticated: false }),
}));

vi.mock("@/hooks/useLikes", () => ({
  useLikes: () => ({ count: 0, liked: false, toggle: vi.fn() }),
  useShareTracking: () => ({ trackShare: vi.fn() }),
}));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function dispatchPointer(
  el: HTMLElement,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel" | "pointerover" | "pointerout",
  opts: { pointerId: number; pointerType: "touch" | "mouse" | "pen"; clientX?: number; clientY?: number; button?: number },
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: opts.clientX ?? 0,
    clientY: opts.clientY ?? 0,
    button: opts.button ?? 0,
  });
  Object.defineProperty(event, "pointerId", { value: opts.pointerId });
  Object.defineProperty(event, "pointerType", { value: opts.pointerType });
  act(() => {
    el.dispatchEvent(event);
  });
}

function mockRect(el: HTMLElement, width = 300, height = 225) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    right: width,
    bottom: height,
    width,
    height,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
}

function mockReducedMotion(matches: boolean) {
  const listeners = new Set<(e: MediaQueryListEvent) => void>();
  const mq = {
    matches,
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => listeners.delete(fn),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList;
  vi.spyOn(window, "matchMedia").mockReturnValue(mq);
  return { mq, listeners };
}

describe("UNPRO Design — UX mobile carrousel et comparateurs Avant/Après", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    if (typeof globalThis.IntersectionObserver === "undefined") {
      globalThis.IntersectionObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof IntersectionObserver;
    }
    mockReducedMotion(false);
    Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("cadence le carrousel héros à 7 s par image avec transition 600 ms et séquence propre", () => {
    expect(HERO_CAROUSEL_INTERVAL_MS).toBeGreaterThanOrEqual(6000);
    expect(HERO_CAROUSEL_INTERVAL_MS).toBeLessThanOrEqual(8000);
    expect(HERO_CAROUSEL_TRANSITION_S).toBeCloseTo(0.6, 2);

    renderWithQuery(<DesignUpload onUpload={vi.fn()} />);
    const carousel = screen.getByTestId("design-hero-carousel");

    expect(carousel.textContent).toContain("Avant");
    expect(carousel.textContent).toContain("Cuisine");

    // Ne change pas prématurément avant 7 s
    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS - 500);
    });
    expect(carousel.textContent).toContain("Avant");
    expect(carousel.textContent).not.toContain("Après — IA");

    // À 7 s, passe à Après — IA (toujours Cuisine)
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(carousel.textContent).toContain("Après — IA");
    expect(carousel.textContent).toContain("Cuisine");

    // 7 s plus tard, passe à Salle de bain — Avant
    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS);
    });
    expect(carousel.textContent).toContain("Salle de bain");
    expect(carousel.textContent).toContain("Avant");
    expect(carousel.textContent).not.toContain("Après — IA");
  });

  it("met en pause le carrousel héros si l'onglet est caché, au survol et sous prefers-reduced-motion", () => {
    mockReducedMotion(true);
    const { unmount } = renderWithQuery(<DesignUpload onUpload={vi.fn()} />);
    const reducedCarousel = screen.getByTestId("design-hero-carousel");
    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS * 3);
    });
    expect(reducedCarousel.textContent).toContain("Cuisine");
    expect(reducedCarousel.textContent).not.toContain("Après — IA");
    unmount();

    mockReducedMotion(false);
    renderWithQuery(<DesignUpload onUpload={vi.fn()} />);
    const carousel = screen.getByTestId("design-hero-carousel");

    // Pause sur survol souris
    dispatchPointer(carousel, "pointerover", { pointerId: 1, pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS * 2);
    });
    expect(carousel.textContent).not.toContain("Après — IA");
    dispatchPointer(carousel, "pointerout", { pointerId: 1, pointerType: "mouse" });

    // Pause quand l'onglet devient caché
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS * 2);
    });
    expect(carousel.textContent).not.toContain("Après — IA");
  });

  it("conserve les flèches, les points et le swipe horizontal sur le héros sans bloquer le scroll vertical", () => {
    renderWithQuery(<DesignUpload onUpload={vi.fn()} />);
    const carousel = screen.getByTestId("design-hero-carousel");
    const stage = screen.getByTestId("design-hero-stage");

    expect(stage.className).toContain("touch-pan-y");
    expect(stage.className).not.toContain("touch-none");

    fireEvent.click(screen.getByRole("button", { name: "Exemple suivant" }));
    expect(carousel.textContent).toContain("Salle de bain");

    fireEvent.click(screen.getByRole("button", { name: "Exemple précédent" }));
    expect(carousel.textContent).toContain("Cuisine");

    fireEvent.click(screen.getByRole("button", { name: "Voir l'exemple Salon" }));
    expect(carousel.textContent).toContain("Salon");

    // Geste vertical sur la photo héros ne change pas d'exemple
    dispatchPointer(stage, "pointerdown", { pointerId: 1, pointerType: "touch", clientX: 150, clientY: 100 });
    dispatchPointer(stage, "pointermove", { pointerId: 1, pointerType: "touch", clientX: 154, clientY: 220 });
    dispatchPointer(stage, "pointerup", { pointerId: 1, pointerType: "touch", clientX: 154, clientY: 220 });
    expect(carousel.textContent).toContain("Salon");

    // Swipe horizontal vers la gauche passe à Cuisine
    dispatchPointer(stage, "pointerdown", { pointerId: 2, pointerType: "touch", clientX: 220, clientY: 120 });
    dispatchPointer(stage, "pointermove", { pointerId: 2, pointerType: "touch", clientX: 150, clientY: 124 });
    dispatchPointer(stage, "pointerup", { pointerId: 2, pointerType: "touch", clientX: 150, clientY: 124 });
    expect(carousel.textContent).toContain("Cuisine");
  });

  it("utilise touch-pan-y (jamais touch-none) sur toutes les cartes Avant/Après et préserve l'upload", () => {
    renderWithQuery(<DesignUpload onUpload={vi.fn()} />);

    for (const room of ["kitchen", "bathroom", "living_room"]) {
      const card = screen.getByTestId(`before-after-card-${room}`);
      expect(card.className).toContain("touch-pan-y");
      expect(card.className).not.toContain("touch-none");
      expect(card.getAttribute("role")).toBe("slider");
    }

    expect(screen.getByLabelText("Choisir une photo dans la galerie")).toBeInTheDocument();
    expect(screen.getByLabelText("Prendre une photo avec la caméra")).toBeInTheDocument();
  });

  it("discrimine les gestes tactiles : vertical laisse défiler sans capturer, horizontal déplace le séparateur, pointercancel réinitialise", () => {
    expect(DIRECTION_LOCK_THRESHOLD_PX).toBeGreaterThanOrEqual(8);
    expect(DIRECTION_LOCK_THRESHOLD_PX).toBeLessThanOrEqual(12);

    render(
      <BeforeAfterComparator
        before="/before.jpg"
        after="/after.jpg"
        ariaLabel="Comparateur Cuisine"
        testId="cmp"
      />,
    );
    const cmp = screen.getByTestId("cmp");
    mockRect(cmp, 300, 225);
    const setCapture = vi.fn();
    const releaseCapture = vi.fn();
    cmp.setPointerCapture = setCapture;
    cmp.releasePointerCapture = releaseCapture;
    cmp.hasPointerCapture = () => true;

    // 1. Geste vertical depuis le centre : aucune capture ni déplacement du séparateur
    dispatchPointer(cmp, "pointerdown", { pointerId: 10, pointerType: "touch", clientX: 150, clientY: 110 });
    expect(setCapture).not.toHaveBeenCalled();
    expect(cmp.getAttribute("aria-valuenow")).toBe("50");
    dispatchPointer(cmp, "pointermove", { pointerId: 10, pointerType: "touch", clientX: 154, clientY: 170 });
    expect(setCapture).not.toHaveBeenCalled();
    expect(cmp.getAttribute("aria-valuenow")).toBe("50");
    expect(cmp.getAttribute("data-dragging")).toBe("false");
    dispatchPointer(cmp, "pointercancel", { pointerId: 10, pointerType: "touch" });

    // 2. Micro-mouvement sous le seuil (< 10 px) : aucune capture
    dispatchPointer(cmp, "pointerdown", { pointerId: 11, pointerType: "touch", clientX: 150, clientY: 110 });
    dispatchPointer(cmp, "pointermove", { pointerId: 11, pointerType: "touch", clientX: 156, clientY: 111 });
    expect(setCapture).not.toHaveBeenCalled();
    expect(cmp.getAttribute("aria-valuenow")).toBe("50");

    // 3. Geste horizontal intentionnel (> 10 px) : capture et déplace le séparateur à 80 %
    dispatchPointer(cmp, "pointermove", { pointerId: 11, pointerType: "touch", clientX: 240, clientY: 112 });
    expect(setCapture).toHaveBeenCalledWith(11);
    expect(cmp.getAttribute("data-dragging")).toBe("true");
    expect(cmp.getAttribute("aria-valuenow")).toBe("80");

    // 4. pointercancel libère la capture et réinitialise l'état
    dispatchPointer(cmp, "pointercancel", { pointerId: 11, pointerType: "touch" });
    expect(releaseCapture).toHaveBeenCalledWith(11);
    expect(cmp.getAttribute("data-dragging")).toBe("false");
  });

  it("fonctionne à la souris et au clavier sur desktop (DesignUpload et DesignCanvas)", () => {
    renderWithQuery(
      <DesignCanvas
        originalImage="/before.jpg"
        activeVersion={{
          id: "v1",
          versionNumber: "1",
          imageUrl: "/after.jpg",
          promptUsed: "Moderne",
          styleLabel: null,
          budgetMode: null,
          parentVersionId: null,
          frozen: false,
          createdAt: "2026-12-29T00:00:00Z",
        }}
        isGenerating={false}
        onFreeze={vi.fn()}
        onDuplicate={vi.fn()}
        onShare={vi.fn()}
      />,
    );

    const canvasCmp = screen.getByTestId("design-canvas-comparator");
    mockRect(canvasCmp, 400, 300);
    expect(canvasCmp.className).toContain("touch-pan-y");
    expect(canvasCmp.className).not.toContain("touch-none");

    // Souris : clic/glisser immédiat
    dispatchPointer(canvasCmp, "pointerdown", { pointerId: 1, pointerType: "mouse", button: 0, clientX: 100, clientY: 150 });
    expect(canvasCmp.getAttribute("aria-valuenow")).toBe("25");
    dispatchPointer(canvasCmp, "pointermove", { pointerId: 1, pointerType: "mouse", clientX: 300, clientY: 150 });
    expect(canvasCmp.getAttribute("aria-valuenow")).toBe("75");
    dispatchPointer(canvasCmp, "pointerup", { pointerId: 1, pointerType: "mouse", clientX: 300, clientY: 150 });

    // Clavier : flèches, Shift, Home, End
    fireEvent.keyDown(canvasCmp, { key: "ArrowLeft" });
    expect(canvasCmp.getAttribute("aria-valuenow")).toBe("70");
    fireEvent.keyDown(canvasCmp, { key: "ArrowRight", shiftKey: true });
    expect(canvasCmp.getAttribute("aria-valuenow")).toBe("85");
    fireEvent.keyDown(canvasCmp, { key: "Home" });
    expect(canvasCmp.getAttribute("aria-valuenow")).toBe("0");
    fireEvent.keyDown(canvasCmp, { key: "End" });
    expect(canvasCmp.getAttribute("aria-valuenow")).toBe("100");
  });
});