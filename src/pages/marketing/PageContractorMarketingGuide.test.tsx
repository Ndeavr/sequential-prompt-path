// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import PageContractorMarketingGuide from "./PageContractorMarketingGuide";
import { MARKETING_GUIDE_COPY, MARKETING_GUIDE_ORDER, MARKETING_GUIDE_PATHS } from "@/seo/contractorMarketingGuides";
import { bindTypography } from "@/lib/siteTypography";

vi.mock("@/layouts/MainLayout", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/seo/components/SeoHead", () => ({ default: () => null }));
vi.mock("@/components/ui/LanguageToggle", () => ({ useLanguage: () => ({ lang: "fr", setLang: () => {} }) }));

afterEach(cleanup);
const flat = (el: Element) => el.textContent!.replace(/\s/g, "");
const open = (guide: "cpa" | "cac" | "roi" | "conversion", lang: "fr" | "en") =>
  render(<MemoryRouter initialEntries={[MARKETING_GUIDE_PATHS[guide][lang]]}><PageContractorMarketingGuide guide={guide} /></MemoryRouter>);
const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("contractor marketing guides: one shell, four calculators", () => {
  it("CPA: follows the chosen action, a zero is not calculable, invalid cohorts are refused, reset restores the example", () => {
    open("cpa", "fr");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(MARKETING_GUIDE_COPY.cpa.fr.h1);
    const primary = screen.getByTestId("guide-primary");
    expect(flat(primary)).toContain("CPAparrendez-vousréalisé100$");
    fireEvent.change(screen.getByLabelText("Action mesurée"), { target: { value: "customer" } });
    expect(flat(primary)).toContain("CPAparnouveauclient400$");
    expect(flat(screen.getByTestId("guide-scenario"))).toContain("80$");
    set("Nouveaux clients", "0");
    expect(flat(primary)).toContain("—");
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
    set("Nouveaux clients", "21");
    expect(screen.getByRole("alert")).toBeTruthy();
    set("Nouveaux clients", "2.5");
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Réinitialiser l’exemple" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(flat(screen.getByTestId("guide-primary"))).toContain("100$");
  });

  it("CAC: adds sales time and other costs, and compares a hypothesis", () => {
    open("cac", "fr");
    expect(flat(screen.getByTestId("guide-primary"))).toContain("800$");
    expect(flat(screen.getByTestId("guide-scenario"))).toContain("500$");
    set("Temps de vente (heures)", "40");
    expect(flat(screen.getByTestId("guide-primary"))).toContain("980$");
    set("Nouveaux clients", "0");
    expect(flat(screen.getByTestId("guide-primary"))).toContain("—");
    set("Publicité ($)", "");
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("ROI: shows net contribution, a loss and the break-even, in English", () => {
    open("roi", "en");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(MARKETING_GUIDE_COPY.roi.en.h1);
    const primary = screen.getByTestId("guide-primary");
    expect(flat(primary)).toContain("125%");
    expect(flat(document.body)).toContain("$5,000");
    expect(flat(document.body)).toContain("$13,333.33");
    set("Revenue actually earned ($)", "10000");
    expect(flat(primary)).toContain("-25%");
    set("Total acquisition costs ($)", "0");
    expect(flat(primary)).toContain("—");
    set("Contribution margin (%)", "101");
    expect(screen.getByRole("alert")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reset example" }));
    expect(flat(screen.getByTestId("guide-primary"))).toContain("125%");
  });

  it("conversion rate: rates by step, hypothesis capped at capacity, never a forecast", () => {
    open("conversion", "fr");
    expect(flat(screen.getByTestId("guide-primary"))).toContain("12,5%");
    const scenario = screen.getByTestId("guide-scenario");
    expect(flat(scenario)).toContain("plafonnésàvotrecapacité");
    expect(flat(scenario)).toContain("+2");
    expect(scenario.textContent).toContain("ne constitue pas une prévision");
    set("Capacité en rendez-vous pour la période", "30");
    expect(flat(screen.getByTestId("guide-scenario"))).not.toContain("plafonnés");
    set("Contacts reçus", "0");
    expect(screen.getByRole("alert")).toBeTruthy();
    set("Rendez-vous réalisés", "0"); set("Nouveaux clients", "0");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(flat(screen.getByTestId("guide-primary"))).toContain("—");
    expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
  });

  it.each(["cpa", "cac", "roi", "conversion"] as const)("%s: language switch, conversion paths and the other four guides, in both languages", guide => {
    for (const lang of ["fr", "en"] as const) {
      open(guide, lang);
      const other = lang === "fr" ? "en" : "fr";
      expect(screen.getByRole("link", { name: lang === "fr" ? "Read this guide in English" : "Lire ce guide en français" }).getAttribute("href")).toBe(MARKETING_GUIDE_PATHS[guide][other]);
      expect(screen.getByRole("link", { name: lang === "fr" ? "Évaluer mes besoins en rendez-vous" : "Assess my appointment needs" }).getAttribute("href")).toBe(lang === "fr" ? "/croissance" : "/en/croissance");
      expect(screen.getByRole("link", { name: lang === "fr" ? "Découvrir UNPRO" : "Explore UNPRO" }).getAttribute("href")).toBe("/entrepreneurs");
      const links = within(screen.getByRole("navigation", { name: lang === "fr" ? "Autres calculateurs marketing" : "Other marketing calculators" })).getAllByRole("link").map(a => a.getAttribute("href"));
      expect(links).toEqual(MARKETING_GUIDE_ORDER.filter(id => id !== guide).map(id => MARKETING_GUIDE_PATHS[id][lang]));
      expect(document.querySelectorAll("details").length).toBe(MARKETING_GUIDE_COPY[guide][lang].faq.length);
      cleanup();
    }
  });

  it("keeps every guide unique, substantial and typographically bound at the source", () => {
    const seen = new Set<string>();
    for (const guide of ["cpa", "cac", "roi", "conversion"] as const) for (const lang of ["fr", "en"] as const) {
      const c = MARKETING_GUIDE_COPY[guide][lang];
      for (const value of [c.title, c.description, c.h1, c.intro, c.formula]) { expect(seen.has(value)).toBe(false); seen.add(value); }
      expect(c.faq.length).toBeGreaterThanOrEqual(3);
      expect(c.faq.length).toBeLessThanOrEqual(5);
      expect(c.description.length).toBeLessThanOrEqual(165);
      const strings = [c.title, c.description, c.h1, c.intro, c.formula, c.formulaExample, ...c.sections.flatMap(s => [s.title, ...s.paragraphs, ...(s.points ?? []).flat()]), ...c.faq.flat()];
      expect(strings.join(" ").split(/\s+/).length).toBeGreaterThan(450);
      expect(strings.filter(s => bindTypography(s) !== s)).toEqual([]);
      expect(strings.join(" ")).not.toMatch(/garanti[es]? (?:un|des|vos)|guaranteed (?:leads|appointments|contracts)|\d \d{3}/);
    }
  });
});
