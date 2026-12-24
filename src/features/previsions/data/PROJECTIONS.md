# Projections climatiques de Prévisions UNPRO.CA

## Source et périmètre

`projections.json` est une extraction de l’indicateur **tg_mean** des produits spatiaux de **Portraits climatiques d’Ouranos**, ensemble **ESPO-G6-R2 / CMIP6**. La version extraite utilise 15 modèles, trois scénarios — SSP2-4.5, SSP3-7.0 et SSP5-8.5 — et des moyennes sur 30 ans. Le traitement enregistré par Ouranos date du 3 novembre 2025; l’horodatage d’extraction figure dans `provenance.retrievedAt`.

Sources primaires :

- [Sources, méthode et conditions d’Ouranos](https://portraits.ouranos.ca/fr/sources)
- [Interprétation des périodes et centiles](https://portraits.ouranos.ca/fr/faq)
- [Présentation du jeu ESPO-G6-R2](https://www.ouranos.ca/fr/donnees-climatiques-ouranos/espo-g6-r2)
- [Lavoie et coll. (2024), article scientifique de référence](https://doi.org/10.1038/s41597-023-02855-z)
- [Métadonnées exactes du produit de températures absolues](https://pavics.ouranos.ca/twitcher/ows/proxy/thredds/dodsC/birdhouse/ouranos/portraits-clim/spatial/horiz_abs/espog/tg_mean.nc.das)
- [Métadonnées exactes du produit d’anomalies](https://pavics.ouranos.ca/twitcher/ows/proxy/thredds/dodsC/birdhouse/ouranos/portraits-clim/spatial/horiz_anom/espog/tg_mean.nc.das)

Les deux URL OPeNDAP de données sont les URL de métadonnées ci-dessus sans `.das`. Le programme ajoute `.ascii` et une contrainte limitant la réponse à une cellule. Les URL exactes par ville sont également conservées dans `pointSourceUrls`.

## Périodes, unités et centiles

La valeur principale de chaque ville est la **température moyenne annuelle sur 2031–2060**, comparée à **1991–2020**. Les trois fenêtres disponibles sont :

| Période | Année centrale | Utilisation |
|---|---:|---|
| 2021–2050 | 2035,5 | Période incluant des années déjà écoulées |
| 2031–2060 | 2045,5 | Horizon du milieu du siècle, affichage par défaut |
| 2041–2070 | 2055,5 | Deuxième fenêtre autour du milieu du siècle |

Ces fenêtres se chevauchent. Elles ne sont pas des observations indépendantes et ne doivent pas être transformées en prévisions pour chaque année. L’expression « horizon 2050 » doit conserver la période exacte à proximité.

`tg_mean` désigne la moyenne des températures moyennes quotidiennes. `horizons` contient les valeurs annuelles. `winterHorizons` contient les moyennes **décembre–janvier–février**, pas celles de décembre seulement. L’option d’export complet du programme fournit aussi les trois autres saisons.

Les températures absolues et leurs différences sont en **°C**. L’attribut de la variable absolue indique `°C`; l’attribut global `K` est hérité du traitement et ne doit pas servir à convertir ces valeurs. Un attribut `station` hérité ne définit pas l’emplacement de cette grille.

Chaque triplet `{low, median, high}` représente les **10e, 50e et 90e centiles** de l’ensemble. Les bornes décrivent la dispersion des modèles; elles ne représentent ni les températures quotidiennes minimales et maximales, ni un intervalle de probabilité de 80 % couvrant toute l’incertitude climatique.

Pour `temperatureChangeC`, Ouranos calcule d’abord l’écart de chaque modèle à sa référence 1991–2020, puis les moyennes de 30 ans et les centiles. Ces valeurs proviennent directement du produit d’anomalies. **Ne pas soustraire les centiles de deux périodes.** La médiane des changements peut différer de la différence entre les médianes de `projectedMeanC` et `modeledBaselineMeanC`.

`modeledBaselineMeanC` décrit les modèles corrigés des biais, pas les normales observées à l’aéroport. La référence 1991–2020 comprend les années 2015–2020 où les scénarios divergent déjà, d’où de petites différences entre références selon le scénario.

## Grille et stations de référence

La grille source d’environ 10 km est publiée par Portraits climatiques sur une grille régulière de **0,1°**. Ouranos masque les cellules contenant plus de 25 % d’eau, effectue deux itérations de comblement par voisins immédiats et applique un remappage conservatif normalisé. UNPRO extrait la cellule la plus proche sans interpolation supplémentaire.

Les coordonnées de référence proviennent du dernier segment de chaque ville dans `public/data/previsions/stations.json`. Elles servent à choisir une cellule; elles ne transforment pas une projection de grille en mesure ponctuelle à la station.

| Ville | Station de référence | Latitude de grille | Longitude de grille | Distance |
|---|---|---:|---:|---:|
| Montréal | 7025251 | 45,5 | −73,7 | 4,566 km |
| Québec | 701S001 | 46,8 | −71,4 | 1,452 km |
| Sherbrooke | 7028123 | 45,4 | −71,7 | 4,346 km |
| Saguenay / Bagotville | 7060400 | 48,3 | −71,0 | 3,707 km |
| Sept-Îles | 7047914 | 50,2 | −66,2 | 4,012 km |
| Val-d’Or | 7098603 | 48,1 | −77,8 | 4,953 km |
| Kuujjuaq | 7113535 | 58,1 | −68,4 | 1,756 km |

Les coordonnées précises des stations, indices de grille et distances sont conservés dans les données. Les séries d’observations historiques et les projections sont deux sources distinctes; aucun prolongement linéaire des observations n’est utilisé.

## Reproduction

Le programme `scripts/climate/fetch-projections.py` utilise Python 3 et sa bibliothèque standard, sans dépendance climatique à installer. Il lit le catalogue public des stations et télécharge uniquement les sept petits sous-ensembles et leurs métadonnées. Par défaut, les réponses sont conservées dans un sous-dossier du répertoire temporaire du système.

Depuis la racine du dépôt :

```bash
# Vérifier les valeurs enregistrées sans modifier projections.json.
python3 scripts/climate/fetch-projections.py --check

# Retélécharger les produits actuels et mettre à jour projections.json.
python3 scripts/climate/fetch-projections.py --refresh

# Réexécuter une extraction conservée, sans réseau.
python3 scripts/climate/fetch-projections.py --check --offline --cache-dir /chemin/vers/cache

# Écrire un résultat à examiner séparément, incluant toutes les saisons.
python3 scripts/climate/fetch-projections.py --output /tmp/projections-review.json --all-seasons-output /tmp/projections-seasons.json
```

`--check` compare les données complètes au fichier de l’application et ignore uniquement l’horodatage d’extraction. Les fichiers de cache sont associés à leurs URL exactes; un changement de station ne peut pas réutiliser silencieusement une ancienne cellule. `manifest.json` dans ce cache contient les empreintes SHA-256 des réponses.

Le programme vérifie la forme des réponses, les scénarios, saisons, centiles, unités, référence des anomalies et nombre de membres. Il refuse les cellules manquantes ou les centiles désordonnés. Un changement de méthode ou de dimensions chez le fournisseur doit être examiné avant publication. Les écritures du fichier principal se font seulement après validation complète.

Afficher une décimale aux lecteurs; conserver la précision disponible dans les données. Ne pas modifier les nombres pour imposer une progression monotone entre scénarios ou fenêtres. Les scénarios n’ont pas de probabilité assignée; SSP5-8.5 représente des émissions très élevées.

## Licence et attribution

Les données ESPO-G6-R2 sont diffusées sous [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). L’extraction, la sélection de cellules et la présentation doivent être identifiées comme des adaptations d’UNPRO, sans suggérer qu’Ouranos approuve le service.

Mention à conserver avec les données et dans les sources de la page :

> Données : Ouranos, Portraits climatiques (ESPO-G6-R2/CMIP6), CC BY 4.0. Données de référence : Environnement et Changement climatique Canada et Ouranos. Extraction de cellules et présentation : UNPRO.CA.

Nous remercions les groupes de modélisation CMIP6 — BCC, CAS, CMCC, CNRM-CERFACS, CSIRO-ARCCSS, CSIRO, DKRZ, INM, MIROC, MPI-M, MRI, NCC, NIMS-KMA et NOAA-GFDL — ainsi que le WCRP et l’infrastructure ESGF. Les identifiants exacts des 15 simulations figurent dans les métadonnées du fournisseur. Les [conditions d’Ouranos](https://portraits.ouranos.ca/fr/sources) précisent aussi la licence et l’attribution du produit de référence d’ECCC.
