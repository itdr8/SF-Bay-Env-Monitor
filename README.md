# Bay Area Atlas

[Explore the atlas](https://sfbay.fanj.net/) · [Cloudflare Pages mirror](https://sf-bay-env-monitor.pages.dev/) · [Data manifest](web/public/data/data_manifest.json) · [Methodology](METHODOLOGY.md)

See how air quality and water measurements changed across the nine San Francisco Bay Area counties from 2016 through 2025. Inspect the 2026 land inventories, then try six years of scenarios through 2031. This is a dated research snapshot. It does not report live environmental conditions.

![Air quality across the Bay Area with EPA stations, terrain and timeline](assets/hero-atlas.png)

## New in 2.0 · Site files

[Browse all site files](https://sfbay.fanj.net/#sites) or open [Saving Cleaners in San Jose](https://sfbay.fanj.net/#site=60003267). Search by name, city or agency ID. Select a numbered group to zoom in. Choose a dot for the agency’s status, past use, confirmed and potential concerns, potentially affected media and land use restriction flag.

- Try **Active** and **Dry cleaning** to see 95 mapped cleanup records. Filtering by a chemical defaults to the confirmed list. Switch to Potential or Either to change the source field.
- Open **Browse nearby sites** in an Eco Passport to explore 500 m, 1 km, 3 km and 5 km. Rings describe search distances only. Locations are approximate and multiple records may share coordinates.
- **Copy site link** shares a public identifier. Your search text and any nearby pin stay out of that link. **DTSC record** opens the agency export. The separate EnviroStor case page may limit automated access.

![Site file for Saving Cleaners with the map, DTSC status, potential medium and confirmed concerns](assets/site-files.png)

[How site evidence is interpreted](METHODOLOGY.md#site-files) · [Document access and v2.1 feasibility check](SITE_FILES_RESEARCH.md)

## Explore

- Search a public place, city, neighborhood or ZIP, pick a landmark, or drop a pin. The [Embarcadero Eco Passport](https://sfbay.fanj.net/#lat=37.7955&lng=-122.3935) pairs nearby measurements with a tract lookup and cleanup records.
- The 2025 PM₂.₅ level uses 16 monitors. The 15% drop since 2016 compares the same 14 monitors across eight counties. [See coverage rules and limitations](METHODOLOGY.md).
- Scrub the timeline or try four narrated map views. Compare two counties or put a spot beside the regional average.
- Adjust mobility, wildfire resilience and remediation assumptions. Solid lines show measurements, dashed lines show conditional projections, and shading shows 80% and 95% prediction ranges.
- View dated NASA Terra imagery in true color, daytime surface temperature or aerosol optical depth. Imagery stays historical when the timeline moves past 2025.

![An Embarcadero Eco Passport beside the 2031 policy simulator](assets/eco-passport.png)

## Coverage

Alameda, Contra Costa, Marin, Napa, San Francisco, San Mateo, Santa Clara, Solano and Sonoma. The December 2026 extract contains the following inputs. Every source request is logged with its non-secret query parameters, UTC retrieval time and response digest in the [manifest](web/public/data/data_manifest.json).

| Source | Included | Reading the data |
| --- | ---: | --- |
| [US EPA AQS](https://aqs.epa.gov/aqsweb/documents/data_api.html) | 167,025 station-pollutant days at 28 sites | PM₂.₅, NO₂ and daily maximum 8-hour ozone. Napa ends in May 2021. NO₂ lacks qualifying annual observations for 2024–25. Only Solano qualifies for 2025 ozone. |
| [OEHHA CalEnviroScreen 5.0](https://oehha.ca.gov/calenviroscreen/report/calenviroscreen-50) | 1,764 tracts | July 2026 final release. Eight tracts have no overall percentile. |
| [DTSC EnviroStor](https://services3.arcgis.com/Oy2JTCD10wkoelxS/arcgis/rest/services/Envirostor_Public_Data_Export/FeatureServer) | 2,913 cleanup and 238 hazardous-waste records | The Land layer highlights active and certified cleanups and waste facilities. The directory includes all mapped statuses. |
| [SWRCB CEDEN](https://publish.data.ca.gov/dataset/surface-water-chemistry-results) | 59,600 results at 1,154 station locations | Discrete temperature and dissolved oxygen samples with varying coverage and QA. |
| [USGS Bay cruises](https://doi.org/10.5066/F7D21WGF) | 9,165 readings at 37 stations | Oxygen and temperature at one meter depth. |
| [USGS NWIS](https://waterservices.usgs.gov/) | 69,417 station-parameter days at 27 stations | Local context including specific conductance. Kept separate from the county model. |
| [NASA Earthdata CMR](https://cmr.earthdata.nasa.gov/search/site/docs/search/api.html) and [GIBS](https://nasa-gibs.github.io/gibs-api-docs/) | 5 MOD04_L2 granule records and 3 WMTS layers | Intersecting footprints for three dates, plus on-demand map imagery. No inferred surface pollutant readings. |

![The USGS cruise transect in the dark atlas](assets/bay-waters.png)

## Run locally

The compact data ships with the repo. No credentials are needed to run the website. Tested with Node 24 and Python 3.15 on Apple Silicon.

```sh
cd web
npm ci
npm run dev
```

For browser verification, build once and leave the preview running.

```sh
cd web
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

In a second terminal run `cd web && npm run qa`. The Playwright script uses installed Chrome by default. Set `BROWSER_CHANNEL=chromium` for a Playwright Chromium installation. Vite serves the static atlas. Local QA checks map services, location privacy and consent but skips the production-only Pages Function. Run `node --test infra/search/lookup.test.mjs web/data.test.mjs` from the repo root for offline tests. The only external geocoding test uses a public landmark. The checks include six viewport widths, groups on the map, site links, evidence filters, co-located records and all four search radii. Artifacts are stored in ignored `output/playwright/`. Use `ATLAS_URL=https://sfbay.fanj.net npm run qa` to verify production. To recreate the screenshots and social card, run `node showcase.mjs` against the preview, then rebuild.

## Reproduce the extract

Use only the public datasets and your own agency credentials. The [empty template](.env.example) lists possible keys. This pipeline uses only `EPA_AQS_EMAIL`, `EPA_AQS_KEY` and `EARTHDATA_TOKEN` from the root `.env`. No password or Copernicus credential is needed.

```sh
npm ci --prefix web
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
# Populate the three required fields in a local .env before the first download.
.venv/bin/python scripts/rebuild.py --raw
.venv/bin/python scripts/verify.py --raw
```

The rebuild writes to ignored `data/raw/` with user-only permissions. EPA echoes the authenticated URL in its response. The downloader strips that field before caching and hashes the redacted bytes. Owners of older caches should run `.venv/bin/python scripts/protect_cache.py` once, regenerate the manifest with `.venv/bin/python scripts/manifest.py` and run the raw verification. Keep `.env` private with mode 0600. Preserve the cache for reproducibility. Move it aside before requesting a fresh agency snapshot. Upstream corrections can change results. Review differences, source versions, coverage notes and story numbers before publishing a refresh. For an offline check of committed extracts, run `.venv/bin/python scripts/verify.py` without `--raw`. To regenerate only projections use `.venv/bin/python scripts/model_forecast.py`.

## Technology and attribution

React, TypeScript, Vite, Tailwind, MapLibre GL JS and Turf. All spatial joins use browser-side Turf or the same Turf implementation in a local Node preprocessing step. No database or native geospatial stack is needed.

- County display shapes from [California OES](https://services.arcgis.com/BLN4oKB0N1YSgvY8/arcgis/rest/services/Counties_in_California/FeatureServer/0). Jurisdictions, place points and ZIP tabulation areas from [US Census TIGERweb](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb).
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/). Relief from [AWS Terrain Tiles and upstream providers](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Imagery courtesy NASA EOSDIS GIBS. Inter, Newsreader and IBM Plex Mono are self-hosted through Fontsource.
- Local suggestions include 524 Census places and ZCTA points plus site names and IDs. Typing, choosing a local match and dropping a pin do not send text to a geocoder. Map providers receive tile requests for the visible area. Use a pin for private locations.
- Confirming an online search sends a public-place query via same-origin POST to Cloudflare Pages, then to [OpenStreetMap Nominatim](https://operations.osmfoundation.org/policies/nominatim/). The application does not log queries. It constructs a new upstream request without forwarding browser headers. Provider retention policies still apply.
- A single Durable Object for both production hostnames spaces upstream starts by at least 1.5 seconds, allows one in flight and respects provider cooldowns. Only the next permitted timestamp is persisted. Up to 256 results are reused in memory for ten minutes, purged on the next request after expiry or on eviction. Traffic above budget receives a retry notice. Switch providers in `infra/search/lookup.mjs` before increasing usage. There is no browser fallback to the public service.
- Selecting a spot leaves the URL alone. Explicit sharing offers two or six decimal places in the fragment, without a name. Recipients can read those coordinates. Legacy query links are cleaned on load but the initial request still contains the old query. No analytics, account or location permission is required.

## Repository safeguards

Run `git config --local core.hooksPath .githooks` in a fresh clone to enable the staged-blob check. It blocks restricted paths, common credential signatures and matches to local credential values. Run `python3 scripts/secret_check.py` manually for the same check. Review staged changes yourself too. CI runs without agency credentials and cannot match local secrets. Dependabot proposes updates for review. CI has read-only repository access and does not deploy.

## Publish

Deploy `web/dist` to the Cloudflare Pages direct-upload project `sf-bay-env-monitor`, production branch `main`. The public GitHub repository is the source mirror. Pushing a commit alone does not deploy the site.

```sh
npm run build --prefix web
.venv/bin/python scripts/verify.py
# First deploy or updates to the private search worker
(cd infra/search && npx wrangler deploy)
# Upload static assets and the /api/place Function with its SEARCH binding
(cd web && npx wrangler pages deploy dist --project-name=sf-bay-env-monitor --branch=main)
```

Verify both hostnames, the [manifest](https://sfbay.fanj.net/data/data_manifest.json) and the [social card](https://sfbay.fanj.net/og-preview.png). Review the actual Git index before any push. Do not publish raw response bodies or credentials.

### Search and indexing

The [sitemap](https://sfbay.fanj.net/sitemap.xml) lists only the canonical home page. Keep search terms, coordinates, site fragments and preview deployments out of it. Add a URL only when it serves a distinct public page. The [crawler rules](https://sfbay.fanj.net/robots.txt) point to the sitemap.

Edit the introduction in `web/index.html`. Readers can use it without JavaScript and the interactive drawer reuses it under **About Bay Area Atlas**. Keep the page title, social previews and JSON-LD descriptions consistent with the published data.

Run `(cd web && npx wrangler pages dev dist --port 4173)` after building to check Pages routing. Confirm that `/sitemap.xml` returns XML, an unknown path returns HTTP 404 and `/#sites` still opens the directory. The top-level `web/public/404.html` keeps Pages from serving the map at missing paths.
