"""Daily means from USGS, including provisional observations where provided."""

from collections import defaultdict
from statistics import mean

from common import COUNTIES, fetch, publish

URL = "https://waterservices.usgs.gov/nwis/dv/"
METRICS = {"00010": "temp", "00300": "do", "00095": "cond"}


def main():
    logs = []
    stations = {}
    dates = []
    for c in COUNTIES:
        d, m = fetch(
            "usgs-" + c,
            URL,
            dict(
                format="json",
                countyCd="06" + c,
                startDT="2016-01-01",
                endDT="2025-12-31",
                parameterCd=",".join(METRICS),
                statCd="00003",
                siteStatus="all",
            ),
            check=lambda x: "timeSeries" in x["value"],
        )
        logs.append(m)
        for s in d["value"]["timeSeries"]:
            site = s["sourceInfo"]
            var = s["variable"]
            coord = site["geoLocation"]["geogLocation"]
            pos = [round(coord["longitude"], 6), round(coord["latitude"], 6)]
            if not (-123.8 < pos[0] < -121 and 36.75 < pos[1] < 39.1):
                continue
            code = var["variableCode"][0]["value"]
            k = METRICS[code]
            sid = site["siteCode"][0]["value"]
            obs = defaultdict(list)
            for block in s["values"]:
                for row in block["value"]:
                    v = float(row["value"])
                    if v == var["noDataValue"] or v < (-3 if k == "temp" else 0):
                        continue
                    date = row["dateTime"][:10]
                    obs[date].append(v)
            if not obs:
                continue
            station = stations.setdefault(
                sid,
                dict(id=sid, name=site["siteName"], c=c, pos=pos, years={}, last={}),
            )
            dates.extend(obs.keys())
            last = max(obs)
            station["last"][k] = [last, round(mean(obs[last]), 2)]
            by_year = defaultdict(list)
            for date, vs in obs.items():
                by_year[date[:4]].append(mean(vs))
            for y, vs in by_year.items():
                station["years"].setdefault(y, {}).update(
                    {k: round(mean(vs), 3), k + "N": len(vs)}
                )
        print(c, len(d["value"]["timeSeries"]), len(stations), flush=True)
    publish(
        "water",
        list(stations.values()),
        "USGS NWIS Daily Values",
        "dv WaterML JSON 1.1 · mean 00003 · 00010, 00300, 00095",
        len(dates),
        [min(dates), max(dates)],
        "Station-parameter days. Temperature (°C), dissolved oxygen (mg/L), specific conductance (µS/cm at 25°C). Provisional values can change. Uneven coverage, depths and tidal mixing. Not a drinking-water test.",
        logs,
        stations=len(stations),
    )


if __name__ == "__main__":
    main()
