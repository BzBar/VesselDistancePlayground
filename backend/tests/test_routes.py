from app import db
from app.telemetry import parse
from test_telemetry import csv_bytes, row


def stored(path):
    with db.connect(path) as connection:
        return connection.execute("SELECT COUNT(*) FROM points").fetchone()[0]


def test_lines_are_simplified_by_zoom_without_touching_data(tmp_path):
    path = tmp_path / "app.db"
    db.init_db(path)
    # A straight line with a 0.001 degree (about 110 m) kink in the middle.
    rows = [row(f"2026-10-01 {h:02d}:00", lat=f"{7 + h * 0.01 + (0.001 if h == 5 else 0):.4f}", lon=f"{100 + h * 0.01:.4f}") for h in range(11)]
    db.save_dataset(path, parse(csv_bytes(*rows)), overwrite=False)

    far = db.routes(path, zoom=5)[0]["lines"][0]
    near = db.routes(path, zoom=99)[0]["lines"][0]  # clamped

    assert far == [[7.0, 100.0], [7.1, 100.1]]  # ends are kept
    assert [7.051, 100.05] in near
    assert stored(path) == 11


def test_overwrite_is_not_served_from_cache(tmp_path):
    path = tmp_path / "app.db"
    db.init_db(path)
    db.save_dataset(path, parse(csv_bytes(row(lat="7.1"))), overwrite=False)
    assert db.routes(path, 6)[0]["start"] == (7.1, 100.52)

    db.save_dataset(path, parse(csv_bytes(row(lat="7.9"))), overwrite=True)

    assert db.routes(path, 6)[0]["start"] == (7.9, 100.52)


def test_bbox_returns_only_the_visible_pieces(tmp_path):
    path = tmp_path / "app.db"
    db.init_db(path)
    # Out of the box and back in: two visible pieces.
    positions = [("7.0", "100.0"), ("7.0", "100.4"), ("7.5", "100.4"), ("7.5", "100.0")]
    rows = [row(f"2026-10-01 {h:02d}:00", lat=lat, lon=lon) for h, (lat, lon) in enumerate(positions)]
    db.save_dataset(path, parse(csv_bytes(*rows)), overwrite=False)

    route = db.routes(path, 14, (6.9, 99.9, 7.6, 100.2))[0]

    assert len(route["lines"]) == 2
    assert route["bounds"] == [[7.0, 100.0], [7.5, 100.4]]
    assert db.routes(path, 14, (1.0, 1.0, 2.0, 2.0))[0]["lines"] == []
