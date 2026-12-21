/**
 * Crawlable SEO snapshots for the public UNPRO grant calculator routes.
 * Runs locally after Vite build, no Lovable credits, no service calls.
 *
 * The static HTML includes useful text even without JavaScript. When JS
 * loads, React's createRoot replaces the snapshot with the full calculator.
 */
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { GRANT_SEO_PAGES, GRANT_SOURCES, GRANT_WORKS } from "../src/lib/grantCalculator2026";
import { ATTIC_ROUTES, type AtticGuideKind } from "../src/data/atticGuides";
import { renderAtticSnapshot } from "../src/lib/atticSeo";
import { GROWTH_SEO, growthSeoSnapshot } from "../src/data/growthSeo";
import { PREVISIONS_PATHS, renderPrevisionsSnapshot } from "../src/features/previsions/lib/seo";
import { AD_ALTERNATIVES } from "../src/data/adAlternatives";
import { renderAdAlternativeSnapshot } from "../src/lib/adAlternativesSeo";
import { LOCAL_CONTRACT_GUIDES } from "../src/data/localContracts";
import { renderLocalContractSnapshot } from "../src/lib/localContractsSeo";

const root = resolve(process.env.GRANT_PRERENDER_DIR || "dist");
const index = readFileSync(join(root, "index.html"), "utf8");
for (const path of PREVISIONS_PATHS) {
  const citySlug = path.split('/')[2];
  const html = renderPrevisionsSnapshot(index, citySlug);
  if (!html.includes('FAQPage') || !html.includes(`rel="canonical" href="https://unpro.ca${path}"`)) {
    throw new Error(`Invalid climate snapshot: ${path}`);
  }
  const dir = join(root, path.slice(1)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html, 'utf8');
  process.stdout.write(`[previsions-seo] ${path} generated\n`);
}
for (const lang of ['fr', 'en'] as const) {
  const dir = join(root, GROWTH_SEO[lang].path.slice(1)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), growthSeoSnapshot(index, lang), 'utf8');
  process.stdout.write(`[growth-seo] ${GROWTH_SEO[lang].path} generated\n`);
}

for (const page of AD_ALTERNATIVES) {
  const html = renderAdAlternativeSnapshot(index, page);
  if (!html.includes(`rel="canonical" href="https://unpro.ca${page.path}"`) || !html.includes(`href="https://unpro.ca${page.alternate}"`) || !html.includes('"@type":"Article"')) {
    throw new Error(`Invalid alternatives snapshot: ${page.path}`);
  }
  const dir = join(root, page.path.slice(1)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html, 'utf8');
  process.stdout.write(`[alternatives-seo] ${page.path} generated\n`);
}

for (const guide of LOCAL_CONTRACT_GUIDES) {
  const html = renderLocalContractSnapshot(index, guide);
  if (!html.includes(`rel="canonical" href="https://unpro.ca${guide.path}"`) || !html.includes(`href="https://unpro.ca${guide.alternate}"`) || !html.includes('"@type":"Article"') || !guide.plan.every(step => html.includes(step.slice(0, 20)))) {
    throw new Error(`Invalid local contracts snapshot: ${guide.path}`);
  }
  const dir = join(root, guide.path.slice(1)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html, 'utf8');
  process.stdout.write(`[local-contracts-seo] ${guide.path} generated\n`);
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const routes = [
  { path: "/calculateur-subventions", key: "calculateur-subventions" },
  ...GRANT_WORKS.filter(work => work.id !== "toit").map((work) => ({
    path: work.page,
    key: work.page.split("/").at(-1) ?? "",
  })),
];

for (const { path, key } of routes) {
  const content = GRANT_SEO_PAGES[key];
  if (!content) throw new Error(`No grant content for ${path}`);
  const url = `https://unpro.ca${path}`;
  const title = escapeHtml(content.title);
  const description = escapeHtml(content.description);
  const faqHtml = content.faq.map(f => `<section><h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p></section>`).join("\n");
  const renoclimatLink = key !== "renoclimat" ? '<li><a href="/subventions/renoclimat">Calculateur Rénoclimat</a></li>' : "";
  const routeLinks = renoclimatLink + GRANT_WORKS.map(w => `<li><a href="${w.page}">${escapeHtml(w.label)}</a></li>`).join("\n");
  const sourceLinks = Object.entries(GRANT_SOURCES).map(([name, href]) => `<li><a href="${href}">${escapeHtml(name === "calculateurOfficiel" ? "Télécharger le calculateur officiel Rénoclimat (Excel)" : name)}</a></li>`).join("\n");
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org", "@type": "WebPage", name: content.title, url,
    description: content.description, inLanguage: "fr-CA",
    isPartOf: { "@type": "WebSite", name: "UNPRO", url: "https://unpro.ca/" },
  }).replace(/</g, "\\u003c");
  const staticBody = `<main aria-label="Calculateur et informations sur les subventions de rénovation au Québec">
    <header><p>UNPRO · Outil de rénovation énergétique gratuit · Québec · Novembre 2026</p><h1>${escapeHtml(content.h1)}</h1>
      <p>${escapeHtml(content.intro)}</p><p>Estimation indicative seulement. UNPRO n'est affiliée ni au gouvernement du Québec ni à Hydro-Québec.</p></header>
    <section><h2>Estimer les aides disponibles</h2><p>Le calculateur interactif est disponible lorsque JavaScript est activé.</p></section>
    <section><h2>Questions fréquentes</h2>${faqHtml}</section>
    <nav aria-label="Guides sur les subventions"><h2>Autres aides financières</h2><ul>${routeLinks}</ul></nav>
    <footer><h2>Sources officielles</h2><ul>${sourceLinks}</ul></footer>
  </main>`;

  const html = index
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/<meta data-static-head name="description"[^>]*>/, `<meta data-static-head name="description" content="${description}" />`)
    .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
    .replace(/<meta data-static-head property="og:title"[^>]*>/, `<meta data-static-head property="og:title" content="${title}" />`)
    .replace(/<meta data-static-head property="og:description"[^>]*>/, `<meta data-static-head property="og:description" content="${description}" />`)
    .replace(/<meta data-static-head property="og:url"[^>]*>/, `<meta data-static-head property="og:url" content="${url}" />`)
    .replace('<div id="root"></div>', `<div id="root">${staticBody}</div>`)
    .replace('</head>', `  <link data-static-head rel="canonical" href="${url}" />\n  <script type="application/ld+json">${jsonLd}</script>\n  </head>`);
  if (!html.includes('<main aria-label="Calculateur') || !html.includes(`rel="canonical" href="${url}"`)) {
    throw new Error(`Invalid SEO snapshot for ${path}`);
  }
  const outdir = join(root, path.slice(1));
  mkdirSync(outdir, { recursive: true });
  writeFileSync(join(outdir, "index.html"), html, "utf8");
  process.stdout.write(`[grants-seo] ${path} generated\n`);
}

for (const kind of Object.keys(ATTIC_ROUTES) as AtticGuideKind[]) {
  for (const lang of ["fr", "en"] as const) {
    const path = ATTIC_ROUTES[kind][lang], html = renderAtticSnapshot(index, kind, lang);
    if (!html.includes("FAQPage") || !html.includes(`href="https://unpro.ca${path}"`)) throw new Error(`Invalid attic snapshot: ${path}`);
    const dir = join(root, path.slice(1)); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), html, "utf8");
    process.stdout.write(`[attic-seo] ${path} generated\n`);
  }
}
// Existing equivalent attic page and suggested short URL point to one canonical guide.
for (const path of ["/renoclimat", "/subventions/isolation-entretoit"]) {
  const dir = join(root, path.slice(1)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), `<!doctype html><html lang="fr"><head><title>Rénoclimat | UNPRO</title><link rel="canonical" href="https://unpro.ca/subventions/renoclimat" /><meta http-equiv="refresh" content="0;url=/subventions/renoclimat" /></head><body><a href="/subventions/renoclimat">Rénoclimat</a></body></html>`);
}
