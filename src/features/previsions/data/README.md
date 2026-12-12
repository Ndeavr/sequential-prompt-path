# Prévisions UNPRO — historical observations

Retrieved from Environment and Climate Change Canada (ECCC), MSC GeoMet, on **2026-12-12**. This feature reads public observations; it uses no authentication, payment, user, property, or prospect records.

## Files and meaning

- `cities.ts`: curated seven-city catalogue and ECCC station succession, exact station labels, coordinates and published daily availability. The published 1991–2020 December normals are separate from observations for individual years.
- `december-observations.ts`: 65 December slots per city, 1961–2025. `mean`, `low`, and `high` are means of available daily mean/minimum/maximum observations. `absoluteLow` and `absoluteHigh` are the observed monthly extremes. Missing observations remain null and counts remain explicit. No interpolation or nearest-station replacement is performed.
- `example-observation.ts`: the actual **1914-07-14, Montréal McGill** daily observation: mean **23.9°C**, minimum **16.1°C**, maximum **31.7°C**. This downtown station is distinct from the later airport stations. The example is reusable only for that exact city/date/station, not as a fallback for other dates.
- `../lib/historical.ts`: validates real calendar dates, selects the curated station, and queries public daily observations. Errors, missing observations, dates outside coverage and future dates remain distinct.

`status: complete` means all expected daily temperature observations exist, including provider values carrying an estimate flag. The original flags are preserved. `partial` means at least one temperature value is missing; `unavailable` means none exists. The monthly means in partial months use only available days. The interface must show coverage and should omit severely incomplete averages from connected trend lines. No statistical homogenization or climate projection is applied to these observations.

The December dataset contains 455 year slots: 413 complete, 38 partial, and 4 unavailable. Sherbrooke has no 1961 data in the selected airport series. Val-d’Or has no usable December temperature observations for 2006, 2007 or 2011 in the selected series. Sparse partial observations include Kuujjuaq 1992 (6 days) and Val-d’Or 2004 (7 days); they must not appear as fully observed monthly averages.

## Station selection

The temperature transitions below follow ECCC’s published 1991–2020 composite station threads. Before 1991, the first station is extended backward only within its documented observation coverage. After 2020, the same named operating station continues according to current metadata; no substitute station fills gaps.

| City | Climate identifiers and routing dates |
| --- | --- |
| Montréal — Trudeau | `7025250`, 1941-09-01 to 2013-02-13; `7025251`, from 2013-02-14 |
| Québec — Jean-Lesage | `7016294`, 1943-03-01 to 1995-12-31; `701S001`, from 1996-01-01 |
| Sherbrooke | `7028124`, 1962-05-01 to 2004-12-31; `7028126`, 2005-01-01 to 2009-10-20; `7028123`, from 2009-10-21 |
| Saguenay — Bagotville | `7060400`, from 1942-09-01 |
| Sept-Îles | `7047910`, 1944-09-01 to 2001-12-31; `7047912`, 2002-01-01 to 2004-12-31; `7047914`, from 2005-01-01 |
| Val-d’Or | `7098600`, 1951-07-01 to 2008-07-24; `7098603`, from 2008-07-25 |
| Kuujjuaq | `7113534`, 1947-03-01 to 2014-03-04; `7113535`, from 2014-03-05 |

For the date lookup only, Montréal before 1941-09-01 is explicitly routed to the historical **McGill** station `7025280`, available from 1871-07-01. This is an editorial selection of a separate city station, not an assertion that ECCC homogenized McGill and Trudeau into one comparable series. McGill is excluded from the 1961–2025 airport chart.

The published thread date and current daily metadata differ by one day at Sherbrooke (thread 2009-10-21; first available record 2009-10-22) and Kuujjuaq (thread 2014-03-05; first available record 2014-03-06). A lookup on these gaps returns unavailable; no neighboring day is substituted.

## Primary sources

- [ECCC MSC GeoMet daily observations](https://api.weather.gc.ca/collections/climate-daily?f=html)
- [ECCC station metadata](https://api.weather.gc.ca/collections/climate-stations?f=html)
- [Montréal composite station thread](https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7025250)
- [Québec composite station thread](https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7016294)
- [Sherbrooke composite station thread](https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7028123)
- [Bagotville composite station thread](https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7060400)
- [Sept-Îles composite station thread](https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7047910)
- [Val-d’Or composite station thread](https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7098600)
- [Kuujjuaq composite station thread](https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7113534)
- [Exact Montréal McGill observation, 1914-07-14](https://api.weather.gc.ca/collections/climate-daily/items?f=json&CLIMATE_IDENTIFIER=7025280&LOCAL_YEAR=1914&LOCAL_MONTH=7&LOCAL_DAY=14&limit=10)
- [Monthly-summary definitions](https://www.canada.ca/en/environment-climate-change/services/climate-change/canadian-centre-climate-services/display-download/technical-documentation-monthly-climate-summaries.html)

The monthly API’s `MAX_TEMPERATURE` and `MIN_TEMPERATURE` fields mean absolute monthly extremes. They are not used as average daily high/low. December values for Montréal 2013–2025 were independently compared with ECCC monthly summaries: mean, valid-day count and absolute extremes match.

## Browser access and runtime handling

A public GET to the daily and station endpoints with `Origin: https://unpro.ca` returned `Access-Control-Allow-Origin: *` on 2026-12-12. Browser requests use `credentials: omit` and no authorization or custom request headers. A site CSP, if one restricts outgoing connections, must allow `https://api.weather.gc.ca`.

Queries identify an exact station and local calendar date. `LOCAL_DATE` must not be converted from UTC to choose a day. The interface's current-day boundary uses `America/Toronto`. A future date has no observed value; it does not fall through to a climate scenario.

Month-history queries request all matching rows for each documented station segment, filter by segment dates, and reject pagination rather than silently using a partial API response. Numeric zero remains valid. Nulls never become zero, and a provider error is never displayed as a no-data observation.

Estimated climate projections for 2050 belong to a separate model and source contract. No regression over this observed series should be labeled a weather forecast for a future day.

## Reproduce the compilation

Run from the repository root with Python 3.10+ (standard library only):

```sh
python3 scripts/climate/fetch-observations.py
```

The default interval is 1961–2025. `--verify-only` repeats all source requests and validation without changing files. `--from-year` and `--to-year` set an explicit alternative interval. The final year must be complete. This command is a manual data refresh and does not deploy or modify a database.

The curated routing input is `public/data/previsions/stations.json`. All current station names and IDs must match that input; a changed identity stops regeneration for review. The script refreshes published daily availability but does not invent a replacement station.

For each climate identifier, the exact query patterns are:

```text
https://api.weather.gc.ca/collections/climate-stations/items?f=json&CLIMATE_IDENTIFIER={climateId}&limit=10
https://api.weather.gc.ca/collections/climate-daily/items?f=json&CLIMATE_IDENTIFIER={climateId}&LOCAL_MONTH=12&limit=10000
```

`public/data/previsions/sources.json` records the full resolved URLs for all 15 stations, retrieval time, coverage totals, original thread sources and calculation definitions. The script checks `numberMatched`, rejects pagination or duplicate dates, verifies station identity, and then selects each daily observation only when its local date belongs to the curated segment. This avoids silently merging overlapping station records.

Each year's `mean_c`, `average_daily_low_c`, and `average_daily_high_c` is the arithmetic mean of the available `MEAN_TEMPERATURE`, `MIN_TEMPERATURE`, and `MAX_TEMPERATURE` values respectively. Each variable uses its own count of non-null daily values. `absolute_low_c` is the minimum of available daily minima; `absolute_high_c` is the maximum of available daily maxima. Derived means are rounded to six decimal places in the files; the interface can display one decimal. Nulls become empty CSV cells and never zero. Estimated-value flags are retained rather than silently discarded.

Public downloads generated from this same calculation:

- `/data/previsions/decembre-1961-2025.csv`: 455 rows, all seven cities, averages, absolute extremes, valid-day counts, flags, station IDs and exact year/station source queries.
- `/data/previsions/stations.json`: reviewed station routing and metadata.
- `/data/previsions/sources.json`: provenance and methodology.

The script regenerates the frontend constants and CSV together after all retrieval and validation succeeds. Raw API responses are not duplicated in the public site bundle.
