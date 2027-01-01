import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AUDIENCE_LANDING_COPY, AUDIENCE_LANDING_ORDER, AUDIENCE_LANDING_PATHS, audienceLandingHref } from "../../src/seo/audienceLandings.ts";
import { audienceLandingHeading, audienceLandingHreflang, audienceLandingJsonLd, audienceLandingMarkdown, audienceLandingRoutes, renderAudienceLandingSnapshot } from "../../src/seo/audienceLandingsSeo.ts";
const root = new URL("../../", import.meta.url);
const file = path => readFileSync(new URL(path, root), "utf8");
const index = file("index.html")
  .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
  .replace(/<div id="root">[\s\S]*?<\/main>\s*<\/div>/, '<div id="root"></div>');
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

test("ten routes: five landings, two languages, expected paths, no duplicate", () => {
  const paths = audienceLandingRoutes().map(r => r.path);
  assert.deepEqual(paths, [
    "/entrepreneurs/sans-leads", "/en/contractors/no-leads",
    "/entrepreneurs/modele-rendez-vous", "/en/contractors/appointment-model",
    "/proprietaires/anticiper-les-besoins", "/en/homeowners/anticipate-your-needs",
    "/entrepreneurs/pourquoi-un-profil", "/en/contractors/why-a-profile",
    "/entrepreneurs/sans-changer", "/en/contractors/keep-your-tools",
    "/entrepreneurs/recycler-demandes", "/en/contractors/redirect-requests",
  ]);
  assert.equal(new Set(paths).size, 12);
});

for (const { id, lang, path } of audienceLandingRoutes()) {
  test(path + ": readable without JS, self canonical, reciprocal hreflang, FAQ schema equals visible FAQ", () => {
    const html = renderAudienceLandingSnapshot(index, id, lang), c = AUDIENCE_LANDING_COPY[id][lang];
    assert.match(html, new RegExp('<html lang="' + lang + '-CA">'));
    assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
    assert.ok(html.includes('rel="canonical" href="https://unpro.ca' + path + '"'));
    assert.equal((html.match(/<h1>/g) || []).length, 1);
    assert.ok(html.includes("<h1>" + esc(audienceLandingHeading(id, lang)) + "</h1>"));
    assert.ok(html.includes("<title>" + esc(c.title) + "</title>"));
    for (const l of audienceLandingHreflang(id)) assert.ok(html.includes('rel="alternate" hreflang="' + l.hreflang + '" href="' + l.href + '"'));
    for (const [q, a] of c.faq) { assert.ok(html.includes(esc(q)), q); assert.ok(html.includes(esc(a)), q); }
    for (const action of [c.primary, c.secondary].filter(Boolean)) assert.ok(html.includes('href="' + esc(audienceLandingHref(id, action.to, lang)) + '"'));
    for (const r of c.related) assert.ok(html.includes('href="' + r.path + '"'));
    const schemas = audienceLandingJsonLd(id, lang);
    assert.deepEqual(schemas.map(s => s["@type"]), ["WebPage", "BreadcrumbList", "FAQPage"]);
    assert.deepEqual(schemas[2].mainEntity.map(f => [f.name, f.acceptedAnswer.text]), c.faq);
    assert.equal(schemas[0].url, "https://unpro.ca" + path);
    assert.ok(audienceLandingMarkdown(id, lang).includes("URL: https://unpro.ca" + path));
    if (c.intro) for (const i of [c.intro.title, ...c.intro.items, c.intro.close]) assert.ok(html.includes(esc(i)), i);
    if (c.terms) assert.ok(html.includes(esc(c.terms.text) + ' <a href="' + c.terms.path + '">'), "terms");
    if (c.pillars) for (const i of c.pillars.items) assert.ok(html.includes(esc(i.text)), i.abbr);
    assert.ok(!html.includes('id="unpro-static-help"'));
  });
}

test("unique titles, descriptions and headings; descriptions fit a result snippet", () => {
  const all = audienceLandingRoutes().map(({ id, lang }) => ({ c: AUDIENCE_LANDING_COPY[id][lang], h: audienceLandingHeading(id, lang) }));
  for (const key of ["title", "description"]) assert.equal(new Set(all.map(x => x.c[key])).size, 12, key);
  assert.equal(new Set(all.map(x => x.h)).size, 12);
  for (const { c } of all) assert.ok(c.description.length <= 170, c.description.length + " " + c.title);
});

test("calls to action use existing journeys only; related links exist in the router or route data", () => {
  const router = file("src/app/router.tsx");
  for (const p of ["/croissance", "/en/croissance", "/entrepreneurs/activation-350", "/conversation", "/signup", "/entrepreneurs/profil", "/scan-ia", "/entrepreneur/devis-personnalise", "/pro/recycler-un-lead", "/conditions"]) assert.ok(router.includes('path="' + p + '"'), p);
  assert.equal(audienceLandingHref("noLeads", "growth", "en"), "/en/croissance?utm_source=landing_no_leads&utm_medium=organic");
  assert.equal(audienceLandingHref("appointmentModel", "activation", "fr"), "/entrepreneurs/activation-350?lang=fr&utm_source=landing_appointment_model&utm_medium=organic");
  assert.equal(audienceLandingHref("anticipate", "clara", "en"), "/conversation?lang=en&utm_source=landing_anticipate&utm_medium=organic");
  const known = [router, file("src/data/adAlternatives.ts"), file("src/seo/contractorMarketingGuides.ts"), JSON.stringify(AUDIENCE_LANDING_PATHS)].join("\n");
  for (const { id, lang } of audienceLandingRoutes()) for (const r of AUDIENCE_LANDING_COPY[id][lang].related) {
    const slug = r.path.startsWith("/alternatives/") || r.path.startsWith("/en/alternatives/") ? r.path.split("/").pop() : r.path;
    assert.ok(known.includes(slug), r.path);
  }
});

test("registered once in router, sitemap source, prerender, corpus and inbound links", () => {
  const count = (text, needle) => text.split(needle).length - 1;
  assert.equal(count(file("src/app/router.tsx"), "<PageAudienceLanding "), 1);
  assert.equal(count(file("scripts/generate-sitemaps.ts"), "audienceLandingRoutes().map"), 1);
  assert.equal(count(file("scripts/generate-sitemaps.ts"), "audienceLandingMarkdown(id, lang)"), 1);
  assert.equal(count(file("scripts/prerender-grant-pages.ts"), "renderAudienceLandingSnapshot(index, id, lang)"), 1);
  assert.ok(file("src/pages/entrepreneur/PageEntrepreneursLanding.tsx").includes('(["noLeads", "appointmentModel", "whyProfile", "noSwitch"] as const)'));
  assert.ok(file("src/pages/PagePasseportMaison.tsx").includes('to="/proprietaires/anticiper-les-besoins"'));
  const llms = file("public/llms.txt");
  for (const { path } of audienceLandingRoutes()) assert.ok(llms.includes("https://unpro.ca" + path), path);
  assert.deepEqual(AUDIENCE_LANDING_ORDER, ["noLeads", "appointmentModel", "anticipate", "whyProfile", "noSwitch", "recycleLeads"]);
});
