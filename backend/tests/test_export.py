import csv
import io
import json

from test_app import client_for
from test_locations import unlocked
from test_overlaps import body, square


def test_csv_and_geojson_carry_thai_text_and_centroids(tmp_path):
    client = unlocked(tmp_path)
    client.post("/api/locations", json=body("A", square(100, 7), name="ท่าเรือ, สงขลา"))
    client.post("/api/locations", json=body("B", square(105, 7), name="=HYPERLINK(1)"))

    response = client.get("/api/export/locations.csv")
    assert response.content.startswith(b"\xef\xbb\xbf")  # Excel needs the BOM for Thai
    assert 'filename="locations.csv"' in response.headers["content-disposition"]
    table = list(csv.reader(io.StringIO(response.content.decode("utf-8-sig"))))
    assert table == [
        ["LocationName", "LocationType", "Name for calculating", "Latitude", "Longitude"],
        ["ท่าเรือ, สงขลา", "Port", "A", "7.500000", "100.500000"],
        ["'=HYPERLINK(1)", "Port", "B", "7.500000", "105.500000"],
    ]

    features = json.loads(client.get("/api/export/locations.geojson").content)["features"]
    assert features[0]["properties"] == {"Name": "ท่าเรือ, สงขลา", "LocType": "Port", "Name_Cal": "A", "Latitude": 7.5, "Longitude": 100.5}
    assert features[0]["geometry"] == square(100.0, 7.0)


def test_delete_needs_unlock_and_removes_one_row(tmp_path):
    client = unlocked(tmp_path)
    first = client.post("/api/locations", json=body("A", square(100, 7))).json()["id"]
    client.post("/api/locations", json=body("B", square(105, 7)))

    assert client_for(tmp_path).delete(f"/api/locations/{first}").status_code == 403
    assert client.delete(f"/api/locations/{first}").status_code == 204
    assert client.delete(f"/api/locations/{first}").status_code == 404
    assert [l["name_cal"] for l in client.get("/api/locations").json()] == ["B"]
