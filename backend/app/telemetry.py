"""Parse and clean one vessel-month telemetry file. Pure functions, no I/O."""

import csv
import io
import math
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .quality import flag_spikes, signal_gaps

LOCAL = timezone(timedelta(hours=7))  # Asia/Bangkok, no daylight saving
COLUMNS = ("VesselName", "Time", "Latitude", "Longitude", "Speed", "Heading")
DAY_FIRST = ("%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M")
MONTH_FIRST = ("%m/%d/%Y %H:%M:%S", "%m/%d/%Y %H:%M")
# "iso" reads with fromisoformat, so it has no layouts. "auto" uses these for slash dates only.
LAYOUTS = {"auto": DAY_FIRST, "dmy": DAY_FIRST, "mdy": MONTH_FIRST, "iso": ()}
# Custom pattern tokens. No two-digit year: it would let a Buddhist-era year through as 20xx.
TOKENS = {"YYYY": "%Y", "MMM": "%b", "MM": "%m", "DD": "%d", "HH": "%H", "hh": "%I", "mm": "%M", "ss": "%S", "A": "%p"}


class TelemetryError(ValueError):
    """The whole file is rejected; the message is shown to the user."""


@dataclass(frozen=True)
class Point:
    ts: int  # Unix seconds (UTC)
    lat: float
    lon: float
    speed: float | None
    heading: float | None
    extra: tuple[str, ...] | None = None  # text of the chosen optional columns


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
    extra_columns: tuple[str, ...] = ()  # their headers, as the file spells them


def time_layouts(date_format: str, pattern: str = "") -> tuple[str, ...]:
    """The strptime layouts of a date format. The pattern is only used by "custom"."""
    if date_format != "custom":
        if date_format not in LAYOUTS:
            raise TelemetryError(f"Unknown date format {date_format!r}.")
        return LAYOUTS[date_format]
    pattern = pattern.strip()
    if not pattern or len(pattern) > 60:
        raise TelemetryError("Type a date pattern of at most 60 characters.")
    # Odd items are tokens, even items the text between them.
    parts = re.split(f"({'|'.join(TOKENS)})", pattern)
    used = parts[1::2]
    stray = re.sub("[^A-Za-z%]|T", "", "".join(parts[0::2]))
    if stray:
        raise TelemetryError(f"Unknown text in the date pattern: {stray!r}.")
    hour = {"HH"} if "HH" in used else {"hh", "A"}
    month = "MMM" if "MMM" in used else "MM"
    needed = {"YYYY", month, "DD", "mm"} | hour
    if len(used) != len(set(used)) or not needed <= set(used) or set(used) - needed - {"ss"}:
        raise TelemetryError("The date pattern needs YYYY, MM or MMM, DD, HH (or hh with A) and mm, each once.")
    return ("".join(TOKENS[part] if i % 2 else part for i, part in enumerate(parts)),)


def parse_time(text: str, date_format: str = "auto", layouts: tuple[str, ...] = DAY_FIRST) -> datetime | None:
    """Return an aware UTC+7 time, or None. Values without an offset are already UTC+7."""
    text = text.strip()
    value = None
    if date_format == "iso" or (date_format == "auto" and "/" not in text):
        if ":" in text and "/" not in text:  # a bare date is not a timestamp
            try:
                value = datetime.fromisoformat(text.replace(" +", "+").replace(" -", "-"))
            except ValueError:
                return None
    else:
        for layout in layouts:
            for candidate in (layout, layout + "%z", layout + " %z"):
                try:
                    value = datetime.strptime(text, candidate)
                    break
                except ValueError:
                    pass
            if value:
                break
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


def _open(data: bytes):
    """The stripped header names and a reader positioned on the first data row."""
    text = _decode(data)
    header_line = text.split("\n", 1)[0]
    delimiter = max(",;\t", key=header_line.count)
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter)
    try:
        return [name.strip() for name in next(reader, [])], reader
    except csv.Error as error:
        raise TelemetryError(f"Cannot read line {reader.line_num}: {error}") from error


def _columns(header: list[str], mapping: dict[str, str] | None) -> dict[str, int]:
    """Field to column index. Without a mapping, columns with the field's own name match."""
    folded = [name.casefold() for name in header]
    if mapping is None:
        mapping = {name: name for name in COLUMNS if name.casefold() in folded}
    columns = {}
    for field, name in mapping.items():
        if field not in COLUMNS:
            raise TelemetryError(f"Unknown field {field!r} in the column mapping.")
        if name.strip().casefold() not in folded:
            raise TelemetryError(f"No column named {name!r} in the file.")
        columns[field] = folded.index(name.strip().casefold())
    twice = sorted({header[i] for i in columns.values() if list(columns.values()).count(i) > 1})
    if twice:
        raise TelemetryError(f"Column(s) used twice: {', '.join(twice)}")
    return columns


def preview(data: bytes, mapping: dict[str, str] | None = None, date_format: str = "auto", pattern: str = "") -> dict:
    """What the mapping dialog shows: headers, sample rows and how the Time column reads."""
    layouts = time_layouts(date_format, pattern)
    header, reader = _open(data)
    columns = _columns(header, mapping)
    time = columns.get("Time")
    rows, samples = [], []
    rows_read = bad_time = 0
    first_bad_time = ""
    slash = day_or_month_known = False
    try:
        for row in reader:
            if not any(cell.strip() for cell in row):
                continue
            rows_read += 1
            if len(rows) < 5:
                rows.append(row[: len(header)])
            if time is None:
                continue
            text = row[time].strip() if time < len(row) else ""
            moment = parse_time(text, date_format, layouts)
            if moment is None:
                bad_time += 1
                first_bad_time = first_bad_time or text
            if len(samples) < 5:
                samples.append({"text": text, "parsed": moment and moment.strftime("%d %b %Y %H:%M:%S")})
            if date_format == "auto" and (found := re.match(r"(\d{1,2})/(\d{1,2})/", text)):
                slash = True
                day_or_month_known |= max(map(int, found.groups())) > 12
    except csv.Error as error:
        raise TelemetryError(f"Cannot read line {reader.line_num}: {error}") from error
    guessed = slash and not day_or_month_known
    return {
        "headers": header,
        "mapping": {field: header[i] for field, i in columns.items()},
        "rows": rows,
        "samples": samples,
        "rows_read": rows_read,
        "bad_time": bad_time,
        "first_bad_time": first_bad_time,
        "note": "Every slash date fits both DD/MM and MM/DD. Auto reads them as DD/MM/YYYY." if guessed else "",
    }


def _extra_columns(header: list[str], names: list[str], used: dict[str, int]) -> list[int]:
    """The indexes of the chosen optional columns."""
    folded = [name.casefold() for name in header]
    chosen: list[int] = []
    for name in names:
        wanted = name.strip().casefold()
        if not wanted or wanted not in folded:
            raise TelemetryError(f"No column named {name!r} in the file.")
        index = folded.index(wanted)
        if index in chosen or index in used.values():
            raise TelemetryError(f"Column(s) used twice: {header[index]}")
        chosen.append(index)
    return chosen


def parse(
    data: bytes, mapping: dict[str, str] | None = None, date_format: str = "auto", pattern: str = "",
    extra: list[str] | None = None,
) -> Telemetry:
    layouts = time_layouts(date_format, pattern)
    header, reader = _open(data)
    columns = _columns(header, mapping)
    missing = [name for name in COLUMNS if name not in columns]
    if missing:
        raise TelemetryError(f"Missing column(s): {', '.join(missing)}")
    index = [columns[name] for name in COLUMNS]
    extra_index = _extra_columns(header, extra or [], columns)
    try:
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
            moment = parse_time(time, date_format, layouts)
            if moment is None:
                bad_time += 1
                first_bad_time = first_bad_time or time
                continue
            months.add(moment.strftime("%Y-%m"))
            lat, lon = _number(lat_text), _number(lon_text)
            if lat is None or lon is None or abs(lat) > 90 or abs(lon) > 180 or lat == lon == 0:
                bad_coords += 1
                continue
            text = tuple(row[i].strip() if i < len(row) else "" for i in extra_index) or None
            valid.append(Point(int(moment.timestamp()), lat, lon, _number(speed), _heading(heading), text))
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
                     rows_read, bad_time, bad_coords, duplicates, conflicts, spikes, *signal_gaps(times),
                     tuple(header[i] for i in extra_index))
