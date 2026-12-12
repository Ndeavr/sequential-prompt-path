import type { DailyObservation } from '../lib/types';

/** Exact official ECCC record; fallback for the default example only. */
export const MONTREAL_1914_OBSERVATION: DailyObservation = {
  "kind": "observation",
  "cityId": "montreal",
  "date": "1914-07-14",
  "unit": "degC",
  "station": {
    "climateId": "7025280",
    "from": "1871-07-01",
    "to": "1941-08-31",
    "stationName": "MONTREAL MCGILL",
    "note": "Observation à la station McGill, au centre-ville de Montréal.",
    "stationId": 5420,
    "availableFrom": "1871-07-01",
    "availableTo": "1993-03-31",
    "coordinates": [
      -73.58333333333333,
      45.5
    ]
  },
  "temperature": {
    "mean": 23.9,
    "low": 16.1,
    "high": 31.7
  },
  "flags": {
    "mean": null,
    "low": null,
    "high": null
  },
  "status": "complete",
  "sourceUrl": "https://api.weather.gc.ca/collections/climate-daily/items?f=json&CLIMATE_IDENTIFIER=7025280&LOCAL_YEAR=1914&LOCAL_MONTH=7&LOCAL_DAY=14&limit=10",
  "retrievedAt": "2026-12-12T21:17:51.963695+00:00",
  "notice": "Observation à la station McGill, au centre-ville de Montréal."
};
