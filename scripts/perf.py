"""Import about 2 million synthetic points and time the backend.

    VDP_DATA_DIR=/some/empty/folder .venv/bin/python scripts/perf.py
"""

import random
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app import db  # noqa: E402
from app.config import user_data_dir  # noqa: E402
from app.spatial import tag_points, visits  # noqa: E402
from app.telemetry import parse  # noqa: E402

VESSELS, MONTHS, MINUTES = 20, 12, 5


def synthetic(vessel: int, month: int) -> bytes:
    """A wandering track with GPS noise, one fix every five minutes."""
    random.seed(vessel * 100 + month)
    moment = datetime(2026, month, 1)
    lat, lon, d_lat, d_lon = 7.0 + vessel * 0.12, 100.6 + random.random(), 0.004, 0.004
    rows = ["VesselName,Time,Latitude,Longitude,Speed,Heading"]
    while moment.month == month:
        d_lat = max(-0.006, min(0.006, d_lat + random.uniform(-0.001, 0.001)))
        d_lon = max(-0.006, min(0.006, d_lon + random.uniform(-0.001, 0.001)))
        lat, lon = lat + d_lat, lon + d_lon
        if not 6 < lat < 13:
            d_lat = -d_lat
        if not 99 < lon < 105:
            d_lon = -d_lon
        noisy = (lat + random.uniform(-5e-5, 5e-5), lon + random.uniform(-5e-5, 5e-5))
        rows.append(f"PERF_{vessel:02d},{moment:%Y-%m-%d %H:%M},{noisy[0]:.6f},{noisy[1]:.6f},8,45")
        moment += timedelta(minutes=MINUTES)
    return "\n".join(rows).encode()


def timed(label: str, work):
    start = time.perf_counter()
    result = work()
    print(f"{label}: {time.perf_counter() - start:.2f} s")
    return result


def main() -> None:
    path = user_data_dir() / "app.db"
    if path.exists():
        sys.exit(f"{path} already exists. Point VDP_DATA_DIR at an empty folder.")
    db.init_db(path)
    files = [synthetic(v, m) for v in range(VESSELS) for m in range(1, MONTHS + 1)]
    timed(f"import {len(files)} files", lambda: [db.save_dataset(path, parse(f), False) for f in files])
    total = sum(d["points"] for d in timed("list datasets", lambda: db.list_datasets(path)))
    print(f"points stored: {total:,}")
    squares = [
        {"type": "Polygon", "coordinates": [[[x, y], [x + 0.1, y], [x + 0.1, y + 0.1], [x, y + 0.1], [x, y]]]}
        for x in [99.2 + i * 0.3 for i in range(20)]
        for y in [6.2 + j * 0.65 for j in range(10)]
    ]
    ids = [d["id"] for d in db.list_datasets(path)]
    found = timed(f"tag and visit all points, {len(squares)} polygons", lambda: sum(
        len(visits(tag_points(lats, lons, squares))) for _, lats, lons, _ in (db.track(path, i) for i in ids)))
    print(f"  visits: {found:,}")
    for zoom in (6, 9, 12, 14):
        # The app clips to the (padded) view from zoom 10; this is a 1366 px window over the busiest area.
        half = 1366 * 360 / (256 * 2**zoom)
        bbox = (8.2 - half, 101.1 - half, 8.2 + half, 101.1 + half) if zoom >= 10 else None
        for label in ("first", "cached"):
            routes = timed(f"routes zoom {zoom} ({label})", lambda: db.routes(path, zoom, bbox))
        print(f"  vertices sent: {sum(len(line) for r in routes for line in r['lines']):,}")


if __name__ == "__main__":
    main()
