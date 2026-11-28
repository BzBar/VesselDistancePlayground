"""Coordinate Sheet downloads."""

import csv
import io
import json

HEADINGS = ("LocationName", "LocationType", "Name for calculating", "Latitude", "Longitude")


def _text(value: str) -> str:
    # Excel would run a cell starting with these as a formula.
    return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value


def locations_csv(locations: list[dict]) -> bytes:
    out = io.StringIO(newline="")
    writer = csv.writer(out)
    writer.writerow(HEADINGS)
    for row in locations:
        writer.writerow([_text(row["name"]), _text(row["loc_type"]), _text(row["name_cal"]),
                         f"{row['lat']:.6f}", f"{row['lon']:.6f}"])
    return out.getvalue().encode("utf-8-sig")  # the BOM makes Excel read Thai correctly


def locations_geojson(locations: list[dict]) -> bytes:
    features = [
        {
            "type": "Feature",
            "properties": {"Name": row["name"], "LocType": row["loc_type"], "Name_Cal": row["name_cal"],
                           "Latitude": row["lat"], "Longitude": row["lon"]},
            "geometry": row["geometry"],
        }
        for row in locations
    ]
    return json.dumps({"type": "FeatureCollection", "features": features}, ensure_ascii=False).encode("utf-8")
