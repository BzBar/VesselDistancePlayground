"""Find location areas that overlap. Touching edges or corners do not count."""

import shapely
from shapely.geometry import mapping, shape

# Square degrees, about 0.01 square metres: absorbs rounding along shared edges.
MIN_AREA = 1e-12


def find_overlaps(locations: list[dict]) -> list[dict]:
    """locations: rows with id, name_cal and GeoJSON geometry."""
    if len(locations) < 2:
        return []
    shapes = [shape(location["geometry"]) for location in locations]
    result = []
    for i, j in zip(*shapely.STRtree(shapes).query(shapes, predicate="intersects").tolist()):
        if i >= j:
            continue
        common = shapely.intersection(shapes[i], shapes[j])
        areas = [p for p in shapely.get_parts(common) if p.area > MIN_AREA]
        if areas:
            first, second = locations[i], locations[j]
            result.append({
                "ids": [first["id"], second["id"]],
                "names": [first["name_cal"], second["name_cal"]],
                "geometry": mapping(shapely.multipolygons(areas)),
            })
    return result
