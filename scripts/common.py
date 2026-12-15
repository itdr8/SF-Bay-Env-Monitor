"""Small, cache-first public data client. Credentials never enter cache metadata."""

import hashlib
import json
import os
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

import requests
from secret_check import CFG, clean

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
OUT = ROOT / "web/public/data"
for folder in (RAW, OUT):
    folder.mkdir(exist_ok=True, parents=True)
COUNTIES = dict(
    zip(
        "001 013 041 055 075 081 085 095 097".split(),
        "Alameda|Contra Costa|Marin|Napa|San Francisco|San Mateo|Santa Clara|Solano|Sonoma".split(
            "|"
        ),
    )
)
YEARS = range(2016, 2026)
RAW.chmod(0o700)


def private_write(path, body):
    with tempfile.NamedTemporaryFile(dir=RAW, delete=False) as f:
        f.write(body)
    os.replace(f.name, path)


def cache_body(data):
    for header in data["Header"]:
        header.pop("url", None)
    body = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
    if not clean(body):
        raise ValueError("Unsafe AQS response refused")
    return body


def save(path, data):
    text = json.dumps(data, allow_nan=False, separators=(",", ":"), ensure_ascii=False)
    if any(v in text for v in CFG.values() if len(v) >= 6):
        raise ValueError("Sensitive content refused")
    if path.parent == RAW:
        private_write(path, text.encode())
    else:
        path.write_text(text)


def fetch(tag, url, params, auth=None, check=lambda d: True, timeout=90):
    path = RAW / (tag + ".json")
    meta = RAW / (tag + ".meta.json")
    public_url = requests.Request("GET", url, params=params).prepare().url
    if path.exists() and meta.exists():
        info = json.loads(meta.read_text())
        if (
            info["url"] == public_url
            and hashlib.sha256(path.read_bytes()).hexdigest() == info["sha256"]
        ):
            return json.loads(path.read_bytes()), info
    args = params.copy()
    headers = {}
    if auth == "epa":
        if url != "https://aqs.epa.gov/data/api/dailyData/byCounty":
            raise ValueError("Unexpected AQS destination")
        args.update(email=CFG["EPA_AQS_EMAIL"], key=CFG["EPA_AQS_KEY"])
    if auth == "nasa":
        if url != "https://cmr.earthdata.nasa.gov/search/granules.json":
            raise ValueError("Unexpected CMR destination")
        headers["Authorization"] = "Bearer " + CFG["EARTHDATA_TOKEN"]
    for attempt in range(4):
        try:
            r = requests.get(
                url,
                params=args,
                headers=headers,
                timeout=(12, timeout),
                allow_redirects=not auth,
            )
            status = r.status_code
            if status == 200:
                d = r.json()
                if check(d):
                    body = cache_body(d) if auth == "epa" else r.content
                    if auth and not clean(body):
                        raise ValueError("Unsafe authenticated response refused")
                    private_write(path, body)
                    info = dict(
                        url=public_url,
                        fetched=datetime.now(timezone.utc).isoformat(
                            timespec="seconds"
                        ),
                        sha256=hashlib.sha256(body).hexdigest(),
                    )
                    save(meta, info)
                    return d, info
                status = "unexpected schema"
            if status in [400, 401, 403, 404]:
                break
        except (requests.RequestException, ValueError) as e:
            status = type(e).__name__
        print("Retry", tag, status, flush=True)
        time.sleep((attempt + 1) * (10 if status == 429 else 2))
    raise RuntimeError(f"{tag} failed: {status}")


def publish(name, data, source, version, count, dates, caveats, requests, **more):
    save(OUT / (name + ".json"), data)
    save(
        RAW / (name + ".source.json"),
        dict(
            file=name + ".json",
            source=source,
            version=version,
            records=count,
            coverage=dates,
            caveats=caveats,
            requests=requests,
            **more,
        ),
    )
    print(name, count, dates, flush=True)
