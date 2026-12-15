"""Agency-hosted GeoJSON in WGS84. Fail on partial or repeated pages."""

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from common import COUNTIES, fetch, publish
from site_fields import site_fields

ARCGIS = "https://services{}.arcgis.com/{}/arcgis/rest/services/{}/FeatureServer/{}"
CES = ARCGIS.format("1", "PCHfdHz4GlDNAhBb", "calenviroscreen50results_F_070126_gdb", 2)
DTSC = ARCGIS.format("3", "Oy2JTCD10wkoelxS", "Envirostor_Public_Data_Export", "{}")
CA = ARCGIS.format("", "BLN4oKB0N1YSgvY8", "Counties_in_California", 0)


def arc(tag, url, field, fields, precision=5, tol=None, where=None):
    rows = []
    logs = []
    if where is None:
        where = (
            field
            + " IN ("
            + ",".join(
                repr(s.upper() if tag in ["cleanup-v2-", "hazard"] else s)
                for s in COUNTIES.values()
            )
            + ")"
        )
    api = url + "/query"
    total, m = fetch(
        tag + "-count",
        api,
        dict(f="json", where=where, returnCountOnly="true"),
        check=lambda d: "count" in d,
    )
    logs.append(m)
    print(tag, total["count"], flush=True)
    while len(rows) < total["count"]:
        params = dict(
            f="geojson",
            where=where,
            outFields="OBJECTID," + fields,
            returnGeometry="true",
            outSR=4326,
            geometryPrecision=precision,
            resultOffset=len(rows),
            resultRecordCount=500,
            orderByFields="OBJECTID",
        )
        if tol:
            params["maxAllowableOffset"] = tol
        data, m = fetch(
            tag + str(len(rows)),
            api,
            params,
            check=lambda d: "features" in d and len(d["features"]) > 0,
        )
        logs.append(m)
        rows.extend(data["features"])
    assert (
        len(set(r["properties"]["OBJECTID"] for r in rows))
        == len(rows)
        == total["count"]
    )
    return rows, logs


def counties():
    rows, logs = arc(
        "counties", CA, "CountyName", "CountyName,County_FIPS_ID", tol=0.00035
    )
    assert len(rows) == 9
    for r in rows:
        p = r["properties"]
        r["properties"] = dict(name=p["CountyName"], c=p["County_FIPS_ID"].zfill(3))
    publish(
        "counties",
        dict(type="FeatureCollection", features=rows),
        "Cal OES · California County Boundaries",
        "Counties_in_California layer 0",
        9,
        logs[-1]["fetched"][:10],
        "Generalized for display at 0.00035 degrees. Coastal boundaries may include offshore areas.",
        logs,
    )


def tracts():
    rows, logs = arc(
        "tracts",
        CES,
        "county",
        "tract,county,Population,CIscore,CIscoreP,Pollution_Pctl,Diesel_PM_Pctl,PM2_5",
        tol=0.00008,
    )

    def val(x):
        return round(x, 2) if x is not None and x >= 0 else None

    for r in rows:
        p = r["properties"]
        code = str(int(p["tract"])).zfill(11)
        assert code[2:5] in COUNTIES
        r["properties"] = dict(
            geoid=code,
            c=code[2:5],
            score=val(p["CIscore"]),
            pct=val(p["CIscoreP"]),
            pollution=val(p["Pollution_Pctl"]),
            diesel=val(p["Diesel_PM_Pctl"]),
            pm=val(p["PM2_5"]),
            pop=p["Population"],
        )
    publish(
        "tracts",
        dict(type="FeatureCollection", features=rows),
        "California OEHHA · CalEnviroScreen",
        "5.0 final · July 2026 · layer 2",
        len(rows),
        "2026-07-01 release",
        "Composite of multiple vintages. Statewide percentiles, not annual readings or individual risk. Missing and suppressed scores remain null. Tract polygons simplified at 0.00008 degrees.",
        logs,
    )


def site_source(haz):
    """Request only public site fields, excluding staff and contact details."""
    name = "hazard" if haz else "cleanup"
    fields = (
        "epa_id,facility_name,facility_status,facility_type,permit_effective_date,permit_expiration_date"
        if haz
        else "envirostor_id,project_name,site_type,status,status_date,"
        "past_uses,potential_media_affected,potential_coc,confirmed_coc,restricted_use"
    )
    return arc(
        name if haz else "cleanup-v2-",
        DTSC.format(int(haz)),
        "county",
        "county,city," + fields,
        6,
    )


def sites(haz):
    name = "hazard" if haz else "cleanup"
    rows, logs = site_source(haz)
    sites = []
    for row in rows:
        p = row["properties"]
        if not row["geometry"]:
            continue
        pos = row["geometry"]["coordinates"][:2]
        if not (-123.8 < pos[0] < -121 and 36.75 < pos[1] < 39.1):
            continue
        c = next(k for k, n in COUNTIES.items() if n.upper() == p["county"].upper())
        status = p["facility_status" if haz else "status"] or "Unspecified"

        def date(k):
            v = p[k]
            if not v:
                return None
            if isinstance(v, (float, int)):
                return datetime.fromtimestamp(v / 1000, timezone.utc).date().isoformat()
            return v.split(" ")[0]

        sites.append(
            dict(
                c=c,
                city=(p["city"] or "").strip(),
                **({} if haz else site_fields(p)),
                pos=pos,
                id=p["epa_id" if haz else "envirostor_id"],
                name=p["facility_name" if haz else "project_name"],
                type=p["facility_type" if haz else "site_type"],
                status=status,
                date=date("permit_effective_date" if haz else "status_date"),
                expires=date("permit_expiration_date") if haz else None,
            )
        )
    print(name, Counter(s["status"] for s in sites).most_common(12))
    coverage = {}
    if not haz:
        active = [s for s in sites if s["status"] == "Active"]
        coverage = dict(
            activeMapped=len(active),
            activeExcluded=sum(r["properties"]["status"] == "Active" for r in rows)
            - len(active),
            activeWithNamedConfirmed=sum(bool(s["confirmed"]) for s in active),
            activeWithNamedPotential=sum(bool(s["potential"]) for s in active),
            activeWithMediaCode=sum(bool(s["media"]) for s in active),
            activeDryCleaning=sum("DRY CLEANING" in s["uses"] for s in active),
        )

    publish(
        name,
        sites,
        "California DTSC · EnviroStor Public Data Export",
        "hazardouswastesites layer 1" if haz else "cleanupsites layer 0",
        len(sites),
        logs[-1]["fetched"][:10],
        "Current inventory with "
        + (
            "permit dates"
            if haz
            else "recorded status dates. Potential and confirmed concerns are separate source lists, not concentrations or exposure assessments. Media are potential only. Unspecified values are not evidence of absence. Repeats consolidated. Incomplete label in 1970005 omitted"
        )
        + ". No historic inventory inferred. Excludes missing/out-of-region coordinates. Facilities may also have cleanup records.",
        logs,
        excluded=len(rows) - len(sites),
        **coverage,
    )


if __name__ == "__main__":
    with ThreadPoolExecutor(3) as pool:
        tasks = [
            pool.submit(fn)
            for fn in [counties, tracts, lambda: sites(False), lambda: sites(True)]
        ]
        for task in tasks:
            task.result()
