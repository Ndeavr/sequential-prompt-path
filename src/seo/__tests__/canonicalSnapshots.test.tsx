import type { ReactNode } from "react";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanup, render, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { afterEach, describe, expect, it, vi } from "vitest";
import PageHomeLight from "@/pages/PageHomeLight";
import { ATTIC_ROUTES } from "@/data/atticGuides";
import { GROWTH_SEO } from "@/data/growthSeo";
import { PREVISIONS_PATHS } from "@/features/previsions/lib/seo";
import { GRANT_WORKS } from "@/lib/grantCalculator2026";

vi.mock("@/components/ui/LanguageToggle", () => ({ useLanguage: () => ({ lang: "fr" }) }));
vi.mock("@/layouts/MainLayout", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/features/alex", () => ({ AlexProvider: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/home-light/HeroHomeownerLight", () => ({ default: () => null }));
vi.mock("@/components/home-light/HomeLightSections", () => ({ SectionMatchingPaths: () => null }));
vi.mock("@/components/home-light/SectionProjectInspiration", () => ({ default: () => null }));
vi.mock("@/utils/trackCopilotEvent", () => ({ trackCopilotEvent: vi.fn() }));

const template = readFileSync("index.html", "utf8");
const aliases = ["/renoclimat", "/subventions/isolation-entretoit"];
const paths = [...new Set([
  ...PREVISIONS_PATHS,
  ...Object.values(GROWTH_SEO).map(page => page.path),
  "/calculateur-subventions",
  ...GRANT_WORKS.filter(work => work.id !== "toit").map(work => work.page),
  ...Object.values(ATTIC_ROUTES).flatMap(routes => [routes.fr, routes.en]),
  ...aliases,
])];
const temporaryDirectories: string[] = [];

afterEach(() => {
  cleanup();
  document.head.innerHTML = "";
  vi.unstubAllEnvs();
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("route-owned canonical URLs", () => {
  it("leaves the shared shell neutral and renders one canonical on the actual homepage", async () => {
    const shell = new DOMParser().parseFromString(template, "text/html");
    expect(shell.querySelectorAll('link[rel="canonical"]')).toHaveLength(0);
    document.head.innerHTML = shell.head.innerHTML;

    render(<HelmetProvider><PageHomeLight /></HelmetProvider>);

    await waitFor(() => {
      const links = document.querySelectorAll('link[rel="canonical"]');
      expect(links).toHaveLength(1);
      expect(links[0].getAttribute("href")).toBe("https://unpro.ca/");
    });
  });

  it.each([false, true])("prerenders every existing route with one correct canonical (legacy shell: %s)", async legacy => {
    const directory = mkdtempSync(join(tmpdir(), "unpro-seo-canonical-"));
    temporaryDirectories.push(directory);
    writeFileSync(join(directory, "index.html"), legacy
      ? template.replace("</head>", '<link data-static-head rel="canonical" href="https://unpro.ca/" /></head>')
      : template);
    vi.stubEnv("GRANT_PRERENDER_DIR", directory);
    vi.resetModules();

    await import("../../../scripts/prerender-grant-pages");

    for (const path of paths) {
      const html = readFileSync(join(directory, path.slice(1), "index.html"), "utf8");
      const doc = new DOMParser().parseFromString(html, "text/html");
      const links = doc.querySelectorAll('link[rel="canonical"]');
      expect(links, path).toHaveLength(1);
      expect(links[0].getAttribute("href"), path).toBe(`https://unpro.ca${aliases.includes(path) ? "/subventions/renoclimat" : path}`);
      if (aliases.includes(path)) {
        expect(doc.querySelector('meta[http-equiv="refresh"]')?.getAttribute("content")).toBe("0;url=/subventions/renoclimat");
      } else {
        expect(doc.querySelector("main h1")?.textContent, path).toBeTruthy();
        expect(doc.querySelector('script[type="module"]'), path).not.toBeNull();
        for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
          expect(() => JSON.parse(script.textContent || ""), path).not.toThrow();
        }
      }
    }
  });
});
