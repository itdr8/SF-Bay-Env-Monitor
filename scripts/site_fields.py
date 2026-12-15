"""Conservative parsing of DTSC's delimited lists. Keep evidence fields independent."""

import re

FLAGS = {"No Contaminants found", "Under Investigation"}
USE_FLAGS = {"NONE SPECIFIED", "NONE", "UNKNOWN", "* UNKNOWN"}


def distinct(parts):
    return list(dict.fromkeys(item.strip() for item in parts if item.strip()))


def parse_coc(value):
    # In this export list separators have no trailing space. Preserve internal
    # commas in names such as 1,1,1-Trichloroethane, PCBs (...) and Lead, Organic.
    labels, notes = [], []
    buf = ""
    depth = 0
    raw = (value or "").strip()
    for i, ch in enumerate(raw):
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth -= 1
        if (
            ch == ","
            and not depth
            and not raw[i + 1 : i + 2].isspace()
            and not re.fullmatch(r"(?:\d+,)*\d+", buf)
        ):
            labels.append(buf)
            buf = ""
        else:
            buf += ch
    if depth != 0:
        raise ValueError("Unbalanced DTSC chemical label")
    labels.append(buf)
    named = []
    for label in distinct(labels):
        if label in FLAGS:
            notes.append(label)
        elif label == "Copp":
            # Literal incomplete final token in 1970005. Do not infer the missing text.
            notes.append("Incomplete source label omitted")
        else:
            if re.fullmatch("[0-9,]+", label):
                raise ValueError("Fragment in DTSC chemical field")
            named.append(
                label.replace("andamp;", "&")
                .replace("andlt;", "<")
                .replace("andgt;", ">")
            )
    return distinct(named), notes


def site_fields(row):
    confirmed, cn = parse_coc(row["confirmed_coc"])
    potential, pn = parse_coc(row["potential_coc"])
    uses = distinct((row["past_uses"] or "").split(","))
    media = distinct((row["potential_media_affected"] or "").split(","))
    result = {
        "uses": [v for v in uses if v not in USE_FLAGS],
        "confirmed": confirmed,
        "potential": potential,
        "media": [v for v in media if v != "NONE SPECIFIED"],
        "restricted": {"YES": True, "NO": False}.get(row["restricted_use"]),
    }
    if cn:
        result["confirmedNotes"] = cn
    if pn:
        result["potentialNotes"] = pn
    return result
