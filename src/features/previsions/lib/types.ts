/**
 * ECCC observations adapter, no key/credentials required.
 * Supply the verified city-catalog.json to these functions; no station discovery,
 * nearest-station fallback, imputation or extrapolation happens at runtime.
 */
export type CityId = 'montreal' | 'quebec' | 'sherbrooke' | 'saguenay' | 'sept-iles' | 'val-d-or' | 'kuujjuaq';
export type TemperatureKey = 'mean' | 'low' | 'high';
export type ObservationStatus = 'complete' | 'partial' | 'unavailable';

export interface StationSegment {
  climateId: string;
  stationId: number;
  stationName: string;
  from: string;
  to: string | null;
  availableFrom: string | null;
  availableTo: string | null;
  coordinates: [number, number]; // longitude, latitude, from ECCC metadata
  elevationMeters?: number | null;
  timezone?: string;
  note?: string;
}
export interface ClimateCity {
  id: CityId;
  name: string;
  chartLabel: string;
  source: string;
  lat: number;
  lon: number;
  segments: StationSegment[];
  legacy?: StationSegment[];
}
export interface DailyObservation {
  kind: 'observation';
  cityId: CityId;
  date: string; // YYYY-MM-DD, station-local calendar date, not a UTC timestamp
  unit: 'degC';
  status: ObservationStatus | 'out-of-coverage' | 'future-date';
  station: StationSegment | null;
  sourceUrl: string | null;
  retrievedAt: string;
  temperature: Record<TemperatureKey, number | null>;
  flags: Record<TemperatureKey, string | null>;
  notice: string | null;
}
export interface MonthObservation {
  year: number;
  month: number;
  stationId: number | null;
  climateId: string | null;
  /** More than one is possible in a station-transition month. */
  stationIds?: number[];
  climateIds?: string[];
  expectedDays: number;
  mean: number | null;
  low: number | null;
  high: number | null;
  meanDays: number;
  lowDays: number;
  highDays: number;
  absoluteLow: number | null;
  absoluteHigh: number | null;
  status: ObservationStatus;
  meanFlags: Record<string, number>;
  lowFlags: Record<string, number>;
  highFlags: Record<string, number>;
}
