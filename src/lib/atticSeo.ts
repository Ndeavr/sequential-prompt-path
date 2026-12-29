import { ATTIC_MATERIALS, ATTIC_SOURCES, type AtticLanguage } from "./atticIntelligence";
import { ATTIC_OG_IMAGE, ATTIC_ROUTES, atticGuide, atticSchema, type AtticGuideKind } from "../data/atticGuides";
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** Same content, FAQ and schema as React. No credentials, private drafts or network. */
export function renderAtticSnapshot(template: string, kind: AtticGuideKind, lang: AtticLanguage) {
  const c = atticGuide(kind, lang), url = `https://unpro.ca${ATTIC_ROUTES[kind][lang]}`;
  const body = `<main><header><p>UNPRO · Québec · ${kind === "grant" ? (lang === "fr" ? "Révision : 29 décembre 2026" : "Reviewed December 29, 2026") : (lang === "fr" ? "Révision : 28 novembre 2026" : "Reviewed November 28, 2026")}</p><h1>${escapeHtml(c.h1)}</h1><p>${escapeHtml(c.intro)}</p></header>
    ${c.sections.map(s => `<section><h2>${escapeHtml(s.heading)}</h2><p>${escapeHtml(s.text)}</p></section>`).join("")}
    ${kind === "grant" ? `<section><h2>${lang === "fr" ? "Calculateur : exemple illustratif" : "Calculator: illustrative example"}</h2><p>1 000 ${lang === "fr" ? "pi² · maison" : "ft² · house"} · R-20 + R-40 = R-60.</p><p>${lang === "fr" ? "Aide conditionnelle : 1 750 $; coût admissible avant taxes et autres conditions à confirmer." : "Conditional assistance: CAD $1,750; eligible pre-tax cost and other conditions require confirmation."}</p></section>` :
      `<table><caption>Keeping the Heat In — Table 3-1</caption><thead><tr><th>${lang === "fr" ? "Matériau" : "Material"}</th><th>R/${lang === "fr" ? "po" : "in"}</th><th>${lang === "fr" ? "Plage" : "Range"}</th></tr></thead><tbody>${ATTIC_MATERIALS.map(m => `<tr><td>${escapeHtml(m[lang])}</td><td>${m.average}</td><td>${m.min}–${m.max}</td></tr>`).join("")}</tbody></table>`}
    <section><h2>${lang === "fr" ? "Questions fréquentes" : "Frequently asked questions"}</h2>${c.faq.map(f => `<h3>${escapeHtml(f.question)}</h3><p>${escapeHtml(f.answer)}</p>`).join("")}</section>
    <nav>${(Object.keys(ATTIC_ROUTES) as AtticGuideKind[]).map(k => `<a href="${ATTIC_ROUTES[k][lang]}">${escapeHtml(atticGuide(k, lang).h1)}</a>`).join(" · ")}</nav>
    <footer>${Object.entries(ATTIC_SOURCES).map(([name, href]) => `<p><a href="${href}">${escapeHtml(name === "application" ? (lang === "fr" ? "Formulaire officiel de demande Rénoclimat" : "Official Rénoclimat application form") : name)}</a></p>`).join("")}</footer></main>`;
  const meta = `<title>${escapeHtml(c.title)}</title>
    <meta name="description" content="${escapeHtml(c.description)}" /><meta name="robots" content="index,follow" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="fr-CA" href="https://unpro.ca${ATTIC_ROUTES[kind].fr}" /><link rel="alternate" hreflang="en-CA" href="https://unpro.ca${ATTIC_ROUTES[kind].en}" /><link rel="alternate" hreflang="x-default" href="https://unpro.ca${ATTIC_ROUTES[kind].fr}" />
    <meta property="og:title" content="${escapeHtml(c.title)}" /><meta property="og:description" content="${escapeHtml(c.description)}" /><meta property="og:url" content="${url}" /><meta property="og:type" content="article" /><meta property="og:image" content="${ATTIC_OG_IMAGE}" />
    <meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content="${escapeHtml(c.title)}" /><meta name="twitter:description" content="${escapeHtml(c.description)}" /><meta name="twitter:image" content="${ATTIC_OG_IMAGE}" />
    <script type="application/ld+json">${JSON.stringify(atticSchema(kind, lang)).replace(/</g, "\\u003c")}</script>`;
  // Remove static metadata and sitewide JSON-LD only in this generated document.
  return template.replace(/<html[^>]*>/, `<html lang="${lang === "fr" ? "fr-CA" : "en-CA"}">`)
    .replace(/<title>[\s\S]*?<\/title>/g, "")
    .replace(/<meta\b[^>]*(?:name="(?:description|robots|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/g, "")
    .replace(/<link\b[^>]*rel="canonical"[^>]*>/g, "")
    .replace(/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g, "")
    .replace("</head>", `${meta}</head>`).replace('<div id="root"></div>', `<div id="root">${body}</div>`);
}