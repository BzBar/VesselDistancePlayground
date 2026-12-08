"""SQLite persistence."""

import json
import sqlite3
import time
from bisect import bisect_left, bisect_right
from contextlib import contextmanager
from functools import lru_cache
from pathlib import Path
from typing import Iterator

import shapely
from shapely.geometry import mapping

from .shapefiles import Location
from .telemetry import Telemetry

# Each entry upgrades the schema by one version. Append only.
MIGRATIONS: list[str] = [
    "CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
    """
    CREATE TABLE datasets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vessel TEXT NOT NULL COLLATE NOCASE,
        month TEXT NOT NULL,
        rows_read INTEGER NOT NULL,
        bad_time INTEGER NOT NULL,
        bad_coords INTEGER NOT NULL,
        duplicates INTEGER NOT NULL,
        conflicts INTEGER NOT NULL,
        UNIQUE (vessel, month)
    );
    CREATE TABLE points (
        dataset_id INTEGER NOT NULL,
        ts INTEGER NOT NULL,
        lat REAL NOT NULL,
        lon REAL NOT NULL,
        speed REAL,
        heading REAL,
        PRIMARY KEY (dataset_id, ts)
    ) WITHOUT ROWID;
    """,
    """
    ALTER TABLE points ADD COLUMN spike INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE datasets ADD COLUMN gaps INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE datasets ADD COLUMN longest_gap INTEGER NOT NULL DEFAULT 0;
    """,
    """
    CREATE TABLE locations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        loc_type TEXT NOT NULL,
        name_cal TEXT NOT NULL UNIQUE COLLATE NOCASE,
        geometry TEXT NOT NULL,  -- GeoJSON, WGS 84
        lat REAL NOT NULL,       -- centroid
        lon REAL NOT NULL
    );
    """,
    # The revision counts every change that makes calculated results out of date.
    """
    INSERT INTO app_meta VALUES ('revision', 0);
    CREATE TRIGGER datasets_insert_revision AFTER INSERT ON datasets
    BEGIN UPDATE app_meta SET value = value + 1 WHERE key = 'revision'; END;
    CREATE TRIGGER datasets_update_revision AFTER UPDATE ON datasets
    BEGIN UPDATE app_meta SET value = value + 1 WHERE key = 'revision'; END;
    CREATE TRIGGER datasets_delete_revision AFTER DELETE ON datasets
    BEGIN UPDATE app_meta SET value = value + 1 WHERE key = 'revision'; END;
    CREATE TRIGGER locations_insert_revision AFTER INSERT ON locations
    BEGIN UPDATE app_meta SET value = value + 1 WHERE key = 'revision'; END;
    CREATE TRIGGER locations_update_revision AFTER UPDATE ON locations
    BEGIN UPDATE app_meta SET value = value + 1 WHERE key = 'revision'; END;
    CREATE TRIGGER locations_delete_revision AFTER DELETE ON locations
    BEGIN UPDATE app_meta SET value = value + 1 WHERE key = 'revision'; END;
    CREATE TRIGGER settings_revision AFTER INSERT ON app_meta WHEN NEW.key = 'exclude_spikes'
    BEGIN UPDATE app_meta SET value = value + 1 WHERE key = 'revision'; END;
    """,
    "ALTER TABLE locations ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0;",
    # Display only, so no revision trigger: results stay current.
    """
    CREATE TABLE vessel_symbols (
        vessel TEXT PRIMARY KEY COLLATE NOCASE,
        color TEXT,  -- NULL: the palette colour
        shape TEXT NOT NULL,
        size INTEGER NOT NULL,
        style TEXT NOT NULL
    );
    """,
    # Optional text columns: header names once per dataset, a JSON array of values per point. NULL: none chosen.
    """
    ALTER TABLE datasets ADD COLUMN extra_columns TEXT;
    ALTER TABLE points ADD COLUMN extra TEXT;
    """,
    "ALTER TABLE datasets ADD COLUMN imported_at INTEGER;",  # epoch seconds; NULL for data imported before this
]


@contextmanager
def connect(path: Path) -> Iterator[sqlite3.Connection]:
    """Open a connection, commit on success, and always close it."""
    connection = sqlite3.connect(path)
    try:
        with connection:
            yield connection
    finally:
        connection.close()


def schema_version(path: Path) -> int:
    with connect(path) as connection:
        return connection.execute("PRAGMA user_version").fetchone()[0]


def init_db(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with connect(path) as connection:
        current = connection.execute("PRAGMA user_version").fetchone()[0]
        for version, script in enumerate(MIGRATIONS[current:], start=current + 1):
            connection.executescript(f"BEGIN; {script} PRAGMA user_version = {version}; COMMIT;")


class DatasetExists(Exception):
    def __init__(self, vessel: str, month: str) -> None:
        super().__init__(f"Data for {vessel} {month} already exists.")
        self.vessel, self.month = vessel, month


def exclude_spikes(connection: sqlite3.Connection) -> bool:
    row = connection.execute("SELECT value FROM app_meta WHERE key = 'exclude_spikes'").fetchone()
    return row is None or row[0] == "1"


def get_settings(path: Path) -> dict:
    with connect(path) as connection:
        halo = connection.execute("SELECT value FROM app_meta WHERE key = 'halo'").fetchone()
        return {"exclude_spikes": exclude_spikes(connection), "halo": json.loads(halo[0]) if halo else None}


def set_exclude_spikes(path: Path, value: bool) -> None:
    with connect(path) as connection:
        connection.execute("INSERT OR REPLACE INTO app_meta VALUES ('exclude_spikes', ?)", (str(int(value)),))


def set_halo(path: Path, value: str) -> None:
    # Display only: the revision trigger watches 'exclude_spikes' alone, so results stay current.
    with connect(path) as connection:
        connection.execute("INSERT OR REPLACE INTO app_meta VALUES ('halo', ?)", (value,))


# spike is a bit field: 1 = reported speed, 2 = implied speed.
DATASET_SQL = """
    SELECT d.*, COUNT(*) AS points, MIN(p.ts) AS start_ts, MAX(p.ts) AS end_ts,
           SUM(p.spike > 0) AS spikes, SUM(p.spike & 1) AS spikes_reported, SUM(p.spike = 2) AS spikes_implied
    FROM datasets d JOIN points p ON p.dataset_id = d.id
    {where} GROUP BY d.id ORDER BY d.vessel, d.month
"""


def list_datasets(path: Path, dataset_id: int | None = None) -> list[dict]:
    """Datasets with quality counts. `retained` follows the exclude-spikes setting."""
    where, args = ("WHERE d.id = ?", (dataset_id,)) if dataset_id is not None else ("", ())
    with connect(path) as connection:
        excluded = exclude_spikes(connection)
        connection.row_factory = sqlite3.Row
        rows = [dict(row) for row in connection.execute(DATASET_SQL.format(where=where), args)]
    for row in rows:
        row["retained"] = row["points"] - (row["spikes"] if excluded else 0)
    return rows


def save_dataset(path: Path, data: Telemetry, overwrite: bool) -> int:
    """Insert one vessel-month. Replacing is atomic: a failure keeps the old rows."""
    with connect(path) as connection:
        connection.execute("BEGIN IMMEDIATE")
        old = connection.execute(
            "SELECT id, vessel FROM datasets WHERE vessel = ? AND month = ?", (data.vessel, data.month)
        ).fetchone()
        if old:
            if not overwrite:
                raise DatasetExists(old[1], data.month)
            connection.execute("DELETE FROM points WHERE dataset_id = ?", (old[0],))
            connection.execute("DELETE FROM datasets WHERE id = ?", (old[0],))
        dataset_id = connection.execute(
            "INSERT INTO datasets (vessel, month, rows_read, bad_time, bad_coords, duplicates, conflicts, gaps, longest_gap, extra_columns, imported_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (data.vessel, data.month, data.rows_read, data.bad_time, data.bad_coords, data.duplicates, data.conflicts,
             data.gaps, data.longest_gap, _json(data.extra_columns), int(time.time())),
        ).lastrowid
        connection.executemany(
            "INSERT INTO points (dataset_id, ts, lat, lon, speed, heading, spike, extra) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            ((dataset_id, p.ts, p.lat, p.lon, p.speed, p.heading, flag, _json(p.extra))
             for p, flag in zip(data.points, data.spikes)),
        )
        return dataset_id


def delete_datasets(path: Path, ids: list[int]) -> int:
    """Remove datasets and their points. The dataset delete trigger moves the revision, so results go stale."""
    with connect(path) as connection:
        connection.execute("BEGIN IMMEDIATE")
        marks = ",".join("?" * len(ids))
        connection.execute(f"DELETE FROM points WHERE dataset_id IN ({marks})", ids)
        return connection.execute(f"DELETE FROM datasets WHERE id IN ({marks})", ids).rowcount


def _json(values: tuple | None) -> str | None:
    return json.dumps(values, ensure_ascii=False) if values else None


# Lines stop gaining detail beyond this zoom (tolerance is then about 10 m).
MAX_DETAIL_ZOOM = 14

Bbox = tuple[float, float, float, float]  # south, west, north, east


# Dataset ids are never reused (AUTOINCREMENT), so a cached line cannot go stale.
@lru_cache(maxsize=2048)
def _line(path: Path, dataset_id: int, excluded: bool, zoom: int):
    """One dataset's line, simplified to about one screen pixel at this zoom.

    Returns (geometry with x=lat and y=lon, start, end), or None without points."""
    keep = "AND spike = 0" if excluded else ""
    with connect(path) as connection:
        coords = connection.execute(
            f"SELECT lat, lon FROM points WHERE dataset_id = ? {keep} ORDER BY ts", (dataset_id,)
        ).fetchall()
    if not coords:
        return None
    return _simplify(coords, zoom), coords[0], coords[-1]


def _simplify(coords: list, zoom: int):
    """A line (x=lat, y=lon) simplified to about one screen pixel at this zoom."""
    # A single position is drawn as a zero-length line.
    line = shapely.linestrings(coords if len(coords) > 1 else coords * 2)
    return shapely.simplify(line, 360 / (256 * 2**zoom), preserve_topology=False)


def route_lines(path: Path, routes: list[dict], zoom: int) -> list[dict]:
    """Calculated routes for the map. A route may span two datasets (cross-month trip)."""
    zoom = min(max(zoom, 0), MAX_DETAIL_ZOOM)
    # Day mode gives thousands of routes, so each vessel is read once.
    # shortcut: read again on every zoom change, cache by revision if that gets slow.
    tracks = {}
    for vessel in {r["vessel"] for r in routes}:
        ts, lats, lons, _ = vessel_track(path, vessel)
        tracks[vessel] = ts, list(zip(lats, lons))
    result = []
    for route in routes:
        ts, positions = tracks[route["vessel"]]
        coords = positions[bisect_left(ts, route["start_ts"]):bisect_right(ts, route["end_ts"])]
        line = {"unique_fk": route["unique_fk"], "vessel": route["vessel"], "lines": [], "start": None, "end": None}
        if coords:
            line.update(lines=_parts(_simplify(coords, zoom), None), start=coords[0], end=coords[-1])
        result.append(line)
    return result


def _parts(geometry, bbox: Bbox | None) -> list:
    if bbox:
        geometry = shapely.clip_by_rect(geometry, *bbox)
    return [shapely.get_coordinates(p).tolist() for p in shapely.get_parts(geometry) if p.geom_type == "LineString" and not p.is_empty]


def routes(path: Path, zoom: int = MAX_DETAIL_ZOOM, bbox: Bbox | None = None) -> list[dict]:
    """Every dataset's line for display, without excluded spikes. Stored points are untouched.

    With a bbox, `lines` holds only the pieces inside it; `bounds` always covers the whole line."""
    zoom = min(max(zoom, 0), MAX_DETAIL_ZOOM)
    with connect(path) as connection:
        excluded = exclude_spikes(connection)
        rows = connection.execute("SELECT id, vessel, month FROM datasets ORDER BY vessel, month").fetchall()
    result = []
    for dataset_id, vessel, month in rows:
        route = {"id": dataset_id, "vessel": vessel, "month": month, "lines": [], "start": None, "end": None, "bounds": None}
        cached = _line(path, dataset_id, excluded, zoom)
        if cached:
            geometry, route["start"], route["end"] = cached
            south, west, north, east = geometry.bounds
            route["bounds"] = [[south, west], [north, east]]
            route["lines"] = _parts(geometry, bbox)
        result.append(route)
    return result


def _location_values(location: Location) -> tuple:
    """Column values in table order, without the id."""
    centroid = location.geometry.centroid
    return (location.name, location.loc_type, location.name_cal,
            json.dumps(mapping(location.geometry)), centroid.y, centroid.x)


def add_locations(path: Path, rows: list[tuple[int, Location]]) -> tuple[int, list[dict]]:
    """Insert (row number, location) pairs. A repeated Name_Cal is rejected, the first one wins."""
    added, rejected = 0, []
    with connect(path) as connection:
        for number, location in rows:
            try:
                connection.execute(
                    "INSERT INTO locations (name, loc_type, name_cal, geometry, lat, lon) VALUES (?, ?, ?, ?, ?, ?)",
                    _location_values(location),
                )
                added += 1
            except sqlite3.IntegrityError:
                rejected.append({"row": number, "reason": f"Name_Cal {location.name_cal!r} already exists"})
    return added, rejected


def list_locations(path: Path) -> list[dict]:
    with connect(path) as connection:
        connection.row_factory = sqlite3.Row
        rows = connection.execute("SELECT * FROM locations ORDER BY name_cal").fetchall()
    return [{**dict(row), "geometry": json.loads(row["geometry"]), "disabled": bool(row["disabled"])} for row in rows]


class NameCalTaken(Exception):
    def __init__(self, name_cal: str) -> None:
        super().__init__(f"Name_Cal {name_cal!r} already exists.")


def save_location(path: Path, location: Location, location_id: int | None = None) -> int | None:
    """Insert, or update location_id. Returns the id, or None if it does not exist."""
    values = _location_values(location)
    try:
        with connect(path) as connection:
            if location_id is None:
                return connection.execute(
                    "INSERT INTO locations (name, loc_type, name_cal, geometry, lat, lon) VALUES (?, ?, ?, ?, ?, ?)",
                    values,
                ).lastrowid
            changed = connection.execute(
                "UPDATE locations SET name = ?, loc_type = ?, name_cal = ?, geometry = ?, lat = ?, lon = ? WHERE id = ?",
                (*values, location_id),
            ).rowcount
            return location_id if changed else None
    except sqlite3.IntegrityError as error:
        raise NameCalTaken(location.name_cal) from error


def save_shapes(path: Path, locations: list[tuple[int, Location]], expected_revision: int) -> bool:
    """Update several (id, location) pairs at once, or nothing if anything changed since."""
    with connect(path) as connection:
        connection.execute("BEGIN IMMEDIATE")
        if _revision(connection) != expected_revision:
            return False
        connection.executemany(
            "UPDATE locations SET name = ?, loc_type = ?, name_cal = ?, geometry = ?, lat = ?, lon = ? WHERE id = ?",
            [(*_location_values(location), location_id) for location_id, location in locations],
        )
        return True


def set_location_disabled(path: Path, location_id: int, disabled: bool) -> bool:
    with connect(path) as connection:
        sql = "UPDATE locations SET disabled = ? WHERE id = ?"
        return connection.execute(sql, (disabled, location_id)).rowcount > 0


def delete_location(path: Path, location_id: int) -> bool:
    with connect(path) as connection:
        return connection.execute("DELETE FROM locations WHERE id = ?", (location_id,)).rowcount > 0


def track(path: Path, dataset_id: int) -> tuple[list, list, list, list] | None:
    """(ts, lat, lon, speed) columns used for calculation, or None if the dataset does not exist."""
    with connect(path) as connection:
        if not connection.execute("SELECT 1 FROM datasets WHERE id = ?", (dataset_id,)).fetchone():
            return None
        keep = "AND spike = 0" if exclude_spikes(connection) else ""
        rows = connection.execute(
            f"SELECT ts, lat, lon, speed FROM points WHERE dataset_id = ? {keep} ORDER BY ts", (dataset_id,)
        ).fetchall()
    return _columns(rows)


def vessel_track(path: Path, vessel: str) -> tuple[list, list, list, list]:
    """The same columns over every month of one vessel."""
    with connect(path) as connection:
        keep = "AND p.spike = 0" if exclude_spikes(connection) else ""
        rows = connection.execute(
            "SELECT p.ts, p.lat, p.lon, p.speed FROM datasets d JOIN points p ON p.dataset_id = d.id"
            f" WHERE d.vessel = ? {keep} ORDER BY p.ts", (vessel,)
        ).fetchall()
    return _columns(rows)


def _columns(rows: list) -> tuple[list, list, list, list]:
    return tuple(map(list, zip(*rows))) if rows else ([], [], [], [])


def playback(path: Path, vessels: list[str], start: int, end: int) -> list[dict]:
    """Each vessel's positions in [start, end), plus one on each side for interpolation.

    A position of a dataset with optional columns gains a sixth item, {header: text}."""
    result = []
    with connect(path) as connection:
        keep = "AND p.spike = 0" if exclude_spikes(connection) else ""
        source = f"FROM datasets d JOIN points p ON p.dataset_id = d.id WHERE d.vessel = ? {keep}"
        for vessel in vessels:
            names = {
                dataset_id: json.loads(headers)
                for dataset_id, headers in connection.execute(
                    "SELECT id, extra_columns FROM datasets WHERE vessel = ? AND extra_columns IS NOT NULL", (vessel,)
                )
            }
            columns = "p.ts, p.lat, p.lon, p.speed, p.heading" + (", p.dataset_id, p.extra" if names else "")
            first, last, name = connection.execute(f"SELECT MIN(p.ts), MAX(p.ts), MIN(d.vessel) {source}", (vessel,)).fetchone()
            if first is None or last < start or first >= end:
                continue  # not active on this day
            before = connection.execute(f"SELECT {columns} {source} AND p.ts < ? ORDER BY p.ts DESC LIMIT 1", (vessel, start)).fetchall()
            inside = connection.execute(f"SELECT {columns} {source} AND p.ts >= ? AND p.ts < ? ORDER BY p.ts", (vessel, start, end)).fetchall()
            after = connection.execute(f"SELECT {columns} {source} AND p.ts >= ? ORDER BY p.ts LIMIT 1", (vessel, end)).fetchall()
            points = before + inside + after
            if names:
                points = [
                    p[:5] if p[6] is None else (*p[:5], dict(zip(names[p[5]], json.loads(p[6])))) for p in points
                ]
            result.append({"vessel": name, "first_ts": first, "last_ts": last, "points": points})
    return result


def list_symbols(path: Path) -> list[dict]:
    with connect(path) as connection:
        connection.row_factory = sqlite3.Row
        return [dict(row) for row in connection.execute("SELECT * FROM vessel_symbols ORDER BY vessel")]


def save_symbol(path: Path, symbol: dict) -> None:
    with connect(path) as connection:
        connection.execute(
            "INSERT OR REPLACE INTO vessel_symbols VALUES (:vessel, :color, :shape, :size, :style)", symbol
        )


def _revision(connection: sqlite3.Connection) -> int:
    return int(connection.execute("SELECT value FROM app_meta WHERE key = 'revision'").fetchone()[0])


def revision(path: Path) -> int:
    with connect(path) as connection:
        return _revision(connection)


def save_results(path: Path, results: dict) -> None:
    with connect(path) as connection:
        connection.execute("INSERT OR REPLACE INTO app_meta VALUES ('results', ?)", (json.dumps(results),))


def load_results(path: Path) -> dict | None:
    """The last calculation, marked stale if anything changed since."""
    with connect(path) as connection:
        row = connection.execute("SELECT value FROM app_meta WHERE key = 'results'").fetchone()
    if not row:
        return None
    results = json.loads(row[0])
    results["stale"] = results.pop("revision") != revision(path)
    return results
