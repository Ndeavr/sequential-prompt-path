import { useEffect, useState } from 'react';
import { CalendarDays, Check, MapPin, Search } from 'lucide-react';
import { CLIMATE_CITIES } from '../data/cities';
import { MONTREAL_1914_OBSERVATION } from '../data/example-observation';
import { fetchDailyObservation } from '../lib/historical';
import type { ClimateCity, DailyObservation } from '../lib/types';
import { SourceLink, TemperatureCards } from './ClimatePrimitives';
import { calendarLabel } from './formatClimate';

export default function ObservationExplorer({ city, date, onCityChange, onDateChange }: {
  city: ClimateCity; date: string; onCityChange: (slug: string) => void; onDateChange: (date: string) => void;
}) {
  const [draftDate, setDraftDate] = useState(date);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<DailyObservation | null>(() => city.id === 'montreal' && date === '1914-07-14' ? MONTREAL_1914_OBSERVATION : null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setDraftDate(date); }, [date]);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let timedOut = false;
    setError(null);
    if (city.id === 'montreal' && date === '1914-07-14') {
      setResult(MONTREAL_1914_OBSERVATION); setLoading(false);
      return () => { active = false; controller.abort(); };
    }
    setResult(null); setLoading(true);
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 25000);
    void fetchDailyObservation(city, date, controller.signal).then(observation => {
      if (active) setResult(observation);
    }).catch((cause: unknown) => {
      if (active && (!controller.signal.aborted || timedOut)) setError(timedOut ? 'Les archives mettent trop de temps à répondre. Votre sélection est conservée; vous pouvez réessayer.' : cause instanceof Error ? cause.message : 'Impossible de consulter les archives pour le moment. Réessayez.');
    }).finally(() => { window.clearTimeout(timeout); if (active) setLoading(false); });
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [city, date, retry]);
  const current = result?.cityId === city.id && result.date === date ? result : null;
  const hasValues = current && Object.values(current.temperature).some(value => value !== null);
  const earliest = [...city.segments, ...(city.legacy ?? [])].map(segment => segment.from).sort()[0];
  return <section id="observations" className="pv-explorer" aria-labelledby="pv-explorer-title">
    <div className="pv-explorer-heading"><h2 id="pv-explorer-title"><CalendarDays size={19} aria-hidden="true" />Quel temps faisait-il ce jour-là?</h2><span className="pv-tag">Archives ECCC</span></div>
    <form className="pv-search-form" onSubmit={event => { event.preventDefault(); if (draftDate === date) setRetry(value => value + 1); else onDateChange(draftDate); }}>
      <div className="pv-field"><label htmlFor="pv-city">Votre ville</label><div className="pv-input-wrap"><MapPin size={18} aria-hidden="true" /><select id="pv-city" value={city.id} onChange={event => onCityChange(event.target.value)}>{CLIMATE_CITIES.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></div></div>
      <div className="pv-field"><label htmlFor="pv-date">La date à explorer</label><div className="pv-input-wrap"><CalendarDays size={18} aria-hidden="true" /><input id="pv-date" type="date" value={draftDate} onChange={event => setDraftDate(event.target.value)} required aria-describedby="pv-date-help" /></div></div>
      <button className="pv-primary-button" type="submit" disabled={loading}><Search size={18} aria-hidden="true" />{loading ? 'Recherche…' : 'Voir les températures'}</button>
    </form>
    <p id="pv-date-help" className="pv-form-help">Couverture des stations sélectionnées à partir du {calendarLabel(earliest)}. <button type="button" onClick={() => { setDraftDate('2025-12-25'); onDateChange('2025-12-25'); }}>Essayer le 25 décembre 2025</button>{city.id === 'montreal' && <><span aria-hidden="true"> · </span><button type="button" onClick={() => { setDraftDate('1914-07-14'); onDateChange('1914-07-14'); }}>Revenir en 1914</button></>}</p>
    <div className="pv-observation-result" aria-live="polite" aria-atomic="true">
      {error ? <div className="pv-error" role="alert"><h3>Cette recherche n’a pas pu aboutir.</h3><p>{error}</p><button type="button" className="pv-small-button" onClick={() => setRetry(value => value + 1)}>Réessayer la même recherche</button></div> : <>
        <div className="pv-result-title"><h3>{calendarLabel(date)} <span>à {city.name}</span></h3>{hasValues && <span className="pv-observation-badge"><Check size={13} aria-hidden="true" />Observation {current.status === 'partial' ? 'partielle' : 'historique'}</span>}</div>
        <TemperatureCards mean={current?.temperature.mean ?? null} low={current?.temperature.low ?? null} high={current?.temperature.high ?? null} loading={loading} />
        {loading && <p className="pv-inline-notice" role="status">Consultation des observations de la station…</p>}
        {current?.station && <p className="pv-station"><MapPin size={14} aria-hidden="true" />{current.station.stationName} · identifiant {current.station.climateId}</p>}
        {current?.notice && <p className="pv-inline-notice">{current.notice}</p>}
        {current?.status === 'future-date' && <a href="#projections" className="pv-text-link">Découvrir les projections climatiques vers 2050 →</a>}
        {current?.status === 'partial' && <p className="pv-inline-notice">Certaines mesures manquent dans l’archive de cette journée. Les valeurs disponibles restent affichées.</p>}
        {current && Object.values(current.flags).some(flag => flag) && <p className="pv-inline-notice">Indicateurs ECCC : {Object.entries(current.flags).filter(([, flag]) => flag).map(([key, flag]) => `${key === 'mean' ? 'moyenne' : key === 'low' ? 'minimum' : 'maximum'} ${flag}`).join(' · ')}. Consultez l’observation source pour sa qualification.</p>}
        {current?.sourceUrl && <div className="pv-result-source"><SourceLink href={current.sourceUrl}>Consulter cette observation chez ECCC</SourceLink></div>}
      </>}
    </div>
  </section>;
}
