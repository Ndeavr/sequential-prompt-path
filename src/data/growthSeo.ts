import { ACTIVATION_DAILY_COPY } from "@/lib/copy/activationDaily";
export const GROWTH_SEO = {
  fr: { path: '/croissance', title: 'Objectif 2027 — Calculez la croissance de votre entreprise | UNPRO', description: 'Calculez vos contrats supplémentaires, vos rendez-vous nécessaires et votre cadence mensuelle avec Clara. ' + ACTIVATION_DAILY_COPY.fr.seo, heading: 'Jusqu’où voulez-vous faire grandir votre entreprise?', subtitle: 'Calculez votre progression en 30 secondes.' },
  en: { path: '/en/croissance', title: '2027 Goal — Calculate your business growth | UNPRO', description: 'Calculate additional contracts, required appointments and your monthly pace with Clara. ' + ACTIVATION_DAILY_COPY.en.seo, heading: 'How far do you want to grow your business?', subtitle: 'Calculate your progression in 30 seconds.' },
};
const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function growthSeoSnapshot(index: string, lang: 'fr' | 'en') {
  const c = GROWTH_SEO[lang], url = `https://unpro.ca${c.path}`;
  const tags: Array<[string, string, string]> = [['name', 'description', c.description], ['property', 'og:title', c.title], ['property', 'og:description', c.description], ['property', 'og:url', url], ['property', 'og:type', 'website'], ['name', 'twitter:card', 'summary_large_image'], ['name', 'twitter:title', c.title], ['name', 'twitter:description', c.description]];
  let html = index.replace(/<html[^>]*>/, `<html lang="${lang}-CA">`).replace(/<title>[^<]*<\/title>/, `<title>${esc(c.title)}</title>`);
  for (const [attribute, name, value] of tags) {
    html = html.replace(new RegExp(`<meta[^>]*${attribute}="${name}"[^>]*>`, 'g'), '');
    html = html.replace('</head>', `<meta ${attribute}="${name}" content="${esc(value)}" /></head>`);
  }
  html = html.replace(/<link[^>]*rel="canonical"[^>]*>/g, '').replace('</head>', `<link rel="canonical" href="${url}" /><link rel="alternate" hreflang="fr-CA" href="https://unpro.ca/croissance" /><link rel="alternate" hreflang="en-CA" href="https://unpro.ca/en/croissance" /></head>`);
  return html.replace('<div id="root"></div>', `<div id="root"><main><header><p>UNPRO · 2027</p><h1>${esc(c.heading)}</h1><p>${esc(c.subtitle)}</p></header><p>${esc(c.description)}</p><a href="/entrepreneurs/profil?from=croissance&amp;lang=${lang}">${lang === 'fr' ? 'Préparer mon profil' : 'Prepare my profile'}</a></main></div>`);
}