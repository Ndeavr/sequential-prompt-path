#!/usr/bin/env python3
"""Reproduce the public Prévisions UNPRO December observations from ECCC.

Usage: python3 scripts/climate/fetch-observations.py
Requires only Python 3.10+ standard library. No credentials or private data.
Station routing is curated in public/data/previsions/stations.json. This script
does not discover replacement stations or fill missing values. Every request and
calculation completes and is validated before generated files are replaced.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import math
import statistics
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

REPO = Path(__file__).resolve().parents[2]
PUBLIC = REPO / 'public/data/previsions'
DATA = REPO / 'src/features/previsions/data'
API = 'https://api.weather.gc.ca/collections/'
KEYS = {'mean': 'MEAN_TEMPERATURE', 'low': 'MIN_TEMPERATURE', 'high': 'MAX_TEMPERATURE'}


def api_url(collection: str, **params: object) -> str:
    return API + collection + '/items?' + urlencode({'f': 'json', **params})


def fetch_collection(url: str) -> dict:
    """Refuse truncated responses rather than treating pagination as coverage."""
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={'Accept': 'application/json'}), timeout=45) as response:
                data = json.load(response)
            if data.get('type') != 'FeatureCollection' or not isinstance(data.get('features'), list):
                raise ValueError('Invalid GeoJSON collection: ' + url)
            if data.get('numberMatched') != len(data['features']) or any(link.get('rel') == 'next' for link in data.get('links', [])):
                raise ValueError('Pagination requires explicit handling: ' + url)
            return data
        except (OSError, json.JSONDecodeError):
            if attempt == 2:
                raise
            time.sleep(attempt + 1)
    raise RuntimeError('Unreachable')


def valid_number(value: object) -> bool:
    return isinstance(value, (float, int)) and not isinstance(value, bool) and math.isfinite(value)


def retrieve_station(climate_id: str) -> tuple[str, dict, list[dict], dict]:
    metadata_url = api_url('climate-stations', CLIMATE_IDENTIFIER=climate_id, limit=10)
    features = fetch_collection(metadata_url)['features']
    if len(features) != 1:
        raise ValueError(f'Expected exactly one metadata record for {climate_id}')
    station = dict(features[0]['properties'], coordinates=features[0]['geometry']['coordinates'])
    if station['CLIMATE_IDENTIFIER'] != climate_id:
        raise ValueError('Metadata station mismatch')
    daily_url = api_url('climate-daily', CLIMATE_IDENTIFIER=climate_id, LOCAL_MONTH=12, limit=10000)
    rows = [feature['properties'] for feature in fetch_collection(daily_url)['features']]
    if len(rows) != len({row['LOCAL_DATE'] for row in rows}):
        raise ValueError(f'Duplicate day for {climate_id}')
    for row in rows:
        if row['CLIMATE_IDENTIFIER'] != climate_id or row['STN_ID'] != station['STN_ID'] or row['LOCAL_MONTH'] != 12:
            raise ValueError(f'Incorrect station or month for {climate_id}')
        lo, hi = row.get('MIN_TEMPERATURE'), row.get('MAX_TEMPERATURE')
        if valid_number(lo) and valid_number(hi) and lo > hi:
            raise ValueError(f'Inconsistent min/max for {climate_id}: {row["LOCAL_DATE"]}')
    print(f'{climate_id}: {station["STATION_NAME"]}, {len(rows)} December date rows', flush=True)
    return climate_id, station, rows, {'metadataUrl': metadata_url, 'dailyUrl': daily_url}


def contains(segment: dict, date: str) -> bool:
    return segment['from'] <= date and (not segment['to'] or date <= segment['to'])


def aggregate_city(city: dict, daily: dict[str, list[dict]], start: int, end: int) -> list[dict]:
    """Select by each date, including any future documented December transition."""
    selected = []
    for segment in city['segments']:
        selected.extend(row for row in daily[segment['climateId']]
                        if start <= row['LOCAL_YEAR'] <= end and contains(segment, row['LOCAL_DATE'][:10]))
    if len(selected) != len({row['LOCAL_DATE'] for row in selected}):
        raise ValueError('Overlapping station routing for ' + city['id'])
    output = []
    for year in range(start, end + 1):
        rows = [row for row in selected if row['LOCAL_YEAR'] == year]
        routed = [seg for seg in city['segments'] if contains(seg, f'{year}-12-01')]
        actual_ids = sorted({row['STN_ID'] for row in rows})
        actual_cids = sorted({row['CLIMATE_IDENTIFIER'] for row in rows})
        row = {'year': year, 'stationId': actual_ids[0] if len(actual_ids) == 1 else (routed[0]['stationId'] if len(routed) == 1 and not rows else None),
               'climateId': actual_cids[0] if len(actual_cids) == 1 else (routed[0]['climateId'] if len(routed) == 1 and not rows else None), 'month': 12, 'expectedDays': 31}
        if len(actual_ids) > 1:
            row.update(stationIds=actual_ids, climateIds=actual_cids)
        for name, key in KEYS.items():
            values = [day[key] for day in rows if valid_number(day.get(key))]
            row[name] = round(statistics.mean(values), 6) if values else None
            row[name + 'Days'] = len(values)
            row[name + 'Flags'] = dict(Counter(day[key + '_FLAG'] for day in rows if valid_number(day.get(key)) and day.get(key + '_FLAG')))
        lows = [day['MIN_TEMPERATURE'] for day in rows if valid_number(day.get('MIN_TEMPERATURE'))]
        highs = [day['MAX_TEMPERATURE'] for day in rows if valid_number(day.get('MAX_TEMPERATURE'))]
        row['absoluteLow'] = min(lows) if lows else None
        row['absoluteHigh'] = max(highs) if highs else None
        counts = [row[name + 'Days'] for name in KEYS]
        if any(count > 31 for count in counts):
            raise ValueError('More than 31 valid December observations')
        row['status'] = 'complete' if all(count == 31 for count in counts) else ('partial' if any(counts) else 'unavailable')
        output.append(row)
    return output


def render_series(series: dict) -> str:
    lines = ['{']
    for index, (city, rows) in enumerate(series.items()):
        lines.append('  ' + json.dumps(city) + ': [')
        for row_index, row in enumerate(rows):
            lines.append('    ' + json.dumps(row, ensure_ascii=False, separators=(',', ':')) + (',' if row_index < len(rows) - 1 else ''))
        lines.append('  ]' + (',' if index < len(series) - 1 else ''))
    return '\n'.join(lines + ['}'])


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from-year', type=int, default=1961)
    parser.add_argument('--to-year', type=int, default=2025)
    parser.add_argument('--workers', type=int, default=4)
    parser.add_argument('--verify-only', action='store_true', help='Retrieve and validate without replacing files')
    args = parser.parse_args()
    if not 1000 <= args.from_year <= args.to_year < datetime.now(timezone.utc).year:
        parser.error('Use a valid interval ending no later than the last completed calendar year')
    catalog = json.loads((PUBLIC / 'stations.json').read_text())
    cities = catalog['cities']
    ids = sorted({segment['climateId'] for city in cities for segment in city['segments']})
    metadata, daily, downloads = {}, {}, {}
    with ThreadPoolExecutor(max_workers=max(1, min(args.workers, 6))) as executor:
        for climate_id, station, observations, urls in executor.map(retrieve_station, ids):
            metadata[climate_id], daily[climate_id], downloads[climate_id] = station, observations, urls
    for city in cities:
        for segment in city['segments']:
            station = metadata[segment['climateId']]
            if station['STN_ID'] != segment['stationId'] or station['STATION_NAME'] != segment['stationName']:
                raise ValueError('Station identity changed; review catalogue before regeneration')
            segment['availableFrom'] = station['DLY_FIRST_DATE'][:10] if station['DLY_FIRST_DATE'] else None
            segment['availableTo'] = station['DLY_LAST_DATE'][:10] if station['DLY_LAST_DATE'] else None
    series = {city['id']: aggregate_city(city, daily, args.from_year, args.to_year) for city in cities}
    retrieved = datetime.now(timezone.utc).isoformat()
    descriptor = {'schemaVersion': 1, 'retrievedAt': retrieved, 'source': 'ECCC MSC GeoMet climate-daily', 'unit': 'degC',
                  'period': {'month': 12, 'fromYear': args.from_year, 'toYear': args.to_year},
                  'definitions': {'mean': 'Mean of available daily mean temperatures', 'low': 'Mean of available daily minima',
                                  'high': 'Mean of available daily maxima', 'absoluteLow': 'Lowest observed daily minimum',
                                  'absoluteHigh': 'Highest observed daily maximum',
                                  'status': 'complete=31 valid observations per temperature series; partial=some missing; unavailable=no values'}}
    coverage = {city_id: dict(Counter(row['status'] for row in rows)) for city_id, rows in series.items()}
    print(json.dumps(coverage, ensure_ascii=False, indent=2))

    # Validate the reference historical date from its own exact station query.
    example_url = api_url('climate-daily', CLIMATE_IDENTIFIER='7025280', LOCAL_YEAR=1914, LOCAL_MONTH=7, LOCAL_DAY=14, limit=10)
    example_features = fetch_collection(example_url)['features']
    if len(example_features) != 1:
        raise ValueError('The McGill reference observation is unavailable')
    example = example_features[0]['properties']
    if example['CLIMATE_IDENTIFIER'] != '7025280' or example['STN_ID'] != 5420 or example['LOCAL_DATE'][:10] != '1914-07-14':
        raise ValueError('The McGill reference identity is inconsistent')
    fixture = {'kind': 'observation', 'cityId': 'montreal', 'date': '1914-07-14', 'unit': 'degC',
               'station': next(city for city in cities if city['id'] == 'montreal')['legacy'][0],
               'temperature': {name: example[key] for name, key in KEYS.items()},
               'flags': {name: example[key + '_FLAG'] for name, key in KEYS.items()},
               'status': 'complete' if all(valid_number(example.get(key)) for key in KEYS.values()) else 'partial',
               'sourceUrl': example_url, 'retrievedAt': retrieved,
               'notice': 'Observation à la station McGill, au centre-ville de Montréal.'}
    if args.verify_only:
        print('Verified; no files changed.')
        return

    csv_buffer = io.StringIO(newline='')
    fields = ['city_id', 'city', 'year', 'month', 'mean_c', 'average_daily_low_c', 'average_daily_high_c',
              'absolute_low_c', 'absolute_high_c', 'valid_mean_days', 'valid_low_days', 'valid_high_days',
              'expected_days', 'status', 'climate_id', 'station_id', 'mean_flags', 'low_flags', 'high_flags', 'source_url']
    writer = csv.DictWriter(csv_buffer, fieldnames=fields, lineterminator='\n')
    writer.writeheader()
    for city in cities:
        for row in series[city['id']]:
            writer.writerow({'city_id': city['id'], 'city': city['name'], 'year': row['year'], 'month': 12,
                'mean_c': row['mean'], 'average_daily_low_c': row['low'], 'average_daily_high_c': row['high'],
                'absolute_low_c': row['absoluteLow'], 'absolute_high_c': row['absoluteHigh'],
                'valid_mean_days': row['meanDays'], 'valid_low_days': row['lowDays'], 'valid_high_days': row['highDays'],
                'expected_days': 31, 'status': row['status'], 'climate_id': row['climateId'], 'station_id': row['stationId'],
                'mean_flags': json.dumps(row['meanFlags']), 'low_flags': json.dumps(row['lowFlags']), 'high_flags': json.dumps(row['highFlags']),
                'source_url': api_url('climate-daily', CLIMATE_IDENTIFIER=row['climateId'], LOCAL_YEAR=row['year'], LOCAL_MONTH=12, limit=100) if row['climateId'] else ''})
    source_manifest = {**descriptor, 'coverage': coverage, 'downloads': downloads,
        'stationThreadSources': {city['id']: city['source'] for city in cities},
        'stationSelection': catalog['stationSelection'], 'historicalExampleSource': example_url,
        'derivation': 'For each station, query LOCAL_MONTH=12; route individual dates by the curated station intervals; group by local year; arithmetic mean of each available daily temperature series; min/max for absolute extremes; preserve valid-day counts and flags; no interpolation; means rounded to 6 decimal places.'}
    generated = {
        DATA / 'december-observations.ts': "import type { CityId, MonthObservation } from '../lib/types';\n\n/** Means use available observations; completeness counts must remain visible. */\nexport const DECEMBER_METADATA = " + json.dumps(descriptor, ensure_ascii=False, indent=2) + " as const;\n\nexport const DECEMBER_HISTORY: Record<CityId, MonthObservation[]> = " + render_series(series) + ';\n',
        DATA / 'example-observation.ts': "import type { DailyObservation } from '../lib/types';\n\n/** Exact official ECCC record; fallback for the default example only. */\nexport const MONTREAL_1914_OBSERVATION: DailyObservation = " + json.dumps(fixture, ensure_ascii=False, indent=2) + ';\n',
        PUBLIC / f'decembre-{args.from_year}-{args.to_year}.csv': '\ufeff' + csv_buffer.getvalue(),
        PUBLIC / 'sources.json': json.dumps(source_manifest, ensure_ascii=False, indent=2) + '\n',
        PUBLIC / 'stations.json': json.dumps(catalog, ensure_ascii=False, indent=2) + '\n',
    }
    # Existing curated constants and published normal values are retained verbatim;
    # replace only the generated catalogue's observation coverage metadata.
    city_path = DATA / 'cities.ts'
    city_source = city_path.read_text()
    anchor = 'export const CLIMATE_CITIES: ClimateCity[] = '
    start = city_source.index(anchor) + len(anchor)
    end = city_source.index(';\n\nexport function getClimateCity', start)
    generated[city_path] = city_source[:start] + json.dumps(cities, ensure_ascii=False, indent=2) + city_source[end:]
    for path, text in generated.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_name(path.name + '.tmp')
        temporary.write_text(text, encoding='utf-8')
        temporary.replace(path)
    print('Generated:', *(str(path.relative_to(REPO)) for path in generated), sep='\n')


if __name__ == '__main__':
    main()
