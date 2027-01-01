/**
 * Crawlable snapshot for the existing /services/:service/:city pages.
 * Mirrors what ServiceLocationPage renders from the same repository data, so
 * the first HTML response carries the page's own title, description, canonical
 * and text instead of the home shell. Adds no URL and no sitemap entry.
 */
import { buildServiceLocationPage, getAllServiceLocationSlugs } from "./services/seoContentService";

const base = "https://unpro.ca";
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const money = (n: number) => n.toLocaleString("fr-CA").replace(/\u202f/g, "\u00a0");

export const serviceLocationPath = (service: string, city: string) => `/services/${service}/${city}`;
export const serviceLocationRoutes = () => getAllServiceLocationSlugs().map(r => ({ ...r, path: serviceLocationPath(r.service, r.city) }));

export function renderServiceLocationSnapshot(index: string, service: string, city: string): string {
  const data = buildServiceLocationPage(service, city);
  if (!data) throw Error(`Unknown service page: ${service}/${city}`);
  if (!index.includes('<div id="root"></div>')) throw Error("Service snapshot needs the empty React root");
  const url = base + serviceLocationPath(service, city);
  const entries = [
    ["name", "description", data.metaDescription],
    ["property", "og:title", data.metaTitle], ["property", "og:description", data.metaDescription], ["property", "og:url", url],
    ["name", "twitter:title", data.metaTitle], ["name", "twitter:description", data.metaDescription],
  ];
  let html = index
    .replace(/<title>[^<]*<\/title>/, () => "<title>" + escapeHtml(data.metaTitle) + "</title>")
    .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
    .replace(/<link\b[^>]*hreflang="[^"]+"[^>]*>/g, "");
  for (const [attribute, name, value] of entries) {
    html = html.replace(new RegExp("<meta\\b[^>]*" + attribute + '="' + name + '"[^>]*>', "g"), "");
    html = html.replace("</head>", () => "<meta " + attribute + '="' + name + '" content="' + escapeHtml(value) + '" /></head>');
  }
  const breadcrumb = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
    { "@type": "ListItem", position: 1, name: "Accueil", item: base + "/" },
    { "@type": "ListItem", position: 2, name: "Services", item: base + "/services" },
    { "@type": "ListItem", position: 3, name: data.h1, item: url },
  ] };
  const ld = (schema: unknown, id?: string) => "<script" + (id ? ' id="' + id + '"' : "") + ' type="application/ld+json">' + JSON.stringify(schema).replace(/</g, "\\u003c") + "</script>";
  // Same id as the page's own script, so the page replaces it instead of duplicating it.
  const head = '<link rel="canonical" href="' + url + '" />' + ld(data.jsonLd, "seo-service-jsonld") + ld(breadcrumb);
  const list = (items: string[]) => "<ul>" + items.map(i => "<li>" + escapeHtml(i) + "</li>").join("") + "</ul>";
  const links = (title: string, items: { to: string; label: string }[]) => items.length
    ? "<nav><h2>" + title + "</h2><ul>" + items.map(l => '<li><a href="' + l.to + '">' + escapeHtml(l.label) + "</a></li>").join("") + "</ul></nav>" : "";
  const body = '<main><article><nav aria-label="Fil d\'Ariane"><a href="/">Accueil</a> / <a href="/services">Services</a> / ' + escapeHtml(data.h1) + "</nav>" +
    "<h1>" + escapeHtml(data.h1) + "</h1><p>" + escapeHtml(data.intro) + "</p>" +
    "<section><h2>Pourquoi c'est important</h2><p>" + escapeHtml(data.whyItMatters) + "</p></section>" +
    "<section><h2>Estimation des coûts</h2><p>" + money(data.costEstimate.low) + "\u00a0$ — " + money(data.costEstimate.high) + "\u00a0$ / " + escapeHtml(data.costEstimate.unit) +
    ". Le prix final dépend de plusieurs facteurs :</p>" + list(data.pricingFactors) + "</section>" +
    "<section><h2>Quand agir</h2>" + list(data.whenToAct) + "</section>" +
    "<section><h2>Contexte local</h2><p>" + escapeHtml(data.localContext) + "</p></section>" +
    '<p><a href="' + escapeHtml(data.searchUrl) + '">Parler à Clara pour mon projet</a></p>' +
    (data.faqs.length ? "<section><h2>Questions fréquentes</h2>" + data.faqs.map(f => "<h3>" + escapeHtml(f.question) + "</h3><p>" + escapeHtml(f.answer) + "</p>").join("") + "</section>" : "") +
    links("Services connexes", data.relatedServicePages.map(p => ({ to: serviceLocationPath(p.slug, p.citySlug), label: p.label }))) +
    links("Problèmes reliés", data.relatedProblemPages.map(p => ({ to: `/probleme/${p.slug}/${p.citySlug}`, label: p.label }))) +
    links("Même service dans les villes voisines", data.nearbyCityPages.map(p => ({ to: serviceLocationPath(p.serviceSlug, p.slug), label: p.label }))) +
    "</article></main>";
  return html.replace("</head>", () => head + "</head>").replace('<div id="root"></div>', () => '<div id="root">' + body + "</div>");
}
