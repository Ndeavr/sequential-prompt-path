import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/layouts/MainLayout", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/seo/components/SeoHead", () => ({ default: () => null }));

import PageSoumissionSms from "./PageSoumissionSms";
import { CLARA_SMS_PUBLIC_CTA, SMS_CARD_KEYWORDS, SMS_QUOTE_CARDS, smsHref } from "@/features/smsQuote/smsQuoteCopy";
import SmsCardVisual from "@/features/smsQuote/SmsCardVisual";

const show = (props: Parameters<typeof PageSoumissionSms>[0]) => render(<HelmetProvider><MemoryRouter><PageSoumissionSms {...props} /></MemoryRouter></HelmetProvider>);
const hrefs = () => Array.from(document.querySelectorAll("a")).map(a => a.getAttribute("href") ?? "");

describe("page Soumission X SMS", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("le verrou de campagne est fermé tant qu'aucun essai réel n'est consigné", () => {
    expect(CLARA_SMS_PUBLIC_CTA).toBe(false);
  });

  it("verrouillée : carte neutre sans numéro ni QR, mot-clé HTML superposé, aucun lien texto", () => {
    show({ lang: "fr" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Vos rénovations, à un texto près.");
    expect(screen.getByTestId("sms-quote-soon").textContent).toBe("SMS bientôt disponible — pour votre projet, discutez avec Clara en ligne.");
    expect(hrefs().some(h => h.startsWith("sms:"))).toBe(false);
    expect(document.body.textContent).not.toContain("450-328-6776");
    expect(document.body.textContent).not.toContain("450 328 6776");
    expect(screen.queryByTestId("sms-card-link")).toBeNull();
    expect(screen.getByTestId("sms-card-preview")).toBeTruthy();
    expect(screen.getByTestId("sms-card-img").getAttribute("src")).toContain("soumission-sms-card-locked");
    expect(screen.getByTestId("sms-card-prefix").textContent).toBe("Textez");
    expect(screen.getByTestId("sms-card-keyword").textContent).toBe("PEINTURE");
    expect(screen.getByTestId("sms-quote-main-web").getAttribute("href")).toBe("/conversation?lang=fr");
    const cards = screen.getAllByTestId("sms-quote-card");
    expect(cards).toHaveLength(12);
    expect(cards[0].getAttribute("href")).toBe("/conversation?q=Isolation%20d%E2%80%99entretoit&lang=fr");
    expect(SMS_QUOTE_CARDS.map(c => c.keyword)).toEqual(["ISO", "PEINTURE", "PLOMBERIE", "ÉLECTRICITÉ", "TOITURE", "GOUTTIÈRES", "FENÊTRES", "THERMOPOMPE", "SALLE DE BAIN", "CUISINE", "PAYSAGEMENT", "FONDATION"]);
  });

  it("anglais : titre, préfixe et mot-clé en anglais, toujours sans lien texto", () => {
    show({ lang: "en" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your renovations, one text away.");
    expect(hrefs().some(h => h.startsWith("sms:"))).toBe(false);
    expect(screen.getByTestId("sms-card-prefix").textContent).toBe("Text");
    expect(screen.getByTestId("sms-card-keyword").textContent).toBe("PAINTING");
    expect(screen.getAllByTestId("sms-quote-card")[1].getAttribute("href")).toBe("/conversation?q=Peinture&lang=en");
  });

  it("déverrouillée (test seulement) : carte QR/numéro cliquable avec mot-clé animé prérempli", () => {
    vi.useFakeTimers();
    show({ lang: "fr", smsReady: true });
    expect(screen.getByTestId("sms-card-img").getAttribute("src")).toContain("soumission-sms-card.png");
    expect(screen.getByTestId("sms-card-link").getAttribute("href")).toBe(smsHref(SMS_CARD_KEYWORDS.fr[0]));
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByTestId("sms-card-keyword").textContent).toBe("ISOLATION");
    expect(screen.getByTestId("sms-card-link").getAttribute("href")).toBe(smsHref("ISOLATION"));
    const cards = screen.getAllByTestId("sms-quote-card").map(a => a.getAttribute("href"));
    expect(cards).toEqual(SMS_QUOTE_CARDS.map(c => smsHref(c.keyword)));
    expect(cards[0]).toMatch(/^sms:\+1450328\d{4}\?&body=ISO$/);
    expect(cards[8]).toMatch(/\?&body=SALLE%20DE%20BAIN$/);
    expect(screen.queryByTestId("sms-quote-soon")).toBeNull();
  });

  it("prefers-reduced-motion : le mot-clé reste fixe sans rotation", () => {
    vi.useFakeTimers();
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    show({ lang: "en" });
    expect(screen.getByTestId("sms-card-keyword").textContent).toBe("PAINTING");
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByTestId("sms-card-keyword").textContent).toBe("PAINTING");
  });

  it("aperçu privé Lovable : affiche le PNG avec numéro et QR sans activer de lien texto", () => {
    render(<SmsCardVisual lang="fr" smsReady={false} previewReadyVisual={true} />);
    expect(screen.getByTestId("sms-card-img").getAttribute("src")).toContain("soumission-sms-card.png");
    expect(screen.queryByTestId("sms-card-link")).toBeNull();
    expect(screen.getByTestId("sms-card-preview")).toBeTruthy();
    expect(hrefs().some(h => h.startsWith("sms:"))).toBe(false);
  });
});
