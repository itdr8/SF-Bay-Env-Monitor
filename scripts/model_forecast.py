"""Robust annual descriptive baselines. No synthetic observations enter the atlas."""

import json
import random
from itertools import combinations
from statistics import mean, median

from common import COUNTIES, OUT, YEARS, save

LEVER = {
    "pm": [-0.07, -0.06, 0],
    "no2": [-0.25, 0, 0],
    "peak": [0, -0.20, 0],
    "high": [0, -0.30, 0],
    "do": [0, 0, 0.35],
    "active": [0, 0, -0.25],
}
METRICS = ["pm", "no2", "ozone", "peak", "high", "do", "temp"]
DAMP = 0.72


def read(name):
    return json.loads((OUT / (name + ".json")).read_bytes())


def fit(points):
    slope = median((b - a) / (j - i) for (i, a), (j, b) in combinations(points, 2))
    anchor = points[-1][0]
    level = median(v + (anchor - y) * slope for y, v in points)
    return level, slope


def forecast(points, k, seed):
    if len(points) < 6:
        return {}
    anchor = points[-1][0]
    rng = random.Random(seed)
    level, slope = fit(points)
    eps = [v - level - slope * (y - anchor) for y, v in points]
    # Fixed design residual bootstrap. Refit trend for each draw, then sample
    # an independent annual disturbance. No draws are exported as observations.
    draws = []
    for _ in range(1000):
        fit_l, fit_s = fit(
            [(y, level + slope * (y - anchor) + rng.choice(eps)) for y, v in points]
        )
        draws.append((fit_l + rng.choice(eps), fit_s))
    # Episodic smoke metrics can have many near-zero years. Shrink the trend
    # toward the empirical recurrence mean so rare severe years retain weight.
    episodic = k in ("high", "peak")
    recurrence = mean(v for _, v in points)
    result = {}

    def bound(n):
        return round(max(0, min(365, n) if k == "high" else n), 3)

    for h in range(1, 7):
        distance = sum(DAMP**j for j in range(1, h + 1 + 2025 - anchor))
        center = bound(level + distance * slope)
        values = sorted(bound(l + distance * s) for l, s in draws)
        if episodic:
            center = bound(0.75 * recurrence + 0.25 * center)
            # A future year may resemble any observed exposure regime.
            values = sorted(
                bound(rng.choice(points)[1] + center - recurrence) for _ in draws
            )
        result[2025 + h] = [
            center,
            min(center, values[100]),
            max(center, values[899]),
            min(center, values[25]),
            max(center, values[974]),
        ]
    return result


def stats(stations, field):
    annual = {}
    for y in YEARS:
        rows = [s["years"].get(str(y), {}) for s in stations]
        row = annual[y] = {}
        for k in field:
            source = "pm" if k in ("peak", "high") else k
            threshold = (
                270
                if k in ("peak", "high")
                else 90
                if k in ("pm", "no2", "ozone")
                else 1
            )
            values = [
                r[k] * 365 / r["pmN"] if k == "high" else r[k]
                for r in rows
                if k in r and r.get(source + "N", 1) >= threshold
            ]
            if values:
                row[k] = round((median if k in ("do", "temp") else mean)(values), 3)
                row[k + "N"] = len(values)
    return annual


def main():
    air = read("air")
    water = read("ceden") + read("cruise")
    sites = read("cleanup")
    tracts = [r["properties"] for r in read("tracts")["features"]]
    metrics = {}

    def select(items, c):
        return [s for s in items if c == "bay" or s["c"] == c]

    for c in [*COUNTIES, "bay"]:
        geo = select(tracts, c)
        cleanup = select(sites, c)
        summary = dict(
            active=sum(s["status"] == "Active" for s in cleanup),
            certified=sum(s["status"].startswith("Certified") for s in cleanup),
            pct=round(median(x["pct"] for x in geo if x["pct"] is not None), 2),
            tracts=len(geo),
            pollution=round(
                median(x["pollution"] for x in geo if x["pollution"] is not None), 2
            ),
        )
        if c != "bay":
            a = stats(select(air, c), ["pm", "no2", "ozone", "peak", "high", "spring"])
            w = stats(select(water, c), ["do", "temp"])
            annual = {y: {**a[y], **w[y]} for y in YEARS}
        else:
            annual = {}
            for y in YEARS:
                row = annual[y] = {}
                for k in METRICS + ["spring"]:
                    available = [
                        m["observed"][y]
                        for m in metrics.values()
                        if k in m["observed"][y]
                    ]
                    if available:
                        row[k] = round(mean(v[k] for v in available), 3)
                        row[k + "N"] = sum(v[k + "N"] for v in available)
                        row[k + "Counties"] = len(available)
        projected = {
            k: forecast(
                [
                    (y, r[k])
                    for y, r in annual.items()
                    if k in r and (c != "bay" or r[k + "Counties"] >= 3)
                ],
                k,
                c + k,
            )
            for k in METRICS
        }
        metrics[c] = dict(
            name=COUNTIES.get(c, "Bay Area"),
            observed=annual,
            forecast=projected,
            land=summary,
        )
        print(
            c,
            annual[2025].get("pm"),
            annual[2025].get("do"),
            [k for k, v in projected.items() if not v],
        )
    save(OUT / "atlas.json", dict(regions=metrics, sensitivity=LEVER, damping=DAMP))
    print(
        "regional",
        [
            (y, r.get("pm"), r.get("spring"), r.get("do"))
            for y, r in metrics["bay"]["observed"].items()
        ],
    )


if __name__ == "__main__":
    main()
