import { CLIMATE_CITIES, getClimateCity } from '../data/cities';
import { DECEMBER_HISTORY } from '../data/december-observations';
import { getCityProjection } from './projections';
import type { ClimateCity } from './types';

export const PREVISIONS_REVIEWED = '2026-12-12';
export const PREVISIONS_PATHS = ['/previsions', ...CLIMATE_CITIES.map(city => `/previsions/${city.id}`)];
export const PREVISIONS_SOURCES = [
  { name: 'Environnement et Changement climatique Canada — observations quotidiennes', url: 'https://api.weather.gc.ca/collections/climate-daily?f=html' },
  { name: 'ECCC — recherche dans les données climatiques historiques', url: 'https://climat.meteo.gc.ca/historical_data/search_historic_data_f.html' },
  { name: 'Ouranos — Portraits climatiques et méthode', url: 'https://portraits.ouranos.ca/fr/faq' },
  { name: 'Ouranos — ensemble de simulations ESPO-G6-R2', url: 'https://www.ouranos.ca/fr/donnees-climatiques-ouranos/espo-g6-r2' },
];

const formatTemperature = (value: number | null | undefined): string => value == null ? 'Non disponible' : `${value.toLocaleString('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C`;
const signed = (value: number) => `${value >= 0 ? '+' : ''}${formatTemperature(value)}`;
const esc = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function getPrevisionsSeo(citySlug?: string) {
  const city = citySlug ? getClimateCity(citySlug) : undefined;
  const location = city ? `à ${city.name}` : 'au Québec';
  const path = city ? `/previsions/${city.id}` : '/previsions';
  const url = `https://unpro.ca${path}`;
  const title = city
    ? `Température historique à ${city.name} et climat 2050 | Prévisions UNPRO.CA`
    : 'Températures historiques au Québec et climat 2050 | Prévisions UNPRO.CA';
  const description = `Quelle température faisait-il ${location}? Recherchez une date, comparez les mois de décembre en 3D et explorez les projections climatiques d’Ouranos vers 2050.`;
  const h1 = city ? `Le climat de ${city.name}, hier et demain.` : 'Le climat de votre ville, hier et demain.';
  const intro = `Retrouvez les températures observées ${location}, comparez les années et préparez votre maison au climat des prochaines décennies. Les observations proviennent d’ECCC; les projections, d’Ouranos.`;
  const faq = [
    {
      question: `Comment trouver la température à une date précise ${location}?`,
      answer: `Choisissez ${city ? city.name : 'une ville'} et une date dans la recherche. La fiche affiche la moyenne, le minimum et le maximum quotidiens publiés par ECCC, ainsi que la station utilisée. La période disponible varie selon la station et certains relevés sont manquants.`,
    },
    {
      question: 'Quelle température faisait-il à Montréal le 14 juillet 1914?',
      answer: 'La station Montréal McGill a enregistré une température moyenne de 23,9 °C, un minimum de 16,1 °C et un maximum de 31,7 °C. Cette observation du centre-ville provient d’une station différente de l’aéroport Trudeau utilisé pour le graphique récent de Montréal.',
    },
    {
      question: 'Comment lire le graphique de décembre?',
      answer: 'Chaque année représente un mois de décembre. La moyenne est calculée à partir des moyennes quotidiennes disponibles. Le minimum et le maximum du graphique sont les températures extrêmes observées pendant le mois. Le tableau indique aussi les moyennes des minimums et maximums quotidiens. Les mois incomplets sont signalés et les valeurs manquantes restent absentes.',
    },
    {
      question: 'Que signifie une projection climatique pour 2050?',
      answer: 'L’horizon 2050 est représenté par la période 2031–2060. Les résultats décrivent une moyenne climatique sur 30 ans selon trois scénarios d’émissions. Ils permettent de comparer des climats possibles et ne donnent pas la température d’une journée précise de 2050.',
    },
    {
      question: 'Que représente la plage du 10e au 90e centile?',
      answer: 'Elle décrit la dispersion des résultats de l’ensemble de simulations d’Ouranos pour le scénario choisi. La valeur centrale est la médiane. Cette plage n’est ni un minimum ou maximum quotidien, ni une probabilité de 80 % que la température réelle se situe entre les deux valeurs.',
    },
    {
      question: 'Comment utiliser ces informations pour ma maison?',
      answer: 'Les données aident à préparer une discussion sur le confort d’été, l’isolation, l’étanchéité et les équipements. Clara peut vous aider à préciser votre projet et à chercher un professionnel. Le choix ou le dimensionnement d’un équipement demande une évaluation du bâtiment.',
    },
  ];
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage', '@id': `${url}#page`, url, name: title, description,
        inLanguage: 'fr-CA', dateModified: PREVISIONS_REVIEWED,
        isPartOf: { '@type': 'WebSite', name: 'UNPRO', url: 'https://unpro.ca/' },
        about: { '@type': 'Place', name: city?.name ?? 'Québec, Canada' },
      },
      {
        '@type': 'BreadcrumbList', itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'UNPRO', item: 'https://unpro.ca/' },
          { '@type': 'ListItem', position: 2, name: 'Prévisions', item: 'https://unpro.ca/previsions' },
          ...(city ? [{ '@type': 'ListItem', position: 3, name: city.name, item: url }] : []),
        ],
      },
      {
        '@type': 'FAQPage', mainEntity: faq.map(item => ({
          '@type': 'Question', name: item.question,
          acceptedAnswer: { '@type': 'Answer', text: item.answer },
        })),
      },
    ],
  };
  return { path, title, description, h1, intro, faq, schema };
}

function citySummary(city: ClimateCity) {
  const rows = DECEMBER_HISTORY[city.id];
  const available = rows.filter(row => row.status !== 'unavailable');
  const complete = rows.filter(row => row.status === 'complete');
  const first = [...(city.legacy ?? []), ...city.segments].map(segment => segment.from).sort()[0];
  const current = city.segments.at(-1);
  const stationLinks = [...(city.legacy ?? []), ...city.segments].map(segment => `<li>${esc(segment.stationName)} · identifiant climatique ${esc(segment.climateId)} · période utilisée : ${esc(segment.from)} à ${segment.to ? esc(segment.to) : 'aujourd’hui'}${segment.note ? `. ${esc(segment.note)}` : ''}.</li>`).join('');
  const latest = rows.filter(row => row.year >= 2016);
  const table = `<table><caption>Décembre ${esc(city.name)} — températures observées en °C</caption><thead><tr><th>Année</th><th>Moyenne du mois</th><th>Minimum du mois</th><th>Maximum du mois</th><th>Jours avec une moyenne</th></tr></thead><tbody>${latest.map(row => `<tr><th>${row.year}</th><td>${formatTemperature(row.mean)}</td><td>${formatTemperature(row.absoluteLow)}</td><td>${formatTemperature(row.absoluteHigh)}</td><td>${row.meanDays}/${row.expectedDays}${row.status !== 'complete' ? ' — incomplet' : ''}</td></tr>`).join('')}</tbody></table>`;
  const projection = getCityProjection(city.id);
  const future = projection ? `<section><h2>Climat de ${esc(city.name)} à l’horizon 2050</h2><p>Variation de la température moyenne annuelle pour ${esc(projection.horizonLabel)}, par rapport à ${esc(projection.baselinePeriod)}. ${esc(projection.resolutionLabel)}.</p><table><caption>Projections Ouranos — variation en °C</caption><thead><tr><th>Scénario</th><th>10e centile</th><th>Médiane</th><th>90e centile</th></tr></thead><tbody>${projection.scenarios.map(scenario => `<tr><th>${esc(scenario.label)}</th><td>${signed(scenario.temperatureChangeC.low)}</td><td>${signed(scenario.temperatureChangeC.median)}</td><td>${signed(scenario.temperatureChangeC.high)}</td></tr>`).join('')}</tbody></table><p>${esc(projection.methodology)}</p><p><a href="${esc(projection.sourceUrl)}">${esc(projection.sourceLabel)}</a></p></section>` : '';
  return `<section><h2>Températures historiques à ${esc(city.name)}</h2><p>${esc(city.chartLabel)}. La recherche quotidienne commence le ${esc(first)} selon la couverture des stations sélectionnées. La station récente est ${esc(current?.stationName ?? city.chartLabel)}.</p><p>Le graphique couvre 1961–2025 : ${available.length} mois de décembre avec des données, dont ${complete.length} complets pour les trois mesures. Les observations ne sont pas homogénéisées pour corriger les changements de station ou d’instrument.</p>${table}<details><summary>Stations et périodes utilisées</summary><ul>${stationLinks}</ul></details><p><a href="${esc(city.source)}">Station et normales climatiques officielles d’ECCC</a></p></section>${future}`;
}

/** Crawlable content comes from the same observations, projections and FAQ as the interactive page. */
export function renderPrevisionsSnapshot(template: string, citySlug?: string) {
  const city = citySlug ? getClimateCity(citySlug) : undefined;
  if (citySlug && !city) throw new Error(`Unknown climate city: ${citySlug}`);
  const seo = getPrevisionsSeo(citySlug), url = `https://unpro.ca${seo.path}`;
  const cityLinks = CLIMATE_CITIES.map(item => `<li><a href="/previsions/${item.id}">Températures historiques et climat 2050 à ${esc(item.name)}</a></li>`).join('');
  const summaries = city ? citySummary(city) : `<section><h2>Décembre 2025 dans sept villes du Québec</h2><table><caption>Dernier mois de décembre complet dans l’archive 1961–2025 — °C</caption><thead><tr><th>Ville</th><th>Moyenne du mois</th><th>Minimum du mois</th><th>Maximum du mois</th><th>Jours avec une moyenne</th></tr></thead><tbody>${CLIMATE_CITIES.map(item => {
    const row = DECEMBER_HISTORY[item.id].find(value => value.year === 2025);
    return `<tr><th><a href="/previsions/${item.id}">${esc(item.name)}</a></th><td>${formatTemperature(row?.mean)}</td><td>${formatTemperature(row?.absoluteLow)}</td><td>${formatTemperature(row?.absoluteHigh)}</td><td>${row?.meanDays ?? 0}/31${row?.status !== 'complete' ? ' — incomplet' : ''}</td></tr>`;
  }).join('')}</tbody></table></section>`;
  const body = `<main><header><a href="/">UNPRO.CA</a><p>Prévisions UNPRO.CA</p><h1>${esc(seo.h1)}</h1><p>${esc(seo.intro)}</p></header><section><h2>Quelle température faisait-il?</h2><p>Recherchez une ville et une date avec l’outil interactif. Pour Montréal, l’archive sélectionnée remonte à 1871.</p><p>Exemple vérifié : le 14 juillet 1914 à Montréal McGill, moyenne de 23,9 °C, minimum de 16,1 °C et maximum de 31,7 °C.</p><a href="/previsions/montreal?date=1914-07-14">Consulter le 14 juillet 1914 à Montréal</a></section>${summaries}<nav aria-label="Prévisions par ville"><h2>Explorer les villes</h2><ul>${cityLinks}</ul></nav><section><h2>Préparer votre maison aux prochaines décennies</h2><p>Discutez avec Clara de votre confort, de votre isolation ou de vos travaux pour trouver un professionnel adapté à votre projet.</p><a href="/conversation">Préparer mon projet avec Clara</a></section><section><h2>Questions fréquentes</h2>${seo.faq.map(item => `<h3>${esc(item.question)}</h3><p>${esc(item.answer)}</p>`).join('')}</section><footer><h2>Sources et méthode</h2><p>Observations : ECCC. Calcul des statistiques et présentation : UNPRO. Projections : Ouranos, Portraits climatiques, ESPO-G6-R2 (CMIP6), sous-ensemble de 15 simulations. Les moyennes annuelles projetées et les observations de décembre sont deux indicateurs distincts.</p><p>Données de projection produites et publiées par Ouranos, Portraits climatiques. Données de référence : Environnement et Changement climatique Canada et Ouranos. Modèles : groupes de modélisation CMIP6. Réutilisation et présentation : UNPRO. <a href="https://creativecommons.org/licenses/by/4.0/">Licence CC BY 4.0</a>.</p><ul>${PREVISIONS_SOURCES.map(source => `<li><a href="${esc(source.url)}">${esc(source.name)}</a></li>`).join('')}</ul><p>Révision : 12 décembre 2026.</p></footer></main>`;
  const tags = `<title>${esc(seo.title)}</title><meta name="description" content="${esc(seo.description)}" /><meta name="robots" content="index,follow" /><link rel="canonical" href="${url}" /><meta property="og:title" content="${esc(seo.title)}" /><meta property="og:description" content="${esc(seo.description)}" /><meta property="og:url" content="${url}" /><meta property="og:type" content="website" /><meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content="${esc(seo.title)}" /><meta name="twitter:description" content="${esc(seo.description)}" /><script id="pv-prerender-schema" type="application/ld+json">${JSON.stringify(seo.schema).replace(/</g, '\\u003c')}</script>`;
  return template.replace(/<html[^>]*>/, '<html lang="fr-CA">')
    .replace(/<title>[\s\S]*?<\/title>/g, '')
    .replace(/<meta\b[^>]*(?:name="(?:description|robots|twitter:(?:card|title|description))"|property="og:(?:title|description|url|type)")[^>]*>/g, '')
    .replace(/<link\b[^>]*rel="(?:canonical|alternate)"[^>]*>/g, '')
    .replace(/<script[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/g, '')
    .replace('</head>', `${tags}</head>`)
    .replace('<div id="root"></div>', `<div id="root">${body}</div>`);
}
