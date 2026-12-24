import { describe, expect, it } from 'vitest';
import { CLIMATE_CITIES } from '../data/cities';
import { getCityProjection, PROJECTION_PROVENANCE } from './projections';

describe('Ouranos point projections', () => {
  it('retains actual source anomalies rather than subtracting independent quantiles', () => {
    const scenario = getCityProjection('montreal')!.scenarios[0];
    expect(scenario.temperatureChangeC).toEqual({ low: 1.303176, median: 1.899961, high: 2.645211 });
    expect(scenario.temperatureChangeC.median).not.toBeCloseTo(scenario.projectedMeanC.median - scenario.modeledBaselineMeanC.median, 3);
    expect(PROJECTION_PROVENANCE.defaultHorizon).toBe('2031–2060');
    expect(PROJECTION_PROVENANCE.baselinePeriod).toBe('1991–2020');
  });
  it('keeps every city, season, horizon and scenario within a valid source ensemble', () => {
    for (const city of CLIMATE_CITIES) {
      const projection = getCityProjection(city.id)!;
      expect(projection.citySlug).toBe(city.id);
      expect(projection.grid.distanceFromStationKm).toBeLessThan(10);
      for (const horizons of [projection.horizons, projection.winterHorizons]) {
        expect(horizons).toHaveLength(3);
        for (const horizon of horizons) {
          expect(horizon.endYear - horizon.startYear + 1).toBe(30);
          expect(horizon.scenarios.map(scenario => scenario.id)).toEqual(['ssp245', 'ssp370', 'ssp585']);
          for (const scenario of horizon.scenarios) {
            for (const range of [scenario.temperatureChangeC, scenario.projectedMeanC, scenario.modeledBaselineMeanC]) {
              expect([range.low, range.median, range.high].every(Number.isFinite)).toBe(true);
              expect(range.low).toBeLessThanOrEqual(range.median);
              expect(range.median).toBeLessThanOrEqual(range.high);
            }
          }
        }
      }
    }
  });
  it('does not substitute a city for an unknown place', () => {
    expect(getCityProjection('laval')).toBeNull();
    expect(getCityProjection('__proto__')).toBeNull();
  });
});
