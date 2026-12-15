import json

from common import OUT, RAW, save


def main():
    data = [
        json.loads((RAW / (k + ".source.json")).read_bytes())
        for k in [
            "air",
            "tracts",
            "cleanup",
            "hazard",
            "ceden",
            "cruise",
            "water",
            "satellite",
            "imagery",
            "counties",
            "jurisdiction",
            "places",
        ]
    ]
    data[0]["caveats"] += (
        " Napa ends May 2021. No eligible annual NO₂ in 2024–25. Only Solano qualified for 2025 ozone. San Mateo PM gap in 2023."
    )
    meta = {
        "datasets": data,
        "auth": "AQS email/key and NASA Bearer credential omitted. Each logged URL includes all data-selection parameters. SHA-256 hashes refer to cached bodies after removal of echoed AQS request URLs.",
        "generated": max(m["fetched"] for s in data for m in s["requests"]),
        "mapServices": {
            "OpenFreeMap": "https://tiles.openfreemap.org/planet",
            "relief": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
            "search": "https://nominatim.openstreetmap.org/search",
            "tiles": json.loads((OUT / "imagery.json").read_text()),
        },
        "model": {
            "file": "atlas.json",
            "version": "1 · scripts/model_forecast.py",
            "years": [2026, 2031],
            "baseline": [2016, 2025],
            "inputs": ["air", "ceden", "cruise", "tracts", "cleanup"],
            "regions": 10,
            "method": "Theil–Sen, damping 0.72 from last qualifying year. 1000 seeded residual bootstrap draws. Peaks and high-day rates blend 75% empirical recurrence mean with 25% trend, and use shifted historical-year resampling. Min six years. Regional fitting excludes years with <3 eligible counties. Predictions stored [center, p10, p90, p2.5, p97.5].",
            "limits": "Descriptive scenarios, not causal estimates. Land inventories are snapshots. No fill of missing observations. No bounds on the assumed inventory path.",
        },
    }
    save(OUT / "data_manifest.json", meta)
    print([(s["file"], s["records"]) for s in data])


if __name__ == "__main__":
    main()
