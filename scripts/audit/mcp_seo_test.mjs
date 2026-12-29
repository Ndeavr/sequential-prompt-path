import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MCP_COPY, MCP_ROUTES, MCP_SOURCES } from "../../src/seo/mcpContent.ts";
import { mcpHreflang, mcpJsonLd, mcpMarkdown, renderMcpSnapshot } from "../../src/seo/mcpSeo.ts";
const root = new URL("../../", import.meta.url);
const file = path => readFileSync(new URL(path, root), "utf8");
const index = file("index.html")
  .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
  .replace(/<div id="root">[\s\S]*?<\/main>\s*<\/div>/, '<div id="root"></div>');

for (const lang of ["fr", "en"]) {
  test(lang + ": content is rendered without JS, unique canonical and language tags", () => {
    const html = renderMcpSnapshot(index, lang), c = MCP_COPY[lang];
    assert.match(html, new RegExp('<html lang="' + lang + '-CA">'));
    assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
    assert.ok(html.includes('href="https://unpro.ca' + MCP_ROUTES[lang] + '"'));
    assert.equal((html.match(/<h1>/g) || []).length, 1);
    assert.ok(html.includes(c.h1));
    assert.ok(html.includes(c.state));
    assert.ok(html.includes('href="/conversation?utm_source=mcp_page&amp;utm_medium=organic&amp;lang=' + lang + '"'));
    assert.ok(html.includes('href="/entrepreneurs?utm_source=mcp_page&amp;utm_medium=organic&amp;lang=' + lang + '"'));
    for (const s of [c.definition, c.example, c.owner, c.pro, c.security, c.tech]) assert.ok(html.includes(s.title.replace(/&/g, "&amp;")), s.title);
    for (const question of c.faq) assert.ok(html.includes(question.q.replace(/&/g, "&amp;")), question.q);
    assert.ok(html.includes('data-rh="true" type="application/ld+json"'));
    assert.ok(html.includes('rel="alternate" hreflang="fr-CA" href="https://unpro.ca/mcp"'));
    assert.ok(html.includes('rel="alternate" hreflang="en-CA" href="https://unpro.ca/en/mcp"'));
    assert.ok(html.includes('rel="alternate" hreflang="x-default" href="https://unpro.ca/mcp"'));
    assert.ok(!html.includes('id="unpro-static-help"'));
  });
  test(lang + ": FAQ schema exactly matches visible FAQ and cites official docs", () => {
    const schemas = mcpJsonLd(lang), c = MCP_COPY[lang];
    const faq = schemas.find(s => s["@type"] === "FAQPage");
    assert.deepEqual(faq.mainEntity.map(f => ({ q: f.name, a: f.acceptedAnswer.text })), c.faq);
    const article = schemas.find(s => s["@type"] === "Article");
    assert.equal(article.mainEntityOfPage, "https://unpro.ca" + MCP_ROUTES[lang]);
    assert.deepEqual(article.citation, MCP_SOURCES.map(s => s.url));
  });
  test(lang + ": AI corpus describes actual development status and uses canonical URL", () => {
    const corpus = mcpMarkdown(lang);
    assert.ok(corpus.includes(MCP_COPY[lang].state));
    assert.ok(corpus.includes("https://unpro.ca" + MCP_ROUTES[lang]));
    assert.ok(corpus.includes(MCP_COPY[lang].faq[2].a));
  });
}
test("paired routes, static prerender, sitemap, corpus and established CTAs", () => {
  assert.equal(mcpHreflang().length, 3);
  const router = file("src/app/router.tsx");
  for (const path of Object.values(MCP_ROUTES)) assert.ok(router.includes('path="' + path + '"'));
  assert.ok(file("scripts/prerender-grant-pages.ts").includes("renderMcpSnapshot(index, lang)"));
  const sitemap = file("scripts/generate-sitemaps.ts");
  assert.ok(sitemap.includes("Object.values(MCP_ROUTES)"));
  assert.ok(sitemap.includes('mcpMarkdown("fr"), "", mcpMarkdown("en")'));
  assert.ok(file("src/pages/marketing/PageVisibiliteIA.tsx").includes('href="/mcp"'));
  assert.ok(file("src/pages/entrepreneur/PageEntrepreneursLanding.tsx").includes('fr ? "/mcp" : "/en/mcp"'));
  const page = file("src/pages/marketing/PageMcp.tsx");
  assert.ok(page.includes('mcpActionHref("/conversation", lang)'));
  assert.ok(page.includes('mcpActionHref("/entrepreneurs", lang)'));
  assert.match(page, /<details key=\{f.q\}/);
});
test("snapshot fails closed without empty root; no generated file edits", () => {
  assert.throws(() => renderMcpSnapshot("<html><head></head><body></body></html>", "fr"));
});
