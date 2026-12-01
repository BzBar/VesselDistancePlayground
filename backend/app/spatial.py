"""Which location each position is in, and the resulting sequence of visits."""

from dataclasses import dataclass

import numpy as np
import shapely
from shapely.geometry import shape

AT_SEA = -1
BUOY_MAX_KNOTS = 3


def tag_points(lats, lons, geometries: list[dict]) -> np.ndarray:
    """For each position, the index of the location containing it, or AT_SEA.

    A position on an edge or corner is inside. Where areas touch or overlap the lowest index wins."""
    tags = np.full(len(lats), len(geometries))
    if geometries and len(lats):
        tree = shapely.STRtree([shape(g) for g in geometries])
        points, areas = tree.query(shapely.points(lons, lats), predicate="intersects")
        np.minimum.at(tags, points, areas)
    tags[tags == len(geometries)] = AT_SEA
    return tags


@dataclass(frozen=True)
class Visit:
    location: int
    first: int  # point indexes, inclusive
    last: int


def visits(tags) -> list[Visit]:
    """Consecutive positions in one location form one visit; leaving and returning is a new visit.

    There is no minimum dwell time: a single position is a visit."""
    tags = np.asarray(tags)
    if not len(tags):
        return []
    starts = np.concatenate(([0], np.flatnonzero(np.diff(tags)) + 1))
    ends = np.concatenate((starts[1:], [len(tags)])) - 1
    return [Visit(int(tags[a]), int(a), int(b)) for a, b in zip(starts, ends) if tags[a] != AT_SEA]


def is_buoy(location: dict) -> bool:
    return "".join(location["loc_type"].split()).casefold() == "mooringbuoy"


def tag_stays(lats, lons, speeds, locations: list[dict]) -> np.ndarray:
    """tag_points, except that a vessel only passing a Mooring Buoy is at sea.

    A stay there counts, whole, if any of its positions reports less than BUOY_MAX_KNOTS."""
    tags = tag_points(lats, lons, [l["geometry"] for l in locations])
    for stay in visits(tags):
        if not is_buoy(locations[stay.location]):
            continue
        if not any(s is not None and s < BUOY_MAX_KNOTS for s in speeds[stay.first:stay.last + 1]):
            tags[stay.first:stay.last + 1] = AT_SEA
    return tags
