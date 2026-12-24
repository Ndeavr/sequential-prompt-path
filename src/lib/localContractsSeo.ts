/**
 * Head data and the crawlable snapshot for the local contract guides.
 * Shared by the page (Helmet) and scripts/prerender-grant-pages.ts.
 */
import { AD_ALTERNATIVES_SIGNATURE } from '../data/adAlternatives';
import { LOCAL_CONTRACTS_PUBLISHED, LOCAL_COPY, LOCAL_HUB, localContractGuidesFor, type LocalContractGuide } from '../data/localContracts';

const BASE = 'https://unpro.ca';
const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function localContractHreflang(guide: LocalContractGuide) {
  const fr = guide.lang === 'fr' ? guide.path : guide.alternate, en = guide.lang === 'en' ? guide.path : guide.alternate;
  return [{ hreflang: 'fr-CA', href: BASE + fr }, { hreflang: 'en-CA', href: BASE + en }, { hreflang: 'x-default', href: BASE + fr }];
}

export function localContractJsonLd(guide: LocalContractGuide) {
  const url = BASE + guide.path, fr = guide.lang === 'fr', copy = LOCAL_COPY[guide.lang];
  const organization = { '@type': 'Organization', name: 'UNPRO', url: `${BASE}/` };
  return [
    {
      '@context': 'https://schema.org', '@type': 'Article', headline: guide.h1, description: guide.description,
      inLanguage: fr ? 'fr-CA' : 'en-CA', datePublished: LOCAL_CONTRACTS_PUBLISHED, dateModified: LOCAL_CONTRACTS_PUBLISHED,
      author: organization, publisher: organization, mainEntityOfPage: url,
      audience: { '@type': 'BusinessAudience', audienceType: fr ? 'Entrepreneurs en rénovation' : 'Renovation contractors' },
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: fr ? 'Entrepreneurs' : 'Contractors', item: `${BASE}/entrepreneurs` },
        { '@type': 'ListItem', position: 2, name: copy.hub, item: BASE + LOCAL_HUB[guide.lang] },
        { '@type': 'ListItem', position: 3, name: guide.navLabel, item: url },
      ],
    },
  ];
}

/** Static HTML with the whole guide, so the text is readable without JavaScript. */
export function renderLocalContractSnapshot(index: string, guide: LocalContractGuide): string {
  const url = BASE + guide.path, copy = LOCAL_COPY[guide.lang];
  const tags: Array<[string, string, string]> = [
    ['name', 'description', guide.description], ['property', 'og:title', guide.title], ['property', 'og:description', guide.description],
    ['property', 'og:url', url], ['property', 'og:type', 'article'], ['name', 'twitter:title', guide.title], ['name', 'twitter:description', guide.description],
  ];
  let html = index.replace(/<html[^>]*>/, `<html lang="${guide.lang}-CA">`).replace(/<title>[^<]*<\/title>/, `<title>${esc(guide.title)}</title>`);
  for (const [attribute, name, value] of tags) {
    html = html.replace(new RegExp(`<meta[^>]*${attribute}="${name}"[^>]*>`, 'g'), '');
    html = html.replace('</head>', `<meta ${attribute}="${name}" content="${esc(value)}" /></head>`);
  }
  const links = localContractHreflang(guide).map(l => `<link rel="alternate" hreflang="${l.hreflang}" href="${l.href}" />`).join('');
  const jsonLd = localContractJsonLd(guide).map(data => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`).join('');
  html = html.replace(/<link[^>]*rel="canonical"[^>]*>/g, '').replace('</head>', `<link rel="canonical" href="${url}" />${links}${jsonLd}</head>`);
  const others = localContractGuidesFor(guide.lang).filter(other => other.path !== guide.path);
  const body = [
    `<header><p>${esc(copy.eyebrow)}</p><h1>${esc(guide.h1)}</h1><p>${esc(copy.audience)}</p><p><strong>${esc(copy.answerLabel)}</strong> ${esc(guide.answer)}</p></header>`,
    `<section><h2>${esc(copy.planH2)}</h2><ol>${guide.plan.map(step => `<li>${esc(step)}</li>`).join('')}</ol></section>`,
    `<section><h2>${esc(guide.example.h2)}</h2>${guide.example.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}</section>`,
    `<section><h2>${esc(copy.questionsH2)}</h2><ul>${guide.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ul></section>`,
    `<section><h2>${esc(copy.claraH2)}</h2><p>${esc(copy.clara)}</p></section>`,
    `<section><h2>${esc(copy.faqH2)}</h2>${guide.faq.map(f => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</section>`,
    `<p><strong>${esc(AD_ALTERNATIVES_SIGNATURE[guide.lang])}</strong></p>`,
    `<nav><h2>${esc(copy.relatedH2)}</h2>${others.map(other => `<a href="${other.path}">${esc(other.navLabel)}</a>`).join(' ')} <a href="${LOCAL_HUB[guide.lang]}">${esc(copy.hubLink)}</a> <a href="${copy.leadsPath}">${esc(copy.leadsLink)}</a> <a href="${guide.alternate}" hreflang="${guide.lang === 'fr' ? 'en-CA' : 'fr-CA'}">${esc(copy.otherFull)}</a> <a href="/entrepreneurs">${esc(copy.space)}</a></nav>`,
  ].join('');
  return html.replace('<div id="root"></div>', `<div id="root"><main><article>${body}</article></main></div>`);
}
