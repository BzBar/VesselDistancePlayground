"""Route segmentation and distances. Pure functions over time-ordered tracks.

actual     geodesic sum from point to point
segmental  geodesic sum between the centroids of consecutively visited locations
deviation  actual - segmental
A route starts and ends at the position closest to the centroid of its first and last visit.
Day and Custom instead measure a whole time window, from its first position to its last.
"""

from bisect import bisect_left
from collections import Counter
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from functools import partial

from .geo import GEOD, distance_nm, step_distances_nm
from .quality import GAP_SECONDS
from .spatial import Visit, tag_stays, visits
from .telemetry import LOCAL


@dataclass(frozen=True)
class Track:
    dataset_id: int
    vessel: str
    month: str  # YYYY-MM
    ts: list[int]
    lats: list[float]
    lons: list[float]
    speeds: list[float | None]  # reported, knots


def deviation(actual: float, segmental: float) -> dict:
    return {
        "actual_nm": actual,
        "segmental_nm": segmental,
        "deviation_nm": actual - segmental,
        # Undefined when the route returns to where it started without visiting elsewhere.
        # Not `if segmental`: the geodesic of a point to itself can be 1e-14 rather than 0.
        "deviation_pct": (actual - segmental) / segmental * 100 if segmental > 1e-9 else None,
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
    return visits(tag_stays(track.lats, track.lons, track.speeds, locations))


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


def _month_number(month: str) -> int:
    year, number = month.split("-")
    return int(year) * 12 + int(number)


def stitch(tracks: list[Track]) -> list[tuple[Track, str]]:
    """Join each vessel's consecutive months. Returns (track, month range) pairs.

    A missing month breaks the chain, so no trip jumps over data that was never imported."""
    groups: list[list[Track]] = []
    for track in sorted(tracks, key=lambda t: (t.vessel.casefold(), t.month)):
        last = groups[-1][-1] if groups else None
        if last and last.vessel.casefold() == track.vessel.casefold() and _month_number(track.month) == _month_number(last.month) + 1:
            groups[-1].append(track)
        else:
            groups.append([track])
    result = []
    for group in groups:
        first, last = group[0], group[-1]
        joined = Track(
            first.dataset_id, first.vessel, first.month,
            [v for t in group for v in t.ts], [v for t in group for v in t.lats], [v for t in group for v in t.lons],
            [v for t in group for v in t.speeds],
        )
        result.append((joined, first.month if len(group) == 1 else f"{first.month} to {last.month}"))
    return result


def trip_routes(label: str, loc_type: str, tracks: list[Track], locations: list[dict]) -> tuple[list[dict], list[str]]:
    """Split at consecutive visits to locations of one LocType. Data before the first
    and after the last such visit belongs to no trip."""
    routes, warnings = [], []
    numbers: Counter = Counter()  # sequence per vessel and departure month
    for track, months in stitch(tracks):
        stops = find_visits(track, locations)
        ends = [i for i, v in enumerate(stops) if locations[v.location]["loc_type"].strip().casefold() == loc_type]
        if len(ends) < 2:
            warnings.append(f"{track.vessel} {months}: fewer than two {label} visits, no trip.")
            continue
        for start, end in zip(ends, ends[1:]):
            route = build_route("", track, stops[start:end + 1], locations)
            key = (track.vessel.casefold(), route["month"])
            numbers[key] += 1
            route["unique_fk"] = f"Route_{track.vessel}_{route['month'].replace('-', '_')}_{label}_{numbers[key]}"
            routes.append(route)
    return routes, warnings


def window_route(unique_fk: str, track: Track, first: int, last: int, stops: list[Visit],
                 steps: list[float], locations: list[dict]) -> dict:
    """Positions first..last as one route: window start, the visited centroids, window end.

    `stops` index into the whole track; `steps` are its point-to-point distances."""
    places = [locations[v.location] for v in stops]
    cuts = [first, *(closest_to_centroid(track, v, p) for v, p in zip(stops, places)), last]
    anchors = [
        ("Window start", track.lats[first], track.lons[first]),
        *((p["name_cal"], p["lat"], p["lon"]) for p in places),
        ("Window end", track.lats[last], track.lons[last]),
    ]
    legs = [
        {
            "from": origin[0],
            "to": target[0],
            "start_ts": track.ts[a],
            "end_ts": track.ts[b],
            **deviation(sum(steps[a:b]), distance_nm(*origin[1:], *target[1:])),
        }
        for a, b, origin, target in zip(cuts, cuts[1:], anchors, anchors[1:])
    ]
    gap = any(track.ts[i + 1] - track.ts[i] > GAP_SECONDS for i in range(first, last))
    return {
        "unique_fk": unique_fk,
        "vessel": track.vessel,
        "start_ts": track.ts[first],
        "end_ts": track.ts[last],
        "flags": ["signal_gap"] if gap else [],
        "legs": legs,
        **deviation(sum(leg["actual_nm"] for leg in legs), sum(leg["segmental_nm"] for leg in legs)),
    }


def _seconds(clock: str) -> int:
    hours, minutes = clock.split(":")
    return int(hours) * 3600 + int(minutes) * 60


def window_routes(tracks: list[Track], locations: list[dict], start_time: str = "00:00", end_time: str = "00:00",
                  from_date: date | None = None, to_date: date | None = None, suffix: str = "") -> tuple[list[dict], list[str]]:
    """One route per vessel and date over [start_time, end_time) in UTC+7.

    An end not after the start is on the next day (so 00:00 to 00:00 is the whole day);
    the window belongs to its start date."""
    opens, closes = _seconds(start_time), _seconds(end_time)
    if closes <= opens:
        closes += 86400
    routes, warnings = [], []
    for track, months in stitch(tracks):
        if not track.ts:  # every position is an excluded spike
            warnings.append(f"{track.vessel} {months}: no window with two or more positions, no route.")
            continue
        # Tagged on the whole track, so a stay is judged whole even where the window cuts it.
        tags = tag_stays(track.lats, track.lons, track.speeds, locations)
        steps = step_distances_nm(track.lats, track.lons)
        before = len(routes)
        # From the day before the data: its overnight window may hold the first positions.
        day = datetime.fromtimestamp(track.ts[0], LOCAL).date() - timedelta(days=1)
        end = datetime.fromtimestamp(track.ts[-1], LOCAL).date()
        day, end = max(day, from_date or day), min(end, to_date or end)
        while day <= end:
            midnight = int(datetime(day.year, day.month, day.day, tzinfo=LOCAL).timestamp())
            first, stop = bisect_left(track.ts, midnight + opens), bisect_left(track.ts, midnight + closes)
            if stop - first >= 2:
                stops = [Visit(v.location, v.first + first, v.last + first) for v in visits(tags[first:stop])]
                route = window_route(f"Route_{track.vessel}_{day:%Y_%m_%d}{suffix}", track, first, stop - 1, stops, steps, locations)
                routes.append({**route, "month": f"{day:%Y-%m}", "day": day.isoformat()})
            day += timedelta(days=1)
        if len(routes) == before:
            warnings.append(f"{track.vessel} {months}: no window with two or more positions, no route.")
    return routes, warnings


def data_days(tracks: list[Track], start_time: str = "00:00", end_time: str = "00:00") -> dict[str, list[str]]:
    """The UTC+7 dates with positions, per lower-cased vessel name.

    With an overnight window, positions before its end time belong to the previous date, as the window does."""
    shift = _seconds(end_time) if _seconds(end_time) <= _seconds(start_time) else 0
    offset = int(LOCAL.utcoffset(None).total_seconds()) - shift
    found: dict[str, set[int]] = {}
    for track in tracks:
        found.setdefault(track.vessel.lower(), set()).update((ts + offset) // 86400 for ts in track.ts)
    return {vessel: [str(date(1970, 1, 1) + timedelta(days=n)) for n in sorted(days)] for vessel, days in found.items()}


def custom_routes(tracks: list[Track], locations: list[dict], start_time: str, end_time: str,
                  from_date: date | None = None, to_date: date | None = None) -> tuple[list[dict], list[str]]:
    suffix = f"_{start_time}_{end_time}".replace(":", "")
    return window_routes(tracks, locations, start_time, end_time, from_date, to_date, suffix)


MODES = {
    "Month": month_routes,
    "Port-Port": partial(trip_routes, "Port", "port"),
    "LQ-LQ": partial(trip_routes, "LQ", "lq"),
    "Day": window_routes,
    "Custom": custom_routes,  # takes the window as extra arguments
}
