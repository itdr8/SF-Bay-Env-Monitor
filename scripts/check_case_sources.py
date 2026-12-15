"""Optional v2.1 feasibility check. No output enters the production atlas."""

import hashlib
import json
import re
from datetime import datetime, timezone
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

import requests
from common import OUT, RAW, private_write

HOST = "https://ceqanet.lci.ca.gov"
CASES = {"2018102054/4": "60001753", "2005102035": "07280002"}
PROOF = "/2018102054/4/Attachment/KdLMF4"
# The other attachment is a much larger addendum. Fetch only the short notice.
LIMIT = 2_000_000


class Attachments(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = set()
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        if tag != "a":
            return
        href = dict(attrs).get("href") or ""
        if re.fullmatch(r"/\d{10}(?:/\d+)?/Attachment/[\w-]+", href):
            self.paths.add(href)
        self.handle_data(href)

    def handle_data(self, data):
        self.ids.update(
            re.findall(
                r"envirostor\.dtsc\.ca\.gov/public/profile_report(?:\.asp)?\?global_id=(\d{7,8})\b",
                data,
                re.I,
            )
        )


def download(path, pdf=False):
    url = HOST + path
    for _ in range(4):
        target = urlsplit(url)
        if target.scheme != "https" or target.netloc not in {
            "ceqanet.lci.ca.gov",
            "files.ceqanet.lci.ca.gov",
        }:
            raise ValueError("Unexpected document origin")
        with requests.get(
            url, timeout=(7, 18), stream=True, allow_redirects=False
        ) as r:
            if r.is_redirect:
                url = urljoin(url, r.headers["Location"])
                continue
            if r.status_code != 200:
                raise ValueError(f"Document unavailable (HTTP {r.status_code})")
            body = bytearray()
            for chunk in r.iter_content(65536):
                body.extend(chunk)
                if len(body) > LIMIT:
                    raise ValueError("Outside the document sample size limit")
            if pdf and not (body.startswith(b"%PDF-") and b"%%EOF" in body[-1024:]):
                raise ValueError("Incomplete or non-PDF attachment")
            if not pdf and "text/html" not in r.headers.get("Content-Type", ""):
                raise ValueError("Unexpected page type")
            return bytes(body), dict(
                path=path,
                bytes=len(body),
                sha256=hashlib.sha256(body).hexdigest(),
                fetched=datetime.now(timezone.utc).isoformat(timespec="seconds"),
            )
    raise ValueError("Too many redirects")


def main():
    mapped = {s["id"].zfill(8) for s in json.loads((OUT / "cleanup.json").read_bytes())}
    proof = []
    for path, expected in CASES.items():
        assert expected in mapped
        data, log = download("/" + path)
        parsed = Attachments()
        parsed.feed(data.decode("utf-8", "replace"))
        ids = {v.zfill(8) for v in parsed.ids}
        matched = ids == {expected}
        log.update(
            expected=expected, exact_match=matched, attachments=len(parsed.paths)
        )
        proof.append(log)
        print(
            expected,
            "exact ID match" if matched else "manual review",
            len(parsed.paths),
            "attachment links",
        )
        if matched and PROOF in parsed.paths:
            body, pdf = download(PROOF, True)
            private_write(RAW / "ceqa-sample.pdf", body)
            proof.append(pdf)
            print("Notice PDF verified", pdf["bytes"], "bytes", pdf["sha256"][:12])
    # No contact fields, loose title joins or inferred regulatory outcomes.
    private_write(RAW / "ceqa-proof.json", json.dumps(proof, indent=2).encode())
    if not any(p["path"] == PROOF for p in proof):
        raise SystemExit(
            "Sample notice unavailable or association changed. Review before using."
        )


if __name__ == "__main__":
    main()
