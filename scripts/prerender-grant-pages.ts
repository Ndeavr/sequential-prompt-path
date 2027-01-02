/**
 * Crawlable SEO snapshots for the public UNPRO grant calculator routes.
 * Runs locally after Vite build, no Lovable credits, no service calls.
 *
 * The static HTML includes useful text even without JavaScript. When JS
 * loads, React's createRoot replaces the snapshot with the full calculator.
 */
import floridaCopy from "../src/pages/partners/florida.json";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { GRANT_SEO_PAGES, GRANT_SOURCES, GRANT_WORKS } from "../src/lib/grantCalculator2026";
import { ATTIC_ROUTES, type AtticGuideKind } from "../src/data/atticGuides";
import { renderAtticSnapshot } from "../src/lib/atticSeo";
import { GROWTH_SEO, growthSeoSnapshot } from "../src/data/growthSeo";
import { PREVISIONS_PATHS, renderPrevisionsSnapshot } from "../src/features/previsions/lib/seo";
import { AD_ALTERNATIVES } from "../src/data/adAlternatives";
import { renderAdAlternativeSnapshot } from "../src/lib/adAlternativesSeo";
import { LOCAL_CONTRACT_GUIDES, LOCAL_HUB, localContractGuidesFor } from "../src/data/localContracts";
import { renderLocalContractSnapshot } from "../src/lib/localContractsSeo";
import { scanSeoSnapshot } from "../src/features/scanIA/scanLandingCopy";
import { MCP_ROUTES } from "../src/seo/mcpContent";
import { renderMcpSnapshot } from "../src/seo/mcpSeo";
import { marketingGuideRoutes, renderMarketingGuideSnapshot } from "../src/seo/contractorMarketingSeo";
import { audienceLandingRoutes, renderAudienceLandingSnapshot } from "../src/seo/audienceLandingsSeo";
import { EDITORIAL_REVISIONS, formatEditorialDate } from "../src/seo/editorialDates";
import { ENTREPRENEURS_SEO } from "../src/seo/entrepreneursSeo";
import { CONNECT_CATALOG_PATHS, CONNECT_COPY, WIDGET_IDS, WIDGETS, embedPath, widgetSourcePath } from "../src/features/connect/widgetRegistry";
import { renderServiceLocationSnapshot, serviceLocationRoutes } from "../src/seo/serviceLocationSeo";

const root = resolve(process.env.GRANT_PRERENDER_DIR || "dist");
// Keep the public introduction in dist/index.html only. Route renderers
// insert their own content into an empty React root in this in-memory copy.
const index = readFileSync(join(root, "index.html"), "utf8")
  .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
  .replace(/<div id="root">[\s\S]*?<\/main>\s*<\/div>/, '<div id="root"></div>');
for (const lang of ["fr", "en"] as const) {
  const path = MCP_ROUTES[lang], html = renderMcpSnapshot(index, lang);
  if (!html.includes("FAQPage") || !html.includes(`rel="canonical" href="https://unpro.ca${path}"`)) throw new Error("Invalid MCP snapshot: " + path);
  const dir = join(root, path.slice(1)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html, "utf8");
  process.stdout.write(`[mcp-seo] ${path} generated\n`);
}
for (const { id, lang, path } of marketingGuideRoutes()) {
  const html = renderMarketingGuideSnapshot(index, id, lang);
  if (!html.includes("FAQPage") || !html.includes(`rel="canonical" href="https://unpro.ca${path}"`)) throw new Error("Invalid marketing guide snapshot: " + path);
  const dir = join(root, path.slice(1)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html, "utf8");
  process.stdout.write(`[marketing-guides] ${path} generated\n`);
}
for (const { id, lang, path } of audienceLandingRoutes()) {
  const html = renderAudienceLandingSnapshot(index, id, lang);
  if (!html.includes("FAQPage") || !html.includes(`rel="canonical" href="https://unpro.ca${path}"`)) throw new Error("Invalid audience landing snapshot: " + path);
  const dir = join(root, path.slice(1)); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html, "utf8");
  process.stdout.write(`[audience-landings] ${path} generated\n`);
}
{
  // Existing /services/:service/:city pages: own title, canonical and text in the first response. No sitemap entry is added here.
  const pages = serviceLocationRoutes();
  for (const { service, city, path } of pages) {
    const html = renderServiceLocationSnapshot(index, service, city);
    if (html.match(/rel="canonical"/g)?.length !== 1 || !html.includes(`rel="canonical" href="https://unpro.ca${path}"`) || !html.includes("<h1>")) throw new Error("Invalid service snapshot: " + path);
    const dir = join(root, path.slice(1)); mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), html, "utf8");
  }
  process.stdout.write(`[service-location-seo] ${pages.length} pages generated\n`);
}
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
{
  // Analyse gratuite /scan-ia : contenu générique seulement, jamais un résultat d'entreprise.
  const html = scanSeoSnapshot(index);
  if (!html.includes('"WebApplication"') || !html.includes('FAQPage') || !html.includes('rel="canonical" href="https://unpro.ca/scan-ia"')) throw new Error('Invalid scan-ia snapshot');
  const dir = join(root, 'scan-ia'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html, 'utf8');
  process.stdout.write('[scan-ia-seo] /scan-ia generated\n');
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
    <header><p>UNPRO · Outil de rénovation énergétique gratuit · Québec${EDITORIAL_REVISIONS[path] ? " · Révision\u00a0: " + formatEditorialDate(EDITORIAL_REVISIONS[path]) : ""}</p><h1>${escapeHtml(content.h1)}</h1>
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

/** Public landing pages for readers without JS. React replaces the content on mount. */
const origin = "https://unpro.ca";
const suppliers = { fr: "/fournisseurs", en: "/suppliers" };

function landing(path: string, lang: "fr" | "en", title: string, heading: string, summary: string,
  links: { path: string; navLabel: string }[], pair?: { fr: string; en: string }, florida?: { press: boolean; text: string[] }) {
  const url = origin + path;
  const locale = florida && lang === "en" ? "en-US" : lang + "-CA";
  const image = origin + "/clara-floride-2027.webp";
  const alternate = pair ? Object.entries({ ...pair, "x-default": pair.fr }).map(([key, relative]) =>
    `<link data-rh="true" rel="alternate" hreflang="${key === "x-default" ? key : key === "en" && florida ? "en-US" : key + "-CA"}" href="${origin + relative}">`).join("") : "";
  const schema = { "@context": "https://schema.org", "@type": "WebPage", url, name: title,
    ...(florida ? { image } : {}),
    ...(florida?.press ? { "@type": "NewsArticle", headline: heading, datePublished: "2026-12-24", author: { "@type": "Organization", name: "UNPRO", url: origin } } : {}),
    description: summary, inLanguage: locale, isPartOf: { "@id": origin + "/#website" } };
  const head = `<link data-rh="true" rel="canonical" href="${url}">${alternate}
    <script data-rh="true" type="application/ld+json">${JSON.stringify(schema).replace(/</g, "\\u003c")}</script>`;
  const nav = links.map(link => `<li><a href="${link.path}">${escapeHtml(link.navLabel)}</a></li>`).join("");
  const article = florida ? `<img src="${image}" width="1122" height="1402" style="max-width:100%;height:auto" alt="Clara · ${lang === "fr" ? "Floride" : "Florida"}">` +
    florida.text.map(text => `<p>${escapeHtml(text)}</p>`).join("") : `<p>${escapeHtml(summary)}</p>`;
  const body = `<main><h1>${escapeHtml(heading)}</h1>${article}<nav><ul>${nav}</ul></nav></main>`;
  const metadata: Record<string, string> = {
    description: summary, "og:title": title, "og:url": url, "og:description": summary,
    ...(florida ? { "og:image": image, "twitter:image": image, "og:image:width":"1122", "og:image:height":"1402", "og:image:type":"image/webp", "og:image:alt":"Clara · Florida 2027" } : {}),
    "og:locale": locale.replace("-", "_"), "og:locale:alternate": lang === "fr" ? (florida ? "en_US" : "en_CA") : "fr_CA",
    "twitter:title": title, "twitter:description": summary,
  };
  const html = index.replace(/<html[^>]*>/, `<html lang="${locale}">`)
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta\b[^>]*?(?:property|name)="([^"]+)"[^>]*>/g, (tag, key: string) =>
      Object.prototype.hasOwnProperty.call(metadata, key) ? tag.replace(/content="[^"]*"/, () => `content="${escapeHtml(metadata[key])}"`) : tag)
    .replace("</head>", () => head + "</head>")
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);
  if (!html.includes(body) || !html.includes(head) || html.match(/rel="canonical"/g)?.length !== 1)
    throw new Error("Invalid landing snapshot: " + path);
  const dir = join(root, path.slice(1));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), html, "utf8");
}
for (const lang of ["fr", "en"] as const) {
  const fr = lang === "fr";
  const guides = localContractGuidesFor(lang);
  landing(LOCAL_HUB[lang], lang, fr ? "Plus de contrats, moins de soumissions perdues | UNPRO" : "More contracts, fewer lost quotes | UNPRO",
    fr ? "Un seul projet. Des dizaines d’entrepreneurs. Et si les clients venaient à vous?" : "One project. Dozens of contractors. What if clients came to you?",
    fr ? "Clara qualifie le projet du propriétaire, trouve l’entrepreneur le plus compatible et prépare le rendez-vous." : "Clara qualifies the homeowner’s project, finds the most compatible contractor and prepares the appointment.",
    [...guides, { path: "/entrepreneurs", navLabel: fr ? "Profil d’entreprise" : "Contractor profile" }], LOCAL_HUB);
  landing(suppliers[lang], lang, fr ? "Fournisseurs et manufacturiers | UNPRO" : "Suppliers and manufacturers | UNPRO",
    fr ? "Partenariats pour les fournisseurs et manufacturiers du Québec" : "Partnerships for Quebec suppliers and manufacturers",
    fr ? "UNPRO aide vos entrepreneurs à trouver des projets compatibles. Chaque demande de partenariat est examinée avant activation. Aucun rendez-vous garanti." : "UNPRO helps your contractors find projects that fit. Each partnership request is reviewed before activation. Appointments are not guaranteed.",
    [{ path: suppliers[fr ? "en" : "fr"], navLabel: fr ? "English" : "Français" }], suppliers);
}
landing("/entrepreneurs", "fr", ENTREPRENEURS_SEO.fr.title,
  "Faites connaître votre entreprise aux propriétaires de votre région",
  ENTREPRENEURS_SEO.fr.description,
  [{ path: "/scan-ia", navLabel: ENTREPRENEURS_SEO.fr.cta }, { path: LOCAL_HUB.fr, navLabel: "Trouver plus de contrats" }, ...localContractGuidesFor("fr")]);


const partnerships = {fr:"/partenariats-strategiques",en:"/strategic-partnerships"};
const releases = {fr:"/communique-floride",en:"/florida-press-release"};
const contractors = {fr:"/entrepreneurs-floride",en:"/florida-contractors"};
for (const lang of ["fr","en"] as const) {
  const fr = lang === "fr";
  const t = (a:string,b:string) => fr ? a : b;
  const c = floridaCopy.map(pair=>pair[fr?0:1]);
  const hub = t("Partenariats stratégiques et expansion","Strategic Partnerships & Market Expansion");
  const contact = {path: partnerships[lang],navLabel:hub};
  const apply = {path:contractors[lang],navLabel:c[6]};
  const news = {path:releases[lang],navLabel:c[0]};
  landing(releases[lang],lang,c[0]+" | UNPRO",c[0],c[2],[apply,contact],releases,{press:true,text:c.slice(1)});
  landing(contractors[lang],lang,c[6]+" | UNPRO",c[6],c[7],[news,contact],contractors,{press:false,text:[c[7],c[2],c[4]]});
  landing(partnerships[lang],lang,hub+" | UNPRO",hub,
    t("Associations, distributeurs, réseaux et éditeurs de logiciels peuvent proposer un partenariat avec UNPRO au Québec, en Ontario ou dans un marché en développement.",
      "Associations, distributors, contractor networks and software providers can propose a partnership with UNPRO in Québec, Ontario or a new market."),
    [apply,news,{path:suppliers[lang],navLabel:t("Fournisseurs","Suppliers")}],partnerships);
}
// Same title and description as the pages set once loaded (SeoDirectoryPage, ClaraEntrySeoHead).
landing("/services","fr","Services, problèmes et guides résidentiels | UNPRO","Ressources pour propriétaires",
  "Explorez nos ressources sur les services résidentiels, problèmes courants et guides pratiques pour propriétaires au Québec.",[{path:"/conversation",navLabel:"Parler à Clara"}]);
landing("/conversation","fr","Clara — conseillère IA UNPRO pour votre maison","Clara, conseillère IA UNPRO pour votre maison",
  "Décrivez votre projet ou votre problème à Clara : elle clarifie la situation, une question à la fois, et vous oriente vers le professionnel le plus compatible.",[{path:"/services",navLabel:"Services"},{path:"/entrepreneurs",navLabel:"Je suis entrepreneur"}]);
const smsQuotePair = { fr: "/soumissionxsms", en: "/en/text-a-project" };
landing(smsQuotePair.fr,"fr","Vos rénovations, à un texto près. | UNPRO","Vos rénovations, à un texto près.",
  "Clara clarifie vos besoins. UNPRO trouve le bon pro. Décrivez votre projet en quelques mots pour vérifier les disponibilités d’un professionnel compatible.",[{path:"/conversation",navLabel:"Discuter avec Clara en ligne"}],smsQuotePair);
landing(smsQuotePair.en,"en","Your renovations, one text away. | UNPRO","Your renovations, one text away.",
  "Clara clarifies your needs. UNPRO finds the right pro. Describe your project in a few words to check availability with a compatible professional.",[{path:"/conversation?lang=en",navLabel:"Chat with Clara online"}],smsQuotePair);
landing("/aipp-score","fr","Score AIPP pour entrepreneurs | UNPRO","Découvrez votre score AIPP",
  "Évaluez le profil de votre entreprise selon votre métier et votre ville.",[{path:"/entrepreneurs",navLabel:"Profil entrepreneur"}]);
landing("/diagnostic","fr","Diagnostic maison par photo | UNPRO","Diagnostic maison avec Clara",
  "Envoyez une photo pour explorer les causes possibles, les coûts et les prochaines étapes avec Clara.",[{path:"/",navLabel:"UNPRO"}]);
landing("/diagnostic-ia","fr","Diagnostic IA de croissance pour entrepreneurs | UNPRO","Diagnostic IA de croissance pour entrepreneurs",
  "Analysez la visibilité de votre entreprise, vos conversions et les occasions manquées.",[{path:"/aipp-score",navLabel:"Score AIPP"}]);

// UNPRO Connect — catalog pages, then one never-indexed shell per embeddable calculator.
for (const lang of ["fr", "en"] as const) {
  const t = CONNECT_COPY[lang].catalog;
  landing(CONNECT_CATALOG_PATHS[lang], lang, t.title, t.h1, t.description,
    WIDGET_IDS.filter(id => WIDGETS[id].langs.includes(lang)).map(id => ({ path: widgetSourcePath(id, lang), navLabel: WIDGETS[id].copy[lang].name })), CONNECT_CATALOG_PATHS);
}
for (const id of WIDGET_IDS) {
  for (const lang of WIDGETS[id].langs) {
    const path = embedPath(id, lang), canonical = origin + widgetSourcePath(id, lang);
    const html = index.replace(/<html[^>]*>/, `<html lang="${lang}-CA">`)
      .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(WIDGETS[id].copy[lang].name)} | UNPRO</title>`)
      .replace(/<meta name="robots" content="[^"]*"/, '<meta name="robots" content="noindex, follow"')
      .replace("</head>", () => `<link rel="canonical" href="${canonical}"></head>`);
    if (!html.includes('content="noindex, follow"') || html.match(/rel="canonical"/g)?.length !== 1 || /name="robots" content="index/.test(html))
      throw new Error("Invalid embed shell: " + path);
    const dir = join(root, path.slice(1));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), html, "utf8");
  }
}
