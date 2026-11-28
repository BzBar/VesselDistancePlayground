"""SQLite persistence."""

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

# Each entry upgrades the schema by one version. Append only.
MIGRATIONS: list[str] = [
    "CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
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
