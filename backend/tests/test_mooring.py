"""A Mooring Buoy stay is a visit only if some position in it is below 3 knots."""

import pytest

from test_calculate import calculate
from test_locations import unlocked
from test_overlaps import body, square
from test_playback import day
from test_telemetry import csv_bytes, row, upload


def prepared(tmp_path, end_type="Port"):
    """Two ends and a buoy between them, on latitude 7."""
    client = unlocked(tmp_path)
    for name, lon, loc_type in [("P1", 100.0, end_type), ("BUOY", 100.3, " mooring  BUOY "), ("P2", 100.6, end_type)]:
        shape = square(lon - 0.05, 6.95, 0.1)
        assert client.post("/api/locations", json=body(name, shape, name, loc_type)).status_code == 201
    return client


def positions(*points, start_day="2026-10-01", hour=0):
    """(lon, speed) pairs, one hour apart."""
    return csv_bytes(*[
        row(f"{start_day} {hour + i:02d}:00", lat="7.0", lon=str(lon), speed=speed) for i, (lon, speed) in enumerate(points)
    ])


def stops(route):
    return [route["legs"][0]["from"], *(leg["to"] for leg in route["legs"])]


@pytest.mark.parametrize("mode, end_type", [("Month", "Port"), ("Port-Port", "Port"), ("LQ-LQ", "LQ")])
@pytest.mark.parametrize(
    "speeds, visited",
    [
        (("8", "2.9", "8"), True),  # one slow position makes the whole stay one visit
        (("3", "8", "12"), False),  # 3 kn is not below 3 kn
        (("", "", ""), False),  # no speed values
    ],
)
def test_buoy_stay_is_one_visit_only_when_slow(tmp_path, mode, end_type, speeds, visited):
    client = prepared(tmp_path, end_type)
    buoy = list(zip((100.27, 100.3, 100.33), speeds))
    upload(client, positions((100.0, "8"), *buoy, (100.6, "8")))
    (dataset,) = client.get("/api/datasets").json()

    (route,) = calculate(client, mode).json()["routes"]
    spatial = client.get(f"/api/datasets/{dataset['id']}/spatial").json()
    (vessel,) = day(client, "2026-10-01", "MV A")

    assert stops(route) == (["P1", "BUOY", "P2"] if visited else ["P1", "P2"])
    assert spatial["inside"] == (5 if visited else 2)
    assert [(v["name_cal"], v["points"]) for v in spatial["visits"]] == (
        [("P1", 1), ("BUOY", 3), ("P2", 1)] if visited else [("P1", 1), ("P2", 1)]
    )
    assert [p[5] for p in vessel["points"]] == ["P1", *["BUOY" if visited else None] * 3, "P2"]


def test_stay_across_a_month_boundary_is_judged_whole(tmp_path):
    client = prepared(tmp_path)
    upload(client, positions((100.0, "8"), (100.3, "1"), start_day="2026-10-31", hour=22))
    upload(client, positions((100.3, "8"), (100.6, "8"), start_day="2026-11-01"))

    (route,) = calculate(client, "Port-Port").json()["routes"]
    (vessel,) = day(client, "2026-11-01", "MV A")

    assert stops(route) == ["P1", "BUOY", "P2"]
    # The day's own positions are all fast; the slow one the day before still counts.
    assert [p[5] for p in vessel["points"]] == ["BUOY", "BUOY", "P2"]
