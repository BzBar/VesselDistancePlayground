from app.overlaps import find_overlaps
from test_app import client_for
from test_locations import unlocked


def square(west, south, size=1.0):
    ring = [[west, south], [west + size, south], [west + size, south + size], [west, south + size], [west, south]]
    return {"type": "Polygon", "coordinates": [ring]}


def body(name_cal, geometry, name="n", loc_type="Port"):
    return {"name": name, "loc_type": loc_type, "name_cal": name_cal, "geometry": geometry}


def rows(*geometries):
    return [{"id": i, "name_cal": f"L{i}", "geometry": g} for i, g in enumerate(geometries, start=1)]


def test_area_overlap_is_found_once():
    found = find_overlaps(rows(square(100, 7), square(100.5, 7.5), square(110, 7)))

    assert [(o["ids"], o["names"]) for o in found] == [([1, 2], ["L1", "L2"])]
    assert found[0]["geometry"]["type"] == "MultiPolygon"


def test_touching_edges_and_corners_are_not_overlaps():
    assert find_overlaps(rows(square(100, 7), square(101, 7), square(101, 8))) == []


def test_containment_is_an_overlap():
    assert len(find_overlaps(rows(square(100, 7), square(100.2, 7.2, 0.1)))) == 1


def test_create_edit_and_overlap_through_the_api(tmp_path):
    client = unlocked(tmp_path)
    first = client.post("/api/locations", json=body("A", square(100, 7)))
    assert first.status_code == 201
    assert client.post("/api/locations", json=body("B", square(100.5, 7.5))).status_code == 201  # still saved
    assert [o["names"] for o in client.get("/api/overlaps").json()] == [["A", "B"]]

    moved = body("A", square(90, 7), name="moved", loc_type="LQ")
    assert client.put(f"/api/locations/{first.json()['id']}", json=moved).status_code == 200

    assert client.get("/api/overlaps").json() == []
    stored = client.get("/api/locations").json()[0]
    assert (stored["name"], stored["loc_type"], stored["lat"], stored["lon"]) == ("moved", "LQ", 7.5, 90.5)


def test_invalid_input_is_refused(tmp_path):
    client = unlocked(tmp_path)
    client.post("/api/locations", json=body("A", square(100, 7)))
    other = client.post("/api/locations", json=body("B", square(105, 7))).json()["id"]
    bowtie = {"type": "Polygon", "coordinates": [[[0, 0], [1, 1], [1, 0], [0, 1], [0, 0]]]}

    def status(payload):
        return client.post("/api/locations", json=payload).status_code

    assert status(body("a", square(110, 7))) == 409
    assert client.put(f"/api/locations/{other}", json=body("A", square(105, 7))).status_code == 409
    assert client.put("/api/locations/999", json=body("Z", square(1, 1))).status_code == 404
    assert status(body("C", bowtie)) == 422
    assert status(body("C", {"type": "Point", "coordinates": [1, 1]})) == 422
    assert status(body("C", {"nonsense": True})) == 422
    assert status(body("  ", square(1, 1))) == 422
    assert status(body("C", square(500, 7))) == 422


def test_editing_requires_unlock(tmp_path):
    client = client_for(tmp_path)

    assert client.post("/api/locations", json=body("A", square(100, 7))).status_code == 403
    assert client.put("/api/locations/1", json=body("A", square(100, 7))).status_code == 403
