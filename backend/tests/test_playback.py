from test_app import client_for
from test_locations import mockup_files, post, unlocked
from test_telemetry import MOCKUP, csv_bytes, row, upload


def day(client, value, *vessels):
    return client.get("/api/playback", params={"day": value, "vessel": list(vessels)}).json()


def test_one_local_day_with_a_neighbour_on_each_side(tmp_path):
    client = client_for(tmp_path)
    upload(client, MOCKUP.read_bytes())

    (vessel,) = day(client, "2026-10-02", "mv_nauticalstar")

    assert vessel["vessel"] == "MV_NauticalStar"
    start = 1790874000  # 2026-10-02 00:00 UTC+7
    times = [p[0] for p in vessel["points"]]
    assert times[0] == start - 1800 and times[1] == start and times[-1] == start + 86400
    assert len(times) == 50
    assert vessel["points"][1] == [start, 9.19, 101.49, 3.4, 44.6, None]
    assert vessel["first_ts"] < start < vessel["last_ts"]


def test_inactive_vessels_and_days_are_left_out(tmp_path):
    client = client_for(tmp_path)
    upload(client, MOCKUP.read_bytes())
    upload(client, csv_bytes(row("2026-10-02 12:00", vessel="MV B")))

    assert [v["vessel"] for v in day(client, "2026-10-02", "MV_NauticalStar", "MV B", "nobody")] == ["MV_NauticalStar", "MV B"]
    assert [v["vessel"] for v in day(client, "2026-10-03", "MV_NauticalStar", "MV B")] == ["MV_NauticalStar"]
    assert day(client, "2026-10-04", "MV_NauticalStar") == []
    assert client.get("/api/playback", params={"day": "yesterday"}).status_code == 422


def test_excluded_spikes_are_not_replayed(tmp_path):
    client = client_for(tmp_path)
    upload(client, MOCKUP.read_bytes())
    count = lambda: len(day(client, "2026-10-01", "MV_NauticalStar")[0]["points"])
    excluded = count()

    client.put("/api/settings", json={"exclude_spikes": False})

    assert count() == excluded + 1


def test_vessel_continues_across_a_month_boundary(tmp_path):
    client = client_for(tmp_path)
    upload(client, csv_bytes(row("2026-10-31 23:00", lat="7.0")))
    upload(client, csv_bytes(row("2026-11-01 01:00", lat="7.2")))

    (vessel,) = day(client, "2026-10-31", "MV A")

    assert [p[1] for p in vessel["points"]] == [7.0, 7.2]


def test_each_position_names_its_location(tmp_path):
    client = unlocked(tmp_path)
    upload(client, MOCKUP.read_bytes())
    post(client, mockup_files())

    (vessel,) = day(client, "2026-10-02", "MV_NauticalStar")
    zones = {p[0]: p[5] for p in vessel["points"]}

    start = 1790874000
    assert zones[start + int(1.5 * 3600)] == "Platform_A"  # on the corner of the area
    assert zones[start] is None
