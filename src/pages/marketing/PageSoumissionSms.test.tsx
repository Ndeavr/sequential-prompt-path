import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/layouts/MainLayout", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/seo/components/SeoHead", () => ({ default: () => null }));

import PageSoumissionSms from "./PageSoumissionSms";
import { CLARA_SMS_PUBLIC_CTA, SMS_QUOTE_CARDS, smsHref } from "@/features/smsQuote/smsQuoteCopy";

const show = (props: Parameters<typeof PageSoumissionSms>[0]) => render(<HelmetProvider><MemoryRouter><PageSoumissionSms {...props} /></MemoryRouter></HelmetProvider>);
const hrefs = () => Array.from(document.querySelectorAll("a")).map(a => a.getAttribute("href") ?? "");

describe("page Un projet? Un texto.", () => {
  it("le verrou de campagne est fermé tant qu'aucun essai réel n'est consigné", () => {
    expect(CLARA_SMS_PUBLIC_CTA).toBe(false);
  });

  it("verrouillée : aucun lien texto ni numéro, message d'attente et parcours Clara en ligne", () => {
    show({ lang: "fr" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Un projet? Un texto.");
    expect(screen.getByTestId("sms-quote-soon").textContent).toBe("SMS bientôt disponible — pour votre projet, discutez avec Clara en ligne.");
    expect(hrefs().some(h => h.startsWith("sms:"))).toBe(false);
    expect(document.body.textContent).not.toContain("450-328-6776");
    expect(screen.getByTestId("sms-quote-main-web").getAttribute("href")).toBe("/conversation?lang=fr");
    const cards = screen.getAllByTestId("sms-quote-card");
    expect(cards).toHaveLength(12);
    expect(cards[0].getAttribute("href")).toBe("/conversation?q=Isolation%20d%E2%80%99entretoit&lang=fr");
    expect(SMS_QUOTE_CARDS.map(c => c.keyword)).toEqual(["ISO", "PEINTURE", "PLOMBERIE", "ÉLECTRICITÉ", "TOITURE", "GOUTTIÈRES", "FENÊTRES", "THERMOPOMPE", "SALLE DE BAIN", "CUISINE", "PAYSAGEMENT", "FONDATION"]);
  });

  it("anglais : titre et parcours en ligne en anglais, toujours sans lien texto", () => {
    show({ lang: "en" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("A project? Just one text.");
    expect(hrefs().some(h => h.startsWith("sms:"))).toBe(false);
    expect(screen.getAllByTestId("sms-quote-card")[1].getAttribute("href")).toBe("/conversation?q=Peinture&lang=en");
  });

  it("déverrouillée : un lien texto par spécialité, numéro E.164 et mot-clé prérempli", () => {
    show({ lang: "fr", smsReady: true });
    const cards = screen.getAllByTestId("sms-quote-card").map(a => a.getAttribute("href"));
    expect(cards).toEqual(SMS_QUOTE_CARDS.map(c => smsHref(c.keyword)));
    expect(cards[0]).toMatch(/^sms:\+1450328\d{4}\?&body=ISO$/);
    expect(cards[8]).toMatch(/\?&body=SALLE%20DE%20BAIN$/);
    expect(screen.queryByTestId("sms-quote-soon")).toBeNull();
  });
});
