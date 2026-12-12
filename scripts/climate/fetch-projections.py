#!/usr/bin/env python3
"""Reproduce seven official Ouranos CMIP6 point subsets without large downloads.

Standard library only. Source is Ouranos Portraits climatiques' public THREDDS
OPeNDAP service. We preserve complete tiny ASCII point responses and metadata.
No interpolation of years, scenarios, or quantiles is performed.
"""
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.request import urlopen
import argparse
import copy
import hashlib
import json
import math
import re
import tempfile
import time

REPO = Path(__file__).resolve().parents[2]
DATA_DIR = REPO / "src" / "features" / "previsions" / "data"
RAW = Path(tempfile.gettempdir()) / "unpro-climate-projections"
CATALOG = REPO / "public" / "data" / "previsions" / "stations.json"
OFFLINE = False
REFRESH = False
BASE = "https://pavics.ouranos.ca/twitcher/ows/proxy/thredds/dodsC/birdhouse/ouranos/portraits-clim/spatial/"
ABS = BASE + "horiz_abs/espog/tg_mean.nc"
ANOM = BASE + "horiz_anom/espog/tg_mean.nc"
SOURCE = "https://portraits.ouranos.ca/fr/sources"
PERIOD_STARTS = [2021, 2031, 2041]
DEFAULT_PERIOD = "2031–2060"
SCENARIOS = {
    "ssp245": "SSP2-4.5 · émissions intermédiaires",
    "ssp370": "SSP3-7.0 · émissions élevées",
    "ssp585": "SSP5-8.5 · émissions très élevées",
}
SEASONS = {"annual": "Année", "DJF": "Hiver (décembre à février)",
           "MAM": "Printemps (mars à mai)", "JJA": "Été (juin à août)",
           "SON": "Automne (septembre à novembre)"}
METHOD = (
    "Projections CMIP6 ESPO-G6-R2 d’Ouranos, 15 simulations corrigées des biais. "
    "Pour chaque modèle, la température moyenne est calculée sur la période de 30 ans. "
    "Les écarts sont calculés par rapport à la moyenne 1991–2020 de chaque modèle, "
    "avant le calcul des percentiles de l’ensemble. La valeur centrale est la médiane; "
    "les bornes sont les 10e et 90e percentiles des modèles. Elles ne décrivent pas "
    "les minimums et maximums quotidiens et ne constituent pas un intervalle de "
    "probabilité. Le point est la cellule de grille la plus proche de la station "
    "de référence; il ne représente pas une prévision météorologique à cette station."
)


def fetch(name, url):
    target = RAW / name
    source_marker = RAW / (name + ".url")
    matches_source = target.is_file() and source_marker.is_file() and source_marker.read_text().strip() == url
    if REFRESH or not matches_source:
        if OFFLINE:
            raise FileNotFoundError(f"Offline cache has no matching source URL for {target}")
        for attempt in range(3):
            try:
                with urlopen(url, timeout=90) as response:
                    content = response.read()
                temporary = target.with_suffix(target.suffix + ".tmp")
                temporary.write_bytes(content)
                temporary.replace(target)
                break
            except Exception:
                if attempt == 2:
                    raise
                time.sleep(2 * (attempt + 1))
    source_marker.write_text(url + "\n")
    return target.read_text()


def parse_coordinates(text):
    return {
        key: json.loads("[" + values + "]")
        for key, values in re.findall(
            r"^([A-Za-z_]+)\[\d+\]\n([^\n]+)", text, re.M
        )
    }


def parse_point(text):
    values = {}
    for indices, value in re.findall(
        r"^(\[\d+\]\[\d+\]\[\d+\]\[\d+\]\[\d+\]),\s*([^\n]+)",
        text, re.M,
    ):
        key = tuple(map(int, re.findall(r"\d+", indices)))
        values[key] = float(value)
    if len(values) != 3 * 5 * 13 * 5:
        raise ValueError(f"Unexpected point subset shape: {len(values)}")
    return values


def haversine(lat1, lon1, lat2, lon2):
    la1, la2 = math.radians(lat1), math.radians(lat2)
    dlat, dlon = la2 - la1, math.radians(lon2 - lon1)
    a = math.sin(dlat / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dlon / 2) ** 2
    return 6371.0088 * 2 * math.asin(math.sqrt(a))


def quantiles(values, e, s, h):
    raw = [values[(e, s, h, q, 0)] for q in [0, 2, 4]]
    if not all(math.isfinite(v) for v in raw):
        raise ValueError(f"Missing selected grid cell: {e}, {s}, {h}")
    if not raw[0] <= raw[1] <= raw[2]:
        raise ValueError(f"Unordered percentiles: {raw}")
    return dict(zip(["low", "median", "high"], [round(v, 6) for v in raw]))


def main():
    global RAW, OFFLINE, REFRESH
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", type=Path, default=CATALOG,
                        help="Public station catalog (default: public/data/previsions/stations.json)")
    parser.add_argument("--output", type=Path, default=DATA_DIR / "projections.json",
                        help="Application data file to write or compare")
    parser.add_argument("--cache-dir", type=Path, default=RAW,
                        help="Directory for tiny point subsets and source metadata (default: system temporary directory)")
    parser.add_argument("--all-seasons-output", type=Path,
                        help="Optional separate JSON with all five annual/seasonal indicators")
    parser.add_argument("--offline", action="store_true", help="Use existing cache only; never access the network")
    parser.add_argument("--refresh", action="store_true", help="Download new responses instead of reusing cache")
    parser.add_argument("--check", action="store_true",
                        help="Compare generated data to --output without writing it (ignores retrieval timestamp)")
    args = parser.parse_args()
    if args.offline and args.refresh:
        parser.error("--offline and --refresh cannot be combined")
    if args.check and args.all_seasons_output:
        parser.error("--check cannot be combined with --all-seasons-output")
    if not args.catalog.is_file():
        parser.error(f"Station catalog not found: {args.catalog}")
    RAW, OFFLINE, REFRESH = args.cache_dir, args.offline, args.refresh
    RAW.mkdir(parents=True, exist_ok=True)
    coordinates = parse_coordinates(fetch("coordinates.ascii", ABS + ".ascii?experiment,season,horizon,percentiles,lat,lon"))
    starts = [(date(1950, 1, 1) + timedelta(days=d)).year for d in coordinates["horizon"]]
    if coordinates["experiment"] != ["ssp245", "ssp370", "ssp585"]:
        raise ValueError("Scenario coordinates changed; inspect metadata.")
    if coordinates["season"] != ["annual", "DJF", "MAM", "JJA", "SON"]:
        raise ValueError("Season coordinates changed; inspect metadata.")
    if coordinates["percentiles"] != [10, 25, 50, 75, 90]:
        raise ValueError("Percentile coordinates changed; inspect metadata.")
    catalog = json.loads(args.catalog.read_text())
    cities = catalog["cities"]
    if len({city["id"] for city in cities}) != len(cities):
        raise ValueError("Station catalog contains duplicate city IDs")
    jobs = [("tg_mean_abs.das", ABS + ".das"),
            ("tg_mean_anom.das", ANOM + ".das"),
            ("tg_mean.dds", ABS + ".dds")]
    points = {}
    for city in cities:
        station = city["segments"][-1]
        lon, lat = station["coordinates"]
        if not (min(coordinates["lat"]) <= lat <= max(coordinates["lat"]) and
                min(coordinates["lon"]) <= lon <= max(coordinates["lon"])):
            raise ValueError(f"Station anchor for {city['id']} is outside the source grid")
        yi = min(range(len(coordinates["lat"])), key=lambda i: abs(coordinates["lat"][i] - lat))
        xi = min(range(len(coordinates["lon"])), key=lambda i: abs(coordinates["lon"][i] - lon))
        grid_lat, grid_lon = coordinates["lat"][yi], coordinates["lon"][xi]
        points[city["id"]] = {
            "latitude": round(grid_lat, 6), "longitude": round(grid_lon, 6),
            "latitudeIndex": yi, "longitudeIndex": xi,
            "distanceFromStationKm": round(haversine(lat, lon, grid_lat, grid_lon), 3),
        }
        constraint = f".ascii?tg_mean[0:1:2][0:1:4][0:1:12][0:1:4][{yi}:1:{yi}][{xi}:1:{xi}]"
        jobs.extend([(city["id"] + "-abs.ascii", ABS + constraint),
                     (city["id"] + "-anom.ascii", ANOM + constraint)])
    with ThreadPoolExecutor(max_workers=4) as executor:
        futures = {executor.submit(fetch, name, url): name for name, url in jobs}
        for future in as_completed(futures):
            result = future.result()
            print(f"Retrieved {futures[future]} ({len(result):,} characters)", flush=True)

    # Confirm the exact official change algorithm instead of subtracting quantiles.
    anom_metadata = (RAW / "tg_mean_anom.das").read_text()
    if "Anomalies with reference to the 1991-2020 mean were first taken." not in anom_metadata:
        raise ValueError("Anomaly baseline or processing order changed; inspect source metadata.")
    if "15 ensemble members" not in anom_metadata:
        raise ValueError("Source ensemble changed; inspect model membership before updating.")
    abs_metadata = (RAW / "tg_mean_abs.das").read_text()
    variable_attributes = abs_metadata.split("    tg_mean {", 1)[1].split("\n    }", 1)[0]
    if not re.search(r'String units "(?:°C|degC)";', variable_attributes):
        raise ValueError("Source temperature units changed; inspect variable attributes.")
    processing_dates = re.findall(r"\[(\d{4}-\d{2}-\d{2})[ T]", anom_metadata)
    if not processing_dates:
        raise ValueError("Source processing date was not found in anomaly metadata.")
    output_cities = {}
    seasons_all = {}
    for city in cities:
        city_id = city["id"]
        station = city["segments"][-1]
        lon, lat = station["coordinates"]
        absolute = parse_point((RAW / (city_id + "-abs.ascii")).read_text())
        change = parse_point((RAW / (city_id + "-anom.ascii")).read_text())
        all_seasons = {}
        for season_index, season in enumerate(coordinates["season"]):
            horizons = []
            for start in PERIOD_STARTS:
                horizon_index = starts.index(start)
                period = f"{start}–{start + 29}"
                scenarios = []
                for experiment_index, experiment in enumerate(coordinates["experiment"]):
                    scenarios.append({
                        "id": experiment, "label": SCENARIOS[experiment],
                        "temperatureChangeC": quantiles(change, experiment_index, season_index, horizon_index),
                        "projectedMeanC": quantiles(absolute, experiment_index, season_index, horizon_index),
                        "modeledBaselineMeanC": quantiles(absolute, experiment_index, season_index, starts.index(1991)),
                    })
                horizons.append({"id": f"{start}-{start+29}", "horizonLabel": period,
                                 "startYear": start, "endYear": start + 29,
                                 "centerYear": start + 14.5, "scenarios": scenarios})
            all_seasons[season] = {"label": SEASONS[season], "horizons": horizons}
        default_horizon = next(h for h in all_seasons["annual"]["horizons"] if h["horizonLabel"] == DEFAULT_PERIOD)
        output_cities[city_id] = {
            "cityId": city_id, "cityName": city["name"],
            "horizonLabel": DEFAULT_PERIOD, "baselinePeriod": "1991–2020",
            "sourceUrl": SOURCE, "sourceLabel": "Ouranos · Portraits climatiques · ESPO-G6-R2 (CMIP6)",
            "variable": "tg_mean", "variableLabel": "Température moyenne annuelle", "units": "°C",
            "resolutionLabel": "Grille de 0,1° (environ 6 à 11 km), cellule la plus proche de la station",
            "methodology": METHOD, "grid": points[city_id],
            "stationAnchor": {"climateId": station["climateId"], "name": station["stationName"],
                              "latitude": lat, "longitude": lon},
            "scenarios": default_horizon["scenarios"],
            "horizons": all_seasons["annual"]["horizons"],
            "winterHorizons": all_seasons["DJF"]["horizons"],
            "pointSourceUrls": {
                "absolute": (RAW / (city_id + "-abs.ascii.url")).read_text().strip(),
                "change": (RAW / (city_id + "-anom.ascii.url")).read_text().strip(),
            },
        }
        seasons_all[city_id] = all_seasons

    retrieval_time = datetime.now(timezone.utc).isoformat()
    provenance = {
        "retrievedAt": retrieval_time,
        "dataset": "Ouranos Portraits climatiques / ESPO-G6-R2 / CMIP6",
        "variable": "tg_mean", "units": "°C", "ensembleMembers": 15,
        "baselinePeriod": "1991–2020", "defaultHorizon": DEFAULT_PERIOD,
        "defaultScenario": "ssp245", "percentiles": {"low": 10, "median": 50, "high": 90},
        "periodLengthYears": 30,
        "defaultPeriodCenterYear": 2045.5,
        "scope": "Climat moyen sur des périodes de 30 ans, pas des prévisions quotidiennes ou annuelles déterministes",
        "license": {"name": "Creative Commons Attribution 4.0 International", "url": "https://creativecommons.org/licenses/by/4.0/"},
        "attribution": "Données produites et publiées sur Portraits climatiques, le portail du consortium Ouranos sur la climatologie régionale et l’adaptation aux changements climatiques. Données de référence : Environnement et Changement climatique Canada et Ouranos.",
        "sources": [SOURCE, "https://portraits.ouranos.ca/fr/faq", "https://doi.org/10.1038/s41597-023-02855-z", ABS + ".das", ANOM + ".das"],
        "datasetProcessingDate": processing_dates[-1],
        "spatialProcessing": "Grille initiale d’environ 10 km. Cellules couvertes par plus de 25 % d’eau masquées; comblement par voisins immédiats en deux itérations; remappage conservatif normalisé sur grille régulière de 0,1°. Valeur de la cellule la plus proche, sans interpolation ajoutée.",
        "quantileCaveat": "Les bornes p10–p90 décrivent la dispersion de l’ensemble. Elles ne sont ni les extrêmes météorologiques ni un intervalle de probabilité; elles ne couvrent pas toute l’incertitude climatique.",
        "baselineCaveat": "Les moyennes de référence sont celles des modèles corrigés des biais, pas les normales observées à la station. La référence 1991–2020 contient 2015–2020, donc elle peut légèrement différer entre scénarios.",
        "scenarioCaveat": "SSP5-8.5 décrit une trajectoire d’émissions très élevées; les scénarios ne sont pas affectés d’une probabilité. Aucun scénario n’est une prévision certaine.",
        "sourceMetadataCaveat": "Les attributs globaux comportent une unité K héritée; la variable tg_mean du fichier absolu est explicitement en °C. La description tg_mean et ses valeurs concordent avec °C. Un attribut station hérité du traitement ne définit pas l’emplacement des cellules de grille.",
    }
    result = {"provenance": provenance, "cities": output_cities}
    if args.check:
        existing = json.loads(args.output.read_text())
        comparison = copy.deepcopy(result)
        existing.get("provenance", {}).pop("retrievedAt", None)
        comparison["provenance"].pop("retrievedAt", None)
        if existing != comparison:
            raise SystemExit("Projection reproduction differs from the checked-in data; review the source changes.")
        print("Verified: all projection data, coordinates and methodology match the application snapshot.", flush=True)
    else:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        temporary = args.output.with_suffix(args.output.suffix + ".tmp")
        temporary.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n")
        temporary.replace(args.output)
        print("Wrote", args.output, flush=True)
        if args.all_seasons_output:
            args.all_seasons_output.parent.mkdir(parents=True, exist_ok=True)
            args.all_seasons_output.write_text(json.dumps({"provenance": provenance, "cities": seasons_all}, ensure_ascii=False, indent=2) + "\n")
    manifest = [{"file": path.name, "bytes": path.stat().st_size,
                 "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
                for path in sorted(RAW.glob("*")) if path.is_file() and path.name != "manifest.json"]
    (RAW / "manifest.json").write_text(json.dumps({"checkedAt": retrieval_time, "files": manifest}, indent=2) + "\n")
    for city_id, city in output_cities.items():
        print(city["cityName"], city["grid"], flush=True)
        for scenario in city["scenarios"]:
            print("  ", scenario["id"], "change", scenario["temperatureChangeC"], "absolute", scenario["projectedMeanC"], flush=True)


if __name__ == "__main__":
    main()
