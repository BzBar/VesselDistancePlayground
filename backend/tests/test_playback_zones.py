"""Playback zone names are cached only while a Mooring Buoy forces whole-track tagging."""

from app import db
from test_locations import unlocked
from test_overlaps import body, square
from test_playback import day
from test_telemetry import csv_bytes, row, upload

BUOY = body("BUOY", square(100.25, 6.95, 0.1), "Buoy", "Mooring Buoy")


def prepared(tmp_path, location=BUOY):
    client = unlocked(tmp_path)
    location_id = client.post("/api/locations", json=location).json()["id"]
    upload(client, stay("2"))
    return client, location_id


def stay(first_speed):
    """The first position is on the day before the one replayed, and decides the whole stay."""
    return csv_bytes(
        row("2026-10-01 23:00", lat="7.0", lon="100.3", speed=first_speed),
        row("2026-10-02 09:00", lat="7.0", lon="100.3", speed="8"),
    )


def zone(client):
    (vessel,) = day(client, "2026-10-02", "MV A")
    return vessel["points"][-1][5]


def count_track_reads(monkeypatch):
    reads, real = [], db.vessel_track
    monkeypatch.setattr(db, "vessel_track", lambda *args: reads.append(args) or real(*args))
    return reads


def test_whole_track_is_tagged_once_while_nothing_changes(tmp_path, monkeypatch):
    client, _ = prepared(tmp_path)
    reads = count_track_reads(monkeypatch)

    assert [zone(client), zone(client)] == ["Buoy", "Buoy"]
    assert len(reads) == 1


def test_without_a_buoy_only_the_returned_points_are_tagged(tmp_path, monkeypatch):
    client, _ = prepared(tmp_path, body("PORT", square(100.25, 6.95, 0.1), "Port", "Port"))
    reads = count_track_reads(monkeypatch)

    assert zone(client) == "Port"
    assert reads == []


def test_import_polygon_change_and_disable_refresh_the_zones(tmp_path):
    client, location_id = prepared(tmp_path)
    assert zone(client) == "Buoy"

    upload(client, stay("8"), overwrite=True)
    assert zone(client) is None

    upload(client, stay("2"), overwrite=True)
    assert zone(client) == "Buoy"
    assert client.put(f"/api/locations/{location_id}", json={**BUOY, "name": "Renamed"}).status_code == 200
    assert zone(client) == "Renamed"
    client.put(f"/api/locations/{location_id}/disabled", json={"disabled": True})
    assert zone(client) is None


def test_spike_toggle_refreshes_the_zones(tmp_path):
    client = unlocked(tmp_path)
    client.post("/api/locations", json=BUOY)
    # The only slow position is an implied spike: 2.4 Nm in one minute.
    upload(client, csv_bytes(
        row("2026-10-02 07:59", lat="7.0", lon="100.3", speed="8"),
        row("2026-10-02 08:00", lat="7.0", lon="100.3", speed="8"),
        row("2026-10-02 08:01", lat="7.0", lon="100.34", speed="2"),
        row("2026-10-02 09:00", lat="7.0", lon="100.3", speed="8"),
    ))
    first = lambda: day(client, "2026-10-02", "MV A")[0]["points"][0][5]

    assert first() is None
    client.put("/api/settings", json={"exclude_spikes": False})
    assert first() == "Buoy"
    client.put("/api/settings", json={"exclude_spikes": True})
    assert first() is None
