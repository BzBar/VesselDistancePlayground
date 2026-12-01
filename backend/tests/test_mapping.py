"""Ticket 18: column mapping and date formats."""

import base64
import json
from datetime import datetime

import pytest

from app.shapefiles import ShapefileError, read
from app.telemetry import LOCAL, TelemetryError, parse, parse_time, preview, time_layouts
from test_app import client_for
from test_locations import SQUARE, make, post, unlocked
from test_telemetry import OCTET, csv_bytes, row

OWN = "Ship,GPS Time,Lat,Lng,SOG,COG"
MAPPING = {"VesselName": "Ship", "Time": "GPS Time", "Latitude": "Lat", "Longitude": "Lng", "Speed": "SOG", "Heading": "COG"}
SIX_THIRTY = datetime(2026, 10, 1, 6, 30, tzinfo=LOCAL)


@pytest.mark.parametrize(
    "date_format, pattern, text",
    [
        ("dmy", "", "01/10/2026 06:30:00"),
        ("mdy", "", "10/01/2026 06:30:00"),
        ("mdy", "", "09/30/2026 23:30 +0000"),
        ("iso", "", "2026-10-01 06:30"),
        ("iso", "", "2026-09-30T23:30:00Z"),
        ("custom", "DD-MMM-YYYY HH:mm:ss", "01-Oct-2026 06:30:00"),
        ("custom", "YYYYMMDDTHHmm", "20261001T0630"),
        ("custom", "MM.DD.YYYY hh:mm A", "10.01.2026 06:30 AM"),
        ("custom", "DD.MM.YYYY HH:mm", "30.09.2026 23:30Z"),
    ],
)
def test_date_formats(date_format, pattern, text):
    assert parse_time(text, date_format, time_layouts(date_format, pattern)) == SIX_THIRTY


@pytest.mark.parametrize(
    "date_format, pattern, text",
    [
        ("dmy", "", "10/31/2026 06:00"),
        ("mdy", "", "31/10/2026 06:00"),
        ("iso", "", "01/10/2026 06:00"),
        ("mdy", "", "10/01/2569 06:00"),
        ("custom", "DD-MMM-YYYY HH:mm", "01-Oct-2569 06:00"),
    ],
)
def test_date_format_refuses_what_does_not_fit(date_format, pattern, text):
    assert parse_time(text, date_format, time_layouts(date_format, pattern)) is None


@pytest.mark.parametrize(
    "pattern",
    ["", "DD-MM-YY HH:mm", "DD/MM/YYYY", "HH:mm", "DD/MM/YYYY hh:mm", "DD/MM/YYYY HH:mm A",
     "DD/DD/YYYY HH:mm", "DD/MM/YYYY HH:mm x", "DD/MM/YYYY HH:mm" + "-" * 60],
)
def test_bad_patterns_are_explained(pattern):
    with pytest.raises(TelemetryError, match="[Pp]attern"):
        time_layouts("custom", pattern)


def test_unknown_date_format_is_refused():
    with pytest.raises(TelemetryError, match="date format"):
        time_layouts("ydm", "")


def test_parse_with_a_mapping():
    data = parse(csv_bytes(row("10/01/2026 06:30"), header=OWN), MAPPING, "mdy")

    assert (data.vessel, data.month, data.points[0].lon) == ("MV A", "2026-10", 100.52)


@pytest.mark.parametrize(
    "mapping, message",
    [
        ({**MAPPING, "Speed": "nope"}, "No column named 'nope'"),
        ({**MAPPING, "Depth": "SOG"}, "Unknown field"),
        ({**MAPPING, "Speed": "COG"}, "used twice"),
        ({k: v for k, v in MAPPING.items() if k != "Speed"}, "Missing column.*Speed"),
    ],
)
def test_bad_mapping_is_refused(mapping, message):
    with pytest.raises(TelemetryError, match=message):
        parse(csv_bytes(row(), header=OWN), mapping)


def test_preview_auto_matches_case_insensitively_and_counts_failures():
    body = csv_bytes(
        row("01/10/2026 06:00"), row("02/10/2026 06:00"), row("soon"),
        header="vesselname,TIME,Latitude,Lng,Speed,Heading",
    )

    found = preview(body)

    assert found["headers"] == ["vesselname", "TIME", "Latitude", "Lng", "Speed", "Heading"]
    assert found["mapping"] == {"VesselName": "vesselname", "Time": "TIME", "Latitude": "Latitude",
                                "Speed": "Speed", "Heading": "Heading"}
    assert found["rows"][0][1] == "01/10/2026 06:00"
    assert found["samples"][0] == {"text": "01/10/2026 06:00", "parsed": "01 Oct 2026 06:00:00"}
    assert found["samples"][2] == {"text": "soon", "parsed": None}
    assert (found["rows_read"], found["bad_time"], found["first_bad_time"]) == (3, 1, "soon")
    assert "DD/MM/YYYY" in found["note"]


@pytest.mark.parametrize(
    "times, date_format",
    [(["01/10/2026 06:00", "13/10/2026 06:00"], "auto"), (["01/10/2026 06:00"], "dmy"), (["2026-10-01 06:00"], "auto")],
)
def test_preview_has_no_order_note_unless_auto_has_to_guess(times, date_format):
    assert preview(csv_bytes(*map(row, times)), date_format=date_format)["note"] == ""


def test_preview_counts_the_whole_file_but_samples_five_rows():
    found = preview(csv_bytes(*[row(f"10/{day:02}/2026 06:00") for day in range(1, 21)]), date_format="dmy")

    assert (len(found["rows"]), len(found["samples"]), found["rows_read"], found["bad_time"]) == (5, 5, 20, 8)


def test_preview_and_import_endpoints(tmp_path):
    client = client_for(tmp_path)
    body = csv_bytes(row("10/01/2026 06:30"), header=OWN)
    params = {"mapping": json.dumps(MAPPING), "date_format": "mdy"}

    first = client.post("/api/telemetry/preview", content=body, headers=OCTET)
    assert first.status_code == 200 and first.json()["mapping"] == {}
    shown = client.post("/api/telemetry/preview", content=body, headers=OCTET, params=params)
    assert shown.json()["samples"][0]["parsed"] == "01 Oct 2026 06:30:00"
    assert client.get("/api/datasets").json() == []  # a preview stores nothing

    imported = client.post("/api/telemetry", content=body, headers=OCTET, params=params)
    assert imported.status_code == 201 and imported.json()["month"] == "2026-10"
    assert client.post("/api/telemetry", content=body, headers=OCTET, params=params).status_code == 409


@pytest.mark.parametrize("path", ["/api/telemetry", "/api/telemetry/preview"])
@pytest.mark.parametrize(
    "params",
    [{"mapping": "{"}, {"mapping": "[1]"}, {"mapping": '{"Time": 3}'}, {"mapping": '{"Time": "nope"}'},
     {"date_format": "ydm"}, {"date_format": "custom", "pattern": "%Y"}],
)
def test_bad_input_is_refused_by_the_server(tmp_path, path, params):
    client = client_for(tmp_path)

    assert client.post(path, content=csv_bytes(row()), headers=OCTET, params=params).status_code == 422
    assert client.get("/api/datasets").json() == []


def test_preview_needs_the_octet_stream_type(tmp_path):
    plain = client_for(tmp_path).post("/api/telemetry/preview", content=csv_bytes(row()), headers={"content-type": "text/plain"})

    assert plain.status_code in (415, 422)


FIELDS = ("TITLE", "KIND", "CODE")


def test_shapefile_mapping_may_use_one_field_twice():
    files = make([(SQUARE, "Songkhla", "Port", "SKL")], fields=FIELDS)

    rows, rejected, _ = read(files, {"Name": "CODE", "LocType": "kind", "Name_Cal": "CODE"})

    location = rows[0][1]
    assert rejected == [] and (location.name, location.loc_type, location.name_cal) == ("SKL", "Port", "SKL")


@pytest.mark.parametrize(
    "mapping, message",
    [
        ({"Name": "nope", "LocType": "KIND", "Name_Cal": "CODE"}, "No field named 'nope'"),
        ({"Name": "TITLE", "LocType": "KIND"}, "Missing attribute.*Name_Cal"),
        ({"Name": "TITLE", "LocType": "KIND", "Name_Cal": "CODE", "X": "CODE"}, "Unknown"),
    ],
)
def test_shapefile_bad_mapping(mapping, message):
    with pytest.raises(ShapefileError, match=message):
        read(make([(SQUARE, "a", "b", "c")], fields=FIELDS), mapping)


def shapefile_body(files, **extra):
    return {"files": [{"name": n, "data": base64.b64encode(d).decode()} for n, d in files.items()], **extra}


def test_shapefile_preview_and_import_endpoints(tmp_path):
    files = make([(SQUARE, "Songkhla", "Port", "SKL")], fields=("name", "KIND", "CODE"))
    locked = client_for(tmp_path)
    assert locked.post("/api/locations/shapefile/preview", json=shapefile_body(files)).status_code == 403

    client = unlocked(tmp_path)
    found = client.post("/api/locations/shapefile/preview", json=shapefile_body(files)).json()
    assert found == {"headers": ["name", "KIND", "CODE"], "mapping": {"Name": "name"}, "rows": [["Songkhla", "Port", "SKL"]]}
    assert client.get("/api/locations").json() == []

    mapping = {"Name": "name", "LocType": "KIND", "Name_Cal": "CODE"}
    report = client.post("/api/locations/shapefile", json=shapefile_body(files, mapping=mapping))
    assert report.json()["imported"] == 1
    assert client.get("/api/locations").json()[0]["name_cal"] == "SKL"
    assert post(client, files).status_code == 422  # without a mapping the standard names are required
