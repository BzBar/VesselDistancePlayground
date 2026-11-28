"""Parse and clean one vessel-month telemetry file. Pure functions, no I/O."""

import csv
import io
import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .quality import flag_spikes, signal_gaps

LOCAL = timezone(timedelta(hours=7))  # Asia/Bangkok, no daylight saving
COLUMNS = ("VesselName", "Time", "Latitude", "Longitude", "Speed", "Heading")
DAY_FIRST = ("%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M")


class TelemetryError(ValueError):
    """The whole file is rejected; the message is shown to the user."""


@dataclass(frozen=True)
class Point:
    ts: int  # Unix seconds (UTC)
    lat: float
    lon: float
    speed: float | None
    heading: float | None


@dataclass(frozen=True)
class Telemetry:
    vessel: str
    month: str  # YYYY-MM in UTC+7
    points: list[Point]  # ascending, unique timestamps
    rows_read: int
    bad_time: int
    bad_coords: int
    duplicates: int
    conflicts: int  # duplicates whose position differed from the kept row
    spikes: list[int]  # quality bit flags, parallel to points
    gaps: int
    longest_gap: int  # seconds


def parse_time(text: str) -> datetime | None:
    """Return an aware UTC+7 time, or None. Values without an offset are already UTC+7."""
    text = text.strip()
    value = None
    if "/" in text:
        for layout in DAY_FIRST:
            for candidate in (layout, layout + "%z", layout + " %z"):
                try:
                    value = datetime.strptime(text, candidate)
                    break
                except ValueError:
                    pass
            if value:
                break
    elif ":" in text:  # a bare date is not a timestamp
        try:
            value = datetime.fromisoformat(text.replace(" +", "+").replace(" -", "-"))
        except ValueError:
            return None
    # Years outside this range are typos or Buddhist-era years.
    if value is None or not 1970 <= value.year <= 2200:
        return None
    return value.astimezone(LOCAL) if value.tzinfo else value.replace(tzinfo=LOCAL)


def _number(text: str) -> float | None:
    try:
        value = float(text)
    except ValueError:
        return None
    return value if math.isfinite(value) else None


def _heading(text: str) -> float | None:
    value = _number(text)
    # 511 is the AIS code for "not available".
    return None if value is None or value == 511 else value % 360


def _decode(data: bytes) -> str:
    for encoding in ("utf-8-sig", "cp874"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            pass
    raise TelemetryError("File is not UTF-8 or cp874 (Thai) text.")


def parse(data: bytes) -> Telemetry:
    text = _decode(data)
    header_line = text.split("\n", 1)[0]
    delimiter = max(",;\t", key=header_line.count)
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
    try:
        header = [name.strip().casefold() for name in next(reader, [])]
        missing = [name for name in COLUMNS if name.casefold() not in header]
        if missing:
            raise TelemetryError(f"Missing column(s): {', '.join(missing)}")
        index = [header.index(name.casefold()) for name in COLUMNS]

        rows_read = bad_time = bad_coords = 0
        vessels: dict[str, str] = {}
        months: set[str] = set()
        valid: list[Point] = []
        first_bad_time = ""
        for row in reader:
            if not any(cell.strip() for cell in row):
                continue
            rows_read += 1
            vessel, time, lat_text, lon_text, speed, heading = (
                row[i].strip() if i < len(row) else "" for i in index
            )
            if not vessel:
                raise TelemetryError(f"VesselName is empty on line {reader.line_num}.")
            vessels.setdefault(vessel.casefold(), vessel)
            moment = parse_time(time)
            if moment is None:
                bad_time += 1
                first_bad_time = first_bad_time or time
                continue
            months.add(moment.strftime("%Y-%m"))
            lat, lon = _number(lat_text), _number(lon_text)
            if lat is None or lon is None or abs(lat) > 90 or abs(lon) > 180 or lat == lon == 0:
                bad_coords += 1
                continue
            valid.append(Point(int(moment.timestamp()), lat, lon, _number(speed), _heading(heading)))
    except csv.Error as error:
        raise TelemetryError(f"Cannot read line {reader.line_num}: {error}") from error

    if len(vessels) > 1:
        raise TelemetryError(f"File contains several vessels: {', '.join(sorted(vessels.values()))}. Use one vessel per file.")
    if len(months) > 1:
        raise TelemetryError(f"File covers several months: {', '.join(sorted(months))}. Use one month per file.")
    if not valid:
        hint = f" First unreadable Time: {first_bad_time!r}." if first_bad_time else ""
        raise TelemetryError(f"No valid rows in the file.{hint}")

    valid.sort(key=lambda p: p.ts)  # stable: the first row in the file wins a tie
    points = [valid[0]]
    duplicates = conflicts = 0
    for point in valid[1:]:
        kept = points[-1]
        if point.ts != kept.ts:
            points.append(point)
            continue
        duplicates += 1
        conflicts += (point.lat, point.lon) != (kept.lat, kept.lon)

    times = [p.ts for p in points]
    spikes = flag_spikes(times, [p.lat for p in points], [p.lon for p in points], [p.speed for p in points])
    return Telemetry(next(iter(vessels.values())), months.pop(), points,
                     rows_read, bad_time, bad_coords, duplicates, conflicts, spikes, *signal_gaps(times))
