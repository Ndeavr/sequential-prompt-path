/** Crawlable snapshot, structured data and AI corpus for the contractor marketing guides (ROAS, CPA, CAC, ROI, conversion rate). */
import { MARKETING_GUIDE_COPY, MARKETING_GUIDE_LINKS, MARKETING_GUIDE_ORDER, MARKETING_GUIDE_PATHS, MARKETING_GUIDES_PUBLISHED, type GuideId, type GuideLang } from "./contractorMarketingGuides.ts";
import { ROAS_CONTENT } from "./contractorRoasContent.ts";

const base = "https://unpro.ca";
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
export const marketingGuideRoutes = () => MARKETING_GUIDE_ORDER.flatMap(id => (["fr", "en"] as const).map(lang => ({ id, lang, path: MARKETING_GUIDE_PATHS[id][lang] })));
export const marketingGuideGrowthPath = (lang: GuideLang) => lang === "fr" ? "/croissance" : "/en/croissance";

/** Title, description, H1, intro and FAQ of any guide, ROAS included. */
export function marketingGuideSummary(id: GuideId, lang: GuideLang) {
  if (id === "roas") { const c = ROAS_CONTENT[lang]; return { title: c.title, description: c.description, h1: c.heading, intro: c.intro, faq: c.faq as string[][] }; }
  const c = MARKETING_GUIDE_COPY[id][lang];
  return { title: c.title, description: c.description, h1: c.h1, intro: c.intro, faq: c.faq as string[][] };
}
export const marketingGuideHreflang = (id: GuideId) => [
  { hreflang: "fr-CA", href: base + MARKETING_GUIDE_PATHS[id].fr },
  { hreflang: "en-CA", href: base + MARKETING_GUIDE_PATHS[id].en },
  { hreflang: "x-default", href: base + MARKETING_GUIDE_PATHS[id].fr },
];
export function marketingGuideJsonLd(id: GuideId, lang: GuideLang) {
  const s = marketingGuideSummary(id, lang), url = base + MARKETING_GUIDE_PATHS[id][lang], organization = { "@type": "Organization", name: "UNPRO", url: base };
  const dated = id === "roas" ? {} : { datePublished: MARKETING_GUIDES_PUBLISHED, dateModified: MARKETING_GUIDES_PUBLISHED };
  return [
    { "@context": "https://schema.org", "@type": "Article", headline: s.h1, description: s.description, inLanguage: lang + "-CA", ...dated, mainEntityOfPage: url, author: organization, publisher: organization },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: lang === "fr" ? "Entrepreneurs" : "Contractors", item: base + "/entrepreneurs" },
      { "@type": "ListItem", position: 2, name: MARKETING_GUIDE_LINKS[id][lang].label, item: url },
    ] },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: s.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ];
}
const otherGuides = (id: GuideId) => MARKETING_GUIDE_ORDER.filter(other => other !== id);
export function marketingGuideMarkdown(id: GuideId, lang: GuideLang) {
  const s = marketingGuideSummary(id, lang);
  const body = id === "roas" ? [] : (() => { const c = MARKETING_GUIDE_COPY[id][lang]; return [
    "#### " + c.formulaTitle, c.formula, c.formulaExample,
    ...c.sections.flatMap(section => ["#### " + section.title, ...section.paragraphs, ...(section.points ?? []).map(([t, d]) => "- " + t + " — " + d)]),
  ]; })();
  return ["### " + s.h1, "URL: " + base + MARKETING_GUIDE_PATHS[id][lang], s.intro, ...body, ...s.faq.flatMap(([q, a]) => ["**" + q + "**", a])].join("\n\n");
}
export function renderMarketingGuideSnapshot(index: string, id: GuideId, lang: GuideLang) {
  const s = marketingGuideSummary(id, lang), url = base + MARKETING_GUIDE_PATHS[id][lang], other: GuideLang = lang === "fr" ? "en" : "fr";
  const entries = [
    ["name", "description", s.description],
    ["property", "og:title", s.title], ["property", "og:description", s.description], ["property", "og:url", url],
    ["property", "og:type", "article"], ["property", "og:locale", lang + "_CA"],
    ["name", "twitter:title", s.title], ["name", "twitter:description", s.description],
  ];
  let html = index.replace(/<html[^>]*>/, '<html lang="' + lang + '-CA">')
    .replace(/<title>[^<]*<\/title>/, () => "<title>" + escapeHtml(s.title) + "</title>")
    .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
    .replace(/<link\b[^>]*hreflang="[^"]+"[^>]*>/g, "");
  for (const [attribute, name, value] of entries) {
    html = html.replace(new RegExp("<meta\\b[^>]*" + attribute + '="' + name + '"[^>]*>', "g"), "");
    html = html.replace("</head>", () => "<meta " + attribute + '="' + name + '" content="' + escapeHtml(value) + '" /></head>');
  }
  const head = '<link rel="canonical" href="' + url + '" />' +
    marketingGuideHreflang(id).map(l => '<link rel="alternate" hreflang="' + l.hreflang + '" href="' + l.href + '" />').join("") +
    marketingGuideJsonLd(id, lang).map(schema => '<script data-rh="true" type="application/ld+json">' + JSON.stringify(schema).replace(/</g, "\\u003c") + "</script>").join("");
  const p = (text: string) => "<p>" + escapeHtml(text) + "</p>";
  const editorial = id === "roas" ? "" : (() => { const c = MARKETING_GUIDE_COPY[id][lang]; return (
    "<section><h2>" + escapeHtml(c.calculatorTitle) + "</h2>" + p(c.calculatorIntro) + "<h3>" + escapeHtml(c.formulaTitle) + "</h3>" + p(c.formula) + p(c.formulaExample) + "</section>" +
    c.sections.map(section => "<section><h2>" + escapeHtml(section.title) + "</h2>" + section.paragraphs.map(p).join("") +
      (section.points ? "<ul>" + section.points.map(([t, d]) => "<li><strong>" + escapeHtml(t) + "</strong> " + escapeHtml(d) + "</li>").join("") + "</ul>" : "") + "</section>").join("")); })();
  const body = "<main><article><header><h1>" + escapeHtml(s.h1) + "</h1>" + p(s.intro) +
    '<a href="' + MARKETING_GUIDE_PATHS[id][other] + '" hreflang="' + other + '-CA">' + (lang === "fr" ? "English" : "Français") + "</a></header>" + editorial +
    "<section><h2>" + (lang === "fr" ? "Questions fréquentes" : "Frequently asked questions") + "</h2>" + s.faq.map(([q, a]) => "<h3>" + escapeHtml(q) + "</h3>" + p(a)).join("") + "</section>" +
    "<nav><h2>" + (lang === "fr" ? "Autres calculateurs marketing" : "Other marketing calculators") + "</h2><ul>" +
    otherGuides(id).map(o => '<li><a href="' + MARKETING_GUIDE_PATHS[o][lang] + '">' + escapeHtml(MARKETING_GUIDE_LINKS[o][lang].label) + "</a> — " + escapeHtml(MARKETING_GUIDE_LINKS[o][lang].context) + "</li>").join("") +
    '<li><a href="' + marketingGuideGrowthPath(lang) + '">' + (lang === "fr" ? "Évaluer mes besoins en rendez-vous" : "Assess my appointment needs") + "</a></li>" +
    '<li><a href="/entrepreneurs">' + (lang === "fr" ? "Découvrir UNPRO pour les entrepreneurs" : "Explore UNPRO for contractors") + "</a></li></ul></nav></article></main>";
  if (!html.includes('<div id="root"></div>')) throw Error("Marketing guide snapshot needs the empty React root");
  return html.replace("</head>", () => head + "</head>").replace('<div id="root"></div>', () => '<div id="root">' + body + "</div>");
}
