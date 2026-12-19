"""Audit the committed extracts, model invariants and publishable files without logging secrets."""

import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from datetime import datetime
from urllib.parse import parse_qs, urlsplit

from case_documents import verify_documents
from common import CFG, COUNTIES, OUT, RAW, ROOT, YEARS
from model_forecast import METRICS, forecast, read


def verify_sites(datasets):
    from site_fields import FLAGS, USE_FLAGS, site_fields

    cleanup = read("cleanup")
    waste = read("hazard")
    by_id = {r["id"]: r for r in cleanup}
    public_keys = {r["id"].zfill(8) for r in cleanup} | {r["id"] for r in waste}
    assert len(public_keys) == len(cleanup) + len(waste)
    assert all(re.fullmatch(r"[0-9]{7,8}", r["id"]) for r in cleanup)
    assert all(re.fullmatch(r"[A-Z0-9]{12}", r["id"]) for r in waste)
    assert all("confirmed" not in r and "media" not in r for r in waste)
    for r in cleanup:
        for key in ["uses", "media", "confirmed", "potential"]:
            values = r[key]
            assert isinstance(values, list) and len(values) == len(set(values))
            assert all(isinstance(s, str) and s.strip() == s and s for s in values)
            assert not (set(values) & (FLAGS | USE_FLAGS))
        assert r["restricted"] in (True, False, None)
    for kind, sites in [("cleanup", cleanup), ("hazard", waste)]:
        meta = next(s for s in datasets if s["file"] == kind + ".json")
        assert len(sites) == meta["records"]
    ds = next(s for s in datasets if s["file"] == "cleanup.json")
    assert sum(s["status"] == "Active" for s in cleanup) == ds["activeMapped"]
    if "--raw" in sys.argv:
        # Read exactly the pages referenced by this export, even after an older refresh.
        seen = set()
        excluded = 0
        for request in ds["requests"]:
            q = parse_qs(urlsplit(request["url"]).query)
            if "resultOffset" not in q:
                continue
            path = RAW / ("cleanup-v2-" + q["resultOffset"][0] + ".json")
            body = path.read_bytes()
            assert hashlib.sha256(body).hexdigest() == request["sha256"]
            for feature in json.loads(body)["features"]:
                props = feature["properties"]
                key = props["envirostor_id"]
                if key not in by_id:
                    excluded += 1
                    coords = (feature.get("geometry") or {}).get("coordinates")
                    assert not coords or not (
                        -123.8 < coords[0] < -121 and 36.75 < coords[1] < 39.1
                    )
                    continue
                assert key not in seen
                seen.add(key)
                record = by_id[key]
                assert record["pos"] == feature["geometry"]["coordinates"][:2]
                assert record["status"] == props["status"]
                for field, value in site_fields(props).items():
                    assert record[field] == value
        assert seen == by_id.keys() and excluded == ds["excluded"]
    print("Verified site exports and unique share IDs:", len(public_keys))


def verify_discovery(cases):
    # Publish only real public pages. Pin coordinates and searches are private.
    home = "https://sfbay.fanj.net/"
    ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    dist = ROOT / "web/dist"
    for path in [OUT.parent] + ([dist] if dist.exists() else []):
        rules = (path / "robots.txt").read_text().splitlines()
        assert "Allow: /" in rules and f"Sitemap: {home}sitemap.xml" in rules
        assert 'content="noindex"' in (path / "404.html").read_text()
        assert "atlas-privacy" not in (path / "404.html").read_text()
        headers = (path / "_headers").read_text()
        assert "Referrer-Policy: no-referrer" in headers
        for prefix in ("/", "/counties/*", "/sites/*", "/methodology/*", "/cleanup-sites/*"):
            assert "no-transform" in headers.split("\n" + prefix + "\n")[1].splitlines()[0]
        control = (path / "atlas-privacy.js").read_text()
        client = re.search(r"https://static\.cloudflareinsights\.com/beacon\.min\.js/v[0-9a-f]+", control)
        assert client and client[0] in headers and "https://cloudflareinsights.com/cdn-cgi/rum" in headers
        assert re.search(r"sha384-[A-Za-z0-9+/]{64}", control)
        assert "script.integrity = integrity" in control and "spa: false" in control
        assert "atlas-choice" not in control and "showModal" not in control
        assert "/api/analytics-policy" in control and "credentials: 'omit'" in control
        assert "/api/analytics-policy" in json.loads((path / "_routes.json").read_text())["include"]
    if not dist.exists():
        print(
            "Source crawler rules checked. Build the website to check its generated sitemap."
        )
        return
    routes = {"", "counties/", "cleanup-sites/", "methodology/"}
    routes.update(
        "counties/" + name.lower().replace(" ", "-") + "/" for name in COUNTIES.values()
    )
    routes.update(f"sites/{row['id']}-{row['slug']}/" for row in cases)
    sitemap = ET.parse(dist / "sitemap.xml").getroot()
    assert sitemap.tag == ns + "urlset"
    urls = [e.text for e in sitemap.findall(f"{ns}url/{ns}loc")]
    assert len(urls) == len(routes) and set(urls) == {home + path for path in routes}
    assert {p.relative_to(dist).as_posix() for p in dist.rglob("index.html")} == {
        route + "index.html" for route in routes
    }
    for route in routes:
        doc = (dist / route / "index.html").read_text()
        assert f'rel="canonical" href="{home + route}"' in doc and "noindex" not in doc
        assert f'property="og:url" content="{home + route}"' in doc
        assert doc.count("<h1>") == 1
        assert doc.count('defer src="/atlas-privacy.js"') == 1
        assert doc.count('href="/atlas-privacy.css"') == 1
        assert "cloudflareinsights.com" not in doc and "data-cf-beacon" not in doc
        if route:
            assert "data-privacy-settings" in doc
            assert 'type="application/ld+json"' in doc and "BreadcrumbList" in doc
            assert 'href="/#lat=' not in doc and "maplibre-gl" not in doc
            card = "social/" + route.rstrip("/").replace("/", "-") + ".png"
            assert f'property="og:image" content="{home + card}"' in doc
            assert f'name="twitter:image" content="{home + card}"' in doc
            dimensions = (dist / card).read_bytes()[16:24]
            assert int.from_bytes(dimensions[:4], "big") == 1200
            assert int.from_bytes(dimensions[4:], "big") == 630
    for file in OUT.parent.rglob("*"):
        if file.is_file():
            copy = dist / file.relative_to(OUT.parent)
            assert copy.is_file() and copy.read_bytes() == file.read_bytes(), file.name
    print("Verified", len(routes), "public canonical URLs, crawler rules and 404.")


def verify_supplements(manifest, cases, hashes):
    assert manifest["casePages"] == {
        row["id"]: f"/sites/{row['id']}-{row['slug']}/" for row in cases
    }
    evidence, ecology = manifest["supplements"]
    assert evidence["records"] == len(cases)
    assert evidence["requests"] == [row["document"] for row in cases]
    path = OUT.parent / "cari"
    index = json.loads((path / "index.json").read_bytes())
    assert (
        index["records"]
        == ecology["records"]
        == sum(stats["published"] for stats in index["counts"].values())
    )
    for stats in index["counts"].values():
        assert stats["selected"] == sum(
            stats[k]
            for k in ("published", "omittedClass", "empty", "outside", "degenerate")
        )
    assert index["license"] == "GPL-3.0-or-later"
    assert "GNU GENERAL PUBLIC LICENSE" in (path / "COPYING.txt").read_text()
    assert "San Francisco Estuary Institute" in (path / "NOTICE.txt").read_text()
    assert {p.stem for p in path.glob("*.json")} == set(index["cells"]) | {"index"}
    for name, digest in index["cells"].items():
        assert re.fullmatch(r"[0-9]+-[0-9]+", name)
        data = (path / (name + ".json")).read_bytes()
        assert len(data) < 20_000_000 and hashlib.sha256(data).hexdigest() == digest
        assert json.loads(data)["cell"] == name
    assert ecology["requestCount"] == len(index["requests"])
    for request in index["requests"]:
        url = urlsplit(request["url"])
        assert url.scheme == "https" and url.netloc in {
            "www.arcgis.com",
            "services2.arcgis.com",
        }
        assert datetime.fromisoformat(request["fetched"]).tzinfo
        assert not set(parse_qs(url.query)).intersection({"email", "key", "token"})
        if hashes is not None:
            assert request["sha256"] in hashes
    print("Verified", len(index["cells"]), "CARI tiles and source request inventory.")


def validate():
    cases = verify_documents(raw="--raw" in sys.argv)
    verify_discovery(cases)
    manifest = read("data_manifest")
    datasets = manifest["datasets"]
    assert len(datasets) == 12
    verify_sites(datasets)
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
    verify_supplements(manifest, cases, hashes)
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
    from secret_check import audit_index, clean

    audit_index()
    for name in [
        "web/dist",
        "web/public",
        "web/functions",
        "infra/search",
        "scripts",
        "assets",
    ]:
        for p in (ROOT / name).rglob("*"):
            if p.is_file() and not {
                "__pycache__",
                ".wrangler",
                "node_modules",
            }.intersection(p.parts):
                assert (
                    p.name != ".env" and "raw" not in p.parts and p.name != ".DS_Store"
                )
                if name in ("web/dist", "web/public") and re.search(
                    r" [0-9]+\.", p.name
                ):
                    raise RuntimeError(
                        f"Unexpected numbered copy in {p.relative_to(ROOT)}"
                    )
                if not clean(p.read_bytes()):
                    raise RuntimeError("Possible credential in publication paths")
    print("Publication paths clean.", len(CFG), "local credential fields checked.")


if __name__ == "__main__":
    validate()
    audit()
