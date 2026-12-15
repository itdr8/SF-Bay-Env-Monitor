"""Check Git index bytes without logging values, keys, or blob contents. Stdlib only."""

import base64
import os
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote, quote_plus

ROOT = Path(__file__).resolve().parents[1]


def credentials():
    path = ROOT / ".env"
    if not path.is_file():
        return {}
    cfg = {}
    for line in path.read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            cfg[key.strip()] = value.strip().strip('"').strip("'")
    return cfg


CFG = credentials()
VALUES = {
    s.encode()
    for v in CFG.values()
    if len(v) >= 5
    for s in (
        v,
        quote(v, safe=""),
        quote_plus(v),
        base64.b64encode(v.encode()).decode().rstrip("="),
    )
}
SIGNATURES = re.compile(
    rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{24,}|github_pat_[\w]{32,}|AKIA[A-Z0-9]{16}|eyJ[\w-]{30,}\.[\w-]{30,}|[?&](?:key|email|access_token|password)=[^\s&\"']{4,}"
    rb"|(?im:^\s*(?:EPA_AQS_(?:EMAIL|KEY)|EARTHDATA_(?:PASSWORD|TOKEN|USERNAME)|CDSE_CLIENT_(?:ID|SECRET)|CLOUDFLARE_API_TOKEN|GH_TOKEN)[ \t]*=[ \t]*['\"]?[^'\"\s]{4,})"
)


def clean(body):
    return not any(s in body for s in VALUES) and not SIGNATURES.search(body)


def allowed(path):
    name = Path(path)
    if path == ".env.example":
        return True
    return not any(
        part.startswith((".env", ".dev.vars"))
        or part
        in (
            "raw",
            ".venv",
            "node_modules",
            "dist",
            ".wrangler",
            "output",
            ".DS_Store",
            "__pycache__",
        )
        for part in name.parts
    ) and name.suffix.lower() not in (".log", ".key", ".pem", ".p12", ".pfx")


def audit_index():
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=ROOT)

    files = git("ls-files", "--stage", "-z").split(b"\0")
    for entry in filter(None, files):
        meta, raw = entry.split(b"\t", 1)
        mode, oid, stage = meta.split()
        if (
            not allowed(os.fsdecode(raw))
            or mode not in (b"100644", b"100755")
            or stage != b"0"
            or not clean(git("cat-file", "blob", oid.decode()))
        ):
            sys.exit(
                "Commit blocked: restricted path, non-regular entry or possible credential. Review git diff --cached --name-only locally."
            )
    print("Git index checked:", len(files) - 1, "files.")


if __name__ == "__main__":
    audit_index()
