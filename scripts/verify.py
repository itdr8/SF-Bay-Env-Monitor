"""Audit the committed extracts, model invariants and publishable files without logging secrets."""

import hashlib
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from common import CFG, COUNTIES, OUT, RAW, ROOT, YEARS
from model_forecast import METRICS, forecast, read


def validate():
    manifest = read("data_manifest")
    datasets = manifest["datasets"]
    assert len(datasets) == 12
    assert {p.name for p in OUT.glob("*.json")} == {d["file"] for d in datasets} | {
        "data_manifest.json",
        "atlas.json",
    }
    hashes = (
        {
            hashlib.sha256(p.read_bytes()).hexdigest()
            for p in RAW.iterdir()
            if p.suffix in [".html", ".json", ".xml"] and "meta" not in p.name
        }
        if "--raw" in sys.argv
        else None
    )
    for ds in datasets:
        assert (
            ds["records"] > 0
            and ds["requests"]
            and ds["coverage"]
            and ds["version"]
            and ds["caveats"]
        )
        for r in ds["requests"]:
            assert datetime.fromisoformat(r["fetched"]).tzinfo
            assert not set(parse_qs(urlsplit(r["url"]).query)).intersection(
                {"email", "key", "token"}
            )
            if hashes is not None:
                assert r["sha256"] in hashes, ds["file"]
    regions = read("atlas")["regions"]
    assert set(regions) == set(COUNTIES) | {"bay"}
    for c, area in regions.items():
        assert set(map(int, area["observed"])) == set(YEARS)
        for k in METRICS:
            points = [
                (int(y), row[k])
                for y, row in area["observed"].items()
                if k in row and (c != "bay" or row[k + "Counties"] >= 3)
            ]
            result = area["forecast"][k]
            assert {str(y): v for y, v in forecast(points, k, c + k).items()} == result
            assert len(result) == (6 if len(points) >= 6 else 0)
            for y, (center, l80, h80, l95, h95) in result.items():
                assert (
                    2026 <= int(y) <= 2031 and 0 <= l95 <= l80 <= center <= h80 <= h95
                )
        for k in ["active", "certified"]:
            assert regions["bay"]["land"][k] == sum(
                regions[key]["land"][k] for key in COUNTIES
            )
    air = read("air")
    assert (
        sum(
            sum(r.get(k + "N", 0) for k in ("pm", "no2", "ozone"))
            for s in air
            for r in s["years"].values()
        )
        == datasets[0]["records"]
    )
    for s in air:
        for y, r in s["years"].items():
            if "pm" in r:
                assert r["clean"] + r["high"] <= r["pmN"] <= 366 and r[
                    "peakDate"
                ].startswith(y)
    for key in ("air", "water", "ceden", "cleanup", "hazard", "cruise", "places"):
        rows = read(key)
        for s in rows:
            x, y = s["pos"]
            assert -123.8 < x < -121 and 36.75 < y < 39.1 and s["c"] in COUNTIES
        if key in ("air", "ceden", "cleanup", "places"):
            assert {r["c"] for r in rows} == set(COUNTIES)
    for key in ("tracts", "counties", "jurisdiction"):
        features = read(key)["features"]
        assert {f["properties"]["c"] for f in features} == set(COUNTIES)
        for f in features:
            assert f["geometry"]["type"] in ("Polygon", "MultiPolygon")
            if key == "tracts":
                for field in ["pct", "pollution", "diesel"]:
                    score = f["properties"][field]
                    assert score is None or 0 <= score <= 100
    print(
        "Verified sources, coverage, coordinates, daily counts, deterministic model and nested bands."
    )


def audit():
    def check(data, label):
        if any(secret.encode() in data for secret in CFG.values() if secret):
            raise RuntimeError("Credential match refused in " + label)

    files = (
        subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT)
        .decode()
        .strip(chr(0))
        .split(chr(0))
    )
    for file in files:
        assert file == ".env.example" or not any(
            x.startswith(".env")
            or x in ("raw", ".venv", "node_modules", "dist", ".wrangler")
            for x in Path(file).parts
        )
        check(subprocess.check_output(["git", "show", ":" + file], cwd=ROOT), file)
    for name in ["web/dist", "web/public", "scripts", "assets"]:
        for p in (ROOT / name).rglob("*"):
            if p.is_file() and "__pycache__" not in p.parts:
                assert (
                    p.name != ".env" and "raw" not in p.parts and p.name != ".DS_Store"
                )
                check(p.read_bytes(), str(p.relative_to(ROOT)))
    print(
        "Git index and publication paths clean.",
        len(files),
        "indexed files.",
        len(CFG),
        "local credential fields checked.",
    )


if __name__ == "__main__":
    validate()
    audit()
