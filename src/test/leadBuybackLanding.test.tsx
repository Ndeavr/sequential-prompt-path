import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { LanguageProvider } from "@/components/ui/LanguageToggle";
import LeadBuyback from "@/pages/entrepreneur/LeadBuyback";

afterEach(() => {
  cleanup();
  localStorage.removeItem("unpro-lang");
});

it.each(["fr", "en"])("links to the existing buyback and profile flows in %s", lang => {
  localStorage.setItem("unpro-lang", lang);
  render(
    <MemoryRouter initialEntries={["/on-achete-vos-leads?utm_source=facebook"]}>
      <HelmetProvider><LanguageProvider><LeadBuyback /></LanguageProvider></HelmetProvider>
    </MemoryRouter>,
  );
  const request = screen.getByRole("link", { name: lang === "fr" ? "Demander un rachat" : "Request a buyback" });
  expect(request.getAttribute("href")).toBe("/pro/recycler-un-lead?programme=buyback&lang=" + lang);
  const profile = screen.getByRole("link", { name: /Activer|Activate/ });
  expect(profile.getAttribute("href")).toBe("/entrepreneurs/profil?utm_source=facebook&entry=profile&lang=" + lang);
});
