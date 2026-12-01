from test_app import client_for
from test_locations import SQUARE, unlocked
from test_telemetry import MOCKUP, upload

AREA = [(95.0, 0.0), (95.0, 15.0), (110.0, 15.0), (110.0, 0.0), (95.0, 0.0)]  # holds the whole mockup track


def body(name_cal, ring=AREA):
    return {"name": name_cal, "loc_type": "Port", "name_cal": name_cal,
            "geometry": {"type": "Polygon", "coordinates": [ring]}}


def disable(client, location_id, value=True):
    return client.put(f"/api/locations/{location_id}/disabled", json={"disabled": value})


def test_only_an_unlocked_admin_can_disable(tmp_path):
    client = unlocked(tmp_path)
    location_id = client.post("/api/locations", json=body("A")).json()["id"]
    assert disable(client, 999).status_code == 404

    locked = client_for(tmp_path)  # restarted

    assert disable(locked, location_id).status_code == 403
    assert locked.get("/api/locations").json()[0]["disabled"] is False


def test_a_disabled_location_is_ignored_but_kept(tmp_path):
    client = unlocked(tmp_path)
    dataset = upload(client, MOCKUP.read_bytes()).json()["id"]
    first = client.post("/api/locations", json=body("A")).json()["id"]
    second = client.post("/api/locations", json=body("B", SQUARE)).json()["id"]
    assert disable(client, second).status_code == 204
    assert client.post("/api/calculate", json={"mode": "Month"}).status_code == 200  # the overlap is ignored
    assert client.get("/api/overlaps").json() == []

    assert disable(client, first).status_code == 204

    assert client.get("/api/results").json()["stale"] is True
    assert client.get(f"/api/datasets/{dataset}/spatial").json()["inside"] == 0
    assert client.post("/api/calculate", json={"mode": "Month"}).json()["routes"] == []
    (vessel,) = client.get("/api/playback", params={"day": "2026-10-02", "vessel": "MV_NauticalStar"}).json()
    assert {p[5] for p in vessel["points"]} == {None}

    # Editing does not re-enable, the Name_Cal stays taken, and exports keep every row.
    assert client.put(f"/api/locations/{first}", json=body("A2")).status_code == 200
    assert [l["disabled"] for l in client.get("/api/locations").json()] == [True, True]
    assert client.post("/api/locations", json=body("a2")).status_code == 409
    assert "A2" in client.get("/api/export/locations.csv").text
    assert len(client.get("/api/export/locations.geojson").json()["features"]) == 2

    assert disable(client, first, False).status_code == 204
    assert client.get(f"/api/datasets/{dataset}/spatial").json()["inside"] > 0
