import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, BarChart3, BookOpen, ChevronRight, CloudSun, House, ShieldCheck } from 'lucide-react';
import { BRAND } from '@/config/branding';
import SeoHead from '@/seo/components/SeoHead';
import { injectJsonLd } from '@/lib/seoSchema';
import { CLIMATE_CITIES, DECEMBER_NORMALS, getClimateCity } from '@/features/previsions/data/cities';
import { DECEMBER_HISTORY, DECEMBER_METADATA } from '@/features/previsions/data/december-observations';
import { getPrevisionsSeo } from '@/features/previsions/lib/seo';
import ObservationExplorer from '@/features/previsions/components/ObservationExplorer';
import DecemberChart from '@/features/previsions/components/DecemberChart';
import ProjectionPanel from '@/features/previsions/components/ProjectionPanel';
import { SourceLink } from '@/features/previsions/components/ClimatePrimitives';
import { calendarLabel, temperature } from '@/features/previsions/components/formatClimate';
import '@/features/previsions/components/previsions.css';

export default function PagePrevisions() {
  const { citySlug } = useParams<{ citySlug?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const city = getClimateCity(citySlug || 'montreal');
  const seo = useMemo(() => getPrevisionsSeo(citySlug), [citySlug]);
  const date = searchParams.get('date') || (city?.id === 'montreal' ? '1914-07-14' : '2025-12-24');
  useEffect(() => {
    document.getElementById('pv-prerender-schema')?.remove();
    if (!city) return;
    return injectJsonLd(seo.schema);
  }, [city, seo]);
  const changeCity = (slug: string) => { const query = new URLSearchParams(searchParams); query.set('date', date); navigate(`/previsions/${slug}?${query.toString()}`); };
  const changeDate = (next: string) => { const query = new URLSearchParams(searchParams); query.set('date', next); setSearchParams(query); };

  return <div className="pv-page">
    <SeoHead title={seo.title} description={seo.description} canonical={`https://unpro.ca${seo.path}`} includeAlternates={false} noindex={!city} />
    <a href="#pv-main" className="pv-skip">Passer au contenu</a>
    <header className="pv-header"><div className="pv-header-inner">
      <Link to="/" className="pv-brand-home" aria-label="UNPRO — Accueil"><img src={BRAND.logoWordmarkBlue} alt="UNPRO" width="132" height="35" /></Link><span className="pv-brand-divider" aria-hidden="true" /><Link to="/previsions" className="pv-brand-section">Prévisions<span>UNPRO.CA</span></Link>
      <nav aria-label="Dans cette page"><a href="#observations">Un jour précis</a><a href="#historique">L’évolution</a><a href="#projections">Vers 2050</a></nav><Link className="pv-header-cta" to="/conversation">Parler à Clara<ArrowRight size={15} aria-hidden="true" /></Link>
    </div></header>
    {!city ? <main id="pv-main" className="pv-container pv-not-found"><h1>Choisissez une ville du Québec.</h1><p>Cette ville ne fait pas partie des stations proposées. Retrouvez les observations et projections des villes disponibles.</p><div className="pv-city-links">{CLIMATE_CITIES.map(option => <Link key={option.id} to={`/previsions/${option.id}`}>{option.name}<ChevronRight size={14} /></Link>)}</div></main> : <main id="pv-main">
      <div className="pv-hero"><div className="pv-container">
        <p className="pv-eyebrow"><CloudSun size={16} aria-hidden="true" />Prévisions UNPRO.CA<span className="pv-eyebrow-dot" />Québec</p>
        <h1>{citySlug ? <>Le climat de {city.name},<br /><span>hier et demain.</span></> : <>Le climat de votre ville,<br /><span>hier et demain.</span></>}</h1>
        <p className="pv-hero-copy">Retrouvez la température d’un jour marquant, explorez les hivers d’hier et découvrez ce que les scénarios climatiques nous apprennent sur 2050.</p>
        <div className="pv-hero-trust"><span><ShieldCheck size={15} aria-hidden="true" />Observations d’Environnement Canada</span><span><BookOpen size={15} aria-hidden="true" />Projections documentées</span></div>
        <ObservationExplorer city={city} date={date} onCityChange={changeCity} onDateChange={changeDate} />
      </div></div>
      <div className="pv-container pv-content">
        <nav className="pv-section-nav" aria-label="Explorer le climat"><a href="#historique"><span>01</span>Les hivers d’hier</a><a href="#projections"><span>02</span>Les horizons de demain</a><a href="#maison"><span>03</span>Votre maison</a></nav>
        <section id="historique" className="pv-history" aria-labelledby="pv-history-title">
          <div className="pv-section-heading"><div><p className="pv-eyebrow"><BarChart3 size={15} aria-hidden="true" />1961–2025 · Observations</p><h2 id="pv-history-title">Décembre, année après année.</h2><p>{city.chartLabel}. Trois mesures pour lire l’histoire de ses hivers.</p></div><span className="pv-tag">65 années comparées</span></div>
          <DecemberChart rows={DECEMBER_HISTORY[city.id]} city={city} />
          <div className="pv-normal-strip"><div><strong>Un décembre de référence</strong><span>Normales climatiques {DECEMBER_NORMALS[city.id].period}</span></div><dl><div><dt>Moyenne</dt><dd>{temperature(DECEMBER_NORMALS[city.id].mean)}</dd></div><div><dt>Moyenne des minimums</dt><dd>{temperature(DECEMBER_NORMALS[city.id].low)}</dd></div><div><dt>Moyenne des maximums</dt><dd>{temperature(DECEMBER_NORMALS[city.id].high)}</dd></div></dl><SourceLink href={city.source}>Source ECCC</SourceLink></div>
          <details className="pv-method-detail"><summary>Méthode, stations et jours manquants</summary><div>
            <p>La moyenne du mois est calculée à partir des températures moyennes quotidiennes publiées par Environnement et Changement climatique Canada. Le minimum et le maximum du graphique sont les valeurs extrêmes observées pendant le mois. Les normales ci-dessus sont des moyennes de référence sur 30 ans.</p>
            <p>Un mois est complet lorsqu’il contient 31 observations valides pour chacune des trois mesures. Les mois partiels sont calculés avec les journées disponibles; leurs points sont creux et leurs courbes interrompues. Leurs extrêmes peuvent être différents de ceux du mois complet. Aucune valeur manquante n’est remplacée.</p>
            <p>Les stations peuvent changer au cours de la période. Cette visualisation utilise les observations publiées et ne constitue pas une analyse de tendance sur une série homogénéisée. Les indicateurs ECCC qui accompagnent les valeurs publiées sont conservés dans la source.</p>
            <ul>{city.segments.map(station => <li key={station.climateId}><strong>{station.stationName}</strong> · {station.climateId} · du {calendarLabel(station.from)} {station.to ? `au ${calendarLabel(station.to)}` : 'à la période la plus récente disponible'}.</li>)}</ul>
            <p>Décembre 2026 est exclu, car le mois n’était pas terminé au moment de la préparation de la série. Données récupérées le {calendarLabel(DECEMBER_METADATA.retrievedAt.slice(0, 10))}.</p>
            <SourceLink href="https://api.weather.gc.ca/collections/climate-daily?f=html">Catalogue des observations quotidiennes ECCC</SourceLink>
            <div className="pv-method-downloads"><a href="/data/previsions/decembre-1961-2025.csv" download>Données des sept villes (CSV)</a><a href="/data/previsions/stations.json" download>Stations et périodes (JSON)</a><a href="/data/previsions/sources.json" download>Provenance des données (JSON)</a></div>
          </div></details>
        </section>
        <ProjectionPanel city={city} />
        <section id="maison" className="pv-home-section" aria-labelledby="pv-home-title"><div className="pv-home-icon"><House size={34} aria-hidden="true" /></div><div><p className="pv-eyebrow">Votre climat. Votre maison.</p><h2 id="pv-home-title">Préparez votre maison<br />aux années qui viennent.</h2><p>Isolation, ventilation, confort d’été, gestion de l’eau : Clara vous aide à préciser les besoins de votre propriété et à trouver le bon professionnel.</p><Link className="pv-primary-button" to="/conversation">Parler de ma maison à Clara<ArrowRight size={17} aria-hidden="true" /></Link></div></section>
        <section className="pv-faq" aria-labelledby="pv-faq-title"><div className="pv-section-heading"><div><p className="pv-eyebrow">Pour bien lire les données</p><h2 id="pv-faq-title">Vos questions, clairement.</h2></div></div>{seo.faq.map(item => <details key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</section>
        <section className="pv-other-cities" aria-labelledby="pv-cities-title"><h2 id="pv-cities-title">Explorer d’autres villes du Québec</h2><div className="pv-city-links">{CLIMATE_CITIES.map(option => <Link key={option.id} to={`/previsions/${option.id}?date=${encodeURIComponent(date)}`} aria-current={city.id === option.id ? 'page' : undefined}>{option.name}<ChevronRight size={14} aria-hidden="true" /></Link>)}</div></section>
      </div>
    </main>}
    <footer className="pv-footer"><div className="pv-container"><p><strong>Prévisions UNPRO.CA</strong><span>Comprendre le climat. Mieux habiter.</span></p><div><Link to="/">UNPRO.CA</Link><a href="https://climate.weather.gc.ca/" target="_blank" rel="noopener noreferrer">Environnement Canada</a><a href="https://www.ouranos.ca/fr/portraits-climatiques" target="_blank" rel="noopener noreferrer">Ouranos</a></div></div></footer>
  </div>;
}
