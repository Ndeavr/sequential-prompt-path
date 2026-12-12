import { ArrowDown, ArrowUp, ExternalLink, Thermometer } from 'lucide-react';
import type { ReactNode } from 'react';
import { temperature } from './formatClimate';

export function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="pv-source" href={href} target="_blank" rel="noopener noreferrer">{children}<ExternalLink size={13} aria-hidden="true" /><span className="pv-sr"> (nouvel onglet)</span></a>;
}

export function TemperatureCards({ mean, low, high, loading = false }: { mean: number | null; low: number | null; high: number | null; loading?: boolean }) {
  const cards = [
    { key: 'mean', label: 'Moyenne du jour', detail: 'Température moyenne publiée', value: mean, Icon: Thermometer },
    { key: 'low', label: 'Minimum du jour', detail: 'Température la plus basse', value: low, Icon: ArrowDown },
    { key: 'high', label: 'Maximum du jour', detail: 'Température la plus élevée', value: high, Icon: ArrowUp },
  ];
  return <div className="pv-temperature-grid" aria-busy={loading}>
    {cards.map(({ key, label, detail, value, Icon }) => <div className={`pv-temperature-card pv-temperature-${key}`} key={key}>
      <div className="pv-temperature-label"><span>{label}</span><Icon size={20} aria-hidden="true" /></div>
      <p className={loading ? 'pv-temperature-value pv-loading-value' : 'pv-temperature-value'}>{loading ? '…' : temperature(value)}</p>
      <p className="pv-temperature-detail">{!loading && value == null ? 'Observation indisponible' : detail}</p>
    </div>)}
  </div>;
}
