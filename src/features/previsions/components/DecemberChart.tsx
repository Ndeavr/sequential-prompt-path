import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Box, Download, LineChart, Move3D, RotateCcw, Table2, X } from 'lucide-react';
import type { ClimateCity, MonthObservation } from '../lib/types';
import { temperature } from './formatClimate';

type PlotlyApi = {
  newPlot: (node: HTMLElement, traces: unknown[], layout: object, config: object) => Promise<unknown>;
  relayout: (node: HTMLElement, layout: object) => Promise<unknown>;
  purge: (node: HTMLElement) => void;
  Plots: { resize: (node: HTMLElement) => void };
};
type PlotlyWindow = Window & { Plotly?: PlotlyApi };
type PlotlyNode = HTMLDivElement & {
  on?: (event: string, listener: () => void) => void;
  removeListener?: (event: string, listener: () => void) => void;
};
let plotlyPromise: Promise<PlotlyApi> | undefined;

function loadPlotly(): Promise<PlotlyApi> {
  const loaded = (window as PlotlyWindow).Plotly;
  if (loaded) return Promise.resolve(loaded);
  if (!plotlyPromise) {
    plotlyPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/assets/vendor/plotly-gl3d-3.0.1.min.js';
      script.async = true;
      const timer = window.setTimeout(() => { script.remove(); plotlyPromise = undefined; reject(new Error('Le graphique 3D prend trop de temps à charger.')); }, 25000);
      script.onload = () => {
        window.clearTimeout(timer);
        const api = (window as PlotlyWindow).Plotly;
        if (api) resolve(api);
        else { plotlyPromise = undefined; reject(new Error('Le moteur 3D est indisponible.')); }
      };
      script.onerror = () => { window.clearTimeout(timer); script.remove(); plotlyPromise = undefined; reject(new Error('Le moteur 3D est indisponible.')); };
      document.head.appendChild(script);
    });
  }
  return plotlyPromise;
}

const SERIES = [
  { key: 'absoluteLow', days: 'lowDays', label: 'Minimum observé', short: 'Minimum', color: '#2865d4' },
  { key: 'mean', days: 'meanDays', label: 'Moyenne du mois', short: 'Moyenne', color: '#008979' },
  { key: 'absoluteHigh', days: 'highDays', label: 'Maximum observé', short: 'Maximum', color: '#c05c11' },
] as const;
function sceneFrame(width: number) {
  const compact = width < 600;
  return {
    compact,
    margin: { l: 20, r: 25, t: 8, b: 8 },
    camera: {
      eye: compact ? { x: 0.4, y: -2.4, z: 1.25 } : { x: 0.2, y: -2.45, z: 1.15 },
      center: { x: 0, y: 0, z: compact ? 0 : -0.05 },
      projection: { type: 'orthographic' },
    },
    aspectratio: compact ? { x: 1.55, y: 0.75, z: 1.05 } : { x: width < 850 ? 2.1 : 2.65, y: 0.9, z: 1.45 },
    ticktext: compact ? ['Min.', 'Moy.', 'Max.'] : ['Minimum', 'Moyenne', 'Maximum'],
  };
}

function Chart2D({ rows, city, id }: { rows: MonthObservation[]; city: ClimateCity; id: string }) {
  const bounds = rows.flatMap(row => [row.absoluteLow, row.mean, row.absoluteHigh]).filter((value): value is number => value !== null);
  const min = Math.floor(Math.min(...bounds, -10) / 10) * 10 - 5;
  const max = Math.ceil(Math.max(...bounds, 10) / 10) * 10 + 5;
  const width = 940, height = 430, left = 56, right = 22, top = 30, bottom = 48;
  const from = rows[0]?.year ?? 1961, to = rows[rows.length - 1]?.year ?? 2025;
  const x = (year: number) => left + (year - from) / Math.max(1, to - from) * (width - left - right);
  const y = (value: number) => top + (max - value) / (max - min) * (height - top - bottom);
  const ticks = Array.from({ length: Math.floor((max - min) / 10) + 1 }, (_, index) => Math.ceil(min / 10) * 10 + index * 10).filter(tick => tick <= max);
  return <div className="pv-chart-2d"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title ${id}-desc`}>
    <title id={`${id}-title`}>Températures de décembre à {city.name}, de {from} à {to}</title>
    <desc id={`${id}-desc`}>Les trois courbes présentent le minimum observé, la moyenne du mois et le maximum observé. Les cercles creux indiquent un mois incomplet. Consultez le tableau pour les valeurs exactes.</desc>
    {ticks.map(tick => <g key={tick}><line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} stroke={tick === 0 ? '#9aaec6' : '#e7edf4'} strokeDasharray={tick === 0 ? '5 4' : undefined} /><text x={left - 10} y={y(tick) + 4} textAnchor="end">{tick}°</text></g>)}
    {[1961, 1970, 1980, 1990, 2000, 2010, 2020, 2025].filter(year => year >= from && year <= to).map(year => <text key={year} x={x(year)} y={height - 16} textAnchor="middle">{year}</text>)}
    {SERIES.map(series => {
      let previousComplete = false;
      const path = rows.map(row => {
        const value = row[series.key];
        const complete = value !== null && row[series.days] === row.expectedDays;
        if (!complete) { previousComplete = false; return ''; }
        const segment = `${previousComplete ? 'L' : 'M'}${x(row.year).toFixed(2)},${y(value).toFixed(2)}`;
        previousComplete = true;
        return segment;
      }).join(' ');
      return <g key={series.key}>
        <path d={path} fill="none" stroke={series.color} strokeWidth={series.key === 'mean' ? 2.8 : 1.8} strokeLinejoin="round" />
        {rows.map(row => row[series.key] !== null ? <circle key={row.year} cx={x(row.year)} cy={y(row[series.key]!)} r={row[series.days] === row.expectedDays ? 2.2 : 4.1} fill={row[series.days] === row.expectedDays ? series.color : 'white'} stroke={series.color} strokeWidth={1.5}><title>{row.year} — {series.label} : {temperature(row[series.key])}, {row[series.days]}/{row.expectedDays} jours</title></circle> : null)}
      </g>;
    })}
  </svg></div>;
}

function Chart3D({ rows, city, onFallback }: { rows: MonthObservation[]; city: ClimateCity; onFallback: (message: string) => void }) {
  const host = useRef<PlotlyNode>(null);
  const apiRef = useRef<PlotlyApi | null>(null);
  const [interactive, setInteractive] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => { setInteractive(false); }, [city.id]);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let disposed = false;
    let observer: ResizeObserver | undefined;
    const contextLost = () => { if (!disposed) onFallback('La vue 3D a perdu son contexte graphique.'); };
    setReady(false);
    const render = async () => {
      try {
        const api = await loadPlotly();
        if (disposed) return;
        apiRef.current = api;
        const frame = sceneFrame(node.clientWidth);
        const traces = SERIES.flatMap((series, index) => {
          const complete = rows.map(row => row[series.days] === row.expectedDays ? row[series.key] : null);
          const partial = rows.filter(row => row[series.days] !== row.expectedDays && row[series.key] !== null);
          return [{
            type: 'scatter3d', mode: 'lines+markers', name: series.label,
            x: rows.map(row => row.year), y: rows.map(() => index), z: complete,
            line: { color: series.color, width: series.key === 'mean' ? (frame.compact ? 5 : 7) : (frame.compact ? 4 : 5) }, marker: { color: series.color, size: frame.compact ? 2.5 : 3.1 },
            connectgaps: false, customdata: rows.map(row => [row[series.days], row.expectedDays, row.climateId ?? (row.climateIds ?? []).join(', ')]),
            hovertemplate: `<b>Décembre %{x}</b><br>${series.label} : %{z:.1f} °C<br>%{customdata[0]}/%{customdata[1]} jours<br>Station %{customdata[2]}<extra></extra>`,
          }, {
            type: 'scatter3d', mode: 'markers', name: `${series.label} — partiel`,
            x: partial.map(row => row.year), y: partial.map(() => index), z: partial.map(row => row[series.key]),
            marker: { color: series.color, size: 5, symbol: 'circle-open', line: { width: 2, color: series.color } },
            customdata: partial.map(row => [row[series.days], row.expectedDays]),
            hovertemplate: `<b>Décembre %{x} · partiel</b><br>${series.label} : %{z:.1f} °C<br>%{customdata[0]}/%{customdata[1]} jours<extra></extra>`,
          }];
        });
        await api.newPlot(node, traces, {
          autosize: true, margin: frame.margin, paper_bgcolor: 'rgba(0,0,0,0)',
          font: { family: 'Inter, system-ui, sans-serif', color: '#53677e', size: frame.compact ? 10 : 12 }, showlegend: false,
          scene: {
            camera: frame.camera, dragmode: 'orbit', aspectmode: 'manual', aspectratio: frame.aspectratio,
            xaxis: { title: { text: 'Année', font: { size: 11 } }, range: [1958, 2028], tickvals: [1961, 1980, 2000, 2025], backgroundcolor: '#f4f7fc', gridcolor: '#dce5ef', showbackground: true, zeroline: false },
            yaxis: { title: { text: '' }, tickvals: [0, 1, 2], ticktext: frame.ticktext, range: [-0.3, 2.3], backgroundcolor: '#f8fafc', gridcolor: '#dce5ef', showbackground: true, zeroline: false },
            zaxis: { title: { text: '°C', font: { size: 11 } }, dtick: 10, backgroundcolor: '#f8fafc', gridcolor: '#dce5ef', showbackground: true, zerolinecolor: '#9aaec6', zerolinewidth: 2 },
          },
        }, { responsive: true, displayModeBar: false, displaylogo: false, scrollZoom: false, staticPlot: false });
        if (disposed) { api.purge(node); return; }
        const canvases = Array.from(node.querySelectorAll('canvas'));
        if (!canvases.some(canvas => canvas.width > 0 && canvas.height > 0)) throw new Error('La vue 3D n’a pas pu être dessinée sur cet appareil.');
        node.on?.('plotly_webglcontextlost', contextLost);
        setReady(true);
        let previousWidth = node.clientWidth;
        observer = new ResizeObserver(() => {
          const width = node.clientWidth;
          if (!disposed && node.isConnected && width !== previousWidth) {
            previousWidth = width;
            const nextFrame = sceneFrame(width);
            void api.relayout(node, { margin: nextFrame.margin, 'scene.camera': nextFrame.camera, 'scene.aspectratio': nextFrame.aspectratio, 'scene.yaxis.ticktext': nextFrame.ticktext, 'font.size': nextFrame.compact ? 10 : 12 });
            api.Plots.resize(node);
          }
        });
        observer.observe(node);
      } catch (error) {
        if (!disposed) onFallback(error instanceof Error ? error.message : 'La vue 3D est indisponible sur cet appareil.');
      }
    };
    void render();
    return () => { disposed = true; observer?.disconnect(); node.removeListener?.('plotly_webglcontextlost', contextLost); apiRef.current?.purge(node); };
  }, [rows, city.id, onFallback]);

  return <div className="pv-chart-3d-wrap">
    <div className="pv-chart-3d-controls">
      <button type="button" className={interactive ? 'pv-small-button pv-active' : 'pv-small-button'} onClick={() => setInteractive(value => !value)} aria-pressed={interactive} disabled={!ready}>{interactive ? <X size={15} /> : <Move3D size={15} />}{interactive ? 'Terminer la rotation' : 'Explorer en 3D'}</button>
      {interactive && <button type="button" className="pv-small-button" aria-label="Réinitialiser l’angle de vue" onClick={() => { if (host.current) void apiRef.current?.relayout(host.current, { 'scene.camera': sceneFrame(host.current.clientWidth).camera }); }}><RotateCcw size={15} />Vue initiale</button>}
    </div>
    {!ready && <div className="pv-chart-loading" role="status">Préparation du graphique 3D…</div>}
    <div ref={host} className={`pv-chart-3d${interactive ? ' pv-chart-interactive' : ''}`} role="img" aria-label={`Graphique 3D des températures de décembre à ${city.name}, de 1961 à 2025. Une vue 2D et un tableau sont disponibles.`} />
    <p className="pv-chart-gesture">{interactive ? 'Glissez pour tourner. Utilisez « Terminer la rotation » pour reprendre le défilement.' : 'Un point par année. Activez « Explorer en 3D » pour tourner le graphique.'}</p>
  </div>;
}

function HistoryTable({ rows, city }: { rows: MonthObservation[]; city: ClimateCity }) {
  return <div className="pv-data-table-wrap" tabIndex={0} role="region" aria-label={`Tableau des températures de décembre à ${city.name}, défilement horizontal possible`}>
    <table className="pv-data-table"><caption>Décembre à {city.name} · Les températures sont en °C. Jours valides : moyenne / minimum / maximum.</caption>
      <thead><tr><th scope="col">Année</th><th scope="col">Moyenne du mois</th><th scope="col">Minimum observé</th><th scope="col">Maximum observé</th><th scope="col">Moyenne des minimums</th><th scope="col">Moyenne des maximums</th><th scope="col">Jours valides</th><th scope="col">Station ECCC</th></tr></thead>
      <tbody>{[...rows].reverse().map(row => <tr key={row.year}><th scope="row">{row.year}{row.status === 'partial' && <span className="pv-partial-label">Partiel</span>}</th><td>{temperature(row.mean)}</td><td>{temperature(row.absoluteLow)}</td><td>{temperature(row.absoluteHigh)}</td><td>{temperature(row.low)}</td><td>{temperature(row.high)}</td><td>{row.meanDays} / {row.lowDays} / {row.highDays}<span className="pv-table-muted">sur {row.expectedDays}</span></td><td>{row.climateId ?? row.climateIds?.join(', ') ?? '—'}</td></tr>)}</tbody>
    </table>
  </div>;
}

export default function DecemberChart({ rows, city }: { rows: MonthObservation[]; city: ClimateCity }) {
  const id = useId();
  const [view, setView] = useState<'3d' | '2d' | 'table'>(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? '2d' : '3d');
  const [fallback, setFallback] = useState<string | null>(null);
  const fallbackHandler = useMemo(() => (message: string) => { setFallback(message); setView('2d'); }, []);
  const completeRows = rows.filter(row => row.status === 'complete');
  const partialRows = rows.filter(row => row.status === 'partial');
  const means = completeRows.filter(row => row.mean !== null);
  const warmest = means.length ? means.reduce((best, row) => row.mean! > best.mean! ? row : best) : null;
  const coldest = means.length ? means.reduce((best, row) => row.mean! < best.mean! ? row : best) : null;
  const downloadCsv = () => {
    const headings = ['Annee', 'Moyenne_C', 'Minimum_observe_C', 'Maximum_observe_C', 'Moyenne_minimums_C', 'Moyenne_maximums_C', 'Jours_moyenne', 'Jours_minimum', 'Jours_maximum', 'Statut', 'Station_climatique'];
    const csv = '\uFEFF' + [headings, ...rows.map(row => [row.year, row.mean, row.absoluteLow, row.absoluteHigh, row.low, row.high, row.meanDays, row.lowDays, row.highDays, row.status, row.climateId ?? row.climateIds?.join('|') ?? ''])].map(row => row.join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `UNPRO-Decembre-${city.id}-1961-2025.csv`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <div className="pv-chart-card">
    <div className="pv-chart-toolbar"><div className="pv-chart-switch" role="group" aria-label="Affichage des températures">
      {([{ key: '3d', label: 'Vue 3D', Icon: Box }, { key: '2d', label: 'Vue 2D', Icon: LineChart }, { key: 'table', label: 'Tableau', Icon: Table2 }] as const).map(({ key, label, Icon }) => <button type="button" key={key} aria-pressed={view === key} onClick={() => { setView(key); setFallback(null); }} className={view === key ? 'pv-selected' : ''}><Icon size={16} aria-hidden="true" />{label}</button>)}
    </div><button type="button" className="pv-csv-button" aria-label="Télécharger les données au format CSV" onClick={downloadCsv}><Download size={15} aria-hidden="true" /><span>Les données</span><span className="pv-sr"> au format CSV</span></button></div>
    <div className="pv-legend" aria-label="Légende">{SERIES.map(series => <span key={series.key}><i style={{ background: series.color }} />{series.label}</span>)}</div>
    {fallback && <p className="pv-inline-notice" role="status">{fallback} La vue 2D présente les mêmes observations.</p>}
    {view === '3d' ? <Chart3D rows={rows} city={city} onFallback={fallbackHandler} /> : view === '2d' ? <Chart2D rows={rows} city={city} id={id} /> : <HistoryTable rows={rows} city={city} />}
    <div className="pv-chart-insights">
      {coldest && <div><span>Décembre le plus froid*</span><strong>{coldest.year} <em>{temperature(coldest.mean)}</em></strong></div>}
      {warmest && <div><span>Décembre le plus doux*</span><strong>{warmest.year} <em>{temperature(warmest.mean)}</em></strong></div>}
      <div><span>Couverture de la série</span><strong>{completeRows.length}<em> mois complets / {rows.length}</em></strong></div>
    </div>
    <p className="pv-chart-footnote">* Selon la moyenne des mois complets présentés. {partialRows.length > 0 ? `${partialRows.length} mois partiels : points creux et courbes interrompues. ` : ''}Minimum et maximum : extrêmes observés dans le mois, moyenne : moyenne des températures moyennes quotidiennes.</p>
  </div>;
}
