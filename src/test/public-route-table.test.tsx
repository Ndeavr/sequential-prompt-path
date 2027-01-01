/**
 * Routage public — table de routes RÉELLE de l'application (AppRouter), classée par
 * l'algorithme de React Router (matchRoutes), sans table recopiée dans le test.
 *
 * Garanties : une page marketing statique n'est jamais captée par une route dynamique
 * (/entrepreneurs/:slug, /:city/:type, /:city/:type/:problem, /:affiliateSlug); les fiches et
 * parcours réels gardent leur route; une adresse inconnue n'affiche jamais une fiche d'entreprise.
 */
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { createRoutesFromElements, matchRoutes, MemoryRouter, Route, Routes, type RouteObject } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { beforeEach, describe, expect, it, vi } from "vitest";

const contractorBySlug = vi.hoisted(() => ({ rows: {} as Record<string, { id: string; business_name: string; slug: string }>, fail: false }));
vi.mock("@/integrations/supabase/client", () => {
  const table = (name: string) => {
    let slug = "";
    const q: Record<string, (...args: never[]) => unknown> = {
      select: () => q, eq: (column: string, value: string) => { if (column === "slug") slug = value; return q; },
      gte: () => q, order: () => q, limit: () => Promise.resolve({ data: [], error: null }),
      maybeSingle: () => contractorBySlug.fail ? Promise.reject(new Error("network")) : Promise.resolve({ data: name === "contractors" ? contractorBySlug.rows[slug] ?? null : null, error: null }),
    };
    return q;
  };
  return { supabase: { from: vi.fn(table), rpc: vi.fn(() => Promise.resolve({ data: false, error: null })), functions: { invoke: vi.fn() }, auth: { getSession: vi.fn(() => Promise.resolve({ data: { session: null } })), onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })) } } };
});
vi.mock("@/layouts/MainLayout", () => ({ default: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/pages/NotFound", () => ({ default: () => <div data-testid="not-found">Page introuvable</div> }));

import { AppRouter } from "@/app/router";
import PageHomeownerBookingFunnel from "@/pages/homeowner/PageHomeownerBookingFunnel";
import { AUDIENCE_LANDING_ORDER, AUDIENCE_LANDING_PATHS } from "@/seo/audienceLandings";
import { MARKETING_GUIDE_PATHS } from "@/seo/contractorMarketingGuides";
import { buildPropertyTypeCityPage, buildPropertyTypeProblemPage } from "@/seo/services/propertyTypeContentService";

function findRoutes(node: ReactNode): ReactElement | null {
  for (const child of Children.toArray(node)) {
    if (!isValidElement(child)) continue;
    if (child.type === Routes) return child;
    const nested = findRoutes((child.props as { children?: ReactNode }).children);
    if (nested) return nested;
  }
  return null;
}
const routesElement = findRoutes(AppRouter());
const routes: RouteObject[] = createRoutesFromElements((routesElement!.props as { children: ReactNode }).children);
const matched = (path: string) => matchRoutes(routes, path)?.at(-1)?.route;
/** Props du composant de page, sous son éventuel <Suspense>. */
const pageProps = (route: RouteObject | undefined) => {
  let el = route?.element as ReactElement | undefined;
  while (el && isValidElement(el) && (el.props as { fallback?: unknown }).fallback !== undefined) el = Children.toArray((el.props as { children?: ReactNode }).children).find(isValidElement) as ReactElement | undefined;
  return (el?.props ?? {}) as Record<string, unknown>;
};
const DYNAMIC = ["/entrepreneurs/:slug", "/entrepreneur/:slug", "/:city/:type", "/:city/:type/:problem", "/:affiliateSlug", "*"];
const staticPaths = routes.map(r => r.path ?? "").filter(p => p.startsWith("/") && !/[:*]/.test(p));

describe("table de routes publique", () => {
  it("lit la vraie table : plus de mille routes, dont les routes dynamiques concurrentes", () => {
    expect(routes.length).toBeGreaterThan(1000);
    for (const p of DYNAMIC) expect(routes.filter(r => r.path === p), p).toHaveLength(1);
  });

  it("les 12 pages d'entrée FR/EN résolvent vers le gabarit marketing, avec la bonne page et la bonne langue", () => {
    const paths = AUDIENCE_LANDING_ORDER.flatMap(id => (["fr", "en"] as const).map(lang => ({ id, lang, path: AUDIENCE_LANDING_PATHS[id][lang] })));
    expect(paths.map(p => p.path)).toEqual([
      "/entrepreneurs/sans-leads", "/en/contractors/no-leads", "/entrepreneurs/modele-rendez-vous", "/en/contractors/appointment-model",
      "/proprietaires/anticiper-les-besoins", "/en/homeowners/anticipate-your-needs", "/entrepreneurs/pourquoi-un-profil", "/en/contractors/why-a-profile",
      "/entrepreneurs/sans-changer", "/en/contractors/keep-your-tools",
      "/entrepreneurs/recycler-demandes", "/en/contractors/redirect-requests",
    ]);
    for (const { id, lang, path } of paths) for (const url of [path, path + "/"]) {
      const route = matched(url);
      expect(route?.path, url).toBe(path);
      expect(pageProps(route), url).toMatchObject({ landing: id, lang });
    }
  });

  it("aucune route statique n'est masquée par une route dynamique, et aucune n'est déclarée deux fois", () => {
    expect(staticPaths.length).toBeGreaterThan(800);
    const masked = staticPaths.filter(p => matched(p)?.path !== p);
    expect(masked).toEqual([]);
    const seen = new Set<string>(), twice = staticPaths.filter(p => seen.has(p) || !seen.add(p));
    expect(twice.filter(p => /^\/(entrepreneurs?|proprietaires|en\/(contractors|homeowners))\//.test(p))).toEqual([]);
  });

  it("les autres pages FR/EN récentes sous les mêmes préfixes gardent leur propre route", () => {
    const guides = Object.values(MARKETING_GUIDE_PATHS).flatMap(p => [p.fr, p.en]);
    const others = ["/entrepreneurs/activation-350", "/entrepreneurs/profil", "/entrepreneurs/affiliation", "/entrepreneurs/rendez-vous-intelligents", "/en/more-contracts", "/croissance", "/en/croissance", "/scan-ia", "/conversation", "/entrepreneur/devis-personnalise", "/entrepreneur/plan-personnalise", "/conditions"];
    for (const p of [...guides, ...others]) expect(matched(p)?.path, p).toBe(p);
    expect(guides.length).toBeGreaterThanOrEqual(8);
  });

  it("les fiches et parcours réels (ISR, La Boîte à Outils) gardent leurs routes", () => {
    expect(matched("/entrepreneurs/isolation-solution-royal")?.path).toBe("/entrepreneurs/:slug");
    expect(matched("/entrepreneurs/la-boite-a-outils")?.path).toBe("/entrepreneurs/:slug");
    expect(matched("/entrepreneur/isolation-solution-royal")?.path).toBe("/entrepreneur/:slug");
    expect(matched("/entrepreneur/la-boite-a-outils")?.path).toBe("/entrepreneur/:slug");
    expect(matched("/entrepreneur/la-boite-a-outils/reclamer")?.path).toBe("/entrepreneur/:slug/reclamer");
    expect(matched("/isolation-solution-royal")?.path).toBe("/isolation-solution-royal");
    expect(pageProps(matched("/isolation-solution-royal"))).toMatchObject({ slug: "isolation-solution-royal" });
    expect(matched("/entrepreneurs/pavage-alpha-laval")?.path).toBe("/entrepreneurs/pavage-alpha-laval");
  });

  it("une adresse inconnue sous un préfixe marketing ne produit ni page ville ni page problème", () => {
    expect(matched("/en/contractors/adresse-inconnue")?.path).toBe("/:city/:type/:problem");
    expect(buildPropertyTypeProblemPage("contractors", "en", "adresse-inconnue")).toBeNull();
    expect(buildPropertyTypeProblemPage("homeowners", "en", "adresse-inconnue")).toBeNull();
    expect(matched("/proprietaires/adresse-inconnue")?.path).toBe("/:city/:type");
    expect(buildPropertyTypeCityPage("adresse-inconnue", "proprietaires")).toBeNull();
    expect(matched("/entrepreneurs/adresse-inconnue")?.path).toBe("/entrepreneurs/:slug");
  });
});

describe("/entrepreneurs/:slug — jamais de fiche déduite de l'adresse", () => {
  const show = (slug: string) => render(<HelmetProvider><MemoryRouter initialEntries={["/entrepreneurs/" + slug]}><Routes><Route path="/entrepreneurs/:slug" element={<PageHomeownerBookingFunnel />} /></Routes></MemoryRouter></HelmetProvider>);
  beforeEach(() => { contractorBySlug.rows = {}; contractorBySlug.fail = false; sessionStorage.clear(); });

  it.each(["pourquoi-un-profil", "sans-changer", "adresse-inconnue"])("slug sans entreprise (%s) : page de repli, aucun nom, aucune note, aucun parcours", async slug => {
    show(slug);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    await waitFor(() => expect(screen.getByTestId("not-found")).toBeTruthy());
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(document.body.textContent).not.toMatch(/évaluation gratuite|4\.9|300\+|Vérifié|Votre adresse|Pourquoi Un Profil|pourquoi un profil/i);
  });

  it("recherche impossible : page de repli, pas de fiche", async () => {
    contractorBySlug.fail = true;
    show("entreprise-quelconque");
    await waitFor(() => expect(screen.getByTestId("not-found")).toBeTruthy());
    expect(document.body.textContent).not.toMatch(/évaluation gratuite|entreprise quelconque/i);
  });

  it("Isolation Solution Royal : le parcours réel s'affiche immédiatement, inchangé", () => {
    show("isolation-solution-royal");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Obtenez votre évaluation gratuite avec Isolation Solution Royal");
    expect(screen.getByText("Votre adresse")).toBeTruthy();
    expect(screen.getByText("Dessert Laval, Montréal, Rive-Nord et Lanaudière.")).toBeTruthy();
    expect(screen.queryByTestId("not-found")).toBeNull();
  });

  it("entreprise réelle hors liste approuvée : nom public approuvé de la fiche, sans la note ni le territoire d'une autre entreprise", async () => {
    contractorBySlug.rows["la-boite-a-outils"] = { id: "c1", business_name: "La Boîte à Outils", slug: "la-boite-a-outils" };
    contractorBySlug.rows["atelier-exemple"] = { id: "c2", business_name: "Atelier Exemple inc.", slug: "atelier-exemple" };
    const other = show("atelier-exemple");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Obtenez votre évaluation gratuite avec Atelier Exemple inc."));
    other.unmount();
    show("la-boite-a-outils");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Obtenez votre évaluation gratuite avec Peinture intérieure — Jean-Édouard Fanfan"));
    expect(document.body.textContent).not.toMatch(/4\.9|300\+|Vérifié|Dessert Laval/);
    expect(screen.getByText("Votre adresse")).toBeTruthy();
  });
});
