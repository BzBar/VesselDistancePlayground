import pytest

from app import db
from app.calculate import Track, month_routes
from app.geo import distance_nm
from test_app import client_for
from test_locations import mockup_files, post, unlocked
from test_overlaps import body, square
from test_telemetry import MOCKUP, csv_bytes, row, upload

T0 = 1790809200  # 2026-10-01 06:00 UTC+7


def location(name_cal, lon, loc_type="Platform", lat=7.0):
    """A 0.2 degree square centred on (lat, lon)."""
    return {"name_cal": name_cal, "loc_type": loc_type, "lat": lat, "lon": lon, "geometry": square(lon - 0.1, lat - 0.1, 0.2)}


A, B = location("A", 100.0, "Port"), location("B", 101.0)


def track(positions, month="2026-10", times=None):
    """positions: list of (lat, lon), one hour apart."""
    lats, lons = zip(*positions)
    return Track(1, "MV A", month, times or [T0 + i * 3600 for i in range(len(positions))], list(lats), list(lons), [8.0] * len(lats))


def at(*lons):
    return [(7.0, lon) for lon in lons]


def test_month_route_is_trimmed_to_the_closest_points():
    # idle, two points in A (second is the centre), sea, two in B (first is the centre), idle
    routes, warnings = month_routes([track(at(99.5, 99.95, 100.0, 100.5, 101.0, 101.05, 101.6))], [A, B])
    (route,) = routes

    assert warnings == []
    assert route["unique_fk"] == "Route_MV A_2026_10"
    assert (route["start_ts"], route["end_ts"]) == (T0 + 2 * 3600, T0 + 4 * 3600)
    straight = distance_nm(7, 100, 7, 101)
    assert route["segmental_nm"] == pytest.approx(straight)
    assert route["actual_nm"] == pytest.approx(distance_nm(7, 100, 7, 100.5) + distance_nm(7, 100.5, 7, 101))
    assert route["deviation_nm"] == pytest.approx(route["actual_nm"] - straight)
    assert route["deviation_pct"] == pytest.approx(route["deviation_nm"] / straight * 100)
    assert [(l["from"], l["to"]) for l in route["legs"]] == [("A", "B")]
    assert route["flags"] == []


def test_leaving_and_returning_has_zero_segmental_and_no_percentage():
    (route,), _ = month_routes([track(at(100.0, 100.5, 100.0))], [A, B])

    assert route["segmental_nm"] == 0
    assert route["actual_nm"] == pytest.approx(2 * distance_nm(7, 100, 7, 100.5))
    assert route["deviation_pct"] is None


def test_signal_gap_counts_as_a_straight_line_and_is_flagged():
    (route,), _ = month_routes([track(at(100.0, 101.0), times=[T0, T0 + 3 * 3600])], [A, B])

    assert route["flags"] == ["signal_gap"]
    assert route["actual_nm"] == pytest.approx(distance_nm(7, 100, 7, 101))


def test_gap_outside_the_route_is_not_flagged():
    (route,), _ = month_routes([track(at(99.0, 100.0, 101.0), times=[T0, T0 + 9999, T0 + 10000])], [A, B])

    assert route["flags"] == []


def test_single_visit_and_no_visit():
    (route,), _ = month_routes([track(at(99.0, 100.0, 99.0))], [A])
    assert (route["actual_nm"], route["legs"], route["flags"]) == (0, [], ["single_visit"])

    routes, warnings = month_routes([track(at(99.0, 99.1))], [A])
    assert routes == [] and "no route" in warnings[0]


def prepared(tmp_path):
    client = unlocked(tmp_path)
    upload(client, MOCKUP.read_bytes())
    post(client, mockup_files())
    return client


def calculate(client, mode="Month"):
    return client.post("/api/calculate", json={"mode": mode})


def test_mockup_month_matches_the_expected_values(tmp_path):
    client = prepared(tmp_path)
    assert client.get("/api/results").json() is None

    result = calculate(client).json()
    (route,) = result["routes"]

    assert route["unique_fk"] == "Route_MV_NauticalStar_2026_10"
    totals = (route["actual_nm"], route["segmental_nm"], route["deviation_nm"])
    assert totals == pytest.approx((286.835, 286.818, 0.017), abs=0.01)
    expected = [
        ("PORT_SKL", "LQ_ERW", 122.969, 122.960), ("LQ_ERW", "PLT_A", 12.629, 12.629),
        ("PLT_A", "PLT_B", 9.833, 9.833), ("PLT_B", "LQ_ERW", 18.435, 18.435), ("LQ_ERW", "PORT_SKL", 122.969, 122.960),
    ]
    assert [(l["from"], l["to"]) for l in route["legs"]] == [e[:2] for e in expected]
    for leg, (_, _, actual, segmental) in zip(route["legs"], expected):
        assert (leg["actual_nm"], leg["segmental_nm"]) == pytest.approx((actual, segmental), abs=0.01)
    assert sum(l["actual_nm"] for l in route["legs"]) == pytest.approx(route["actual_nm"])
    assert (result["stale"], result["warn_pct"], result["alert_pct"]) == (False, 10, 25)

    (line,) = client.get("/api/results/lines").json()
    assert (line["unique_fk"], line["start"], line["end"]) == (route["unique_fk"], [7.21, 100.58], [7.21, 100.58])


def test_route_lines_cover_every_route_across_months_and_follow_the_spike_toggle(tmp_path, monkeypatch):
    client = unlocked(tmp_path)
    assert client.get("/api/results/lines").json() == []  # nothing calculated
    for name, west in [("P1", 99.9), ("P2", 100.9)]:
        client.post("/api/locations", json=body(name, square(west, 6.9, 0.2)))
    upload(client, csv_bytes(row("2026-10-31 22:00", "7", "100"), row("2026-10-31 23:00", "7.5", "100.5", speed="60")))
    upload(client, csv_bytes(row("2026-11-01 00:00", "7", "101"), row("2026-11-01 01:00", "7", "100.5"), row("2026-11-01 02:00", "7", "100")))
    calculate(client, "Port-Port")

    reads = []
    read = db.vessel_track
    monkeypatch.setattr(db, "vessel_track", lambda path, vessel: reads.append(vessel) or read(path, vessel))
    out, back = client.get("/api/results/lines", params={"zoom": 14}).json()

    assert reads == ["MV A"]  # once for both routes
    assert out["lines"] == [[[7, 100], [7, 101]]]
    assert (back["start"], back["end"], back["vessel"]) == ([7, 101], [7, 100], "MV A")

    client.put("/api/settings", json={"exclude_spikes": False})
    assert client.get("/api/results/lines").json()[0]["lines"] == [[[7, 100], [7.5, 100.5], [7, 101]]]


def test_spike_toggle_changes_the_result_and_marks_it_stale(tmp_path):
    client = prepared(tmp_path)
    calculate(client)

    client.put("/api/settings", json={"exclude_spikes": False})
    assert client.get("/api/results").json()["stale"] is True

    route = calculate(client).json()["routes"][0]
    assert route["actual_nm"] == pytest.approx(291.126, abs=0.01)
    assert route["deviation_pct"] == pytest.approx(1.50, abs=0.01)


@pytest.mark.parametrize("change", ["import", "add_location", "edit_location", "delete_location"])
def test_every_data_change_marks_results_stale(tmp_path, change):
    client = prepared(tmp_path)
    calculate(client)
    assert client.get("/api/results").json()["stale"] is False
    first = client.get("/api/locations").json()[0]

    if change == "import":
        upload(client, csv_bytes(row()))
    elif change == "add_location":
        client.post("/api/locations", json=body("NEW", square(90, 1)))
    elif change == "edit_location":
        client.put(f"/api/locations/{first['id']}", json={**first, "name": "renamed"})
    else:
        client.delete(f"/api/locations/{first['id']}")

    assert client.get("/api/results").json()["stale"] is True


def test_overlap_blocks_calculation_and_unknown_mode_is_refused(tmp_path):
    client = prepared(tmp_path)
    assert calculate(client, "Weekly").status_code == 422

    client.post("/api/locations", json=body("OVER", square(100.57, 7.2, 0.1)))
    response = calculate(client)

    assert response.status_code == 409
    assert "overlap" in response.json()["detail"]


def test_deleting_datasets_needs_admin_removes_points_and_marks_results_stale(tmp_path):
    client = prepared(tmp_path)
    calculate(client)
    (dataset,) = client.get("/api/datasets").json()
    assert dataset["imported_at"] > 0

    locked = client_for(tmp_path / "other")
    assert locked.post("/api/datasets/delete", json={"ids": [1]}).status_code == 403

    assert client.post("/api/datasets/delete", json={"ids": [dataset["id"], 999]}).json() == {"deleted": 1}
    assert client.get("/api/datasets").json() == []
    assert client.get(f"/api/datasets/{dataset['id']}/spatial").status_code == 404
    assert client.get("/api/results").json()["stale"] is True
    assert client.post("/api/datasets/delete", json={"ids": []}).status_code == 422


def test_insight_monthly_rows_ignore_the_stored_mode_and_follow_data_changes(tmp_path):
    client = unlocked(tmp_path)
    assert client.get("/api/insight/monthly").json() == []  # no data

    client = prepared(tmp_path / "second")
    calculate(client, "Day")
    stored = client.get("/api/results").json()

    (row,) = client.get("/api/insight/monthly").json()
    assert row["unique_fk"] == "Route_MV_NauticalStar_2026_10"
    assert "legs" not in row and row["actual_nm"] == pytest.approx(286.835, abs=0.01)
    assert client.get("/api/results").json() == stored  # Summary results untouched
    assert client.get("/api/insight/monthly").json() == [row]  # cached by revision

    first = client.get("/api/locations").json()[0]
    client.delete(f"/api/locations/{first['id']}")
    assert client.get("/api/insight/monthly").json() != [row]


def test_insight_monthly_is_refused_while_locations_overlap(tmp_path):
    client = prepared(tmp_path)
    client.post("/api/locations", json=body("OVER", square(100.57, 7.2, 0.1)))
    assert client.get("/api/insight/monthly").status_code == 409


def test_insight_monthly_concurrent_calls_compute_once(tmp_path, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor
    from app import main

    client = prepared(tmp_path)
    calls = []
    real = main.month_routes
    monkeypatch.setattr(main, "month_routes", lambda *a: calls.append(1) or real(*a))
    with ThreadPoolExecutor(8) as pool:
        replies = list(pool.map(lambda _: client.get("/api/insight/monthly"), range(8)))
    assert [r.status_code for r in replies] == [200] * 8
    assert len(calls) == 1
