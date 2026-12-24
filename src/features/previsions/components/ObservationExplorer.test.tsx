import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getClimateCity } from '../data/cities';
import { fetchDailyObservation } from '../lib/historical';
import type { ClimateCity, DailyObservation } from '../lib/types';
import ObservationExplorer from './ObservationExplorer';

vi.mock('../lib/historical', () => ({ fetchDailyObservation: vi.fn() }));

const fetchObservation = vi.mocked(fetchDailyObservation);
const montreal = getClimateCity('montreal')!;
const quebec = getClimateCity('quebec')!;
const props = { onCityChange: vi.fn(), onDateChange: vi.fn() };

function observation(city: ClimateCity, date: string, overrides: Partial<DailyObservation> = {}): DailyObservation {
  return {
    kind: 'observation', cityId: city.id, date, unit: 'degC', status: 'complete',
    station: city.segments[0], sourceUrl: 'https://api.weather.gc.ca/collections/climate-daily',
    temperature: { mean: -1.3, low: -5, high: 2.4 }, flags: { mean: null, low: null, high: null },
    retrievedAt: '2026-12-12T12:00:00Z', notice: null, ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

describe('historical observation interactions', () => {
  beforeEach(() => { vi.clearAllMocks(); fetchObservation.mockReset(); });
  afterEach(() => cleanup());

  it('aborts an obsolete query and ignores its response after the city and date change', async () => {
    const first = deferred<DailyObservation>();
    const second = deferred<DailyObservation>();
    fetchObservation.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const { rerender } = render(<ObservationExplorer {...props} city={montreal} date="2025-12-23" />);
    const oldSignal = fetchObservation.mock.calls[0][2]!;
    rerender(<ObservationExplorer {...props} city={quebec} date="2025-12-24" />);
    expect(oldSignal.aborted).toBe(true);
    expect(fetchObservation.mock.calls[1][2]?.aborted).toBe(false);
    await act(async () => second.resolve(observation(quebec, '2025-12-24')));
    expect(screen.getByText(/−1,3\s*°C/)).toBeInTheDocument();
    // This provider deliberately ignores AbortSignal and resolves late.
    await act(async () => first.resolve(observation(montreal, '2025-12-23', { temperature: { mean: 9.7, low: 2.5, high: 11.3 } })));
    expect(screen.queryByText(/9,7\s*°C/)).not.toBeInTheDocument();
    expect(screen.getByText(/−1,3\s*°C/)).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Votre ville' })).toHaveValue('quebec');
    expect(screen.getByLabelText('La date à explorer')).toHaveValue('2025-12-24');
  });

  it('shows an API failure separately from a successful response with missing observations', async () => {
    fetchObservation.mockRejectedValueOnce(new Error('Service indisponible (503).'));
    const { rerender } = render(<ObservationExplorer {...props} city={montreal} date="2025-12-23" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Service indisponible (503).');
    expect(screen.getByLabelText('La date à explorer')).toHaveValue('2025-12-23');
    expect(screen.getByRole('button', { name: 'Réessayer la même recherche' })).toBeEnabled();
    fetchObservation.mockResolvedValueOnce(observation(montreal, '2025-12-24', {
      status: 'unavailable', temperature: { mean: null, low: null, high: null },
      notice: 'Aucune observation disponible pour cette date à cette station.',
    }));
    rerender(<ObservationExplorer {...props} city={montreal} date="2025-12-24" />);
    expect(await screen.findByText('Aucune observation disponible pour cette date à cette station.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(3);
    expect(screen.queryByText(/0,0\s*°C/)).not.toBeInTheDocument();
  });

  it('explains a future date and links to climate scenarios without inventing daily temperatures', async () => {
    fetchObservation.mockResolvedValueOnce(observation(montreal, '2050-07-14', {
      status: 'future-date', station: null, sourceUrl: null,
      temperature: { mean: null, low: null, high: null },
      notice: 'Cette date est dans le futur. Aucune observation historique n’existe pour cette journée.',
    }));
    render(<ObservationExplorer {...props} city={montreal} date="2050-07-14" />);
    expect(await screen.findByText(/Cette date est dans le futur/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Découvrir les projections climatiques vers 2050/ })).toHaveAttribute('href', '#projections');
    expect(screen.getAllByText('—')).toHaveLength(3);
    expect(screen.queryByText(/0,0\s*°C/)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
