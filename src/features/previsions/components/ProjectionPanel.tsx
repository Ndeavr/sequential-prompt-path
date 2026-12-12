import { useState } from 'react';
import { ArrowUpRight, Compass, Layers3 } from 'lucide-react';
import { getCityProjection, PROJECTION_PROVENANCE } from '../lib/projections';
import { SourceLink } from './ClimatePrimitives';
import { temperature } from './formatClimate';
import type { ClimateCity } from '../lib/types';

export default function ProjectionPanel({ city }: { city: ClimateCity }) {
  const [season, setSeason] = useState<'annual' | 'winter'>('annual');
  const [horizonId, setHorizonId] = useState('2031-2060');
  const projection = getCityProjection(city.id);
  const horizons = season === 'winter' ? projection?.winterHorizons : projection?.horizons;
  const horizon = horizons?.find(item => item.id === horizonId) ?? horizons?.[0];
  const scenarios = horizon?.scenarios ?? projection?.scenarios ?? [];
  return <section id="projections" className="pv-projections" aria-labelledby="pv-projections-title">
    <div className="pv-section-heading"><div><p className="pv-eyebrow"><Compass size={15} aria-hidden="true" />Le climat de demain</p><h2 id="pv-projections-title">{city.name}, vers 2050.</h2><p>Explorer plusieurs trajectoires pour mieux préparer les années à venir.</p></div><span className="pv-tag pv-tag-projection">Projections climatiques</span></div>
    {projection ? <>
      <div className="pv-projection-filters"><div className="pv-chart-switch" role="group" aria-label="Période de l’année projetée"><button type="button" className={season === 'annual' ? 'pv-selected' : ''} aria-pressed={season === 'annual'} onClick={() => setSeason('annual')}>Année entière</button><button type="button" className={season === 'winter' ? 'pv-selected' : ''} aria-pressed={season === 'winter'} onClick={() => setSeason('winter')}>Hiver · déc. à fév.</button></div><label>Horizon<select aria-label="Horizon" value={horizonId} onChange={event => setHorizonId(event.target.value)}>{horizons?.map(item => <option value={item.id} key={item.id}>{item.horizonLabel}</option>)}</select></label></div>
      <div className="pv-projection-context"><Layers3 size={20} aria-hidden="true" /><p><strong>{horizon?.horizonLabel ?? projection.horizonLabel}</strong><span>Évolution de la température moyenne {season === 'annual' ? 'annuelle' : 'hivernale (décembre à février)'} par rapport à {projection.baselinePeriod}.</span></p></div>
      <div className="pv-scenario-grid" aria-live="polite">{scenarios.map((scenario, index) => <article className={`pv-scenario-card pv-scenario-${index}`} key={scenario.id}>
        <span className="pv-scenario-label">{scenario.label.split(' · ').slice(1).join(' · ') || scenario.label}</span><span className="pv-scenario-code">{scenario.label.split(' · ')[0]}</span>
        <p className="pv-scenario-value">{temperature(scenario.temperatureChangeC.median, true)}<ArrowUpRight size={23} aria-hidden="true" /></p>
        <p className="pv-scenario-caption">Écart médian projeté</p>
        <div className="pv-scenario-range"><span>Plage des modèles · p10–p90</span><strong>{temperature(scenario.temperatureChangeC.low, true)} à {temperature(scenario.temperatureChangeC.high, true)}</strong></div>
      </article>)}</div>
      <div className="pv-projection-explanation"><p>Ces scénarios décrivent un climat moyen sur plusieurs décennies. Ils aident à comparer les futurs possibles; ils ne donnent pas la météo d’une journée précise en 2050.</p><p className="pv-muted">La plage p10–p90 décrit la dispersion de l’ensemble de modèles. Elle ne représente pas une probabilité de réalisation de 80 %.</p></div>
      <details className="pv-method-detail"><summary>Comprendre les scénarios et leur échelle</summary><div><p>{projection.methodology}</p><p>{projection.resolutionLabel}</p><p>Lieu de référence : {projection.locationLabel}.</p><p>{PROJECTION_PROVENANCE.attribution}</p><SourceLink href={PROJECTION_PROVENANCE.license.url}>Licence Creative Commons Attribution 4.0</SourceLink></div></details>
      <SourceLink href={projection.sourceUrl}>{projection.sourceLabel}</SourceLink>
    </> : <div className="pv-inline-notice"><p>Les projections chiffrées pour cette ville seront affichées lorsqu’une série locale documentée sera disponible.</p><SourceLink href="https://www.ouranos.ca/fr/portraits-climatiques">Explorer les Portraits climatiques d’Ouranos</SourceLink></div>}
  </section>;
}
