import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { EDITORIAL_REVISIONS, editorialModifiedDate, formatEditorialDate, pastEditionNotice, pastEditionYear, validEditorialDate } from "@/seo/editorialDates";
import ArticleContentWithVisuals from "@/components/blog/ArticleContentWithVisuals";

const NOW = new Date("2026-10-11T22:44:00Z");
describe("truthful editorial dates", () => {
  it("preserves original publication unless an explicit valid review exists", () => {
    expect(editorialModifiedDate("2026-03-23", undefined, NOW)).toBe("2026-03-23");
    expect(editorialModifiedDate("2026-08-22", "2026-10-11", NOW)).toBe("2026-10-11");
  });
  it("rejects invalid, future and pre-publication updates", () => {
    expect(validEditorialDate("not a date", NOW)).toBeUndefined();
    expect(validEditorialDate("2026-10-12", NOW)).toBeUndefined();
    expect(editorialModifiedDate("2026-08-22", "2026-03-23", NOW)).toBe("2026-08-22");
    expect(editorialModifiedDate(null, "2026-10-11", NOW)).toBeUndefined();
  });
  it("formats Quebec calendar dates without shifting a day", () => {
    expect(formatEditorialDate("2026-10-11")).toBe("11 octobre 2026");
    expect(formatEditorialDate("2026-03-23T17:02:51.707Z")).toBe("23 mars 2026");
  });
  it("uses a single genuine revision for article UI, OG/schema and sitemap", () => {
    expect(EDITORIAL_REVISIONS["/articles/comment-apparaitre-resultats-recherche-ia-2026-entrepreneur"]).toBe("2026-12-29");
    const page = readFileSync("src/pages/articles/PageApparaitreRechercheIA2026.tsx", "utf8");
    expect(page).toContain('const PUBLISHED = "2026-08-22"');
    expect(page).toContain('dateModified={MODIFIED}');
    expect(page).toContain('property="article:modified_time" content={MODIFIED}');
    expect(page).toContain('developers.google.com/search/docs/appearance/ai-features');
    expect(readFileSync("scripts/generate-sitemaps.ts", "utf8")).toContain('EDITORIAL_REVISIONS[r.path]');
  });
  it("keeps demo posts off public legacy listing routes", () => {
    const legacy = readFileSync("src/pages/BlogPage2.tsx", "utf8");
    expect(legacy).not.toContain("MOCK_BLOG_POSTS");
    expect(legacy).toContain("<BlogIndexPage />");
  });
  it("does not invent publication dates on a city page", () => {
    const page = readFileSync("src/pages/lead-pipe/PagePlombEauCity.tsx", "utf8");
    expect(page).not.toContain("getFullYear() + 1");
    expect(page).not.toContain("datePublished: new Date()");
  });
  it("labels historic pricing without changing its year or amounts", () => {
    render(<ArticleContentWithVisuals slug="pavage-asphalte-laval-entree-garage" html="<p>Prix en 2024 : 7 $ à 15 $.</p>" />);
    expect(screen.getByLabelText("Contexte des prix")).toHaveTextContent("ne constituent pas une estimation actuelle");
    expect(screen.getByText("Prix en 2024 : 7 $ à 15 $.")).toBeInTheDocument();
  });

  it("flags a stored guide title only once its year is over, without relabelling it", () => {
    const jan2027 = new Date("2027-01-01T14:00:00Z");
    expect(pastEditionYear("Coût refaire toiture Québec 2026 — Prix réels", jan2027)).toBe(2026);
    expect(pastEditionYear("Prix Thermopompe Québec 2024 - Guide Complet 2026", jan2027)).toBe(2026);
    expect(pastEditionYear("Subvention fenêtres Québec : 300 $ par fenêtre", jan2027)).toBeUndefined();
    expect(pastEditionYear("Compatibilité propriétaire-entrepreneur en 2027", jan2027)).toBeUndefined();
    // Still 2026 in Québec a few hours before the new year.
    expect(pastEditionYear("Prix Plombier Montréal 2026", new Date("2027-01-01T03:00:00Z"))).toBeUndefined();
    expect(pastEditionNotice(2026)).toContain("repères de 2026");
    expect(pastEditionNotice(2026, "en")).toContain("2026 reference figures");
  });

  it("shows the reference-year notice on a dated article and leaves its text and other articles alone", () => {
    const { unmount } = render(<ArticleContentWithVisuals slug="cout-refaire-toiture-quebec-2026" title="Combien coûte refaire une toiture au Québec en 2020" html="<p>Entre 8 000 $ et 15 000 $.</p>" />);
    expect(screen.getByLabelText("Année de référence")).toHaveTextContent("repères de 2020");
    expect(screen.getByText("Entre 8 000 $ et 15 000 $.")).toBeInTheDocument();
    unmount();
    render(<ArticleContentWithVisuals slug="guide-sans-annee" title="Rénovation de cuisine à Laval : guide complet" html="<p>Texte.</p>" />);
    expect(screen.queryByLabelText("Année de référence")).toBeNull();
  });

  it("keeps real dates: publication, program rules and revision labels are not shifted to 2027", () => {
    const read = (path: string) => readFileSync(path, "utf8");
    expect(read("src/pages/articles/PageBadgesConsommateur2026.tsx")).toContain('const PUBLISHED = "2026-05-31"');
    expect(read("src/lib/grantCalculator2026.ts")).toContain("Depuis le 1er octobre 2026");
    expect(read("src/lib/grantCalculator2026.ts")).not.toMatch(/1er octobre 2027|octobre 2027/);
    expect(read("src/pages/calculators/PageSubventionCalculator.tsx")).toContain("vérifié le 29 décembre 2026");
    expect(read("src/components/impact-counter/SectionHomeCounterImpactIA.tsx")).toContain("janvier 2026");
    const prerender = read("scripts/prerender-grant-pages.ts");
    expect(prerender).toContain("formatEditorialDate(EDITORIAL_REVISIONS[path])");
    expect(prerender).not.toContain("Novembre 2026");
    expect(formatEditorialDate(EDITORIAL_REVISIONS["/subventions/fenetres-portes-patio"])).toBe("29 décembre 2026");
    expect(Object.values(EDITORIAL_REVISIONS).every(date => date <= "2026-12-29")).toBe(true);
  });
});
