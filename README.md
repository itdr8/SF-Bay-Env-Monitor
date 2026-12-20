# Bay Area Atlas

Explore air, land and water across nine San Francisco Bay Area counties. This repository pairs a working React map with the scripts that turn public agency records into the data behind each layer.

[Run the map](#run-the-map) · [Adapt it to another region](ADAPTING.md) · [Data sources](#data-sources) · [Methods and limits](METHODOLOGY.md)

![Bay Area PM₂.₅ monitors and a timeline of observations and scenarios](assets/hero-atlas.png)

## Run the map

Use Node.js 24 and npm. The included data works without API keys, Python or a database. The basemap, terrain and satellite layers need an internet connection.

```sh
npm ci --prefix web
npm run dev --prefix web
```

Open the local address printed by Vite. Try these three paths through the data.

1. **Air.** Pick Alameda County and scrub from 2016 to 2025. Compare annual readings with the change calculated from monitors present in both years.
2. **Site files.** Search for `07280002` in Richmond. Open the agency document and compare the work it describes with the registry fields. Choose **Show water features** to inspect streams and wetlands within 1 km.
3. **Eco Passport.** Pick the Golden Gate Bridge or click a point. Inspect the distance to each station, then open **Simulator** and move a policy slider. Solid lines show observations. Dashed lines and shaded bands show conditional scenarios for 2026–2031.

The local search covers cities, ZIP areas, landmarks and site records. For a street location, select a point on the map. Anyone receiving a shared link can read the coordinates it contains.

![A Golden Gate Bridge Eco Passport alongside the interactive 2031 scenario controls](assets/eco-passport.png)

## Data sources

The December 2026 snapshot covers Alameda, Contra Costa, Marin, Napa, San Francisco, San Mateo, Santa Clara, Solano and Sonoma. Air and water observations cover 2016–2025 where available. The land inventories are snapshots. The [data manifest](web/public/data/data_manifest.json) records requests, collection dates, versions and gaps.

| Source | Included | Reading the data |
| --- | ---: | --- |
| [US EPA AQS](https://aqs.epa.gov/aqsweb/documents/data_api.html) | 167,025 station-pollutant days at 28 sites | PM₂.₅, NO₂ and daily maximum 8-hour ozone. Napa ends in May 2021. NO₂ lacks qualifying annual observations for 2024–25. Only Solano qualifies for 2025 ozone. |
| [OEHHA CalEnviroScreen 5.0](https://oehha.ca.gov/calenviroscreen/report/calenviroscreen-50) | 1,764 tracts | July 2026 final release. Eight tracts have no overall percentile. |
| [DTSC EnviroStor](https://services3.arcgis.com/Oy2JTCD10wkoelxS/arcgis/rest/services/Envirostor_Public_Data_Export/FeatureServer) | 2,913 cleanup and 238 hazardous-waste records | The Land layer highlights active and certified cleanups and waste facilities. The directory includes all mapped statuses. |
| [Official document references](web/public/evidence/cases.json) | 14 project references, 13 distinct source documents | 12 downloaded PDFs and two matches in one indexed DTSC list. A plan does not verify completion. |
| [SFEI CARI 3.3](https://ecoatlas.org/developers/) | 318,812 stream segments and 326,232 aquatic polygons by source ID | CDFW BIOS 2836 and 2835, including edge buffers. Mixed source years, simplified for display. [Notice](web/public/cari/NOTICE.txt) and [GPL v3 or later](web/public/cari/COPYING.txt) for this separate data collection. |
| [SWRCB CEDEN](https://publish.data.ca.gov/dataset/surface-water-chemistry-results) | 59,600 results at 1,154 station locations | Discrete temperature and dissolved oxygen samples with varying coverage and QA. |
| [USGS Bay cruises](https://doi.org/10.5066/F7D21WGF) | 9,165 readings at 37 stations | Oxygen and temperature at one meter depth. |
| [USGS NWIS](https://waterservices.usgs.gov/) | 69,417 station-parameter days at 27 stations | Local context including specific conductance. Kept separate from the county model. |
| [NASA Earthdata CMR](https://cmr.earthdata.nasa.gov/search/site/docs/search/api.html) and [GIBS](https://nasa-gibs.github.io/gibs-api-docs/) | 5 MOD04_L2 granule records and 3 WMTS layers | Intersecting footprints for three dates, plus on-demand map imagery. No inferred surface pollutant readings. |

Use [the region guide](ADAPTING.md) to follow one county value from the source files to the chart, find the relevant extractors and replace Bay Area geography. See [the methodology](METHODOLOGY.md) for inclusion rules, station coverage, uncertainty and scenario assumptions.

## Check or rebuild the data

From the repository root, run the JavaScript tests and compile the map.

```sh
npm test --prefix web
npm run build --prefix web
```

To check the included extracts in a Git checkout, use the following commands. Python 3.15 was used for the reference run. The scripts use HTTP requests and browser-compatible geometry tools.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
.venv/bin/python scripts/verify.py
```

**Optional full refresh.** The following commands download missing agency responses and regenerate the local snapshot. Use a separate working copy if you want to compare two vintages. The full water inventory involves many requests. Review source versions and reuse the cache when possible.

Use your own [EPA AQS credentials](https://aqs.epa.gov/aqsweb/documents/data_api.html) and [NASA Earthdata token](https://urs.earthdata.nasa.gov/). In an untracked `.env` at the repository root, put `EPA_AQS_EMAIL`, `EPA_AQS_KEY` and `EARTHDATA_TOKEN` on separate lines in `NAME=value` form. Keep the file and `data/raw/` local.

```sh
.venv/bin/python scripts/case_documents.py --fetch
.venv/bin/python scripts/rebuild.py --raw
.venv/bin/python scripts/verify.py --raw
```

The source register pins particular document versions. If an agency changes a release or document, inspect its contents before updating the expected identifiers or checksums. Source coverage, sampling methods and permissions vary by provider.

## Map and attribution

The interface uses React, TypeScript, Vite and Tailwind CSS. MapLibre GL JS renders the map. Turf handles spatial lookups in the browser and in local preparation scripts.

- County display shapes from [California OES](https://services.arcgis.com/BLN4oKB0N1YSgvY8/arcgis/rest/services/Counties_in_California/FeatureServer/0). Jurisdictions, place points and ZIP tabulation areas from [US Census TIGERweb](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb).
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/). Relief from [AWS Terrain Tiles and upstream providers](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Imagery courtesy NASA EOSDIS GIBS. Inter, Newsreader and IBM Plex Mono are self-hosted through Fontsource.
