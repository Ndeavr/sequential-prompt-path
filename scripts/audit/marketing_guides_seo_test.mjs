import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARKETING_GUIDE_ORDER, MARKETING_GUIDE_PATHS } from "../../src/seo/contractorMarketingGuides.ts";
import { marketingGuideHreflang, marketingGuideJsonLd, marketingGuideMarkdown, marketingGuideRoutes, marketingGuideSummary, renderMarketingGuideSnapshot } from "../../src/seo/contractorMarketingSeo.ts";
const root = new URL("../../", import.meta.url);
const file = path => readFileSync(new URL(path, root), "utf8");
const index = file("index.html")
  .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
  .replace(/<div id="root">[\s\S]*?<\/main>\s*<\/div>/, '<div id="root"></div>');
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

test("ten routes: five guides, two languages, expected slugs, no duplicate", () => {
  const paths = marketingGuideRoutes().map(r => r.path);
  assert.equal(paths.length, 10);
  assert.equal(new Set(paths).size, 10);
  assert.deepEqual(MARKETING_GUIDE_ORDER, ["roas", "cpa", "cac", "roi", "conversion"]);
  assert.equal(MARKETING_GUIDE_PATHS.conversion.fr, "/entrepreneurs/marketing/taux-de-conversion");
  assert.equal(MARKETING_GUIDE_PATHS.conversion.en, "/en/contractors/marketing/conversion-rate");
  for (const id of ["roas", "cpa", "cac", "roi"]) {
    assert.equal(MARKETING_GUIDE_PATHS[id].fr, "/entrepreneurs/marketing/" + id);
    assert.equal(MARKETING_GUIDE_PATHS[id].en, "/en/contractors/marketing/" + id);
  }
});

for (const { id, lang, path } of marketingGuideRoutes()) {
  test(path + ": readable without JS, self canonical, reciprocal hreflang, Article and FAQ schema", () => {
    const html = renderMarketingGuideSnapshot(index, id, lang), s = marketingGuideSummary(id, lang);
    assert.match(html, new RegExp('<html lang="' + lang + '-CA">'));
    assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
    assert.ok(html.includes('rel="canonical" href="https://unpro.ca' + path + '"'));
    assert.equal((html.match(/<h1>/g) || []).length, 1);
    assert.ok(html.includes("<h1>" + esc(s.h1) + "</h1>"));
    assert.ok(html.includes("<title>" + esc(s.title) + "</title>"));
    assert.ok(html.includes('property="og:url" content="https://unpro.ca' + path + '"'));
    assert.ok(html.includes('property="og:type" content="article"'));
    for (const [q, a] of s.faq) { assert.ok(html.includes(esc(q)), q); assert.ok(html.includes(esc(a)), q); }
    for (const l of marketingGuideHreflang(id)) assert.ok(html.includes('rel="alternate" hreflang="' + l.hreflang + '" href="' + l.href + '"'));
    assert.equal(marketingGuideHreflang(id)[0].href, "https://unpro.ca" + MARKETING_GUIDE_PATHS[id].fr);
    assert.equal(marketingGuideHreflang(id)[1].href, "https://unpro.ca" + MARKETING_GUIDE_PATHS[id].en);
    for (const other of MARKETING_GUIDE_ORDER.filter(o => o !== id)) assert.ok(html.includes('href="' + MARKETING_GUIDE_PATHS[other][lang] + '"'));
    assert.ok(html.includes('href="' + (lang === "fr" ? "/croissance" : "/en/croissance") + '"'));
    assert.ok(html.includes('href="/entrepreneurs"'));
    const types = marketingGuideJsonLd(id, lang).map(x => x["@type"]);
    assert.deepEqual(types, ["Article", "BreadcrumbList", "FAQPage"]);
    const faq = marketingGuideJsonLd(id, lang)[2].mainEntity;
    assert.equal(faq.length, s.faq.length);
    assert.ok(faq.length >= 3 && faq.length <= 5);
    assert.ok(!/NaN|undefined/.test(html.slice(html.indexOf('<div id="root">'))));
  });
}

test("titles, descriptions and H1 are unique across the ten pages", () => {
  for (const key of ["title", "description", "h1"]) {
    const values = marketingGuideRoutes().map(r => marketingGuideSummary(r.id, r.lang)[key]);
    assert.equal(new Set(values).size, 10, key);
  }
});

test("routes, sitemap source, prerender and AI corpus are registered once", () => {
  const router = file("src/app/router.tsx"), sitemap = file("scripts/generate-sitemaps.ts"), prerender = file("scripts/prerender-grant-pages.ts");
  assert.ok(router.includes('["/entrepreneurs/marketing/roas", "/en/contractors/marketing/roas"]'));
  assert.ok(router.includes("Object.values(MARKETING_GUIDE_PATHS[guide])"));
  assert.equal((sitemap.match(/marketingGuideRoutes\(\)\.map\(\(\{ path \}\)/g) || []).length, 1);
  assert.ok(!sitemap.includes('"/entrepreneurs/marketing/roas"'));
  assert.ok(sitemap.includes("marketingGuideMarkdown(id, lang)"));
  assert.ok(prerender.includes("renderMarketingGuideSnapshot(index, id, lang)"));
  const corpus = marketingGuideRoutes().map(r => marketingGuideMarkdown(r.id, r.lang)).join("\n");
  for (const { path } of marketingGuideRoutes()) assert.ok(corpus.includes("https://unpro.ca" + path));
  const landing = file("src/pages/entrepreneur/PageEntrepreneursLanding.tsx");
  assert.ok(landing.includes('"/entrepreneurs/marketing/roas"') && landing.includes('(["cpa", "cac", "roi", "conversion"] as const).map'));
});
