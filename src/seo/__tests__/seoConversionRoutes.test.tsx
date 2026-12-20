import { render, screen, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { buildServiceLocationPage, buildProblemLocationPage } from "@/seo/services/seoContentService";
import { detectIntentAndLocation } from "@/services/intentLocationDetector";
import SeoCta from "@/seo/components/SeoCta";
import SeoHead from "@/seo/components/SeoHead";
import { PRIORITY_PAGES } from "@/seo/data/priorityPages";

afterEach(() => {
  cleanup();
  document.head.innerHTML = "";
});

describe("SEO conversion routes", () => {
  it("opens the public Clara route with the correct attic insulation intent and city", () => {
    const page = buildServiceLocationPage("isolation-entretoit", "montreal");
    expect(page).not.toBeNull();
    const url = new URL(page!.searchUrl, "https://unpro.ca");
    expect(url.pathname).toBe("/conversation");
    expect(url.searchParams.get("lang")).toBe("fr");
    const context = detectIntentAndLocation(url.searchParams.get("q")!);
    expect(context.intentKey).toBe("insulation");
    expect(context.city).toBe("Montréal");
    expect(detectIntentAndLocation("attic insulation Montreal").intentKey).toBe("insulation");
    render(<MemoryRouter><SeoCta searchUrl={page!.searchUrl} /></MemoryRouter>);
    expect(screen.getByRole("link", { name: "Parler à Clara" }).getAttribute("href")).toBe(page!.searchUrl);
  });

  it("does not route problem-page visitors to the admin search", () => {
    const page = buildProblemLocationPage("moisissure-grenier", "laval");
    expect(page?.searchUrl.startsWith("/conversation?")).toBe(true);
  });

  it("removes guessed alternates from French-only pages while preserving explicit pairs", () => {
    const { rerender } = render(<SeoHead title="Vérifier" description="Vérification" canonical="https://unpro.ca/verifier-entrepreneur" includeAlternates={false} />);
    expect(document.querySelectorAll('link[hreflang]')).toHaveLength(0);
    rerender(<SeoHead title="More contracts" description="Contracting" canonical="https://unpro.ca/en/more-contracts" frenchCanonical="https://unpro.ca/plus-de-contrats" englishCanonical="https://unpro.ca/en/more-contracts" lang="en-CA" />);
    expect(document.querySelector('link[hreflang="en-CA"]')?.getAttribute("href")).toBe("https://unpro.ca/en/more-contracts");
    expect(document.querySelector('link[hreflang="fr-CA"]')?.getAttribute("href")).toBe("https://unpro.ca/plus-de-contrats");
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
  });

  it("links the existing indexed Montréal page without adding a competing priority route", () => {
    expect(PRIORITY_PAGES.some(p => p.to === "/s/montreal/isolation-entretoit")).toBe(true);
    expect(PRIORITY_PAGES.some(p => p.to === "/services/isolation-entretoit/montreal")).toBe(false);
  });
});
