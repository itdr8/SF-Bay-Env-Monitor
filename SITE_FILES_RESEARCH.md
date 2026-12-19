# Site files · document review

## Published selection · 19 December 2026

The [case register](web/public/evidence/cases.json) links 14 projects across the nine counties to 13 distinct documents. Twelve PDFs were downloaded and checked by project number and page. These include ten CEQAnet notices, a DTSC work notice in UC Berkeley’s archive and a Treasure Island management plan hosted by San Francisco. The two dry-cleaner records use indexed text from the same Year 1 state list, with access limitations shown on both pages. The [Richmond notice](https://rfs-env.berkeley.edu/sites/default/files/20230908_zeneca_work_notice_gw_injections_english_ada.pdf#page=2) supplies the explicit ID missing from the earlier Richmond search.

The small [document checker](scripts/case_documents.py) can fetch missing public files with `--fetch` and compare locally cached PDFs with the reviewed checksums using `--raw`. A new document requires a fresh reading of its ID, dates and scope. PDF contents and private working notes stay out of the public website. Structured fields come from the DTSC export. The summaries describe only what the cited documents support.

## Original feasibility review

**Decision on 15 December 2026 (UTC)** — Start with curated links to case-specific notices. Keep the status date, notice date and event date in distinct fields. A fully automated chronology for the 365 mapped active cases is unproven. These research samples are separate from the v2.0 map data.

## What worked

| Source | Finding | Appropriate use |
| --- | --- | --- |
| [DTSC public export](https://services3.arcgis.com/Oy2JTCD10wkoelxS/arcgis/rest/services/Envirostor_Public_Data_Export/FeatureServer) | Layers cover cleanup, hazardous waste and ICE sites. The service exposes no related case history table. The cleanup layer includes separate confirmed and potential fields, uses, media, restrictions, status and date. | Build the directory from the structured layers. Preserve distinct source fields. |
| [DTSC Discovery and Enforcement Year 1 list](https://dtsc.ca.gov/wp-content/uploads/sites/31/2022/06/112-List-Word-Version-1_sw.pdf#page=1) | The indexed six-page PDF has 112 distinct eight-digit IDs. After left-padding seven-digit export IDs, 18 matched mapped cleanup records. Of these, 16 are active and have dry cleaning in their past uses. Saving Cleaners (`60003267`) appears on page 1. | Document selection for evaluation only. No inference about the date of a release, cause, extent or current exposure. The indexed text was available for review, while a direct download returned 403 here. |
| [Former Vallejo Manufactured Gas Plant, SCH 2018102054](https://ceqanet.lci.ca.gov/2018102054/4) | This 15 September 2022 CEQAnet posting references `60001753` explicitly and exposes two attachment links. The [two-page determination](https://ceqanet.lci.ca.gov/2018102054/4/Attachment/KdLMF4) returned HTTP 200. The state project number is on page 1 and the EnviroStor ID on page 2. | Strong association for a dated regulatory notice. Store the filing as a notice. A project decision provides no proof that cleanup was completed. |
| [Zeneca / Former Stauffer, Richmond](https://ceqanet.lci.ca.gov/2005102035) | Page returned HTTP 200. This entry provided neither an explicit EnviroStor profile ID nor direct attachment links to the parser. | Keep for manual review. Do not join to `07280002` by title or geography alone. |
| [English](https://dtsc.ca.gov/wp-content/uploads/sites/31/2019/03/PGEVallejo_FS_dRAP_1018.pdf) and [Spanish](https://dtsc.ca.gov/wp-content/uploads/sites/31/2019/03/PGEVallejo_FS_dRAP_1018_Spanish.pdf) Vallejo updates | Indexed versions of both reference the same ID, `60001753`. Direct requests returned HTTP 403 here. | Group translations under a single proposed-plan event after manual review. |

## Limits on retrieval

The [Saving Cleaners profile](https://www.envirostor.dtsc.ca.gov/public/profile_report?global_id=60003267) returned 403 in both an ordinary HTTP client and headless Chrome. The Richmond shore page and the three DTSC-hosted PDFs also returned 403 to the HTTP client. This is a result for this environment. It does not establish that the files are missing. No access challenge was bypassed. No bulk profile requests were attempted.

The [corresponding DTSC GIS record](https://services3.arcgis.com/Oy2JTCD10wkoelxS/arcgis/rest/services/Envirostor_Public_Data_Export/FeatureServer/0/query?where=envirostor_id%3D%2760003267%27&outFields=envirostor_id%2Cproject_name%2Cstatus%2Cstatus_date%2Cpast_uses%2Cconfirmed_coc%2Cpotential_coc%2Cpotential_media_affected%2Crestricted_use&returnGeometry=false&f=html) returned 200. This supported making the GIS record the primary action, with the case profile available separately.

## Repeat the small CEQAnet check

Run `.venv/bin/python scripts/check_case_sources.py` from the repository root. The check uses two fixed public project pages, follows only state-hosted links and verifies that the expected document path appears on the matching page. It limits each response to 2 MB. It skips the 22 MB addendum. It stores only an audit summary and the small PDF under ignored `data/raw/`. The script is outside the atlas rebuild and CI.

On 15 December 2026 at 18:06 UTC, the notice was 100,943 bytes, with SHA-256 `c9bb6d55607a75a94e9e1cea83af658b40bcfc54c0fd0b9cb51049a99c42b66a`. Extraction with PDFKit separately confirmed both identifiers inside the document. A valid PDF header alone cannot verify its contents.

For a future document index, record the issuer, agency ID, project number, document type, language, event and posting dates, URL, retrieval time, file hash and page reference. Require a matching identifier and reviewed passage before publishing a summary. Separate proposals, approvals, sampling results and completed work. Review documents that mention several nearby properties individually. Withhold contact details, unsupported chemical-to-medium pairings, health claims and inferred groundwater flow directions.
