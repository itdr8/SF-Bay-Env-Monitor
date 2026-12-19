"""Snapshot EcoAtlas CARI via the two CDFW BIOS services, without a GIS server.

The ID query defines the spatial selection. Fetch consecutive small ID windows,
then discard extra rows in the packer. Verify the ID set before publication.
"""

import json
import subprocess
from concurrent.futures import ThreadPoolExecutor

from common import RAW, ROOT, fetch, save

BASE = "https://services2.arcgis.com/Uq9r85Potqm3MfRV/arcgis/rest/services/"
FIELDS = "OBJECTID,clicklabel,name,orig_dataset,orig_dataset_pubyear,source_estimatedyear,major_class"
LAYERS = {
    "streams": ("2836_fnu", "d754b2cb85e74241ab602c61aeb37067", 1772052893795),
    "areas": ("2835_fpu", "faf57cc0797e4fbd9b81b3c13a542447", 1772136849390),
}
# Includes >1 km around all county boundaries, including the Pacific coast.
BOX = {
    "geometry": "-123.65,36.87,-121.19,38.89",
    "geometryType": "esriGeometryEnvelope",
    "inSR": 4326,
    "spatialRel": "esriSpatialRelIntersects",
}


def extract(key):
    layer, item, epoch = LAYERS[key]
    url = BASE + "biosds" + layer + "/FeatureServer/0"
    prefix = "cari33-" + key
    schema, info = fetch(prefix + "-schema", url, {"f": "json"})
    if (
        schema["editingInfo"]["lastEditDate"] != epoch
        or schema["serviceItemId"] != item
    ):
        raise ValueError(
            "CARI release changed. Review the source and version before updating."
        )
    _, rights = fetch(
        prefix + "-terms",
        f"https://www.arcgis.com/sharing/rest/content/items/{item}",
        {"f": "json"},
        check=lambda row: "gnu" in row.get("licenseInfo", "").lower(),
    )
    selection, query = fetch(
        prefix + "-ids",
        url + "/query",
        dict(where="1=1", **BOX, returnIdsOnly="true", f="json"),
        check=lambda row: bool(row.get("objectIds")),
        timeout=180,
    )
    ids = sorted(set(selection["objectIds"]))
    print(key, len(ids), "regional IDs", flush=True)

    def download(group):
        first, last = group[0], group[-1]
        params = {
            "where": f"OBJECTID BETWEEN {first} AND {last}",
            "outFields": FIELDS,
            "returnGeometry": "true",
            "outSR": 4326,
            "geometryPrecision": 5,
            "maxAllowableOffset": 0.00003,
            "f": "geojson",
        }
        if last - first >= 1998:
            params.update(BOX)
        tag = f"{prefix}-{first}-{last}"
        rows, meta = fetch(
            tag,
            url + "/query",
            params,
            timeout=150,
            check=lambda data: (
                bool(data.get("features")) and not data.get("exceededTransferLimit")
            ),
        )
        actual = {f["properties"]["OBJECTID"] for f in rows["features"]}
        if not actual.issuperset(group):
            raise RuntimeError(f"{tag} incomplete spatial sample")
        return tag, meta

    with ThreadPoolExecutor(max_workers=2) as pool:
        pages = []
        logs = [info, rights, query]
        for i, (name, meta) in enumerate(
            pool.map(download, (ids[j : j + 1750] for j in range(0, len(ids), 1750)))
        ):
            pages.append(name)
            logs.append(meta)
            if i % 20 == 0:
                print(key, i + 1, "pages", flush=True)
    save(
        RAW / (prefix + "-inventory.json"),
        {"pages": pages, "requests": logs, "count": len(ids)},
    )
    print(key, "complete", len(pages), flush=True)


def refine(key):
    # Some sub-meter features collapse with display-scale rounding. Retrieve
    # only these by source OBJECTID without line/polygon generalization.
    prefix = "cari33-" + key
    ids = json.loads((RAW / (prefix + "-refine.json")).read_bytes())
    url = BASE + "biosds" + LAYERS[key][0] + "/FeatureServer/0/query"
    print(key, len(ids), "IDs to recheck at source precision", flush=True)

    def detailed(group):
        tag = f"{prefix}-fine-{group[0]}-{group[-1]}"
        rows, meta = fetch(
            tag,
            url,
            {
                "objectIds": ",".join(map(str, group)),
                "outFields": FIELDS,
                "returnGeometry": "true",
                "outSR": 4326,
                "geometryPrecision": 7,
                "f": "geojson",
            },
            timeout=135,
            check=lambda data: len(data.get("features", [])) == len(group),
        )
        assert {f["properties"]["OBJECTID"] for f in rows["features"]} == set(group)
        return tag, meta

    with ThreadPoolExecutor(max_workers=2) as pool:
        pages, logs = [], []
        # Keep the encoded ArcGIS query under the hosted service URL limit.
        for tag, meta in pool.map(
            detailed, (ids[j : j + 150] for j in range(0, len(ids), 150))
        ):
            pages.append(tag)
            logs.append(meta)
    save(
        RAW / (prefix + "-fine-inventory.json"),
        {"pages": pages, "requests": logs, "count": len(ids)},
    )


def main():
    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(extract, LAYERS))
    subprocess.run(
        ["node", "scripts/pack-cari.mjs", "--scan"], cwd=ROOT / "web", check=True
    )
    for layer in LAYERS:
        refine(layer)
    subprocess.run(["node", "scripts/pack-cari.mjs"], cwd=ROOT / "web", check=True)


if __name__ == "__main__":
    main()
