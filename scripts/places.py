import hashlib
import json
import subprocess
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

import requests
from common import RAW, ROOT, fetch, private_write, publish


def places():
    logs = []
    rows = []
    for service, i in [
        ("Places_CouSub_ConCity_SubMCD", 4),
        ("Places_CouSub_ConCity_SubMCD", 5),
        ("PUMA_TAD_TAZ_UGA_ZCTA", 1),
    ]:
        url = f"https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/{service}/MapServer/{i}/query"
        d, m = fetch(
            f"places-{i}",
            url,
            dict(
                f="json",
                where="1=1",
                geometry="-123.55,36.8,-121.1,38.9",
                inSR=4326,
                geometryType="esriGeometryEnvelope",
                spatialRel="esriSpatialRelIntersects",
                returnGeometry="false",
                outFields="BASENAME,INTPTLAT,INTPTLON",
            ),
            check=lambda d: (
                bool(d.get("features")) and not d.get("exceededTransferLimit")
            ),
        )
        logs.append(m)
        for row in d["features"]:
            p = row["attributes"]
            rows.append(
                dict(
                    name=p["BASENAME"],
                    pos=[
                        round(float(p["INTPTLON"]), 6),
                        round(float(p["INTPTLAT"]), 6),
                    ],
                )
            )
    cs = json.loads(
        subprocess.check_output(
            ["node", ROOT / "web/spatial.mjs"],
            input=json.dumps([r["pos"] for r in rows]).encode(),
        )
    )
    data = [dict(**r, c=c) for r, c in zip(rows, cs, strict=True) if c]
    publish(
        "places",
        data,
        "US Census TIGERweb · incorporated places, CDPs and ZCTAs",
        "current places / 2020 ZIP tabulation areas",
        len(data),
        logs[-1]["fetched"][:10],
        "Census internal points. ZCTAs approximate postal ZIPs. The local index contains place names and ZIP areas, with no street address lookup.",
        logs,
    )


def imagery():
    u = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/"
    path = RAW / "gibs.xml"
    if not path.exists():
        r = requests.get(u + "1.0.0/WMTSCapabilities.xml", timeout=60)
        r.raise_for_status()
        private_write(path, r.content)
    catalog = ET.fromstring(path.read_bytes())
    meta = dict(
        url=u + "1.0.0/WMTSCapabilities.xml",
        fetched=datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat(
            timespec="seconds"
        ),
        sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
    )
    options = {
        "MODIS_Terra_CorrectedReflectance_TrueColor": "True color",
        "MODIS_Terra_Aerosol": "Aerosol optical depth",
        "MODIS_Terra_Land_Surface_Temp_Day": "Daytime surface temperature",
    }
    result = []
    for layer in catalog.findall(".//{*}Layer"):
        name = layer.findtext("{*}Identifier")
        if name not in options:
            continue
        matrix = layer.findtext("{*}TileMatrixSetLink/{*}TileMatrixSet")
        ext = "jpg" if layer.findtext("{*}Format") == "image/jpeg" else "png"
        result.append(
            dict(
                id=name,
                name=options[name],
                zoom=int(matrix.split("Level")[-1]),
                latest=layer.findtext("{*}Dimension/{*}Default"),
                url=u + name + "/default/{date}/" + matrix + "/{z}/{y}/{x}." + ext,
            )
        )
    assert len(result) == 3
    publish(
        "imagery",
        sorted(result, key=lambda x: -x["zoom"]),
        "NASA GIBS · Terra MODIS",
        "WMTS 1.0.0 EPSG:3857 best",
        len(result),
        "2016–2025 selectable observation dates",
        "On-demand imagery only. Tiles may have cloud, orbit and processing gaps. Aerosol is a column property. Surface temperature is not air temperature.",
        [meta],
    )


if __name__ == "__main__":
    places()
    imagery()
