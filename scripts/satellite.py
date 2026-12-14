from common import fetch, publish


def main():
    log = []
    granules = []
    for date in ["2018-11-09", "2020-09-09", "2025-09-09"]:
        d, m = fetch(
            "modis-" + date,
            "https://cmr.earthdata.nasa.gov/search/granules.json",
            dict(
                short_name="MOD04_L2",
                version="6.1",
                bounding_box="-123.5,36.8,-121.1,38.9",
                temporal=f"{date}T00:00:00Z,{date}T23:59:59Z",
                page_size=100,
            ),
            "nasa",
            lambda d: "feed" in d,
        )
        log.append(m)
        for item in d["feed"]["entry"]:
            granules.append(
                dict(
                    id=item["id"],
                    title=item["title"],
                    start=item["time_start"],
                    end=item["time_end"],
                )
            )
        print(date, len(d["feed"]["entry"]))
    assert granules
    publish(
        "satellite",
        granules,
        "NASA Earthdata CMR · Terra MODIS Aerosol",
        "MOD04_L2 6.1",
        len(granules),
        [min(g["start"] for g in granules), max(g["end"] for g in granules)],
        "Granule footprints intersecting the regional bounding box on three selected dates only. Metadata, not local AOD estimates. GIBS imagery is separate.",
        log,
    )


if __name__ == "__main__":
    main()
