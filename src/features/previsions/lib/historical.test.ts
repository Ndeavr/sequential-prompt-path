import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIMATE_CITIES, getClimateCity } from '../data/cities';
import { DECEMBER_HISTORY } from '../data/december-observations';
import { MONTREAL_1914_OBSERVATION } from '../data/example-observation';
import { fetchDailyObservation, fetchMonthHistory, parseCalendarDate, stationForDate, todayInQuebec } from './historical';

const montreal = getClimateCity('montreal')!;

function record(overrides: Record<string, unknown> = {}) {
  return {
    STATION_NAME: 'MONTREAL MCGILL', CLIMATE_IDENTIFIER: '7025280', STN_ID: 5420,
    LOCAL_DATE: '1914-07-14 00:00:00', LOCAL_YEAR: 1914, LOCAL_MONTH: 7, LOCAL_DAY: 14,
    MEAN_TEMPERATURE: 23.9, MIN_TEMPERATURE: 16.1, MAX_TEMPERATURE: 31.7,
    MEAN_TEMPERATURE_FLAG: null, MIN_TEMPERATURE_FLAG: null, MAX_TEMPERATURE_FLAG: null,
    ...overrides,
  };
}

function collection(records: ReturnType<typeof record>[], extra: Record<string, unknown> = {}) {
  return {
    type: 'FeatureCollection', numberMatched: records.length, numberReturned: records.length,
    features: records.map(properties => ({ properties })), ...extra,
  };
}

function response(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response;
}

describe('calendar and exact-station routing', () => {
  it('validates actual calendar days, including the century leap-year rule', () => {
    expect(parseCalendarDate('1914-07-14')).toEqual({ year: 1914, month: 7, day: 14 });
    expect(parseCalendarDate('2000-02-29').day).toBe(29);
    expect(() => parseCalendarDate('1900-02-29')).toThrow();
    expect(() => parseCalendarDate('2025-02-30')).toThrow();
    expect(() => parseCalendarDate('14/07/1914')).toThrow();
  });

  it('uses Québec calendar dates across a UTC midnight', () => {
    expect(todayInQuebec(new Date('2026-12-12T02:30:00Z'))).toBe('2026-12-11');
    expect(todayInQuebec(new Date('2026-07-12T04:30:00Z'))).toBe('2026-07-12');
  });

  it('labels McGill separately and respects both airport transitions', () => {
    expect(stationForDate(montreal, '1914-07-14')).toMatchObject({ legacy: true, station: { climateId: '7025280', stationName: 'MONTREAL MCGILL' } });
    expect(stationForDate(montreal, '1941-08-31')?.legacy).toBe(true);
    expect(stationForDate(montreal, '1941-09-01')?.station.climateId).toBe('7025250');
    expect(stationForDate(montreal, '2013-02-13')?.station.climateId).toBe('7025250');
    expect(stationForDate(montreal, '2013-02-14')?.station.climateId).toBe('7025251');
    expect(stationForDate(montreal, '1871-06-30')).toBeNull();
  });

  it('does not invent a station for cities whose archive starts later', () => {
    expect(stationForDate(getClimateCity('sherbrooke')!, '1914-07-14')).toBeNull();
    expect(stationForDate(getClimateCity('sherbrooke')!, '1962-05-01')?.station.climateId).toBe('7028124');
    expect(getClimateCity('a-city-not-in-the-catalog')).toBeUndefined();
  });
});

describe('public daily archive adapter', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => vi.unstubAllGlobals());

  it('returns the exact source observation, station, flags, and source URL', async () => {
    fetchMock.mockResolvedValue(response(collection([record()])));
    const result = await fetchDailyObservation(montreal, '1914-07-14');
    expect(result).toMatchObject({ status: 'complete', date: '1914-07-14', temperature: MONTREAL_1914_OBSERVATION.temperature, station: { climateId: '7025280', stationId: 5420 } });
    expect(result.notice).toContain('McGill');
    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).searchParams.get('LOCAL_YEAR')).toBe('1914');
    expect(new URL(url).searchParams.get('CLIMATE_IDENTIFIER')).toBe('7025280');
    expect(options).toMatchObject({ method: 'GET', credentials: 'omit' });
    expect(options.headers).toBeUndefined();
  });

  it('preserves zero, missing values, and ECCC estimate flags', async () => {
    fetchMock.mockResolvedValue(response(collection([record({ MEAN_TEMPERATURE: null, MIN_TEMPERATURE: 0, MAX_TEMPERATURE: 4.2, MIN_TEMPERATURE_FLAG: 'E' })])));
    const result = await fetchDailyObservation(montreal, '1914-07-14');
    expect(result.status).toBe('partial');
    expect(result.temperature).toEqual({ mean: null, low: 0, high: 4.2 });
    expect(result.flags.low).toBe('E');
  });

  it('explains an existing archive row whose three temperatures are missing', async () => {
    fetchMock.mockResolvedValue(response(collection([record({ MEAN_TEMPERATURE: null, MIN_TEMPERATURE: null, MAX_TEMPERATURE: null })])));
    const result = await fetchDailyObservation(montreal, '1914-07-14');
    expect(result.status).toBe('unavailable');
    expect(result.temperature).toEqual({ mean: null, low: null, high: null });
    expect(result.notice).toContain('Aucune température n’a été publiée');
    expect(result.notice).toContain('McGill');
  });

  it('distinguishes no observation from zero degrees and a failed API request', async () => {
    fetchMock.mockResolvedValueOnce(response(collection([])));
    const result = await fetchDailyObservation(montreal, '1914-07-14');
    expect(result.status).toBe('unavailable');
    expect(result.temperature).toEqual({ mean: null, low: null, high: null });
    fetchMock.mockResolvedValueOnce(response({}, 503));
    await expect(fetchDailyObservation(montreal, '1914-07-14')).rejects.toThrow('503');
  });

  it('rejects future and uncovered dates without requesting another station', async () => {
    expect((await fetchDailyObservation(montreal, '9999-07-14')).status).toBe('future-date');
    expect((await fetchDailyObservation(getClimateCity('quebec')!, '1914-07-14')).status).toBe('out-of-coverage');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a wrong station, date, or inconsistent min/max response', async () => {
    for (const overrides of [{ CLIMATE_IDENTIFIER: '7025251', STN_ID: 51157 }, { LOCAL_DATE: '1914-07-15 00:00:00' }, { MIN_TEMPERATURE: 40, MAX_TEMPERATURE: 20 }]) {
      fetchMock.mockResolvedValueOnce(response(collection([record(overrides)])));
      await expect(fetchDailyObservation(montreal, '1914-07-14')).rejects.toThrow();
    }
  });

  it('refuses a truncated page or duplicate day instead of picking a value', async () => {
    fetchMock.mockResolvedValueOnce(response(collection([record()], { numberMatched: 2, links: [{ rel: 'next', href: 'https://api.weather.gc.ca/next' }] })));
    await expect(fetchDailyObservation(montreal, '1914-07-14')).rejects.toThrow('paginée');
    fetchMock.mockResolvedValueOnce(response(collection([record(), record()])));
    await expect(fetchDailyObservation(montreal, '1914-07-14')).rejects.toThrow('Plusieurs observations');
  });

  it('aggregates across the documented station transition without extrapolating missing days', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      const cid = new URL(url).searchParams.get('CLIMATE_IDENTIFIER');
      const old = cid === '7025250';
      return response(collection([record({
        CLIMATE_IDENTIFIER: cid, STN_ID: old ? 5415 : 51157,
        LOCAL_DATE: old ? '2013-02-13 00:00:00' : '2013-02-14 00:00:00',
        LOCAL_YEAR: 2013, LOCAL_MONTH: 2, LOCAL_DAY: old ? 13 : 14,
        MEAN_TEMPERATURE: old ? -10.1 : -8.4,
        MIN_TEMPERATURE: old ? -15 : -12, MAX_TEMPERATURE: old ? -5 : -4,
      })]));
    });
    const [month] = await fetchMonthHistory(montreal, 2, 2013, 2013);
    expect(month).toMatchObject({ mean: -9.25, low: -13.5, high: -4.5, absoluteLow: -15, absoluteHigh: -4, expectedDays: 28, meanDays: 2, status: 'partial', stationId: null });
    expect(month.stationIds).toEqual([5415, 51157]);
  });
});

describe('December observed data integrity', () => {
  it('retains all 65 year slots, null gaps and the four incomplete Montréal Decembers', () => {
    expect(CLIMATE_CITIES).toHaveLength(7);
    for (const city of CLIMATE_CITIES) {
      const rows = DECEMBER_HISTORY[city.id];
      expect(rows).toHaveLength(65);
      expect(rows[0].year).toBe(1961);
      expect(rows[64].year).toBe(2025);
      for (const row of rows) {
        expect(row.meanDays).toBeLessThanOrEqual(31);
        expect(row.status === 'complete').toBe(row.meanDays === 31 && row.lowDays === 31 && row.highDays === 31);
      }
    }
    expect(DECEMBER_HISTORY.montreal.filter(row => row.status === 'partial').map(row => row.year)).toEqual([1992, 1993, 2013, 2022]);
    expect(DECEMBER_HISTORY.sherbrooke[0]).toMatchObject({ status: 'unavailable', mean: null, low: null, high: null });
  });

  it('keeps a warm single-day record distinct from the monthly mean and average daily maximum', () => {
    const december2001 = DECEMBER_HISTORY.montreal.find(row => row.year === 2001)!;
    expect(december2001.absoluteHigh).toBe(18);
    expect(december2001.mean).toBeCloseTo(-0.409677, 5);
    expect(december2001.high).toBeCloseTo(3.051613, 5);
    expect(MONTREAL_1914_OBSERVATION.station?.stationName).toBe('MONTREAL MCGILL');
  });
});
