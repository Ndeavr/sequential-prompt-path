/**
 * Head data and the crawlable snapshot for the /alternatives guides.
 * Shared by the page (Helmet) and scripts/prerender-grant-pages.ts so both
 * always describe the same article.
 */
import { AD_ALTERNATIVES_PUBLISHED, AD_ALTERNATIVES_SIGNATURE, AD_ALTERNATIVES_TRADEMARK, namesAdPlatform, relatedAdAlternatives, type AdAlternativePage } from '../data/adAlternatives';
import { localContractGuidesFor } from '../data/localContracts';

const BASE = 'https://unpro.ca';
const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function adAlternativeHreflang(page: AdAlternativePage) {
  const fr = page.lang === 'fr' ? page.path : page.alternate, en = page.lang === 'en' ? page.path : page.alternate;
  return [{ hreflang: 'fr-CA', href: BASE + fr }, { hreflang: 'en-CA', href: BASE + en }, { hreflang: 'x-default', href: BASE + fr }];
}

export function adAlternativeJsonLd(page: AdAlternativePage) {
  const url = BASE + page.path, fr = page.lang === 'fr';
  const organization = { '@type': 'Organization', name: 'UNPRO', url: `${BASE}/` };
  return [
    {
      '@context': 'https://schema.org', '@type': 'Article', headline: page.h1, description: page.description,
      inLanguage: fr ? 'fr-CA' : 'en-CA', datePublished: AD_ALTERNATIVES_PUBLISHED, dateModified: AD_ALTERNATIVES_PUBLISHED,
      author: organization, publisher: organization, mainEntityOfPage: url,
      audience: { '@type': 'BusinessAudience', audienceType: fr ? 'Entrepreneurs en rénovation' : 'Renovation contractors' },
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: fr ? 'Entrepreneurs' : 'Contractors', item: `${BASE}/entrepreneurs` },
        { '@type': 'ListItem', position: 2, name: page.h1, item: url },
      ],
    },
  ];
}

/** Static HTML with the whole article, so the text is readable without JavaScript. */
export function renderAdAlternativeSnapshot(index: string, page: AdAlternativePage): string {
  const url = BASE + page.path, fr = page.lang === 'fr';
  const tags: Array<[string, string, string]> = [
    ['name', 'description', page.description], ['property', 'og:title', page.title], ['property', 'og:description', page.description],
    ['property', 'og:url', url], ['property', 'og:type', 'article'], ['name', 'twitter:title', page.title], ['name', 'twitter:description', page.description],
  ];
  let html = index.replace(/<html[^>]*>/, `<html lang="${page.lang}-CA">`).replace(/<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`);
  for (const [attribute, name, value] of tags) {
    html = html.replace(new RegExp(`<meta[^>]*${attribute}="${name}"[^>]*>`, 'g'), '');
    html = html.replace('</head>', `<meta ${attribute}="${name}" content="${esc(value)}" /></head>`);
  }
  const links = adAlternativeHreflang(page).map(l => `<link rel="alternate" hreflang="${l.hreflang}" href="${l.href}" />`).join('');
  const jsonLd = adAlternativeJsonLd(page).map(data => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`).join('');
  html = html.replace(/<link[^>]*rel="canonical"[^>]*>/g, '').replace('</head>', `<link rel="canonical" href="${url}" />${links}${jsonLd}</head>`);
  const section = (s: { h2: string; paragraphs: string[]; bullets?: readonly string[] }) =>
    `<section><h2>${esc(s.h2)}</h2>${s.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}${s.bullets ? `<ul>${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}</section>`;
  const body = [
    `<header><p>${esc(page.eyebrow)}</p><h1>${esc(page.h1)}</h1><p><strong>${esc(page.answerLabel)}</strong> ${esc(page.answer)}</p></header>`,
    ...page.sections.map(section),
    `<section><h2>${esc(page.example.h2)}</h2><p>${esc(page.example.intro)}</p><table><tbody>${page.example.rows.map(([a, b]) => `<tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table>${page.example.outcome.map(p => `<p>${esc(p)}</p>`).join('')}</section>`,
    ...page.after.map(section),
    `<section><h2>${esc(page.faqTitle)}</h2>${page.faq.map(f => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</section>`,
    `<p><strong>${esc(AD_ALTERNATIVES_SIGNATURE[page.lang])}</strong></p>`,
    `<nav>${relatedAdAlternatives(page).map(other => `<a href="${other.path}">${esc(other.navLabel)}</a>`).join(' ')} <a href="${page.alternate}" hreflang="${fr ? 'en-CA' : 'fr-CA'}">${fr ? 'Read this guide in English' : 'Lire ce guide en français'}</a> <a href="/entrepreneurs">${fr ? 'Espace entrepreneurs' : 'Contractor space'}</a></nav>`,
    page.channel === 'lead-buying' ? `<nav>${localContractGuidesFor(page.lang).map(guide => `<a href="${guide.path}">${esc(guide.navLabel)}</a>`).join(' ')}</nav>` : '',
    namesAdPlatform(page) ? `<p><small>${esc(AD_ALTERNATIVES_TRADEMARK[page.lang])}</small></p>` : '',
  ].join('');
  return html.replace('<div id="root"></div>', `<div id="root"><main><article>${body}</article></main></div>`);
}
