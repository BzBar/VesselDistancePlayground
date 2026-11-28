"""Route segmentation and distances. Pure functions over time-ordered tracks.

actual     geodesic sum from point to point
segmental  geodesic sum between the centroids of consecutively visited locations
deviation  actual - segmental
A route starts and ends at the position closest to the centroid of its first and last visit.
"""

from dataclasses import dataclass
from datetime import datetime

from .geo import GEOD, distance_nm, step_distances_nm
from .quality import GAP_SECONDS
from .spatial import Visit, tag_points, visits
from .telemetry import LOCAL


@dataclass(frozen=True)
class Track:
    dataset_id: int
    vessel: str
    month: str  # YYYY-MM
    ts: list[int]
    lats: list[float]
    lons: list[float]


def deviation(actual: float, segmental: float) -> dict:
    return {
        "actual_nm": actual,
        "segmental_nm": segmental,
        "deviation_nm": actual - segmental,
        # Undefined when the route returns to where it started without visiting elsewhere.
        "deviation_pct": (actual - segmental) / segmental * 100 if segmental else None,
    }


def closest_to_centroid(track: Track, visit: Visit, location: dict) -> int:
    lats, lons = track.lats[visit.first:visit.last + 1], track.lons[visit.first:visit.last + 1]
    count = len(lats)
    metres = list(GEOD.inv(lons, lats, [location["lon"]] * count, [location["lat"]] * count)[2])
    return visit.first + metres.index(min(metres))


def build_route(unique_fk: str, track: Track, stops: list[Visit], locations: list[dict]) -> dict:
    """One route through the given consecutive visits."""
    places = [locations[v.location] for v in stops]
    cuts = [closest_to_centroid(track, v, p) for v, p in zip(stops, places)]
    first, last = cuts[0], cuts[-1]
    steps = step_distances_nm(track.lats[first:last + 1], track.lons[first:last + 1])

    legs = []
    for (a, place_a), (b, place_b) in zip(zip(cuts, places), zip(cuts[1:], places[1:])):
        segmental = distance_nm(place_a["lat"], place_a["lon"], place_b["lat"], place_b["lon"])
        legs.append({
            "from": place_a["name_cal"],
            "to": place_b["name_cal"],
            "start_ts": track.ts[a],
            "end_ts": track.ts[b],
            **deviation(sum(steps[a - first:b - first]), segmental),
        })

    flags = []
    if any(track.ts[i + 1] - track.ts[i] > GAP_SECONDS for i in range(first, last)):
        flags.append("signal_gap")
    if len(stops) == 1:
        flags.append("single_visit")
    return {
        "unique_fk": unique_fk,
        "vessel": track.vessel,
        "month": datetime.fromtimestamp(track.ts[first], LOCAL).strftime("%Y-%m"),
        "start_ts": track.ts[first],
        "end_ts": track.ts[last],
        "flags": flags,
        "legs": legs,
        **deviation(sum(leg["actual_nm"] for leg in legs), sum(leg["segmental_nm"] for leg in legs)),
    }


def find_visits(track: Track, locations: list[dict]) -> list[Visit]:
    return visits(tag_points(track.lats, track.lons, [l["geometry"] for l in locations]))


def month_routes(tracks: list[Track], locations: list[dict]) -> tuple[list[dict], list[str]]:
    """One route per vessel-month, trimmed to its first and last visit."""
    routes, warnings = [], []
    for track in tracks:
        stops = find_visits(track, locations)
        if not stops:
            warnings.append(f"{track.vessel} {track.month}: no position inside any location, no route.")
            continue
        unique_fk = f"Route_{track.vessel}_{track.month.replace('-', '_')}"
        routes.append(build_route(unique_fk, track, stops, locations))
    return routes, warnings


MODES = {"Month": month_routes}
