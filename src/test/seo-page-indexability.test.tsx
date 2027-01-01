import { render, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { isSitemapEligibleSeoPage } from "@/seo/sitemapSources";

const state = vi.hoisted(() => ({ page: null as any, error: false }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: state.page, isLoading: false, isError: state.error }) }));
vi.mock("@/layouts/MainLayout", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/contexts/AlexVoiceContext", () => ({ useAlexVoice: () => ({ openAlex: vi.fn() }) }));
vi.mock("@/components/growth/ContractorLandingCta", () => ({ default: () => null }));
import SeoPageRenderer from "@/pages/seo/SeoPageRenderer";

const valid = { slug: "toiture-laval", updated_at: null, title: "Toiture à Laval", meta_description: "Préparer des travaux de toiture à Laval.", h1: "Toiture à Laval", body_md: "Un contenu utile. ".repeat(100), status: "published", is_published: true };
afterEach(() => { cleanup(); state.error = false; });
async function show(page: any, robots: string, error = false) {
  state.page = page;
  state.error = error;
  render(<HelmetProvider><MemoryRouter><SeoPageRenderer /></MemoryRouter></HelmetProvider>);
  await waitFor(() => expect(document.head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe(robots));
}
describe("/s/ shares the sitemap eligibility rule", () => {
  it("keeps a valid published page indexable with its own canonical", async () => {
    expect(isSitemapEligibleSeoPage(valid)).toBe(true);
    await show(valid, "index, follow");
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://unpro.ca/s/toiture-laval");
  });
  it.each([
    { body_md: "Texte mince" }, { h1: null }, { meta_description: "" }, { slug: "test-toiture" },
  ])("does not index a row excluded from the sitemap: %j", async patch => {
    const page = { ...valid, ...patch };
    expect(isSitemapEligibleSeoPage(page)).toBe(false);
    await show(page, "noindex, follow");
  });
  it("does not index a page not ready for publication", async () => { await show({ ...valid, status: "draft" }, "noindex, follow"); });
  it("does not index a missing page", async () => { await show(null, "noindex, follow"); });
  it("does not index stale data after a failed read", async () => { await show(valid, "noindex, follow", true); });
});