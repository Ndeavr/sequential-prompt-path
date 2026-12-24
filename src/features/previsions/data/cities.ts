import type { ClimateCity, CityId } from '../lib/types';

/** ECCC station threads, verified 2026-12-12; exact labels and coverage retained. */
export const CLIMATE_CITIES: ClimateCity[] = [
  {
    "id": "montreal",
    "name": "Montréal",
    "chartLabel": "Montréal — aéroport Trudeau",
    "lat": 45.4706,
    "lon": -73.7408,
    "source": "https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7025250",
    "legacy": [
      {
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
      }
    ],
    "segments": [
      {
        "climateId": "7025250",
        "stationId": 5415,
        "stationName": "MONTREAL/PIERRE ELLIOTT TRUDEAU INTL A",
        "from": "1941-09-01",
        "to": "2013-02-13",
        "availableFrom": "1941-09-01",
        "availableTo": "2013-02-13",
        "coordinates": [
          -73.75,
          45.46666666666667
        ],
        "elevationMeters": 36.0,
        "timezone": "EST"
      },
      {
        "climateId": "7025251",
        "stationId": 51157,
        "stationName": "MONTREAL INTL A",
        "from": "2013-02-14",
        "to": null,
        "availableFrom": "2013-02-14",
        "availableTo": "2026-12-10",
        "coordinates": [
          -73.74083333333333,
          45.470555555555556
        ],
        "elevationMeters": 36.0,
        "timezone": "EST"
      }
    ]
  },
  {
    "id": "quebec",
    "name": "Québec",
    "chartLabel": "Québec — aéroport Jean-Lesage",
    "lat": 46.8036,
    "lon": -71.3817,
    "source": "https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7016294",
    "segments": [
      {
        "climateId": "7016294",
        "stationId": 5251,
        "stationName": "QUEBEC/JEAN LESAGE INTL A",
        "from": "1943-03-01",
        "to": "1995-12-31",
        "availableFrom": "1943-03-01",
        "availableTo": "2017-04-28",
        "coordinates": [
          -71.38333333333334,
          46.8
        ],
        "elevationMeters": 74.4,
        "timezone": "EST"
      },
      {
        "climateId": "701S001",
        "stationId": 26892,
        "stationName": "QUEBEC/JEAN LESAGE INTL",
        "from": "1996-01-01",
        "to": null,
        "availableFrom": "1992-12-04",
        "availableTo": "2026-12-10",
        "coordinates": [
          -71.38166666666666,
          46.80361111111111
        ],
        "elevationMeters": 60.0,
        "timezone": "EST"
      }
    ]
  },
  {
    "id": "sherbrooke",
    "name": "Sherbrooke",
    "chartLabel": "Sherbrooke — station de l’aéroport",
    "lat": 45.4386,
    "lon": -71.6914,
    "source": "https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7028123",
    "segments": [
      {
        "climateId": "7028124",
        "stationId": 5530,
        "stationName": "SHERBROOKE A",
        "from": "1962-05-01",
        "to": "2004-12-31",
        "availableFrom": "1962-05-01",
        "availableTo": "2016-04-30",
        "coordinates": [
          -71.68333333333334,
          45.43333333333333
        ],
        "elevationMeters": 241.4,
        "timezone": "EST"
      },
      {
        "climateId": "7028126",
        "stationId": 30171,
        "stationName": "SHERBROOKE A",
        "from": "2005-01-01",
        "to": "2009-10-20",
        "availableFrom": "2005-01-01",
        "availableTo": "2010-08-17",
        "coordinates": [
          -71.68333333333334,
          45.43333333333333
        ],
        "elevationMeters": 241.4,
        "timezone": "EST"
      },
      {
        "climateId": "7028123",
        "stationId": 48371,
        "stationName": "SHERBROOKE",
        "from": "2009-10-21",
        "to": null,
        "availableFrom": "2009-10-22",
        "availableTo": "2026-12-10",
        "coordinates": [
          -71.6913888888889,
          45.43861111111111
        ],
        "elevationMeters": 241.4,
        "timezone": "EST"
      }
    ]
  },
  {
    "id": "saguenay",
    "name": "Saguenay",
    "chartLabel": "Saguenay — station Bagotville",
    "lat": 48.3306,
    "lon": -70.9964,
    "source": "https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7060400",
    "segments": [
      {
        "climateId": "7060400",
        "stationId": 5889,
        "stationName": "BAGOTVILLE A",
        "from": "1942-09-01",
        "to": null,
        "availableFrom": "1942-09-01",
        "availableTo": "2026-12-10",
        "coordinates": [
          -71.0,
          48.333333333333336
        ],
        "elevationMeters": 159.1,
        "timezone": "EST"
      }
    ]
  },
  {
    "id": "sept-iles",
    "name": "Sept-Îles",
    "chartLabel": "Sept-Îles — stations de l’aéroport",
    "lat": 50.2167,
    "lon": -66.25,
    "source": "https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7047910",
    "segments": [
      {
        "climateId": "7047910",
        "stationId": 5742,
        "stationName": "SEPT-ILES A",
        "from": "1944-09-01",
        "to": "2001-12-31",
        "availableFrom": "1944-09-01",
        "availableTo": "2002-06-18",
        "coordinates": [
          -66.26666666666667,
          50.21666666666667
        ],
        "elevationMeters": 54.9,
        "timezone": "EST"
      },
      {
        "climateId": "7047912",
        "stationId": 8486,
        "stationName": "SEPT-ILES UA",
        "from": "2002-01-01",
        "to": "2004-12-31",
        "availableFrom": "2002-01-01",
        "availableTo": "2017-05-02",
        "coordinates": [
          -66.2416,
          50.2185
        ],
        "elevationMeters": 51.8,
        "timezone": "EST"
      },
      {
        "climateId": "7047914",
        "stationId": 42683,
        "stationName": "SEPT-ILES",
        "from": "2005-01-01",
        "to": null,
        "availableFrom": "2002-10-16",
        "availableTo": "2026-12-10",
        "coordinates": [
          -66.25,
          50.21666666666667
        ],
        "elevationMeters": 52.6,
        "timezone": "EST"
      }
    ]
  },
  {
    "id": "val-d-or",
    "name": "Val-d’Or",
    "chartLabel": "Val-d’Or — stations de l’aéroport",
    "lat": 48.0564,
    "lon": -77.7864,
    "source": "https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7098600",
    "segments": [
      {
        "climateId": "7098600",
        "stationId": 6081,
        "stationName": "VAL-D'OR A",
        "from": "1951-07-01",
        "to": "2008-07-24",
        "availableFrom": "1951-07-01",
        "availableTo": "2025-04-22",
        "coordinates": [
          -77.78666666666666,
          48.05638888888889
        ],
        "elevationMeters": 337.4,
        "timezone": "EST"
      },
      {
        "climateId": "7098603",
        "stationId": 30172,
        "stationName": "VAL-D'OR",
        "from": "2008-07-25",
        "to": null,
        "availableFrom": "2008-07-03",
        "availableTo": "2026-12-10",
        "coordinates": [
          -77.78639083333333,
          48.05639
        ],
        "elevationMeters": 338.9,
        "timezone": "EST"
      }
    ]
  },
  {
    "id": "kuujjuaq",
    "name": "Kuujjuaq",
    "chartLabel": "Kuujjuaq — station de l’aéroport",
    "lat": 58.1003,
    "lon": -68.4069,
    "source": "https://climate.weather.gc.ca/climate_normals/results_1991_2020_e.html?climate_id=7113534",
    "segments": [
      {
        "climateId": "7113534",
        "stationId": 6095,
        "stationName": "KUUJJUAQ A",
        "from": "1947-03-01",
        "to": "2014-03-04",
        "availableFrom": "1947-03-01",
        "availableTo": "2014-03-04",
        "coordinates": [
          -68.41666666666667,
          58.1
        ],
        "elevationMeters": 39.9,
        "timezone": "EST"
      },
      {
        "climateId": "7113535",
        "stationId": 52179,
        "stationName": "KUUJJUAQ A",
        "from": "2014-03-05",
        "to": null,
        "availableFrom": "2014-03-06",
        "availableTo": "2026-12-10",
        "coordinates": [
          -68.42222222222222,
          58.089444444444446
        ],
        "elevationMeters": 39.9,
        "timezone": "EST"
      }
    ]
  }
];

export function getClimateCity(id: string): ClimateCity | undefined {
  return CLIMATE_CITIES.find(city => city.id === id);
}

/** Published ECCC normals1991–2020, not individual-year observations. */
export const DECEMBER_NORMALS: Record<CityId, { mean: number; low: number; high: number; period: string }> = {
  "montreal": {
    "mean": -5,
    "low": -8.7,
    "high": -1.2,
    "period": "1991–2020"
  },
  "quebec": {
    "mean": -7.3,
    "low": -11.4,
    "high": -3.3,
    "period": "1991–2020"
  },
  "sherbrooke": {
    "mean": -6.1,
    "low": -10.8,
    "high": -1.4,
    "period": "1991–2020"
  },
  "saguenay": {
    "mean": -9.5,
    "low": -13.9,
    "high": -5.1,
    "period": "1991–2020"
  },
  "sept-iles": {
    "mean": -9.6,
    "low": -14.3,
    "high": -4.9,
    "period": "1991–2020"
  },
  "val-d-or": {
    "mean": -11.2,
    "low": -16,
    "high": -6.3,
    "period": "1991–2020"
  },
  "kuujjuaq": {
    "mean": -16.2,
    "low": -20.2,
    "high": -12.2,
    "period": "1991–2020"
  }
};
