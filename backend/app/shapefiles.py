"""Read polygon locations from an uploaded shapefile. Pure functions, no database."""

import io
from dataclasses import dataclass

import shapefile
import shapely
from pyproj import CRS, Transformer
from pyproj.exceptions import CRSError
from shapely.geometry import shape
from shapely.validation import explain_validity

ATTRIBUTES = ("Name", "LocType", "Name_Cal")
WGS84 = CRS.from_epsg(4326)


class ShapefileError(ValueError):
    """The whole upload is rejected; the message is shown to the user."""


@dataclass(frozen=True)
class Location:
    name: str
    loc_type: str
    name_cal: str
    geometry: shapely.Geometry  # Polygon or MultiPolygon, x=lon, y=lat (WGS 84)


def geometry_problem(geometry: shapely.Geometry) -> str | None:
    """Why a geometry cannot be a location area, or None."""
    if geometry.geom_type not in ("Polygon", "MultiPolygon") or geometry.is_empty:
        return "not a polygon"
    if not geometry.is_valid:
        return f"invalid shape: {explain_validity(geometry)}"
    west, south, east, north = geometry.bounds
    if west < -180 or east > 180 or south < -90 or north > 90:
        return "coordinates are not latitude/longitude"
    return None


def _records(parts: dict[str, bytes]) -> tuple[list[str], list]:
    cpg = parts.get("cpg", b"").decode("ascii", "ignore").strip()
    # Without a .cpg file, Thai attribute text is usually UTF-8 or cp874.
    encodings = [cpg] if cpg else ["utf-8", "cp874"]
    failure = None
    for encoding in encodings:
        try:
            reader = shapefile.Reader(
                shp=io.BytesIO(parts["shp"]),
                shx=io.BytesIO(parts["shx"]),
                dbf=io.BytesIO(parts["dbf"]),
                encoding=encoding,
            )
            fields = [field[0] for field in reader.fields if field[0] != "DeletionFlag"]
            return fields, list(reader.iterShapeRecords())
        except Exception as error:  # pyshp raises many types, for wrong encodings too
            failure = failure or error
    raise ShapefileError(f"Cannot read the shapefile: {failure}")


def _to_wgs84(prj: bytes):
    try:
        source = CRS.from_wkt(prj.decode("utf-8-sig", "replace").strip())
    except CRSError as error:
        raise ShapefileError(f"Cannot read the .prj file: {error}") from error
    if source.equals(WGS84, ignore_axis_order=True):
        return None
    return Transformer.from_crs(source, WGS84, always_xy=True).transform


def _text(value) -> str:
    return "" if value is None else str(value).strip()  # a numeric 0 is a value


def _parts(files: dict[str, bytes]) -> dict[str, bytes]:
    """Content by extension, for exactly one complete shapefile."""
    stems = {name.rsplit(".", 1)[0].casefold() for name in files}
    if len(stems) != 1:
        raise ShapefileError("Upload the files of one shapefile at a time (same file name).")
    parts = {name.rsplit(".", 1)[-1].casefold(): data for name, data in files.items()}
    missing = [f".{ext}" for ext in ("shp", "shx", "dbf") if ext not in parts]
    if missing:
        raise ShapefileError(f"Missing file(s): {', '.join(missing)}")
    return parts


def preview(files: dict[str, bytes]) -> dict:
    """Field names, sample rows and the attributes that match by name."""
    fields, records = _records(_parts(files))
    by_name = {field.casefold(): field for field in fields}
    return {
        "headers": fields,
        "mapping": {a: by_name[a.casefold()] for a in ATTRIBUTES if a.casefold() in by_name},
        "rows": [[_text(value) for value in item.record] for item in records[:5]],
    }


def read(
    files: dict[str, bytes], mapping: dict[str, str] | None = None
) -> tuple[list[tuple[int, Location]], list[dict], list[str]]:
    """files maps file name to content, mapping an attribute to a field. Returns (rows, rejected, warnings)."""
    parts = _parts(files)
    fields, records = _records(parts)
    by_name = {field.casefold(): i for i, field in enumerate(fields)}
    if mapping is None:
        mapping = {a: a for a in ATTRIBUTES if a.casefold() in by_name}
    unknown = [key for key in mapping if key not in ATTRIBUTES]
    if unknown:
        raise ShapefileError(f"Unknown attribute(s) in the mapping: {', '.join(unknown)}")
    absent = [a for a in ATTRIBUTES if a not in mapping]
    if absent:
        raise ShapefileError(f"Missing attribute column(s): {', '.join(absent)}")
    for field in mapping.values():
        if field.casefold() not in by_name:
            raise ShapefileError(f"No field named {field!r} in the shapefile.")
    columns = [by_name[mapping[a].casefold()] for a in ATTRIBUTES]

    warnings = []
    project = _to_wgs84(parts["prj"]) if "prj" in parts else None
    if "prj" not in parts:
        warnings.append("No .prj file: coordinates were assumed to be WGS 84 latitude/longitude.")

    rows, rejected = [], []
    for number, item in enumerate(records, start=1):
        values = [_text(item.record[i]) for i in columns]
        empty = [a for a, v in zip(ATTRIBUTES, values) if not v]
        if empty:
            rejected.append({"row": number, "reason": f"empty {', '.join(empty)}"})
            continue
        try:
            geometry = shapely.force_2d(shape(item.shape.__geo_interface__))
            if project:
                geometry = shapely.transform(geometry, project, interleaved=False)
            problem = geometry_problem(geometry)
        except Exception:  # null shapes and damaged rings
            problem = "not a polygon"
        if problem:
            rejected.append({"row": number, "reason": problem})
            continue
        rows.append((number, Location(*values, geometry)))
    return rows, rejected, warnings
