# Mapping another region

Start with one county and one pollutant. Trace the number on the screen back to the stations before adding more layers. The included example uses a shared three-digit county code because all nine counties are in California.

## 1. Reproduce one number

Choose **Air → Alameda → 2025** in the map. From the repository root, use Node.js 24 to recompute the annual PM₂.₅ mean from the included station summaries.

```sh
node --input-type=module <<'JS'
import { readFileSync } from 'node:fs'
const read = name => JSON.parse(readFileSync('web/public/data/' + name + '.json', 'utf8'))
const county = '001'
const year = '2025'
const rows = read('air')
  .filter(site => site.c === county)
  .map(site => site.years[year])
  .filter(row => row?.pmN >= 90 && Number.isFinite(row.pm))
const mean = rows.length ? rows.reduce((n, row) => n + row.pm, 0) / rows.length : null
const reference = read('atlas').regions[county].observed[year]
console.log({ monitors: rows.length, mean: mean?.toFixed(3), reference: reference.pm })
JS
```

Six monitors meet the coverage threshold. The result is **7.133 µg/m³**, displayed as **7.1**. Switch to county `055` (Napa) for the same year. No qualifying monitor remains. The map should show a gap.

Follow the value through [daily measurements](scripts/air.py), [annual aggregation](scripts/model_forecast.py), [the data reader](web/src/data.ts) and [the chart](web/src/Chart.tsx). The year-to-year change uses matched stations, so its denominator can differ from the annual total.

## 2. Replace the geography

- Define the region codes and observation years in [common.py](scripts/common.py). Preserve leading zeros. For a multi-state project, use five-digit county FIPS throughout and split state and county when the provider requires separate fields.
- Start with [TIGERweb](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1). The [boundary query](scripts/ceden.py) requests GeoJSON in WGS84. Set the state, county list and expected feature count. Adjust the display polygons in [land.py](scripts/land.py) separately. Keep `properties.c` and `properties.name` on both polygon collections.
- Update the place query envelope in [places.py](scripts/places.py), the station bounds in [water.py](scripts/water.py) and the imagery bounds in [satellite.py](scripts/satellite.py). Use `[longitude, latitude]` throughout. Test one known point inside the region and one just outside.
- Set the initial camera, county label positions and place labels in [Map.tsx](web/src/Map.tsx). Replace the landmarks and thresholds in [data.ts](web/src/data.ts), the map tours in [Panels.tsx](web/src/Panels.tsx) and the local event labels in [main.tsx](web/src/main.tsx).

## 3. Choose sources that cover the region

| Layer | Starting point | What to check |
| --- | --- | --- |
| Air | [EPA AQS](scripts/air.py) | Update the state filter and station ID prefix. Match pollutant standard, units and observation days before comparing stations. |
| Surface water | [USGS](scripts/water.py), [CEDEN](scripts/ceden.py), [Bay cruises](scripts/cruise.py) | The Bay model uses CEDEN and cruise oxygen samples. USGS daily series provide local context. Choose a suitable regional network and document sampling depth and frequency. |
| Burden and cleanup | [CalEnviroScreen and EnviroStor](scripts/land.py), [field parsing](scripts/site_fields.py) | These registries cover California. Outside the state, select local inventories and document the meaning of each status and percentile. Retain original source IDs. |
| Rivers and wetlands | [CARI extraction](scripts/cari.py), [geometry packing](web/scripts/pack-cari.mjs), [distance lookup](web/src/waters.ts) | Replace California-specific layers when necessary. Update the bounding rectangle, grid origin and overlap together. Check distances across cell edges. |
| Imagery | [NASA CMR](scripts/satellite.py) and [GIBS](scripts/places.py) | Confirm dates, tile coverage and sensor limitations. An aerosol image alone cannot determine ground-level PM₂.₅. |

## 4. Check the joins and the assumptions

[Data types and loading](web/src/data.ts) define the files expected at startup. The example loads all layers. When omitting a source, remove its load, dependent views and model inputs together. Keep missing measurements distinct from zero. The regional model expects at least three reporting counties, so check a one-county experiment in the county view.

- Use a fresh local cache for a new region. [The manifest builder](scripts/manifest.py) records sources, retrieval times, selection parameters and caveats. Update the data notes, years and region counts.
- Match agency documents to the local registry using permanent identifiers. [The example register](web/public/evidence/cases.json) retains the original source and page for each match.
- Replace Bay-specific assumptions, scenario coefficients, tests and known-value checks. The [model](scripts/model_forecast.py) requires at least six annual values and uses a fixed projection horizon. Changing the observation years also requires adjusting the timeline, forecast years and text.
- Run the [checks](README.md#check-or-rebuild-the-data). Inspect a boundary point, a year with missing observations, a matched station pair and a forecast interval before interpreting the new map.
