"""Find and resolve location areas that overlap. Touching edges or corners do not count."""

import numpy as np
import shapely
from pyproj import Transformer
from shapely.errors import GEOSException
from shapely.geometry import mapping, shape

from .shapefiles import geometry_problem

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


def _areas(geometry) -> list:
    """The polygons of a geometry, without lines, points and rounding slivers."""
    return [p for p in shapely.get_parts(shapely.get_parts(geometry)) if p.area > MIN_AREA]


def _polygonal(geometry):
    parts = _areas(geometry)
    return parts[0] if len(parts) == 1 else shapely.multipolygons(parts)


def _pieces(geometry) -> int:
    return sum(1 + len(p.interiors) for p in _areas(geometry))


def _projections(at):
    """To and from a local metric projection centred on `at` (lon/lat)."""
    local = f"+proj=aeqd +lat_0={at.y} +lon_0={at.x} +datum=WGS84 +units=m"

    def projector(source, target):
        transform = Transformer.from_crs(source, target, always_xy=True).transform
        return lambda geometry: shapely.transform(geometry, transform, interleaved=False)

    return projector("EPSG:4326", local), projector(local, "EPSG:4326")


def _straight_side(a, b, common):
    """A's side of the cut across the centroid axis that halves the overlap (metres), or None."""
    start = np.array(a.centroid.coords[0])
    axis = np.array(b.centroid.coords[0]) - start
    length = np.hypot(*axis)
    if length < 1:  # same centre: there is no axis
        return None
    axis /= length
    across = np.array([-axis[1], axis[0]])
    west, south, east, north = common.bounds
    middle = np.array([(west + east) / 2, (south + north) / 2])
    reach = 2 * np.hypot(east - west, north - south)
    middle_t = (middle - start) @ axis

    def side(t):
        base = middle + (t - middle_t) * axis
        return shapely.Polygon([
            base + reach * across, base - reach * across,
            base - reach * across - 2 * reach * axis, base + reach * across - 2 * reach * axis,
        ])

    low, high = middle_t - reach / 2, middle_t + reach / 2
    for _ in range(50):
        t = (low + high) / 2
        if common.intersection(side(t)).area < common.area / 2:
            low = t
        else:
            high = t
    # Short edges: a long one drifts off the metric line when converted to lon/lat.
    return shapely.segmentize(side(t), reach / 20)


def _dividing_edges(a, b):
    """The overlap's non-shared edges (lon/lat): those facing A's own area, and those facing B's."""
    # A's own area meets the overlap along B's edges, and the other way round.
    return [
        other.boundary.intersection(mine).difference(mine.boundary.buffer(1e-9))
        for mine, other in ((a, b), (b, a))
    ]


def _equidistant_side(own):
    """The surroundings of the overlap nearer to A's edges than to B's (metres), or None."""
    if own[0].is_empty or own[1].is_empty:
        return None
    # shortcut: 4000 samples over both outlines; sample finer near the overlap if a huge area makes the line coarse.
    step = max((own[0].length + own[1].length) / 4000, 0.5)
    first, second = (shapely.get_coordinates(shapely.segmentize(line, step)).round(3) for line in own)
    first = np.unique(first, axis=0)
    taken = set(map(tuple, first))
    second = np.array([p for p in np.unique(second, axis=0) if tuple(p) not in taken])
    around = shapely.box(*shapely.union_all(own).bounds).buffer(100)
    cells = shapely.get_parts(shapely.voronoi_polygons(
        shapely.multipoints(np.vstack([first, second])), extend_to=around, ordered=True,
    ))
    return shapely.simplify(shapely.union_all(cells[: len(first)]).intersection(around), 0.5)


def _split(a, b):
    """Cut one pair (lon/lat). Returns (method, new A, new B, shares in %) or a reason not to."""
    common = _polygonal(a.intersection(b))
    if not _areas(a.difference(b)) or not _areas(b.difference(a)):
        return "one location is inside the other"
    to_metres, to_degrees = _projections(common.representative_point())
    # Projecting can fold the near-degenerate corners an earlier cut leaves behind.
    metric = [shapely.make_valid(to_metres(g)) for g in (a, b, common)]
    reason = "no valid dividing line was found"
    for method in ("straight", "equidistant"):
        if method == "straight":
            side = _straight_side(*metric)
        else:
            side = _equidistant_side([to_metres(line) for line in _dividing_edges(a, b)])
        if side is None:
            continue
        new_a = _polygonal(a.difference(common.difference(to_degrees(side))))
        new_b = _polygonal(b.difference(new_a))
        if geometry_problem(new_a) or geometry_problem(new_b) or _areas(new_a.intersection(new_b)):
            continue
        if _pieces(new_a) > _pieces(a) or _pieces(new_b) > _pieces(b):
            reason = "splitting would break a location into separate parts"
            continue
        share = 100 * to_metres(common.intersection(new_a)).area / metric[2].area
        return method, new_a, new_b, [round(share, 1), round(100 - share, 1)]
    return reason


def resolve_overlaps(locations: list[dict]) -> tuple[list[dict], dict]:
    """Propose new shapes, pair by pair. Returns (summary per pair, {id: new geometry}).

    Shapes only ever shrink, so a pair once resolved stays resolved. A pair without a
    method is left for manual editing."""
    shapes = {location["id"]: shape(location["geometry"]) for location in locations}
    names = {location["id"]: location["name_cal"] for location in locations}
    pairs, changes = [], {}
    for overlap in find_overlaps(locations):
        first, second = overlap["ids"]
        if not _areas(shapes[first].intersection(shapes[second])):
            continue  # an earlier cut already removed it
        try:
            result = _split(shapes[first], shapes[second])
        except GEOSException:
            result = "no valid dividing line was found"
        pair = {"ids": overlap["ids"], "names": [names[first], names[second]], "method": None, "shares": None, "reason": None}
        if isinstance(result, str):
            pair["reason"] = result
        else:
            pair["method"], shapes[first], shapes[second], pair["shares"] = result
            changes.update({first: shapes[first], second: shapes[second]})
        pairs.append(pair)
    # A pair left alone may have been cleared by a later cut; then there is nothing to list.
    return [p for p in pairs if p["method"] or _areas(shapes[p["ids"][0]].intersection(shapes[p["ids"][1]]))], changes
