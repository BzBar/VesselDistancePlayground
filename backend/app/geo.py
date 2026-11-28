"""WGS 84 geodesic distances in nautical miles."""

from pyproj import Geod

NM = 1852.0
GEOD = Geod(ellps="WGS84")


def distance_nm(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    return GEOD.inv(lon1, lat1, lon2, lat2)[2] / NM


def step_distances_nm(lats: list[float], lons: list[float]) -> list[float]:
    """Distance from each position to the next (one fewer than the positions)."""
    if len(lats) < 2:
        return []
    metres = GEOD.inv(lons[:-1], lats[:-1], lons[1:], lats[1:])[2]
    return [m / NM for m in metres]
