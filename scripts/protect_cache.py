"""One-way migration of legacy AQS cache. Only the echoed request URL is removed."""

import hashlib
import json

from common import RAW, ROOT, cache_body, private_write
from secret_check import clean


def main():
    RAW.chmod(0o700)
    env = ROOT / ".env"
    if env.is_file() and not env.is_symlink():
        env.chmod(0o600)
    for p in RAW.iterdir():
        if p.is_file() and not p.is_symlink():
            p.chmod(0o600)
    count = 0
    for path in sorted(RAW.glob("air-????-???.json")):
        if path.is_symlink():
            raise ValueError("Unexpected cache symlink")
        meta = path.with_suffix(".meta.json")
        info = json.loads(meta.read_bytes())
        original = path.read_bytes()
        data = json.loads(original)
        if (
            not any("url" in h for h in data["Header"])
            and clean(original)
            and hashlib.sha256(original).hexdigest() == info["sha256"]
        ):
            continue
        if hashlib.sha256(original).hexdigest() != info["sha256"]:
            raise ValueError("Unexpected digest. Review local cache before migration.")
        body = cache_body(data)
        if json.loads(body)["Data"] != data["Data"]:
            raise ValueError("Observation mismatch")
        info["sha256"] = hashlib.sha256(body).hexdigest()
        private_write(path, body)
        private_write(meta, json.dumps(info, separators=(",", ":")).encode())
        count += 1
    print("AQS caches sanitized:", count)


if __name__ == "__main__":
    main()
