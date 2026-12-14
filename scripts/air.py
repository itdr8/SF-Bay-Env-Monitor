"""AQS daily observations, in sequential county-year requests."""

from collections import defaultdict
from statistics import mean

from common import COUNTIES, YEARS, fetch, publish

API = "https://aqs.epa.gov/data/api/dailyData/byCounty"


def download():
    for y in YEARS:
        for c in COUNTIES:
            tag = f"air-{y}-{c}"
            rows, info = fetch(
                tag,
                API,
                dict(
                    param="88101,44201,42602",
                    state="06",
                    county=c,
                    bdate=f"{y}0101",
                    edate=f"{y}1231",
                ),
                "epa",
                lambda d: (
                    d["Header"][0]["status"]
                    in ("Success", "No data matched your selection")
                    and "Data" in d
                ),
            )
            print(tag, len(rows["Data"]), flush=True)
            yield y, c, rows["Data"], info


STANDARDS = {
    "PM25 24-hour 2012": "pm",
    "NO2 Annual 1971": "no2",
    "Ozone 8-hour 2015": "ozone",
}


def aggregate():
    stations = {}
    logs = []
    n = 0
    raw = 0
    for y, c, rows, m in download():
        logs.append(m)
        raw += len(rows)
        series = defaultdict(lambda: defaultdict(list))
        for x in rows:
            k = STANDARDS.get(x["pollutant_standard"])
            if (
                not k
                or x.get("validity_indicator") == "N"
                or x["event_type"] not in ("Events Included", "No Events")
            ):
                continue
            value = x["first_max_value" if k == "ozone" else "arithmetic_mean"]
            if value is None:
                continue
            assert x["county_code"] == c and x["date_local"][:4] == str(y)
            if k == "ozone":
                assert x["units_of_measure"] == "Parts per million"
                value *= 1000
            sid = "06-" + c + "-" + x["site_number"]
            if sid not in stations:
                stations[sid] = dict(
                    id=sid,
                    c=c,
                    pos=[x["longitude"], x["latitude"]],
                    name=x["local_site_name"] or x["city"] or sid,
                    years={},
                )
            series[(sid, k)][x["date_local"]].append(value)
        for (sid, k), daily in series.items():
            n += len(daily)
            obs = {date: mean(vs) for date, vs in daily.items()}
            yearly = stations[sid]["years"].setdefault(y, {})
            yearly[k] = round(mean(obs.values()), 3)
            yearly[k + "N"] = len(obs)
            if k == "pm":
                peak = max(obs, key=obs.get)
                yearly.update(
                    peak=round(obs[peak], 2),
                    peakDate=peak,
                    clean=sum(v <= 9 for v in obs.values()),
                    high=sum(v >= 35.5 for v in obs.values()),
                )
            if k == "no2":
                spring = [v for d, v in obs.items() if "03-17" <= d[5:] <= "05-31"]
                if len(spring) >= 45:
                    yearly["spring"] = round(mean(spring), 3)
    publish(
        "air",
        list(stations.values()),
        "US EPA AQS · dailyData/byCounty",
        "AQS Data API v2 · 88101, 42602, 44201",
        n,
        ["2016-01-01", "2025-12-31"],
        "Unique station-pollutant days. Authentication parameters omitted. Valid, events-included or no-event rows. One pollutant standard per series, averaged across co-located instruments. PM2.5 daily mean, NO₂ daily mean, O₃ daily maximum 8 h. Missing days are not clean days. High PM is not proof of wildfire smoke.",
        logs,
        rawRows=raw,
        stations=len(stations),
    )


if __name__ == "__main__":
    aggregate()
