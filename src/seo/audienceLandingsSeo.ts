/** Crawlable snapshot, structured data and AI corpus for the audience landing pages. */
import { AUDIENCE_LANDING_COPY, AUDIENCE_LANDING_ORDER, AUDIENCE_LANDING_PATHS, AUDIENCE_LANDINGS_PUBLISHED, AUDIENCE_LANDING_PUBLISHED, audienceLandingHref, audienceOpposite, type AudienceCtaTarget, type AudienceLandingId, type AudienceLang } from "./audienceLandings.ts";

const base = "https://unpro.ca";
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
export const audienceLandingRoutes = () => AUDIENCE_LANDING_ORDER.flatMap(id => (["fr", "en"] as const).map(lang => ({ id, lang, path: AUDIENCE_LANDING_PATHS[id][lang] })));
export const audienceLandingHeading = (id: AudienceLandingId, lang: AudienceLang) => AUDIENCE_LANDING_COPY[id][lang].h1.join(" ");
export const audienceLandingHreflang = (id: AudienceLandingId) => [
  { hreflang: "fr-CA", href: base + AUDIENCE_LANDING_PATHS[id].fr },
  { hreflang: "en-CA", href: base + AUDIENCE_LANDING_PATHS[id].en },
  { hreflang: "x-default", href: base + AUDIENCE_LANDING_PATHS[id].fr },
];
export function audienceLandingJsonLd(id: AudienceLandingId, lang: AudienceLang) {
  const c = AUDIENCE_LANDING_COPY[id][lang], url = base + AUDIENCE_LANDING_PATHS[id][lang], organization = { "@type": "Organization", name: "UNPRO", url: base };
  return [
    { "@context": "https://schema.org", "@type": "WebPage", name: c.title, headline: audienceLandingHeading(id, lang), description: c.description, inLanguage: lang + "-CA", url, datePublished: AUDIENCE_LANDING_PUBLISHED[id] ?? AUDIENCE_LANDINGS_PUBLISHED, dateModified: AUDIENCE_LANDING_PUBLISHED[id] ?? AUDIENCE_LANDINGS_PUBLISHED, publisher: organization },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: c.crumb, item: base + c.crumbPath },
      { "@type": "ListItem", position: 2, name: c.navLabel, item: url },
    ] },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: c.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ];
}
export function audienceLandingMarkdown(id: AudienceLandingId, lang: AudienceLang) {
  const c = AUDIENCE_LANDING_COPY[id][lang];
  return [
    "### " + audienceLandingHeading(id, lang), "URL: " + base + AUDIENCE_LANDING_PATHS[id][lang], ...(c.tagline ? [c.tagline] : []), c.lead, ...(c.showcase ? [c.showcase.note] : []),
    ...(c.intro ? ["#### " + c.intro.title, c.intro.lead, ...c.intro.items.map(i => "- " + i), c.intro.close] : []),
    ...(c.pillars ? ["#### " + c.pillars.title, ...c.pillars.items.map(i => "- " + i.abbr + " — " + i.name + ". " + i.text)] : []),
    ...(c.offers ? ["#### " + c.offers.title, ...c.offers.items.map(o => "- " + o.name + " — " + o.amount + " (" + o.note + "). " + o.text)] : []),
    "#### " + c.stepsTitle, ...c.steps.map(s => "- " + s.title + " — " + s.text),
    ...(c.compare ? ["#### " + c.compare.title, c.compare.before.title + ": " + c.compare.before.items.join(" "), c.compare.after.title + ": " + c.compare.after.items.join(" ")] : []),
    ...c.blocks.flatMap(b => ["#### " + b.title, ...b.paragraphs]),
    ...(c.terms ? [c.terms.text] : []),
    "#### " + c.faqTitle, ...c.faq.flatMap(([q, a]) => [q, a]),
  ].join("\n\n");
}
export function renderAudienceLandingSnapshot(index: string, id: AudienceLandingId, lang: AudienceLang) {
  const c = AUDIENCE_LANDING_COPY[id][lang], url = base + AUDIENCE_LANDING_PATHS[id][lang], other = audienceOpposite(lang);
  const entries = [
    ["name", "description", c.description],
    ["property", "og:title", c.title], ["property", "og:description", c.description], ["property", "og:url", url],
    ["property", "og:type", "website"], ["property", "og:locale", lang + "_CA"],
    ["name", "twitter:title", c.title], ["name", "twitter:description", c.description],
  ];
  let html = index.replace(/<html[^>]*>/, '<html lang="' + lang + '-CA">')
    .replace(/<title>[^<]*<\/title>/, () => "<title>" + escapeHtml(c.title) + "</title>")
    .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
    .replace(/<link\b[^>]*hreflang="[^"]+"[^>]*>/g, "");
  for (const [attribute, name, value] of entries) {
    html = html.replace(new RegExp("<meta\\b[^>]*" + attribute + '="' + name + '"[^>]*>', "g"), "");
    html = html.replace("</head>", () => "<meta " + attribute + '="' + name + '" content="' + escapeHtml(value) + '" /></head>');
  }
  const head = '<link rel="canonical" href="' + url + '" />' +
    audienceLandingHreflang(id).map(l => '<link rel="alternate" hreflang="' + l.hreflang + '" href="' + l.href + '" />').join("") +
    audienceLandingJsonLd(id, lang).map(schema => '<script data-rh="true" type="application/ld+json">' + JSON.stringify(schema).replace(/</g, "\\u003c") + "</script>").join("");
  const list = (items: string[]) => "<ul>" + items.map(i => "<li>" + escapeHtml(i) + "</li>").join("") + "</ul>";
  const link = (to: AudienceCtaTarget, label: string) => '<a href="' + escapeHtml(audienceLandingHref(id, to, lang)) + '">' + escapeHtml(label) + "</a>";
  const body = "<main><article><header><p>" + escapeHtml(c.eyebrow) + "</p><h1>" + escapeHtml(audienceLandingHeading(id, lang)) + "</h1>" +
    (c.tagline ? "<p><strong>" + escapeHtml(c.tagline) + "</strong></p>" : "") + "<p>" + escapeHtml(c.lead) + "</p>" +
    link(c.primary.to, c.primary.label) + (c.secondary ? " · " + link(c.secondary.to, c.secondary.label) : "") + (c.ctaNote ? " " + escapeHtml(c.ctaNote) : "") +
    ' · <a href="' + AUDIENCE_LANDING_PATHS[id][other] + '" hreflang="' + other + '-CA">' + escapeHtml(c.alternate) + "</a>" +
    (c.terms ? "<p>" + escapeHtml(c.terms.text) + ' <a href="' + c.terms.path + '">' + escapeHtml(c.terms.linkLabel) + "</a></p>" : "") +
    (c.showcase ? "<p>" + escapeHtml(c.showcase.note) + "</p>" : "") + "</header>" +
    (c.intro ? "<section><h2>" + escapeHtml(c.intro.title) + "</h2><p>" + escapeHtml(c.intro.lead) + "</p>" + list(c.intro.items) + "<p>" + escapeHtml(c.intro.close) + "</p></section>" : "") +
    (c.pillars ? "<section><h2>" + escapeHtml(c.pillars.title) + "</h2>" + c.pillars.items.map(i => "<h3>" + escapeHtml(i.abbr + " — " + i.name) + "</h3><p>" + escapeHtml(i.text) + "</p>").join("") + "</section>" : "") +
    (c.offers ? "<section><h2>" + escapeHtml(c.offers.title) + "</h2>" + c.offers.items.map(o => "<h3>" + escapeHtml(o.name) + "</h3><p><strong>" + escapeHtml(o.amount) + "</strong> — " + escapeHtml(o.note) + "</p><p>" + escapeHtml(o.text) + "</p>").join("") + "</section>" : "") +
    "<section><h2>" + escapeHtml(c.stepsTitle) + "</h2><ol>" + c.steps.map(s => "<li><strong>" + escapeHtml(s.title) + "</strong> — " + escapeHtml(s.text) + "</li>").join("") + "</ol></section>" +
    (c.compare ? "<section><h2>" + escapeHtml(c.compare.title) + "</h2><h3>" + escapeHtml(c.compare.before.title) + "</h3>" + list(c.compare.before.items) + "<h3>" + escapeHtml(c.compare.after.title) + "</h3>" + list(c.compare.after.items) + "</section>" : "") +
    c.blocks.map(b => "<section><h2>" + escapeHtml(b.title) + "</h2>" + b.paragraphs.map(p => "<p>" + escapeHtml(p) + "</p>").join("") + "</section>").join("") +
    "<section><h2>" + escapeHtml(c.faqTitle) + "</h2>" + c.faq.map(([q, a]) => "<h3>" + escapeHtml(q) + "</h3><p>" + escapeHtml(a) + "</p>").join("") + "</section>" +
    "<nav><h2>" + escapeHtml(c.relatedTitle) + "</h2><ul>" + c.related.map(r => '<li><a href="' + r.path + '">' + escapeHtml(r.label) + "</a></li>").join("") + "</ul></nav></article></main>";
  if (!html.includes('<div id="root"></div>')) throw Error("Audience landing snapshot needs the empty React root");
  return html.replace("</head>", () => head + "</head>").replace('<div id="root"></div>', () => '<div id="root">' + body + "</div>");
}
