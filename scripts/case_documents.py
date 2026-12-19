"""Check the reviewed link registry. Optional fetches must match the reviewed bytes.

The index records the original review. Any changed PDF requires another manual
ID and text check. The two indexed-only entries never trigger direct requests.
"""

import argparse
import hashlib
import json
import re
from datetime import datetime
from urllib.parse import urljoin, urlsplit

import requests
from common import COUNTIES, OUT, RAW, private_write

ALLOWED = {
    "ceqanet.lci.ca.gov",
    "files.ceqanet.lci.ca.gov",
    "rfs-env.berkeley.edu",
    "media.api.sf.gov",
}
INDEXED = "https://dtsc.ca.gov/wp-content/uploads/sites/31/2022/06/112-List-Word-Version-1_sw.pdf"


def download(url, limit):
    for _ in range(4):
        target = urlsplit(url)
        if target.scheme != "https" or target.netloc not in ALLOWED:
            raise ValueError("Unexpected archive origin")
        with requests.get(
            url, timeout=(10, 70), stream=True, allow_redirects=False
        ) as res:
            if res.is_redirect:
                url = urljoin(url, res.headers["location"])
                continue
            res.raise_for_status()
            body = bytearray()
            for chunk in res.iter_content(chunk_size=65536):
                body.extend(chunk)
                if len(body) > limit:
                    raise ValueError("Unexpected document size")
            return bytes(body)
    raise ValueError("Archive redirected too many times")


def check_file(entry, code, pdf, raw, fetch):
    url = entry["url"]
    assert urlsplit(url).scheme == "https" and urlsplit(url).netloc in ALLOWED
    assert re.fullmatch("[0-9a-f]{64}", entry["sha256"])
    assert datetime.fromisoformat(entry["fetched"]).tzinfo
    if not (raw or fetch):
        return
    path = RAW / (f"decision-{code}.pdf" if pdf else f"notice-{code}.html")
    fresh = fetch and not path.exists()
    limit = 25_000_000 if code == "38370044" else 2_000_000
    body = download(url, limit) if fresh else path.read_bytes()
    if pdf:
        assert body.startswith(b"%PDF") and len(body) < limit
        assert hashlib.sha256(body).hexdigest() == entry["sha256"], (
            code + " requires a new PDF review"
        )
    if fresh:
        private_write(path, body)
    return body


def verify_documents(raw=False, fetch=False):
    items = json.loads((OUT.parent / "evidence/cases.json").read_bytes())
    sites = {
        s["id"].zfill(8): s for s in json.loads((OUT / "cleanup.json").read_bytes())
    }
    assert 10 <= len(items) <= 20
    assert {sites[row["id"]]["c"] for row in items} == set(COUNTIES)
    assert len({row["id"] for row in items}) == len(items)
    assert len({row["question"] for row in items}) == len(items)
    for row in items:
        code, doc = row["id"], row["document"]
        assert re.fullmatch("[0-9]{8}", code) and code in sites
        assert re.fullmatch("[a-z0-9]+(-[a-z0-9]+)*", row["slug"])
        assert doc["page"] > 0 and doc["date"] and doc["title"]
        assert datetime.fromisoformat(doc["fetched"]).tzinfo
        if "access" in doc:
            assert code in ("60003267", "60003264") and doc["url"] == INDEXED
            assert "indexed" in doc["access"].lower() and doc["page"] == 1
            continue
        check_file(doc, code, True, raw, fetch)
        if "posting" in doc:
            notice = doc["posting"]
            assert doc["url"].startswith(notice["url"] + "/Attachment/")
            body = check_file(notice, code, False, raw, fetch)
            if body:
                assert urlsplit(doc["url"]).path.encode() in body
                ids = set(re.findall(rb"global_id=([0-9]{8})", body))
                # Tilden Way and Oak Hill cite the ID inside the approved PDF.
                assert code.encode() in ids or (
                    not ids and code in ("60002945", "60003977")
                )
    print("Verified", len(items), "case references across all counties.")
    return items


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--fetch",
        action="store_true",
        help="Cache missing reviewed PDFs and posting pages",
    )
    parser.add_argument(
        "--raw",
        action="store_true",
        help="Check downloaded documents as well as the index",
    )
    args = parser.parse_args()
    verify_documents(args.raw, args.fetch)
