import type { ClimateCity, DailyObservation, MonthObservation, StationSegment, TemperatureKey } from './types';

interface ApiProperties {
  CLIMATE_IDENTIFIER: string;
  STN_ID: number;
  STATION_NAME: string;
  LOCAL_DATE: string;
  LOCAL_YEAR: number;
  LOCAL_MONTH: number;
  LOCAL_DAY: number;
  MEAN_TEMPERATURE: number | null;
  MIN_TEMPERATURE: number | null;
  MAX_TEMPERATURE: number | null;
  MEAN_TEMPERATURE_FLAG: string | null;
  MIN_TEMPERATURE_FLAG: string | null;
  MAX_TEMPERATURE_FLAG: string | null;
}
interface ApiCollection {
  type: 'FeatureCollection';
  numberMatched: number;
  numberReturned: number;
  features: { properties: ApiProperties }[];
  links?: { rel: string; href: string }[];
}

const API = 'https://api.weather.gc.ca/collections/climate-daily/items';
const valueKeys = { mean: 'MEAN_TEMPERATURE', low: 'MIN_TEMPERATURE', high: 'MAX_TEMPERATURE' } as const;
const flagKeys = { mean: 'MEAN_TEMPERATURE_FLAG', low: 'MIN_TEMPERATURE_FLAG', high: 'MAX_TEMPERATURE_FLAG' } as const;
const temperatureKeys: TemperatureKey[] = ['mean', 'low', 'high'];
const emptyTemperatures = (): Record<TemperatureKey, null> => ({ mean: null, low: null, high: null });

export function parseCalendarDate(date: string): { year: number; month: number; day: number } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Date invalide. Utilisez AAAA-MM-JJ.');
  const [year, month, day] = date.split('-').map(Number);
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (year < 1000 || candidate.getUTCFullYear() !== year || candidate.getUTCMonth() + 1 !== month || candidate.getUTCDate() !== day) {
    throw new Error('Cette date n’existe pas dans le calendrier.');
  }
  return { year, month, day };
}

/** Current calendar date in Québec; avoids a UTC midnight off-by-one in the UI. */
export function todayInQuebec(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function contains(segment: StationSegment, date: string): boolean {
  return segment.from <= date && (segment.to === null || date <= segment.to);
}

export function stationForDate(city: ClimateCity, date: string): { station: StationSegment; legacy: boolean } | null {
  parseCalendarDate(date);
  const primary = city.segments.find(segment => contains(segment, date));
  if (primary) return { station: primary, legacy: false };
  const legacy = city.legacy?.find(segment => contains(segment, date));
  return legacy ? { station: legacy, legacy: true } : null;
}

export function dailySourceUrl(climateId: string, date: string): string {
  const { year, month, day } = parseCalendarDate(date);
  const query = new URLSearchParams({ f: 'json', CLIMATE_IDENTIFIER: climateId, LOCAL_YEAR: String(year), LOCAL_MONTH: String(month), LOCAL_DAY: String(day), limit: '10' });
  return `${API}?${query}`;
}

async function getCollection(url: string, signal?: AbortSignal): Promise<ApiCollection> {
  // Browser sets Origin automatically. Do not add credentials or an Authorization header.
  const response = await fetch(url, { method: 'GET', credentials: 'omit', signal });
  if (!response.ok) throw new Error(`Les archives d’Environnement Canada ne répondent pas actuellement (${response.status}). Réessayez.`);
  const data = await response.json() as ApiCollection;
  if (data.type !== 'FeatureCollection' || !Array.isArray(data.features) || !Number.isInteger(data.numberMatched)) {
    throw new Error('La réponse des archives météorologiques est invalide.');
  }
  if (data.features.length !== data.numberMatched || data.links?.some(link => link.rel === 'next')) {
    // Never silently display an incomplete API page as the whole historical series.
    throw new Error('La réponse des archives est paginée. Le jeu de données doit être chargé au complet.');
  }
  return data;
}

function finiteValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function assertRecord(p: ApiProperties, station: StationSegment, requestedDate?: string): void {
  if (p.CLIMATE_IDENTIFIER !== station.climateId || p.STN_ID !== station.stationId || (requestedDate && p.LOCAL_DATE.slice(0, 10) !== requestedDate)) {
    throw new Error('La station ou la date retournée ne correspond pas à la sélection.');
  }
  const low = finiteValue(p.MIN_TEMPERATURE), high = finiteValue(p.MAX_TEMPERATURE);
  if (low !== null && high !== null && low > high) throw new Error('Les températures reçues sont incohérentes.');
}

export async function fetchDailyObservation(city: ClimateCity, date: string, signal?: AbortSignal): Promise<DailyObservation> {
  parseCalendarDate(date);
  const base: DailyObservation = {
    kind: 'observation', cityId: city.id, date, unit: 'degC', status: 'unavailable', station: null,
    sourceUrl: null, retrievedAt: new Date().toISOString(), temperature: emptyTemperatures(), flags: emptyTemperatures(), notice: null,
  };
  if (date > todayInQuebec()) return { ...base, status: 'future-date', notice: 'Cette date est dans le futur. Aucune observation historique n’existe pour cette journée.' };
  const match = stationForDate(city, date);
  if (!match) return { ...base, status: 'out-of-coverage', notice: 'Aucune station de notre sélection ne couvre cette date pour cette ville.' };
  const { station, legacy } = match;
  const sourceUrl = dailySourceUrl(station.climateId, date);
  const result = { ...base, station, sourceUrl, notice: legacy ? (station.note ?? `Observation de la station historique ${station.stationName}.`) : null };
  const data = await getCollection(sourceUrl, signal);
  if (data.features.length === 0) return { ...result, notice: 'Aucune observation disponible pour cette date à cette station.' + (legacy ? ` ${result.notice ?? ''}` : '') };
  if (data.features.length !== 1) throw new Error('Plusieurs observations existent pour cette station et cette date. Vérification requise.');
  const p = data.features[0].properties;
  assertRecord(p, station, date);
  const temperature = Object.fromEntries(temperatureKeys.map(key => [key, finiteValue(p[valueKeys[key]])])) as Record<TemperatureKey, number | null>;
  const flags = Object.fromEntries(temperatureKeys.map(key => [key, p[flagKeys[key]] ?? null])) as Record<TemperatureKey, string | null>;
  const valid = Object.values(temperature).filter(value => value !== null).length;
  const status = valid === 3 ? 'complete' : valid ? 'partial' : 'unavailable';
  const notice = valid === 0
    ? `Aucune température n’a été publiée pour cette journée à cette station.${result.notice ? ` ${result.notice}` : ''}`
    : result.notice;
  return { ...result, temperature, flags, status, notice };
}

/**
 * Load a selected month's actual observations over time. Default chart years stay
 * 1961–last complete year, independent of the date-lookup card. Legacy McGill is
 * intentionally excluded: it is not the same airport series.
 */
export async function fetchMonthHistory(city: ClimateCity, month: number, fromYear: number, toYear: number, signal?: AbortSignal): Promise<MonthObservation[]> {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(fromYear) || !Number.isInteger(toYear) || fromYear < 1000 || fromYear > toYear || toYear > Number(todayInQuebec().slice(0, 4))) {
    throw new Error('Période invalide pour les observations historiques.');
  }
  const segments = city.segments.filter(segment => segment.from <= `${toYear}-12-31` && (segment.to === null || segment.to >= `${fromYear}-01-01`));
  const batches = await Promise.all(segments.map(async station => {
    const query = new URLSearchParams({ f: 'json', CLIMATE_IDENTIFIER: station.climateId, LOCAL_MONTH: String(month), limit: '10000' });
    const data = await getCollection(`${API}?${query}`, signal);
    return data.features.map(feature => feature.properties).filter(p => {
      const date = p.LOCAL_DATE.slice(0, 10);
      assertRecord(p, station);
      return p.LOCAL_YEAR >= fromYear && p.LOCAL_YEAR <= toYear && p.LOCAL_MONTH === month && contains(station, date);
    });
  }));
  const records = batches.flat();
  const dates = records.map(p => p.LOCAL_DATE.slice(0, 10));
  if (new Set(dates).size !== dates.length) throw new Error('La série contient plusieurs stations pour la même date.');
  const rows: MonthObservation[] = [];
  for (let year = fromYear; year <= toYear; year += 1) {
    const selected = records.filter(p => p.LOCAL_YEAR === year);
    const expectedDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const stationIds = [...new Set(selected.map(p => p.STN_ID))];
    const climateIds = [...new Set(selected.map(p => p.CLIMATE_IDENTIFIER))];
    const values = Object.fromEntries(temperatureKeys.map(key => [key, selected.map(p => finiteValue(p[valueKeys[key]])).filter((v): v is number => v !== null)])) as Record<TemperatureKey, number[]>;
    const mean = (vs: number[]) => vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
    const flagCounts = (key: TemperatureKey) => selected.reduce<Record<string, number>>((result, p) => {
      const flag = p[flagKeys[key]];
      if (finiteValue(p[valueKeys[key]]) !== null && flag) result[flag] = (result[flag] ?? 0) + 1;
      return result;
    }, {});
    const counts = temperatureKeys.map(key => values[key].length);
    rows.push({
      year, month, stationId: stationIds.length === 1 ? stationIds[0] : null, climateId: climateIds.length === 1 ? climateIds[0] : null,
      stationIds, climateIds, expectedDays, mean: mean(values.mean), low: mean(values.low), high: mean(values.high),
      meanDays: values.mean.length, lowDays: values.low.length, highDays: values.high.length,
      meanFlags: flagCounts('mean'), lowFlags: flagCounts('low'), highFlags: flagCounts('high'),
      absoluteLow: values.low.length ? Math.min(...values.low) : null,
      absoluteHigh: values.high.length ? Math.max(...values.high) : null,
      status: counts.every(n => n === expectedDays) ? 'complete' : counts.some(n => n > 0) ? 'partial' : 'unavailable',
    });
  }
  return rows;
}
