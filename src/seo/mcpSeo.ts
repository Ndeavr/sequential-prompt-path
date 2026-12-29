/** One editorial source for React, crawlable snapshots, FAQ schema and AI corpus. */
import { MCP_COPY, MCP_EDITED, MCP_ROUTES, MCP_SOURCES, mcpActionHref, mcpOpposite, type McpLang } from "./mcpContent.ts";
const base = "https://unpro.ca";
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
export const mcpHreflang = () => [
  { hreflang: "fr-CA", href: base + MCP_ROUTES.fr },
  { hreflang: "en-CA", href: base + MCP_ROUTES.en },
  { hreflang: "x-default", href: base + MCP_ROUTES.fr },
];
export function mcpJsonLd(lang: McpLang) {
  const c = MCP_COPY[lang], url = base + MCP_ROUTES[lang], organization = { "@type": "Organization", name: "UNPRO", url: base };
  return [
    { "@context": "https://schema.org", "@type": "Article", headline: c.h1, description: c.description, inLanguage: lang + "-CA", dateModified: MCP_EDITED, mainEntityOfPage: url, author: organization, publisher: organization, citation: MCP_SOURCES.map(s => s.url) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: lang === "fr" ? "Accueil" : "Home", item: base + "/" }, { "@type": "ListItem", position: 2, name: "MCP", item: url }] },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: c.faq.map(f => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ];
}
export function mcpMarkdown(lang: McpLang) {
  const c = MCP_COPY[lang];
  return [
    "### " + c.h1, "URL: " + base + MCP_ROUTES[lang], c.intro, c.state,
    "#### " + c.diagramTitle, ...c.diagram.map(d => "- " + d.title + " — " + d.text),
    "#### " + c.definition.title, ...c.definition.paragraphs,
    "#### " + c.example.title, ...c.example.paragraphs, c.example.question, ...c.example.steps.map(s => "- " + s),
    "#### " + c.comparisonTitle, ...c.comparison.map(row => "- " + row.name + ": " + row.purpose + " — " + row.meaning),
    ...[c.owner, c.pro, c.security, c.tech].flatMap(s => ["#### " + s.title, ...s.paragraphs]),
    "#### " + c.faqTitle, ...c.faq.flatMap(f => [f.q, f.a]),
    ...MCP_SOURCES.map(s => "- " + s[lang] + ": " + s.url),
  ].join("\n\n");
}
export function renderMcpSnapshot(index: string, lang: McpLang) {
  const c = MCP_COPY[lang], url = base + MCP_ROUTES[lang];
  const entries = [
    ["name", "description", c.description],
    ["property", "og:title", c.title], ["property", "og:description", c.description], ["property", "og:url", url],
    ["property", "og:type", "article"], ["property", "og:locale", lang + "_CA"],
    ["name", "twitter:title", c.title], ["name", "twitter:description", c.description],
  ];
  let html = index.replace(/<html[^>]*>/, '<html lang="' + lang + '-CA">')
    .replace(/<title>[^<]*<\/title>/, () => "<title>" + escapeHtml(c.title) + "</title>")
    .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
    .replace(/<link\b[^>]*hreflang="[^"]+"[^>]*>/g, "");
  for (const [attribute, name, value] of entries) {
    html = html.replace(new RegExp("<meta\\b[^>]*" + attribute + '="' + name + '"[^>]*>', "g"), "");
    html = html.replace("</head>", () => '<meta ' + attribute + '="' + name + '" content="' + escapeHtml(value) + '" /></head>');
  }
  const alternate = mcpHreflang().map(l => '<link rel="alternate" hreflang="' + l.hreflang + '" href="' + l.href + '" />').join("");
  const schemas = mcpJsonLd(lang).map(schema => '<script data-rh="true" type="application/ld+json">' + JSON.stringify(schema).replace(/</g, "\\u003c") + "</script>").join("");
  const section = (s: { title: string; paragraphs: string[] }) => "<section><h2>" + escapeHtml(s.title) + "</h2>" + s.paragraphs.map(p => "<p>" + escapeHtml(p) + "</p>").join("") + "</section>";
  const head = '<link rel="canonical" href="' + url + '" />' + alternate + schemas;
  const body = '<main><article><header><h1>' + escapeHtml(c.h1) + "</h1><p>" + escapeHtml(c.intro) + "</p><p><strong>" + escapeHtml(c.state) + "</strong></p>" +
    '<a href="' + escapeHtml(mcpActionHref("/conversation", lang)) + '">' + escapeHtml(c.ownerCta) + '</a> · <a href="' + escapeHtml(mcpActionHref("/entrepreneurs", lang)) + '">' + escapeHtml(c.proCta) + '</a> · <a href="' + MCP_ROUTES[mcpOpposite(lang)] + '" hreflang="' + mcpOpposite(lang) + '-CA">' + escapeHtml(c.alternate) + "</a></header>" +
    '<section><h2>' + escapeHtml(c.diagramTitle) + '</h2><ol>' + c.diagram.map(d => "<li><strong>" + escapeHtml(d.title) + "</strong> — " + escapeHtml(d.text) + "</li>").join("") + "</ol></section>" +
    section(c.definition) +
    "<section><h2>" + escapeHtml(c.example.title) + "</h2><blockquote>" + escapeHtml(c.example.question) + "</blockquote>" + c.example.paragraphs.map(p => "<p>" + escapeHtml(p) + "</p>").join("") + "<ol>" + c.example.steps.map(s => "<li>" + escapeHtml(s) + "</li>").join("") + "</ol></section>" +
    "<section><h2>" + escapeHtml(c.comparisonTitle) + "</h2><dl>" + c.comparison.map(row => "<dt>" + escapeHtml(row.name + " — " + row.purpose) + "</dt><dd>" + escapeHtml(row.meaning) + "</dd>").join("") + "</dl></section>" +
    [c.owner, c.pro, c.security, c.tech].map(section).join("") +
    "<section><h2>" + escapeHtml(c.faqTitle) + "</h2>" + c.faq.map(f => "<h3>" + escapeHtml(f.q) + "</h3><p>" + escapeHtml(f.a) + "</p>").join("") + "</section>" +
    "<section><h2>" + escapeHtml(c.sourceTitle) + "</h2><ul>" + MCP_SOURCES.map(s => '<li><a href="' + s.url + '">' + escapeHtml(s[lang]) + "</a></li>").join("") + "</ul></section>" +
    "<nav><h2>" + escapeHtml(c.relatedTitle) + "</h2><ul>" + c.related.map(r => '<li><a href="' + r.path + '">' + escapeHtml(r.label) + "</a></li>").join("") + "</ul></nav></article></main>";
  if (!html.includes('<div id="root"></div>')) throw Error("MCP snapshot needs the empty React root");
  return html.replace("</head>", () => head + "</head>").replace('<div id="root"></div>', () => '<div id="root">' + body + "</div>");
}
