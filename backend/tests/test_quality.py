import sqlite3

import pytest

from app.geo import distance_nm
from app.quality import IMPLIED, REPORTED, flag_spikes, signal_gaps
from app.telemetry import parse
from test_app import client_for
from test_telemetry import MOCKUP, csv_bytes, row, upload

GOOD, FAR = 7.0, 9.0  # latitudes: 0.1 degree per 30 minutes is about 12 kn


def track(lats, speeds=None):
    ts = [i * 1800 for i in range(len(lats))]
    return flag_spikes(ts, lats, [100.0] * len(lats), speeds or [10.0] * len(lats))


def good(n, start=GOOD):
    return [start + i * 0.1 for i in range(n)]


def test_one_degree_of_latitude_is_about_60_nm():
    assert distance_nm(9, 101, 10, 101) == pytest.approx(59.7, abs=0.2)


def test_single_jump_is_flagged_alone():
    lats = good(6)
    lats[3] = FAR
    assert track(lats) == [0, 0, 0, IMPLIED, 0, 0]


def test_reported_speed_flags_and_both_reasons_combine():
    lats = good(5)
    lats[3] = FAR
    assert track(lats, [10, 50.1, 10, 99, 50]) == [0, REPORTED, 0, REPORTED | IMPLIED, 0]


@pytest.mark.parametrize("bad", [[FAR], [FAR, FAR + 0.05]])
def test_bad_first_fixes_do_not_reject_the_rest(bad):
    assert track(bad + good(6)) == [IMPLIED] * len(bad) + [0] * 6


def test_bad_cluster_near_the_start_keeps_the_real_track():
    lats = good(2) + [FAR, FAR, FAR] + good(6, 7.5)
    assert track(lats) == [0, 0, IMPLIED, IMPLIED, IMPLIED] + [0] * 6


@pytest.mark.parametrize("lats", [[], [GOOD], [GOOD, FAR], [GOOD, GOOD]])
def test_tiny_tracks(lats):
    assert len(track(lats)) == len(lats)


def test_gaps_over_two_hours():
    assert signal_gaps([0, 7200, 14401, 40000]) == (2, 25599)
    assert signal_gaps([0]) == (0, 0)


def test_mockup_flags_the_reported_spike_only():
    data = parse(MOCKUP.read_bytes())

    assert [f for f in data.spikes if f] == [REPORTED]
    assert (data.gaps, data.longest_gap) == (0, 0)


def test_report_and_toggle_through_the_api(tmp_path):
    client = client_for(tmp_path)
    report = upload(client, MOCKUP.read_bytes()).json()
    expected = {"rows_read": 94, "duplicates": 1, "conflicts": 0, "bad_coords": 1, "spikes": 1,
                "spikes_reported": 1, "spikes_implied": 0, "gaps": 0, "points": 92, "retained": 91}
    assert {key: report[key] for key in expected} == expected
    assert client.get("/api/settings").json() == {"exclude_spikes": True, "halo": None}
    spike = [8.5, 101.2]
    assert spike not in client.get("/api/routes").json()[0]["lines"][0]

    assert client.put("/api/settings", json={"exclude_spikes": False}).status_code == 200
    assert client_for(tmp_path).get("/api/settings").json() == {"exclude_spikes": False, "halo": None}  # remembered
    assert client.get("/api/datasets").json()[0]["retained"] == 92
    assert spike in client.get("/api/routes").json()[0]["lines"][0]


def test_dataset_made_only_of_spikes_has_an_empty_route(tmp_path):
    client = client_for(tmp_path)
    upload(client, csv_bytes(row(speed="99")))

    assert client.get("/api/datasets").json()[0]["retained"] == 0
    assert client.get("/api/routes").json()[0]["lines"] == []


def test_settings_cannot_be_changed_by_a_cross_site_form(tmp_path):
    client = client_for(tmp_path)
    response = client.put("/api/settings", content='{"exclude_spikes": false}', headers={"content-type": "text/plain"})

    assert response.status_code == 422
    assert client.get("/api/settings").json() == {"exclude_spikes": True, "halo": None}


HALO = {"enabled": True, "ranges": [{"min": 0, "max": 2, "color": "#ff0000"}, {"min": 2, "max": 50, "color": "#00ff00"}]}


def test_halo_setting_is_remembered_and_leaves_results_current(tmp_path):
    client = client_for(tmp_path)
    assert client.get("/api/settings").json()["halo"] is None
    revision = lambda: sqlite3.connect(tmp_path / "data" / "app.db").execute("SELECT value FROM app_meta WHERE key = 'revision'").fetchone()[0]
    before = revision()
    assert client.put("/api/settings", json={"halo": HALO}).status_code == 200
    assert client_for(tmp_path).get("/api/settings").json() == {"exclude_spikes": True, "halo": HALO}
    assert revision() == before  # display only: calculated results stay current


@pytest.mark.parametrize("halo", [
    {"enabled": True, "ranges": [{"min": 2, "max": 2, "color": "#ff0000"}]},
    {"enabled": True, "ranges": [{"min": 0, "max": 2, "color": "red"}]},
    {"enabled": True, "ranges": [{"min": 0, "max": 2, "color": '#ff0000"><b'}]},
    {"enabled": True, "ranges": [{"min": -1, "max": 2, "color": "#ff0000"}]},
    {"enabled": True, "ranges": [{"min": i, "max": i + 1, "color": "#ff0000"} for i in range(11)]},
])
def test_invalid_halo_is_refused(tmp_path, halo):
    assert client_for(tmp_path).put("/api/settings", json={"halo": halo}).status_code == 422
