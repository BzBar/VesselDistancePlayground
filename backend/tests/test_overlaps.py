import json

import pytest
from shapely.geometry import mapping, shape

from app.overlaps import find_overlaps, resolve_overlaps
from app.shapefiles import geometry_problem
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


def box(west, south, east, north):
    ring = [[west, south], [east, south], [east, north], [west, north], [west, south]]
    return {"type": "Polygon", "coordinates": [ring]}


def resolved(*geometries):
    """(pairs, locations as they would be after saving and reloading)."""
    before = rows(*geometries)
    pairs, changes = resolve_overlaps(before)
    after = [{**r, "geometry": json.loads(json.dumps(mapping(changes[r["id"]])))} if r["id"] in changes else r for r in before]
    assert all(geometry_problem(g) is None for g in changes.values())
    return pairs, after


def test_a_simple_overlap_is_cut_straight_into_equal_halves():
    pairs, after = resolved(box(100, 7, 100.2, 7.2), box(100.1, 7, 100.3, 7.2))

    (pair,) = pairs
    assert (pair["ids"], pair["method"], pair["reason"]) == ([1, 2], "straight", None)
    assert pair["shares"] == pytest.approx([50, 50], abs=0.1)
    assert find_overlaps(after) == []
    assert shape(after[0]["geometry"]).bounds[2] == pytest.approx(100.15, abs=1e-4)
    assert shape(after[1]["geometry"]).bounds[0] == pytest.approx(100.15, abs=1e-4)


@pytest.mark.parametrize("first, second", [
    (box(100, 7, 100.4, 7.1), box(100.18, 6.9, 100.22, 7.12)),  # a narrow bar pokes through a wide area
    (box(100, 7.1, 100.3, 7.2), box(100.1, 7, 100.2, 7.3)),  # crossing boxes with one centre
])
def test_a_split_into_detached_parts_is_left_for_manual_editing(first, second):
    pairs, changes = resolve_overlaps(rows(first, second))

    assert changes == {}
    assert [(p["method"], p["shares"]) for p in pairs] == [(None, None)]
    assert "separate parts" in pairs[0]["reason"]


def test_containment_is_left_for_manual_editing():
    pairs, changes = resolve_overlaps(rows(square(100, 7), square(100.2, 7.2, 0.1)))

    assert changes == {}
    assert [(p["ids"], p["method"], p["shares"]) for p in pairs] == [([1, 2], None, None)]
    assert "inside" in pairs[0]["reason"]


def test_three_way_overlaps_end_clean():
    pairs, after = resolved(box(100, 7, 100.2, 7.2), box(100.1, 7.03, 100.3, 7.23), box(100.05, 7.12, 100.25, 7.32))

    assert all(p["method"] for p in pairs)
    assert find_overlaps(after) == []


def test_preview_then_apply(tmp_path):
    client = unlocked(tmp_path)
    for name, geometry in (("A", box(100, 7, 100.2, 7.2)), ("B", box(100.1, 7, 100.3, 7.2)), ("Off", box(100, 7, 100.3, 7.2))):
        client.post("/api/locations", json=body(name, geometry))
    off = next(l for l in client.get("/api/locations").json() if l["name_cal"] == "Off")
    client.put(f"/api/locations/{off['id']}/disabled", json={"disabled": True})
    before = client.get("/api/locations").json()

    preview = client.get("/api/overlaps/resolution").json()
    assert [p["names"] for p in preview["pairs"]] == [["A", "B"]]
    assert len(preview["changes"]) == 2
    assert client.get("/api/locations").json() == before  # nothing saved yet

    assert client.post("/api/overlaps/resolution", json={"revision": preview["revision"]}).status_code == 204

    a, b, kept = client.get("/api/locations").json()
    assert client.get("/api/overlaps").json() == []
    assert (a["lon"], b["lon"]) == pytest.approx((100.075, 100.225), abs=1e-4)
    assert kept == before[2]


def test_a_stale_preview_is_not_applied(tmp_path):
    client = unlocked(tmp_path)
    client.post("/api/locations", json=body("A", box(100, 7, 100.2, 7.2)))
    client.post("/api/locations", json=body("B", box(100.1, 7, 100.3, 7.2)))
    revision = client.get("/api/overlaps/resolution").json()["revision"]
    client.post("/api/locations", json=body("C", box(105, 7, 106, 8)))
    before = client.get("/api/locations").json()

    assert client.post("/api/overlaps/resolution", json={"revision": revision}).status_code == 409
    assert client.get("/api/locations").json() == before


def test_resolving_requires_unlock(tmp_path):
    client = client_for(tmp_path)

    assert client.get("/api/overlaps/resolution").status_code == 403
    assert client.post("/api/overlaps/resolution", json={"revision": 0}).status_code == 403


def test_a_diagonal_cut_still_halves_a_large_overlap():
    pairs, _ = resolved(box(101, 9, 101.2, 9.2), box(101.12, 9.03, 101.32, 9.23))

    assert pairs[0]["shares"] == [50.0, 50.0]


def test_the_equidistant_line_is_used_when_only_the_straight_cut_would_leave_fragments():
    def polygon(*points):
        return {"type": "Polygon", "coordinates": [[list(p) for p in (*points, points[0])]]}

    pairs, after = resolved(
        polygon((100.5, 7.4), (100.2, 7.1), (100.4, 7.5)),
        polygon((100.3, 7.2), (100.4, 7.3), (100.4, 7.4), (100, 7.5)),
    )

    assert pairs[0]["method"] == "equidistant"
    assert sum(pairs[0]["shares"]) == pytest.approx(100, abs=0.1)
    assert find_overlaps(after) == []
