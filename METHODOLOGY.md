# How the atlas is calculated

## Observations and geography

For 2016–2025, a year refers to the date reported locally by the provider. The atlas uses geographies as supplied at extraction, without attempting to reconstruct earlier boundaries. Generalized California OES shorelines are used for display. Census county polygons include Bay waters for pin and station assignment. TIGERweb place and ZCTA internal points are search targets, not street-level geocodes. The point-in-polygon and great-circle distance calculations use Turf. Border results can differ from legal or survey locations.

**Air.** The [EPA ingest](scripts/air.py) issues one authenticated AQS daily request per county-year. It reduces 902,781 source rows to 167,025 station-pollutant days. Selecting a single standard avoids counting the same monitor more than once under different regulations.

| AQS parameter | Standard filter | Measure |
| --- | --- | --- |
| 88101 | PM25 24-hour 2012 | Daily arithmetic mean, µg/m³ |
| 42602 | NO2 Annual 1971 | Daily arithmetic mean, ppb |
| 44201 | Ozone 8-hour 2015 | Daily first maximum of rolling eight-hour averages, converted from ppm to ppb |

Exclude rows marked invalid and event-excluded alternatives. Retain included events, average available collocated measurements for each station-day, then average days. County means give each station with at least 90 measured days equal weight. This is descriptive and does not apply all regulatory completeness tests. The spring NO₂ comparison uses March 17–May 31 in each year with at least 45 days.

Low days have PM₂.₅ ≤9 µg/m³. High days have PM₂.₅ ≥35.5 µg/m³. The cutoffs are fixed across years, informed by the [EPA AQI breakpoints](https://aqs.epa.gov/aqsweb/documents/codetables/aqi_breakpoints.html). These summaries do not reproduce the official composite AQI. A high day may have causes besides smoke. Station passports count measured days. The county peak and high-day series require 270 measured days per station. Peak is the mean of each station's annual maximum. The high-day series is the mean station frequency multiplied by 365. A displayed fraction of a day is an average.

**Cross-year change.** Annual levels and chart points use the eligible network each year. Hollow gray air markers represent measured station-years below the eligibility threshold. They are excluded from aggregates, matched changes and station charts. The percentage badge pairs station records that qualify in both 2016 and the selected year. Recompute each endpoint on these pairs using the county statistic for the metric, then average matched counties equally. Require six matched counties for a regional badge or one matched station for a county badge. Hide the percentage for nonpositive baselines, snapshots and scenarios. These are editorial coverage thresholds. They do not eliminate seasonal bias or guarantee representativeness.

For example, the 2025 PM₂.₅ regional mean is 6.0 µg/m³ across 16 stations in eight counties. Using the same 14 qualifying stations in both years gives 7.16 → 6.09 µg/m³, a decline of about 15%. Only Solano qualified for 2025 ozone, so it has a county reading but no regional reading is shown.

**Water.** [CEDEN](scripts/ceden.py) selects dissolved oxygen (mg/L) and temperature (°C) within a regional bounding box, then clips to the nine counties. It filters rejected or censored results and applies broad screening limits of 0–30 mg/L and −3 to 50 °C. Unknown QA can remain. The [USGS cruise series](scripts/cruise.py) uses oxygen and temperature at 1 m and the published station coordinates. Within a station, daily replicates are averaged before annual averaging. Each county uses the median station mean across these two programs. A single-sample site can qualify. This makes changing sample locations and seasons particularly important. [NWIS](scripts/water.py) adds daily station context but is excluded from these aggregates. Tides and dissolved salts affect conductance. Do not use these maps to evaluate drinking water or swimming safety.

**Land.** [CalEnviroScreen 5.0 and EnviroStor](scripts/land.py) are snapshots. The former combines several underlying data vintages. The atlas uses a median of scored tract percentiles. Missing scores stay null. The cleanup count uses the exact status Active. Certified includes statuses beginning with Certified. The hazard inventory includes closed sites. The passport summary counts records within five kilometers. The directory allows narrower searches. One property can appear under multiple programs. Milestones are the recorded status or permit dates. No prior annual land values are reconstructed. The remediation path is an explicit inventory assumption only.

**Imagery.** Terra's MOD04_L2 6.1 metadata is limited to the bounding box and selected days in November 2018 and September 2020 and 2025. A footprint that intersects the box need not contain a valid retrieval at any given point. The dated GIBS tiles are independent. The map never synthesizes future satellite imagery.

## Site files

[DTSC’s cleanup export](https://services3.arcgis.com/Oy2JTCD10wkoelxS/arcgis/rest/services/Envirostor_Public_Data_Export/FeatureServer/0) returned 2,981 records for the nine named counties. Of these, 68 lacked points within the geographic bounds, including five active records at (0, 0). The separate [waste facility export](https://services3.arcgis.com/Oy2JTCD10wkoelxS/arcgis/rest/services/Envirostor_Public_Data_Export/FeatureServer/1) returned 241, of which 238 passed the coordinate check. See the [request manifest](web/public/data/data_manifest.json) for retrieval times and hashes. All site information is a snapshot. The timeline is hidden while browsing files.

The directory includes 3,151 mapped records. The program county comes from DTSC. Turf checks the point against simplified jurisdiction boundaries for the Eco Passport. In this snapshot 27 mapped records fall outside the named county polygon, including two outside all nine polygons. Those two have no passport. No active cleanup point failed the county check. Boundary discrepancies may reflect generalization or source coordinates. The app preserves the supplied point and warns on the individual file.

| Active cleanup field | Count out of 365 | Interpretation |
| --- | ---: | --- |
| Confirmed concern | 295 | Named material or substance in `confirmed_coc`. Five more entries contain only a review status. |
| Potential concern | 285 | Named entry in `potential_coc`. Potential and confirmed lists can overlap. |
| Potential medium | 298 | A code other than NONE SPECIFIED. An agency code may convey status rather than identify a medium. |
| Past use | 294 | Named use after ignoring blank, unspecified, none and unknown labels. Dry cleaning appears in 95 of these files. |
| Restricted use | 84 | YES in `restricted_use`. A NO flag does not establish suitability for a particular use. |

[Field parsing](scripts/site_fields.py) preserves commas inside chemical names and numeric locants. Repeated values are consolidated within each source field. “Under Investigation” and “No Contaminants found” are source notes. An incomplete `Copp` token in `01970005` is omitted and flagged. A substance listed in both fields appears once in the card, with the overlap stated. Filtering by either field includes the union without counting a record twice. Each filter must match the same site. The media field does not assign a chemical to soil, water or air.

Names, generic guide text and the agency's status convey no measured concentration, exposure estimate, cleanup progress percentage or health assessment. The [EPA vapor intrusion guide](https://www.epa.gov/vaporintrusion/what-vapor-intrusion) explains the distinction between vapor in the subsurface and entry into buildings. Guide links are general references. Site-specific information comes from the DTSC export.

Cleanup identifiers are left-padded to eight digits for case links. The GIS query uses the original export ID. Waste permits use EPA facility identifiers. The map groups nearby dots at low zoom. Clicking a group zooms the map. Locations shared by several records have links to the other records. Distance is the great-circle distance between the pin and the recorded point, inclusive of the selected radius. The ring is unrelated to the direction or extent of any release.


## Case studies and nearby water

Cases match the eight-digit EnviroStor project number on a specific page in the [reviewed register](web/public/evidence/cases.json). Status dates come from DTSC. State Clearinghouse dates are posting dates. A listed work plan describes intent. The text does not infer that work occurred or characterize unmeasured exposure. The two cleaners on the Year 1 list were selected for evaluation. Their source text was available through a public search index while direct automated access returned 403. The remaining 12 PDFs were downloaded and checked against the project numbers.

San Francisco Estuary Institute (SFEI). 2026. [California Aquatic Resource Inventory](https://ecoatlas.org/developers/) (CARI), version 3.3. Accessed December 19, 2026 via [CDFW BIOS](https://apps.wildlife.ca.gov/bios6/). Layer 2836 supplies stream lines and 2835 supplies wetland and open-water polygons. The [data notice](web/public/cari/NOTICE.txt) describes the separate GPL-3.0-or-later derivative.

1. [Select](scripts/cari.py) source IDs intersecting a WGS84 rectangle that extends at least a kilometer beyond the county bounds. Check the full ID set before using any row. The two initial selections include 358,151 line IDs and 350,079 polygon IDs. These include neighboring areas.
2. Request a display offset of 0.00003 degrees at five decimal places. For 17,258 features with empty or collapsed geometry, repeat the request in batches of IDs without generalization at seven decimal places. Exclude 15 empty features, 528 remaining degenerate records and 11,782 hidden line features. Omit collapsed interior rings. Source precision varies, and generalization can affect narrow gaps and small features.
3. [Pack](web/scripts/pack-cari.mjs) geometry parts into 274 cells intersecting the county polygons or containing a listed point. Every cell has a 0.014-degree buffer and large geometries can be cut beyond 0.018 degrees. Adjacent files share features. Count distinct IDs within each layer, never rows summed across cells. The [inventory](web/public/cari/index.json) contains 645,044 distinct IDs after filtering. The count includes the buffers.
4. [Measure](web/src/waters.ts) great-circle distances to mapped lines and polygon rings with Turf. For a point inside a mapped area the distance is zero. Interior holes remain outside. Use the shortest distance per type within 1 km. Include a named channel as a second result if the nearest has no name. The nearest named result may be another segment of the same waterway.
5. Round distances to 25 m for display and use “<25 m” for a positive distance below 25 m. The source year is an estimate. A dataset publication year has a separate label. An empty result means the map contains no matching features in range. A failed download produces an error and a retry action. The 1 km circle has no hydrologic or risk significance.

County report graphs and static case maps are built directly from the same JSON and client distance functions as the interactive view. Counts in a case diagram exclude the selected ID and include all other cleanup statuses within 1 km, even when points coincide. Permits are excluded. Water observations, mapped aquatic features and the potential media on a DTSC record remain distinct.

## Baseline model

[The forecast script](scripts/model_forecast.py) fits each county and region separately. Regional observations weight available counties equally. They are not population weighted. The historical regional display and model both omit years with fewer than three qualifying counties. The downloaded extracts retain the reporting counts and raw aggregates. Fits require six eligible annual observations. Napa's air fits rely on 2016–2021 and suppress the peak and high-day trajectories. NO₂ fits stop in 2023. Dates between the final observation and 2026 remain gaps.

1. Estimate the Theil–Sen slope `b` as the median of all pairwise year-to-year slopes. At the last qualifying year `t`, the fitted level `a` is the median of `value[i] + (t − i) × b`.
2. At horizon `h` years after `t`, use `a + b × sum(0.72^j, j=1…h)`. This damps trend extrapolation. The constant is a modeling choice, not an estimated physical parameter.
3. For episodic PM peaks and high-day rates, combine 75% of the empirical annual mean with 25% of the bounded trend. This retains the effect of severe years even when the most recent years were quiet. It does not forecast a fire calendar.
4. For ordinary series, resample annual residuals with replacement at fixed observation years, refit the median slope and level, and add an independent sampled annual residual. For episodic series resample whole historical annual values shifted to the scenario center. Draw 1,000 times with deterministic county and metric seeds. Use the 10th/90th and 2.5th/97.5th percentiles, expanded to include the center. Apply a zero floor and a 365-day ceiling for high-day counts.
5. The intervals show approximate predictive variability under these assumptions. They are not calibrated guarantees of coverage or confidence intervals for policy efficacy. With only 6–10 years of support, the tails are especially uncertain. The method omits serial correlation, structural breaks, new extremes, future station changes and climate-model forcing. Separately fitted regional scenarios need not equal the average of the county scenarios.

## Policy sensitivity at 2031

The controls express fractions of an assumed intervention, from 0 to 100%. Multiplicative effects on a given quantity add before applying them to its baseline and both intervals. Oxygen uses an additive change. All effects ramp linearly from zero at 2025, except for the active inventory which starts in 2026.

| Control at 100% | Assumed effect in 2031 |
| --- | --- |
| Clean mobility and port electrification | −25% NO₂ and −7% PM₂.₅ |
| Wildfire fuels and smoke resilience | −6% PM₂.₅, −20% peak PM₂.₅, −30% high-day rate |
| Water and site remediation | +0.35 mg/L dissolved oxygen and −25% active inventory, no new cases |

These coefficients are illustrative sensitivities available in [atlas.json](web/public/data/atlas.json). They have not been inferred from intervention trials. The site scenario does not identify which facilities would close. Active site markers always represent the source snapshot.

## Eco Passport

The nearest qualifying 2025 PM₂.₅ station supplies the ten-year trend, including any missing years. The air comparison uses the median of eight reporting county means in 2025. The water station is the nearest with any retained observation and shows its latest available date. The nearest station can be in another county or watershed. The passport stays tied to these dates when the map timeline changes.

Badges are rules evaluated in order. Five or more active cleanups within 5 km, a tract pollution percentile of 75 or more, nearest station ozone of at least 40 ppb, a water station within 1 km, and nearest station PM₂.₅ below 7 µg/m³ each trigger a different label. Other pins get the Bay explorer badge.

The illustrative grade starts at 65. A tract with overall percentile `p` contributes `(50 − p)/10` points, or zero when unscored. Divide each 2031 county scenario by the corresponding mean of available annual regional observations to obtain ratios `PM`, `NO2` and `DO`. Let `R` be the remaining fraction of the 2026 active inventory. Add `35(1 − PM) + 20(1 − NO2) + 25(DO − 1) + 20(1 − R)`. Bound the score to 0–100. A, B and C begin at 85, 70 and 55. A lower score gets D. This is a playful comparison aid without medical, regulatory or real-estate significance.
