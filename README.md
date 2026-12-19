# Bay Area Atlas

[Explore the atlas](https://sfbay.fanj.net/) · [Cloudflare Pages mirror](https://sf-bay-env-monitor.pages.dev/) · [Data manifest](web/public/data/data_manifest.json) · [Methodology](METHODOLOGY.md)

See how air quality and water measurements changed across the nine San Francisco Bay Area counties from 2016 through 2025. Inspect the 2026 land inventories, then try six years of scenarios through 2031. This is a dated research snapshot. It does not report live environmental conditions.

![Air quality across the Bay Area with EPA stations, terrain and timeline](assets/hero-atlas.png)

## New in 2.1 and 2.2

Read [the cleanup guide](https://sfbay.fanj.net/cleanup-sites/), [compare the nine counties](https://sfbay.fanj.net/counties/) or check [methods and sources](https://sfbay.fanj.net/methodology/). All reports work without JavaScript. Every county has annual values, station counts, gaps, baseline scenario intervals and local records. The links open the relevant county, layer or project on the interactive map.

The 14 selected case studies include [Saving Cleaners](https://sfbay.fanj.net/sites/60003267-saving-cleaners/), [West Oakland BART](https://sfbay.fanj.net/sites/70000133-west-oakland-bart/) and [Zeneca Richmond](https://sfbay.fanj.net/sites/07280002-zeneca-richmond/). Project IDs match the linked documents. Registry fields, work plans and actual sampling results answer different questions.

In a site file or Eco Passport, choose **Show water features**. The dashed circle spans a one-kilometer radius around the selected point. SFEI’s California Aquatic Resource Inventory supplies the stream lines, wetland areas and open water. The inventory cannot establish flow direction, contamination or water quality.

![Santa Clara County report and county locator](web/public/social/counties-santa-clara.png)

## Site files

[Browse all site files](https://sfbay.fanj.net/#sites) or open [Saving Cleaners in San Jose](https://sfbay.fanj.net/#site=60003267). Search by name, city or agency ID. Select a numbered group to zoom in. Choose a dot for the agency’s status, past use, confirmed and potential concerns, potentially affected media and land use restriction flag.

- Try **Active** and **Dry cleaning** to see 95 mapped cleanup records. Filtering by a chemical defaults to the confirmed list. Switch to Potential or Either to change the source field.
- Open **Browse nearby sites** in an Eco Passport to explore 500 m, 1 km, 3 km and 5 km. Rings describe search distances only. Locations are approximate and multiple records may share coordinates.
- **Copy site link** shares a public identifier. Your search text and any nearby pin stay out of that link. **DTSC record** opens the agency export. The separate EnviroStor case page may limit automated access.

![Site file for Saving Cleaners with the map, DTSC status, potential medium and confirmed concerns](assets/site-files.png)

[How site evidence is interpreted](METHODOLOGY.md#site-files) · [Document review](SITE_FILES_RESEARCH.md) · [Case references and checksums](web/public/evidence/cases.json)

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
| [Official document references](web/public/evidence/cases.json) | 14 case studies, 13 distinct source documents | 12 downloaded PDFs and two matches in one indexed DTSC list. A plan does not verify completion. |
| [SFEI CARI 3.3](https://ecoatlas.org/developers/) | 318,812 stream segments and 326,232 aquatic polygons by source ID | CDFW BIOS 2836 and 2835, including edge buffers. Mixed source years, simplified for display. [Notice](web/public/cari/NOTICE.txt) and [GPL v3 or later](web/public/cari/COPYING.txt) for this separate data collection. |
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

In a second terminal run `cd web && npm run qa`. Playwright uses installed Chrome by default. Set `BROWSER_CHANNEL=chromium` for a Playwright Chromium installation. The checks include six viewport widths, groups on the map, site links, evidence filters, co-located records and all four search radii. Local QA skips the production-only Pages Function. The live geocoding test uses a public landmark.

For the full routing check, serve the build using `npx wrangler pages dev dist --port 4173` from `web/` in place of Vite preview, then run `npm run qa:guides`. It checks every listed URL without JavaScript, metadata, internal links, responsive layout, a real 404 and water-feature interactions. Set `ATLAS_URL=https://sfbay.fanj.net` before either browser command to test production. Captures stay under ignored `output/playwright/`. To refresh the home screenshots and card use `node showcase.mjs`. For individual guide previews run `node scripts/social.mjs` against the local build, then rebuild.

Run `node --test infra/search/lookup.test.mjs web/data.test.mjs web/guides.test.mjs` from the repo root for offline checks. These validate every published stream path and polygon ring, shared tile boundaries, source fields and project IDs.

## Reproduce the extract

Use only the public datasets and your own agency credentials. The [empty template](.env.example) lists possible keys. This pipeline uses only `EPA_AQS_EMAIL`, `EPA_AQS_KEY` and `EARTHDATA_TOKEN` from the root `.env`. No password or Copernicus credential is needed.

```sh
npm ci --prefix web
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
# Populate the three required fields in a local .env before the first download.
.venv/bin/python scripts/case_documents.py --fetch
.venv/bin/python scripts/rebuild.py --raw
.venv/bin/python scripts/verify.py --raw
```

The rebuild writes to ignored `data/raw/` with user-only permissions. EPA echoes the authenticated URL in its response. The downloader strips that field before caching and hashes the redacted bytes. Owners of older caches should run `.venv/bin/python scripts/protect_cache.py` once, regenerate the manifest with `.venv/bin/python scripts/manifest.py` and run the raw verification. Keep `.env` private with mode 0600. Preserve the cache for reproducibility. Move it aside before requesting a fresh agency snapshot. Upstream corrections can change results. Review differences, source versions, coverage notes and story numbers before publishing a refresh. For an offline check of committed extracts, run `.venv/bin/python scripts/verify.py` without `--raw`. To regenerate only projections use `.venv/bin/python scripts/model_forecast.py`.

To refresh only the water inventory with a populated atlas cache, run `.venv/bin/python scripts/cari.py` and `.venv/bin/python scripts/manifest.py`, then rebuild. The extractor checks the pinned CARI edition. Review new source versions before changing IDs or release timestamps. The full [request log](web/public/cari/index.json) contains the selection URLs, cache checksums and cell hashes. The case register is curated separately. Review the specific page and ID again if an agency replaces a PDF.

## Technology and attribution

React, TypeScript, Vite, Tailwind, MapLibre GL JS and Turf. All spatial joins use browser-side Turf or the same Turf implementation in a local Node preprocessing step. No database or native geospatial stack is needed.

- County display shapes from [California OES](https://services.arcgis.com/BLN4oKB0N1YSgvY8/arcgis/rest/services/Counties_in_California/FeatureServer/0). Jurisdictions, place points and ZIP tabulation areas from [US Census TIGERweb](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb).
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/). Relief from [AWS Terrain Tiles and upstream providers](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Imagery courtesy NASA EOSDIS GIBS. Inter, Newsreader and IBM Plex Mono are self-hosted through Fontsource.
- Local suggestions include 524 Census places and ZCTA points plus site names and IDs. Typing, choosing a local match and dropping a pin do not send text to a geocoder. Map providers receive tile requests for the visible area. Use a pin for private locations.
- Water proximity uses a same-origin request for a 0.1° cell. The filename identifies a general area. Coordinates and addresses stay out of the request. The browser computes distances locally. CARI data are loaded only for a point or selected file.
- Confirming an online search sends a public-place query via same-origin POST to Cloudflare Pages, then to [OpenStreetMap Nominatim](https://operations.osmfoundation.org/policies/nominatim/). The application does not log queries. It constructs a new upstream request without forwarding browser headers. Provider retention policies still apply.
- A single Durable Object for both production hostnames spaces upstream starts by at least 1.5 seconds, allows one in flight and respects provider cooldowns. Only the next permitted timestamp is persisted. Up to 256 results are reused in memory for ten minutes, purged on the next request after expiry or on eviction. Traffic above budget receives a retry notice. Switch providers in `infra/search/lookup.mjs` before increasing usage. There is no browser fallback to the public service.
- Selecting a spot leaves the URL alone. Explicit sharing offers two or six decimal places in the fragment, without a name. Recipients can read those coordinates. Legacy query links are cleaned on load but the initial request still contains the old query. No analytics, account or location permission is required.

## Optional analytics and privacy

The **Analytics** switch in the map header and **Web analytics** in every report footer control optional page views and speed measurements on [sfbay.fanj.net](https://sfbay.fanj.net/). All features work with analytics off. The [privacy section](https://sfbay.fanj.net/methodology/#privacy) explains the switch and separate network requests. There is no consent banner or dialog.

- The [Pages Function](web/functions/api/analytics-policy.js) reads Cloudflare’s country estimate on the request. Only `US` defaults on. Other and unknown countries default off. The function ignores country headers, returns only a setting, performs no logging, and disables caching. A VPN can change the estimate. The browser omits credentials and referrer on this request.
- Global Privacy Control and Do Not Track override all settings. A failed or timed-out policy check, preview host, iframe or noncanonical page cannot start analytics. If local preferences are inaccessible, the default is off.
- Only a deliberate toggle writes the setting and its expiry day in local storage for up to 180 days. Earlier unexpired choices still apply. When storage is blocked, a choice applies to the current page only. Switching off stops future reports, including in other tabs using the same storage. Previously sent reports remain in Cloudflare.
- [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/data-metrics/data-origin-and-collection/) can receive the public path, an origin-only referrer, approximate region, browser and performance measurements. Entries with queries, fragments or non-root referrers are excluded. Single-page navigation tracking is disabled. Search text, map pins, coordinates and interactions stay out of analytics. The hosting, map and search requests described above still apply. Edge statistics count requests, including automated traffic. Browser measurements cover only eligible visits.

The Web Analytics property uses a **manual** installation for `sfbay.fanj.net` only. Keep zone and Pages automatic injection off. The snippet identifier in [the analytics control](web/public/atlas-privacy.js) is public and grants no API permissions. Script integrity and a narrow [content security policy](web/public/_headers) pin the reviewed client. If its bytes change, optional reporting stops. Before changing the script version or hash, review the payload and revocation behavior, update both files together and run the checks below.

Run `npm run qa:privacy` in `web/` against the local Pages build on port 4173. The test loads the official client, verifies its integrity and replays the build under the production origin in an isolated browser. It intercepts all measurement submissions. It exercises the same policy function with simulated countries, US defaults, explicit choices, delayed requests, cross-tab withdrawal, query and fragment links, browser privacy signals, blocked storage, network failures and mobile layout. Set `ATLAS_URL=https://sfbay.fanj.net` to repeat against the deployed files. Verify the uncached endpoint and one permitted public visit separately after deployment.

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

Verify both hostnames, the [manifest](https://sfbay.fanj.net/data/data_manifest.json) and the [social card](https://sfbay.fanj.net/og-preview.png). Review the actual Git index before any push. Do not publish raw response bodies or credentials. When working in a cloud-synced folder, build and publish from a clean checkout of the tested commit outside the synced folder. A sync client can restore obsolete numbered copies after a successful build. The verifier rejects those extra files.

### Search and indexing

The [sitemap](https://sfbay.fanj.net/sitemap.xml) contains 27 public URLs. [The route builder](web/scripts/reports.mjs) emits the home URL, three guides, nine county reports and 14 case studies from one registry. Every new page has a canonical URL, breadcrumb data, internal links and a 1200 × 630 preview. Keep search terms, coordinates, fragments, raw files and preview deployments out of the index. The [crawler rules](https://sfbay.fanj.net/robots.txt) point to the generated sitemap.

Edit the introduction in `web/index.html`. Readers can use it without JavaScript and the interactive drawer reuses it under **About Bay Area Atlas**. Keep the page title, social previews and JSON-LD descriptions consistent with the published data.

Run `(cd web && npx wrangler pages dev dist --port 4173)` after building to check Pages routing. Confirm that `/sitemap.xml` returns XML, an unknown path returns HTTP 404 and `/#sites` still opens the directory. The top-level `web/public/404.html` keeps Pages from serving the map at missing paths.
