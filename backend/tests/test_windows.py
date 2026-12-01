"""Day and Custom modes: the whole time window is one route, nothing is trimmed."""

import pytest

from app.geo import distance_nm
from test_locations import unlocked
from test_overlaps import body, square
from test_telemetry import csv_bytes, row, upload


def prepared(tmp_path, *locations):
    """0.1 degree squares on latitude 7, given as (name, lon[, loc_type])."""
    client = unlocked(tmp_path)
    for name, lon, *kind in locations or [("A", 100.1), ("B", 100.6)]:
        shape = square(lon - 0.05, 6.95, 0.1)
        assert client.post("/api/locations", json=body(name, shape, name, *(kind or ["Port"]))).status_code == 201
    return client


def positions(client, *points, speed="8"):
    """(time, lon) pairs in one file."""
    upload(client, csv_bytes(*[row(t, lat="7.0", lon=str(lon), speed=speed) for t, lon in points]))


def run(client, mode, **window):
    return client.post("/api/calculate", json={"mode": mode, **window})


def custom(client, start_time="08:00", end_time="20:00", **dates):
    return run(client, "Custom", start_time=start_time, end_time=end_time, **dates)


def nm(a, b):
    return distance_nm(7, a, 7, b)


def test_day_is_measured_from_window_start_to_window_end_without_trimming(tmp_path):
    client = prepared(tmp_path)
    positions(client, ("2026-10-01 00:00", 100.0), ("2026-10-01 01:00", 100.1), ("2026-10-01 02:00", 100.35),
              ("2026-10-01 03:00", 100.6), ("2026-10-01 23:59", 100.7), ("2026-10-02 00:00", 100.7),
              ("2026-10-02 01:00", 100.9), ("2026-10-03 12:00", 100.9))

    first, second = run(client, "Day").json()["routes"]  # the 3rd has one position: no route

    assert [first["unique_fk"], second["unique_fk"]] == ["Route_MV A_2026_10_01", "Route_MV A_2026_10_02"]
    assert first["actual_nm"] == pytest.approx(nm(100.0, 100.7))
    assert first["segmental_nm"] == pytest.approx(nm(100.0, 100.1) + nm(100.1, 100.6) + nm(100.6, 100.7))
    assert first["deviation_nm"] == pytest.approx(first["actual_nm"] - first["segmental_nm"])
    assert [(l["from"], l["to"]) for l in first["legs"]] == [("Window start", "A"), ("A", "B"), ("B", "Window end")]
    assert [l["actual_nm"] for l in first["legs"]] == pytest.approx([nm(100.0, 100.1), nm(100.1, 100.6), nm(100.6, 100.7)])
    # No visit: first position to last.
    assert [(l["from"], l["to"]) for l in second["legs"]] == [("Window start", "Window end")]
    assert second["segmental_nm"] == pytest.approx(nm(100.7, 100.9))
    assert second["month"] == "2026-10"


def test_not_moving_has_no_percentage(tmp_path):
    client = prepared(tmp_path)
    positions(client, ("2026-10-01 00:00", 100.3), ("2026-10-01 01:00", 100.3))

    (route,) = run(client, "Day").json()["routes"]

    assert (route["segmental_nm"], route["deviation_pct"]) == (0, None)


def test_custom_window_includes_its_start_and_excludes_its_end(tmp_path):
    client = prepared(tmp_path)
    positions(client, ("2026-10-01 07:59", 100.2), ("2026-10-01 08:00", 100.25), ("2026-10-01 19:59", 100.3),
              ("2026-10-01 20:00", 100.3), ("2026-10-02 08:00", 100.2), ("2026-10-02 09:00", 100.25))

    (first, second) = custom(client).json()["routes"]

    assert first["unique_fk"] == "Route_MV A_2026_10_01_0800_2000"
    assert first["actual_nm"] == pytest.approx(nm(100.25, 100.3))
    assert second["unique_fk"] == "Route_MV A_2026_10_02_0800_2000"


def test_custom_date_range_limits_the_window_start_dates(tmp_path):
    client = prepared(tmp_path)
    positions(client, *[(f"2026-10-0{d} {h:02d}:00", 100.25) for d in (1, 2, 3) for h in (9, 10)])

    found = custom(client, from_date="2026-10-02", to_date="2026-10-02").json()

    assert [r["unique_fk"] for r in found["routes"]] == ["Route_MV A_2026_10_02_0800_2000"]
    assert found["params"] == {"from_date": "2026-10-02", "to_date": "2026-10-02", "start_time": "08:00", "end_time": "20:00"}
    assert client.get("/api/results").json()["params"] == found["params"]
    nothing = custom(client, from_date="2027-01-01").json()
    assert nothing["routes"] == [] and "no route" in nothing["warnings"][0]


def test_overnight_window_belongs_to_its_start_date_and_crosses_months(tmp_path):
    client = prepared(tmp_path)
    positions(client, ("2026-10-31 19:00", 100.2), ("2026-10-31 23:00", 100.25))
    positions(client, ("2026-11-01 03:00", 100.3), ("2026-11-01 07:00", 100.35))

    (route,) = custom(client, "20:00", "06:00").json()["routes"]

    assert route["unique_fk"] == "Route_MV A_2026_10_31_2000_0600"
    assert route["month"] == "2026-10"
    assert route["actual_nm"] == pytest.approx(nm(100.25, 100.3))
    assert route["flags"] == ["signal_gap"]


@pytest.mark.parametrize("slow_speed, visited", [("2", True), ("8", False)])
def test_buoy_stay_is_judged_whole_even_outside_the_window(tmp_path, slow_speed, visited):
    client = prepared(tmp_path, ("BUOY", 100.3, "Mooring Buoy"))
    upload(client, csv_bytes(
        row("2026-10-01 07:00", lat="7.0", lon="100.3", speed=slow_speed),  # before the window
        row("2026-10-01 08:00", lat="7.0", lon="100.3", speed="8"),
        row("2026-10-01 09:00", lat="7.0", lon="100.45", speed="8"),
    ))

    (route,) = custom(client).json()["routes"]

    assert [l["from"] for l in route["legs"]] == (["Window start", "BUOY"] if visited else ["Window start"])


@pytest.mark.parametrize(
    "window",
    [
        {},
        {"start_time": "08:00"},
        {"start_time": "8am", "end_time": "20:00"},
        {"start_time": "08:00", "end_time": "24:00"},
        {"start_time": "08:00", "end_time": "20:00", "from_date": "soon"},
        {"start_time": "08:00", "end_time": "20:00", "from_date": "2026-10-02", "to_date": "2026-10-01"},
    ],
)
def test_bad_custom_window_is_rejected(tmp_path, window):
    assert run(prepared(tmp_path), "Custom", **window).status_code == 422


def test_identical_points_with_a_rounding_residue_have_no_percentage(tmp_path):
    client = prepared(tmp_path)
    # pyproj returns about 8e-15 Nm, not 0, between this point and itself.
    upload(client, csv_bytes(*[row(f"2026-10-01 0{h}:00", lat="8.2", lon="100.15", speed="0") for h in (0, 1)]))

    (route,) = run(client, "Day").json()["routes"]

    assert route["deviation_pct"] is None


@pytest.mark.parametrize("mode", ["Day", "Custom"])
def test_dataset_with_only_spikes_gives_a_warning_not_an_error(tmp_path, mode):
    client = prepared(tmp_path)
    upload(client, csv_bytes(row("2026-10-01 09:00", speed="99"), row("2026-10-01 10:00", speed="99")))

    response = run(client, mode, start_time="08:00", end_time="20:00")

    assert response.status_code == 200
    assert response.json()["routes"] == [] and "no route" in response.json()["warnings"][0]


def test_results_carry_each_vessels_data_dates_and_each_window_its_date(tmp_path):
    client = prepared(tmp_path)
    positions(client, ("2026-10-01 00:00", 100.2), ("2026-10-01 01:00", 100.25), ("2026-10-03 12:00", 100.25))

    found = run(client, "Day").json()

    assert found["data_days"] == {"mv a": ["2026-10-01", "2026-10-03"]}
    assert [r["day"] for r in found["routes"]] == ["2026-10-01"]
    assert client.get("/api/results").json()["data_days"] == found["data_days"]
    assert run(client, "Month").json()["data_days"] == found["data_days"]


def test_overnight_window_positions_after_midnight_belong_to_the_start_date(tmp_path):
    client = prepared(tmp_path)
    positions(client, ("2026-10-02 01:00", 100.2), ("2026-10-02 02:00", 100.25))

    found = custom(client, "20:00", "06:00").json()

    assert [r["day"] for r in found["routes"]] == ["2026-10-01"]
    assert found["data_days"] == {"mv a": ["2026-10-01"]}
