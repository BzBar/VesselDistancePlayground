"""SQLite persistence."""

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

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
        return {"exclude_spikes": exclude_spikes(connection)}


def set_exclude_spikes(path: Path, value: bool) -> None:
    with connect(path) as connection:
        connection.execute("INSERT OR REPLACE INTO app_meta VALUES ('exclude_spikes', ?)", (str(int(value)),))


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
            "INSERT INTO datasets (vessel, month, rows_read, bad_time, bad_coords, duplicates, conflicts, gaps, longest_gap)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (data.vessel, data.month, data.rows_read, data.bad_time, data.bad_coords, data.duplicates, data.conflicts,
             data.gaps, data.longest_gap),
        ).lastrowid
        connection.executemany(
            "INSERT INTO points (dataset_id, ts, lat, lon, speed, heading, spike) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ((dataset_id, p.ts, p.lat, p.lon, p.speed, p.heading, flag) for p, flag in zip(data.points, data.spikes)),
        )
        return dataset_id


def routes(path: Path) -> list[dict]:
    """Every dataset with its positions in time order, without excluded spikes."""
    with connect(path) as connection:
        keep = "AND spike = 0" if exclude_spikes(connection) else ""
        return [
            {
                "id": dataset_id,
                "vessel": vessel,
                "month": month,
                "coords": connection.execute(
                    f"SELECT lat, lon FROM points WHERE dataset_id = ? {keep} ORDER BY ts", (dataset_id,)
                ).fetchall(),
            }
            for dataset_id, vessel, month in connection.execute(
                "SELECT id, vessel, month FROM datasets ORDER BY vessel, month"
            ).fetchall()
        ]
