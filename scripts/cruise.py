"""Surface profiles from the USGS San Francisco Bay sampling transect."""

import hashlib
import html
import json
import re
import subprocess
from collections import Counter, defaultdict
from datetime import datetime, timezone
from statistics import mean

import requests
from common import RAW, ROOT, YEARS, fetch, private_write, publish


def main():
    logs = []
    base = "https://sfbay.wr.usgs.gov/water-quality-database/"
    for filename, u in [
        (
            "sampling",
            "https://www.usgs.gov/centers/california-water-science-center/science/sampling-locations-water-quality-san-francisco-bay",
        ),
        ("glossary", base + "database-glossary.html"),
    ]:
        path = RAW / (filename + ".html")
        if not path.exists():
            r = requests.get(u, timeout=30)
            r.raise_for_status()
            private_write(path, r.content)
        logs.append(
            dict(
                url=u,
                fetched=datetime.fromtimestamp(
                    path.stat().st_mtime, timezone.utc
                ).isoformat(timespec="seconds"),
                sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
            )
        )
    lookup = {}
    for row in re.findall(
        "<tr[^>]*>(.*?)</tr>", (RAW / "sampling.html").read_text(), re.S
    ):
        text = re.sub(r"\s+", " ", html.unescape(re.sub("<[^>]+>", " ", row))).strip()
        match = re.fullmatch(
            r"([\d.]+)\*? (.+?) (3[78]\.[0-9]+) (-12[12]\.[0-9]+)", text
        )
        if match:
            sid, name, lat, lon = match.groups()
            lookup[float(sid)] = dict(
                name=name,
                pos=[float(lon), float(lat)],
                id="Bay " + sid,
                years={},
                last={},
            )
    counties = json.loads(
        subprocess.check_output(
            ["node", ROOT / "web/spatial.mjs"],
            input=json.dumps([v["pos"] for v in lookup.values()]).encode(),
        )
    )
    for s, c in zip(lookup.values(), counties, strict=True):
        s["c"] = c
    dates = []
    for y in YEARS:
        d, m = fetch(
            "cruise-" + str(y),
            base + "cruisedata.php",
            dict(year=y),
            check=lambda d: "data" in d,
        )
        logs.append(m)
        by_day = defaultdict(lambda: defaultdict(list))
        for r in d["data"]:
            if float(r["depth"]) != 1:
                continue
            key = float(r["stat"])
            if key not in lookup or not lookup[key]["c"]:
                continue
            for src, k in [("oxy", "do"), ("temp", "temp")]:
                if r[src] is None or float(r[src]) < 0:
                    continue
                by_day[key, k][r["date"]].append(float(r[src]))
                dates.append(r["date"])
        for (key, k), daily in by_day.items():
            s = lookup[key]
            last = max(daily)
            s["last"][k] = [last, round(mean(daily[last]), 2)]
            s["years"].setdefault(y, {}).update(
                {
                    k: round(mean(mean(vs) for vs in daily.values()), 3),
                    k + "N": len(daily),
                }
            )
    stations = [s for s in lookup.values() if s["years"]]
    print(Counter(s["c"] for s in stations))
    publish(
        "cruise",
        stations,
        "USGS · Water Quality of San Francisco Bay",
        "10.5066/F7D21WGF · 1 m cruise profiles",
        len(dates),
        [min(dates), max(dates)],
        "Oxygen (mg/L) and temperature (°C) at 1 m only. Pre-2017 oxygen calculated from sensor calibration. County assignment uses published station points, including Bay waters. Tides, sampling season and station mix affect summaries.",
        logs,
        stations=len(stations),
    )


if __name__ == "__main__":
    main()
