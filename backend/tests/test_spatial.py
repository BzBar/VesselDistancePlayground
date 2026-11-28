import pytest

from app.spatial import AT_SEA, Visit, tag_points, visits
from test_locations import mockup_files, post, unlocked
from test_overlaps import square
from test_telemetry import MOCKUP, upload

A, B, N = 0, 1, AT_SEA


@pytest.mark.parametrize(
    "tags, expected",
    [
        ([A, A, N, B, B], [Visit(A, 0, 1), Visit(B, 3, 4)]),
        ([A, N, A], [Visit(A, 0, 0), Visit(A, 2, 2)]),  # left and came back
        ([A, B, A], [Visit(A, 0, 0), Visit(B, 1, 1), Visit(A, 2, 2)]),
        ([N, N], []),
        ([], []),
    ],
)
def test_visit_sequence(tags, expected):
    assert visits(tags) == expected


def test_edges_and_corners_are_inside():
    areas = [square(100, 7), square(101, 7)]
    lats = [7.5, 7.0, 7.0, 7.5, 7.5, 9.0]
    lons = [100.5, 100.0, 100.5, 101.0, 101.5, 100.5]

    assert tag_points(lats, lons, areas).tolist() == [0, 0, 0, 0, 1, AT_SEA]  # shared edge: first area
    assert tag_points(lats, lons, []).tolist() == [AT_SEA] * 6
    assert tag_points([], [], areas).tolist() == []


def test_mockup_visits_follow_polygons_and_settings(tmp_path):
    client = unlocked(tmp_path)
    dataset = upload(client, MOCKUP.read_bytes()).json()["id"]
    url = f"/api/datasets/{dataset}/spatial"
    assert client.get(url).json() == {"points": 91, "inside": 0, "visits": []}

    post(client, mockup_files())
    result = client.get(url).json()

    assert (result["points"], result["inside"]) == (91, 15)
    assert [(v["name_cal"], v["points"]) for v in result["visits"]] == [
        ("PORT_SKL", 4), ("LQ_ERW", 2), ("PLT_A", 3), ("PLT_B", 2), ("LQ_ERW", 1), ("PORT_SKL", 3),
    ]

    client.put("/api/settings", json={"exclude_spikes": False})
    assert client.get(url).json()["points"] == 92
    assert client.get("/api/datasets/999/spatial").status_code == 404
