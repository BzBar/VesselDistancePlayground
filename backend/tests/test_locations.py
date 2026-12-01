import base64
import io
from pathlib import Path

import pytest
import shapefile
from pyproj import CRS, Transformer

from app.shapefiles import ShapefileError, read
from test_app import client_for

MOCKUP = Path(__file__).resolve().parents[2] / "data_mockup"
SQUARE = [(100.0, 7.0), (100.0, 7.1), (100.1, 7.1), (100.1, 7.0), (100.0, 7.0)]


def mockup_files(*extensions):
    return {f"locations.{e}": (MOCKUP / f"locations.{e}").read_bytes() for e in extensions or ("shp", "shx", "dbf", "prj")}


def make(rows, encoding="utf-8", prj=None, fields=("Name", "LocType", "Name_Cal"), shape_type=shapefile.POLYGON):
    """rows: [(ring or None, *attributes)]"""
    shp, shx, dbf = io.BytesIO(), io.BytesIO(), io.BytesIO()
    writer = shapefile.Writer(shp=shp, shx=shx, dbf=dbf, shapeType=shape_type, encoding=encoding)
    for field in fields:
        writer.field(field, "C", size=60)
    for ring, *attributes in rows:
        if ring is None:
            writer.null()
        elif shape_type == shapefile.POINT:
            writer.point(*ring[0])
        else:
            writer.poly([ring])
        writer.record(*attributes)
    writer.close()
    files = {"a.shp": shp.getvalue(), "a.shx": shx.getvalue(), "a.dbf": dbf.getvalue()}
    if prj:
        files["a.prj"] = prj.encode()
    return files


def unlocked(tmp_path):
    client = client_for(tmp_path)
    assert client.post("/api/admin/unlock", json={"passphrase": "changeme"}).status_code == 200
    return client


def post(client, files):
    body = {"files": [{"name": n, "data": base64.b64encode(d).decode()} for n, d in files.items()]}
    return client.post("/api/locations/shapefile", json=body)


def test_admin_stays_locked_without_the_passphrase(tmp_path):
    client = client_for(tmp_path)

    assert post(client, mockup_files()).status_code == 403
    assert client.post("/api/admin/unlock", json={"passphrase": "nope"}).status_code == 403
    assert client.post("/api/admin/unlock", json={"passphrase": "รหัส"}).status_code == 403
    assert client.get("/api/admin").json() == {"unlocked": False}


def test_passphrase_comes_from_config(tmp_path):
    (tmp_path / "data").mkdir()
    (tmp_path / "data" / "config.json").write_text('{"admin_passphrase": "เรือ"}', encoding="utf-8")
    client = client_for(tmp_path)

    assert client.post("/api/admin/unlock", json={"passphrase": "เรือ"}).status_code == 200


def test_mockup_import_persists(tmp_path):
    client = unlocked(tmp_path)

    assert post(client, mockup_files()).json() == {"imported": 4, "rejected": [], "warnings": []}

    stored = client_for(tmp_path).get("/api/locations").json()  # after a restart
    found = {s["name_cal"]: (s["name"], s["loc_type"], round(s["lat"], 4), round(s["lon"], 4)) for s in stored}
    assert found == {
        "PORT_SKL": ("Port_Songkhla", "Port", 7.21, 100.58),
        "LQ_ERW": ("LQ_Erawan", "LQ", 9.1, 101.4),
        "PLT_A": ("Platform_A", "Platform", 9.25, 101.55),
        "PLT_B": ("Platform_B", "Platform", 9.18, 101.7),
    }
    assert stored[0]["geometry"]["type"] == "Polygon"

    again = post(client, mockup_files()).json()
    assert again["imported"] == 0
    assert [r["row"] for r in again["rejected"]] == [1, 2, 3, 4]


def test_other_crs_is_reprojected():
    to_utm = Transformer.from_crs(4326, 32647, always_xy=True).transform
    ring = [to_utm(x, y) for x, y in SQUARE]
    rows, rejected, warnings = read(make([(ring, "n", "Port", "c")], prj=CRS.from_epsg(32647).to_wkt("WKT1_ESRI")))

    assert (rejected, warnings) == ([], [])
    assert rows[0][1].geometry.bounds == pytest.approx((100.0, 7.0, 100.1, 7.1), abs=1e-6)


def test_missing_prj_warns_only_for_lat_lon():
    rows, rejected, warnings = read(make([(SQUARE, "n", "Port", "c")]))
    assert len(rows) == 1 and "WGS 84" in warnings[0]

    metres = [(x * 6000, y * 100000) for x, y in SQUARE]
    rows, rejected, _ = read(make([(metres, "n", "Port", "c")]))
    assert rows == [] and rejected[0]["reason"] == "coordinates are not latitude/longitude"


@pytest.mark.parametrize("encoding", ["utf-8", "cp874"])
def test_thai_names_without_cpg(encoding):
    rows, _, _ = read(make([(SQUARE, "ท่าเรือ", "Port", "c")], encoding=encoding))

    assert rows[0][1].name == "ท่าเรือ"


def test_bad_rows_are_reported_and_good_rows_kept(tmp_path):
    bowtie = [(100.0, 7.0), (100.1, 7.1), (100.1, 7.0), (100.0, 7.1), (100.0, 7.0)]
    client = unlocked(tmp_path)

    result = post(client, make([
        (SQUARE, "ok", "Port", "A"),
        (SQUARE, "", "Port", "B"),
        (None, "null", "Port", "C"),
        (bowtie, "crossed", "Port", "D"),
        (SQUARE, "dup", "Port", "a"),
    ])).json()

    assert result["imported"] == 1
    assert [(r["row"], r["reason"].split(":")[0]) for r in result["rejected"]] == [
        (2, "empty Name"), (3, "not a polygon"), (4, "invalid shape"), (5, "Name_Cal 'a' already exists"),
    ]


def test_points_are_not_locations():
    rows, rejected, _ = read(make([(SQUARE, "n", "Port", "c")], shape_type=shapefile.POINT))

    assert rows == [] and rejected[0]["reason"] == "not a polygon"


@pytest.mark.parametrize(
    "files, message",
    [
        (mockup_files("shp", "dbf"), ".shx"),
        ({**mockup_files(), "other.shp": b""}, "one shapefile"),
        ({"a.shp": b"junk", "a.shx": b"junk", "a.dbf": b"junk"}, "Cannot read"),
        (make([(SQUARE, "n", "t")], fields=("Name", "LocType")), "Name_Cal"),
        (make([(SQUARE, "n", "Port", "c")], prj="nonsense"), ".prj"),
    ],
)
def test_unusable_uploads(files, message):
    with pytest.raises(ShapefileError, match=message):
        read(files)


def test_reshaping_moves_the_stored_centroid(tmp_path):
    client = unlocked(tmp_path)
    body = {"name": "n", "loc_type": "Port", "name_cal": "c", "geometry": {"type": "Polygon", "coordinates": [SQUARE]}}
    location_id = client.post("/api/locations", json=body).json()["id"]
    wider = [(100.0, 7.0), (100.0, 7.1), (100.3, 7.1), (100.3, 7.0), (100.0, 7.0)]

    body["geometry"] = {"type": "Polygon", "coordinates": [wider]}
    assert client.put(f"/api/locations/{location_id}", json=body).status_code == 200

    stored = client.get("/api/locations").json()[0]
    assert (stored["lat"], stored["lon"]) == pytest.approx((7.05, 100.15))
