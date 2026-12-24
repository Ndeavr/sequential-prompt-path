import dataset from '../data/projections.json';
import { getClimateCity } from '../data/cities';
import type { CityId } from './types';

export interface ProjectionRange { low: number; median: number; high: number }
export interface ProjectionScenario {
  id: string;
  label: string;
  temperatureChangeC: ProjectionRange;
  projectedMeanC: ProjectionRange;
  modeledBaselineMeanC: ProjectionRange;
}
export interface ProjectionHorizon {
  id: string;
  horizonLabel: string;
  startYear: number;
  endYear: number;
  centerYear: number;
  scenarios: ProjectionScenario[];
}
export interface CityProjection {
  citySlug: CityId;
  cityId: string;
  cityName: string;
  locationLabel: string;
  baselinePeriod: string;
  horizonLabel: string;
  sourceUrl: string;
  sourceLabel: string;
  variableLabel: string;
  units: string;
  resolutionLabel: string;
  methodology: string;
  scenarios: ProjectionScenario[];
  horizons: ProjectionHorizon[];
  winterHorizons: ProjectionHorizon[];
  grid: { latitude: number; longitude: number; distanceFromStationKm: number };
  stationAnchor: { climateId: string; name: string; latitude: number; longitude: number };
}

export const PROJECTION_PROVENANCE = dataset.provenance;

/** Source percentiles already describe per-model changes. Never derive them by subtracting percentile endpoints. */
export function getCityProjection(citySlug: string): CityProjection | null {
  const city = getClimateCity(citySlug);
  if (!city) return null;
  const data = dataset.cities[city.id];
  if (!data) return null;
  return {
    ...data,
    citySlug: city.id,
    locationLabel: `${city.name} — cellule près de ${data.stationAnchor.name}`,
  };
}
