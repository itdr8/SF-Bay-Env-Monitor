"""Bounded SWRCB extracts with county assignment by Turf against Census polygons."""

import json
import subprocess
from collections import Counter, defaultdict
from math import isfinite
from statistics import mean

from common import COUNTIES, ROOT, YEARS, fetch, publish

BASE = "https://data.ca.gov/api/3/action/"
TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1/query"


def geography():
    where = "STATE='06' AND COUNTY IN (" + ",".join(map(repr, COUNTIES)) + ")"
    d, m = fetch(
        "census",
        TIGER,
        dict(
            where=where,
            outFields="COUNTY,BASENAME",
            outSR=4326,
            f="geojson",
            geometryPrecision=5,
            maxAllowableOffset=0.0002,
        ),
        check=lambda d: len(d.get("features", [])) == 9,
    )
    for x in d["features"]:
        x["properties"] = dict(
            c=x["properties"]["COUNTY"], name=x["properties"]["BASENAME"]
        )
    publish(
        "jurisdiction",
        d,
        "US Census TIGERweb · State_County",
        "current MapServer layer 1",
        9,
        m["fetched"][:10],
        "Includes water areas. Simplified to 0.0002 degrees for spatial lookup. Not a legal boundary.",
        [m],
    )


def extract():
    catalog, m = fetch(
        "ceden-index", BASE + "package_show", dict(id="surface-water-chemistry-results")
    )
    logs = [m]
    resources = {
        int(x["name"][:4]): x["id"]
        for x in catalog["result"]["resources"]
        if x["name"][:4].isnumeric()
    }
    rows = []
    for y in YEARS:
        rid = resources[y]
        offset = 0
        while True:
            sql = f"""SELECT "_id","StationName","StationCode","Latitude","Longitude","SampleDate","Analyte","Unit","Result","ResultQualCode","QACode","DataQuality" FROM "{rid}" WHERE "Latitude" BETWEEN 36.8 AND 38.9 AND "Longitude" BETWEEN -123.55 AND -121.1 AND (("Analyte"='Oxygen, Dissolved, Total' AND "Unit"='mg/L') OR ("Analyte"='Temperature' AND "Unit"='Deg C')) AND "Result" IS NOT NULL ORDER BY "_id" LIMIT 5000 OFFSET {offset}"""
            d, m = fetch(
                f"ceden-{y}-{offset}",
                BASE + "datastore_search_sql",
                dict(sql=sql),
                check=lambda d: d.get("success") and "records" in d["result"],
            )
            logs.append(m)
            batch = d["result"]["records"]
            rows.extend(batch)
            print(y, len(batch), flush=True)
            if len(batch) < 5000:
                break
            offset += len(batch)
    positions = [
        [round(float(r["Longitude"]), 5), round(float(r["Latitude"]), 5)] for r in rows
    ]
    counties = json.loads(
        subprocess.check_output(
            ["node", ROOT / "web/spatial.mjs"], input=json.dumps(positions).encode()
        )
    )
    readings = defaultdict(lambda: defaultdict(list))
    stations = {}
    dates = []
    quality = Counter()
    for r, c, pos in zip(rows, counties, positions, strict=True):
        if not c:
            continue
        quality[r["ResultQualCode"], r["DataQuality"]] += 1
        if (
            r["ResultQualCode"] not in ("=", None, "", "NR")
            or r["QACode"] in ("R", "RJ")
            or "reject" in (r["DataQuality"] or "").lower()
        ):
            continue
        k = "do" if r["Unit"] == "mg/L" else "temp"
        try:
            v = float(r["Result"])
        except (ValueError, TypeError):
            continue
        if not isfinite(v) or not (-3 if k == "temp" else 0) <= v <= (
            50 if k == "temp" else 30
        ):
            continue
        date = r["SampleDate"][:10]
        if int(date[:4]) not in YEARS:
            continue
        sid = str(r["StationCode"])
        key = (sid, c)
        station = stations.setdefault(
            key,
            dict(id=sid, c=c, name=r["StationName"] or sid, pos=pos, years={}, last={}),
        )
        if date >= station.get("asof", ""):
            station.update(asof=date, pos=pos, name=r["StationName"] or sid)
        readings[key, k][date].append(v)
        dates.append(date)
    for (key, k), days in readings.items():
        s = stations[key]
        last = max(days)
        s["last"][k] = [last, round(mean(days[last]), 2)]
        by_year = defaultdict(list)
        for date, vs in days.items():
            by_year[date[:4]].append(mean(vs))
        for y, vs in by_year.items():
            s["years"].setdefault(y, {}).update(
                {k: round(mean(vs), 3), k + "N": len(vs)}
            )
    print(quality.most_common(6))
    print(Counter(s["c"] for s in stations.values()))
    publish(
        "ceden",
        list(stations.values()),
        "California SWRCB · CEDEN Surface Water Chemistry",
        "2016–2025 annual CKAN tables",
        len(dates),
        [min(dates), max(dates)],
        "Field samples, not continuous. Same-day replicates and depths averaged. Latest coordinates per station code and county. Includes unknown QA, excludes rejected and qualified bounds. Uneven site mix, seasons and tidal effects can dominate. Not a fish safety or drinking water assessment.",
        logs,
        stations=len(stations),
        rawRows=len(rows),
    )


if __name__ == "__main__":
    geography()
    extract()
