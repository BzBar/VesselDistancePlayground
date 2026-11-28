from datetime import datetime
from pathlib import Path

import pytest

from app import db
from app.telemetry import LOCAL, TelemetryError, parse, parse_time
from test_app import client_for

MOCKUP = Path(__file__).resolve().parents[2] / "data_mockup" / "MV_NauticalStar_2026_10.csv"
HEADER = "VesselName,Time,Latitude,Longitude,Speed,Heading"
OCTET = {"content-type": "application/octet-stream"}


def csv_bytes(*rows, header=HEADER, encoding="utf-8"):
    return "\r\n".join([header, *rows]).encode(encoding)


def row(time="2026-10-01 06:00", lat="7.15", lon="100.52", speed="8", heading="45", vessel="MV A"):
    return f"{vessel},{time},{lat},{lon},{speed},{heading}"


def test_mockup_file():
    data = parse(MOCKUP.read_bytes())

    assert (data.vessel, data.month) == ("MV_NauticalStar", "2026-10")
    assert (data.rows_read, data.duplicates, data.conflicts, data.bad_coords, data.bad_time) == (94, 1, 0, 1, 0)
    assert len(data.points) == 92
    times = [p.ts for p in data.points]
    assert times == sorted(set(times))


def test_missing_columns_are_named():
    with pytest.raises(TelemetryError, match="Speed, Heading"):
        parse(b"VesselName,Time,Latitude,Longitude\nA,2026-10-01 00:00,1,1\n")


@pytest.mark.parametrize("delimiter", [",", ";", "\t"])
def test_delimiters_and_header_case(delimiter):
    text = delimiter.join([" vesselname", "TIME", "latitude", "LONGITUDE", "speed", "Heading", "Extra"])
    text += "\n" + delimiter.join(["MV A", "2026-10-01 06:00", "7.15", "100.52", "8", "45", "x"])

    assert parse(text.encode()).points[0].lon == 100.52


@pytest.mark.parametrize("encoding", ["utf-8", "utf-8-sig", "cp874"])
def test_encodings_keep_thai_names(encoding):
    data = parse(csv_bytes(row(vessel="เรือทดสอบ"), encoding=encoding))

    assert data.vessel == "เรือทดสอบ"


@pytest.mark.parametrize(
    "text",
    [
        "2026-10-01 06:30", "2026-10-01 06:30:00", "2026-10-01T06:30:00",
        "01/10/2026 06:30", "01/10/2026 06:30:00",
        "2026-09-30T23:30:00Z", "2026-09-30 23:30:00+00:00", "2026-09-30 23:30:00 +00:00",
        "30/09/2026 23:30 +0000",
    ],
)
def test_time_formats_become_utc_plus_7(text):
    assert parse_time(text) == datetime(2026, 10, 1, 6, 30, tzinfo=LOCAL)


@pytest.mark.parametrize("text", ["", "2026-10-01", "10/31/2026 06:00", "01/10/2569 06:00", "soon:ish"])
def test_unreadable_times(text):
    assert parse_time(text) is None


def test_cleaning_rules():
    data = parse(csv_bytes(
        row("2026-10-01 08:00", lat="7.3"),
        row("2026-10-01 07:00", lat="0", lon="0"),
        row("2026-10-01 07:00", lat="91"),
        row("2026-10-01 07:00", lat="nan"),
        row("2026-10-01 07:00", lon="abc"),
        row("bad"),
        row("2026-10-01 06:00", lat="7.1"),
        row("2026-10-01 06:00", lat="7.2"),
        "",
    ))

    assert [p.lat for p in data.points] == [7.1, 7.3]  # sorted, first duplicate wins
    assert (data.rows_read, data.bad_coords, data.bad_time, data.duplicates, data.conflicts) == (8, 4, 1, 1, 1)


@pytest.mark.parametrize(
    "text, expected",
    [("360", 0), ("0", 0), ("370", 10), ("-90", 270), ("511", None), ("", None), ("north", None)],
)
def test_heading(text, expected):
    assert parse(csv_bytes(row(heading=text))).points[0].heading == expected


@pytest.mark.parametrize(
    "rows, message",
    [
        ([row(), row(vessel="MV B")], "several vessels"),
        ([row(), row("2026-11-01 00:00")], "several months"),
        ([row(vessel="")], "VesselName is empty"),
        ([row("31.10.2026 06:00")], "31.10.2026"),
        ([], "No valid rows"),
    ],
)
def test_rejected_files(rows, message):
    with pytest.raises(TelemetryError, match=message):
        parse(csv_bytes(*rows))


def upload(client, body, **params):
    return client.post("/api/telemetry", content=body, headers=OCTET, params=params)


def test_import_persists_and_overwrite_needs_confirmation(tmp_path):
    client = client_for(tmp_path)

    first = upload(client, MOCKUP.read_bytes())
    assert first.status_code == 201
    assert first.json()["points"] == 92

    smaller = csv_bytes(row(vessel="mv_nauticalstar"))
    refused = upload(client, smaller)
    assert refused.status_code == 409
    assert refused.json()["detail"] == {"vessel": "MV_NauticalStar", "month": "2026-10"}
    assert client_for(tmp_path).get("/api/datasets").json()[0]["points"] == 92  # unchanged after restart

    assert upload(client, smaller, overwrite=True).status_code == 201
    assert [d["points"] for d in client.get("/api/datasets").json()] == [1]
    assert client.get("/api/routes").json()[0]["coords"] == [[7.15, 100.52]]


def test_failed_overwrite_keeps_old_rows(tmp_path):
    path = tmp_path / "app.db"
    db.init_db(path)
    db.save_dataset(path, parse(csv_bytes(row())), overwrite=False)
    broken = parse(csv_bytes(row()))
    broken.points.append(broken.points[0])  # violates the primary key mid-insert
    broken.spikes.append(0)

    with pytest.raises(Exception):
        db.save_dataset(path, broken, overwrite=True)

    assert db.list_datasets(path)[0]["points"] == 1


def test_bad_upload_is_explained(tmp_path):
    client = client_for(tmp_path)

    response = upload(client, b"a,b\n1,2\n")
    assert response.status_code == 422
    assert "VesselName" in response.json()["detail"]
    plain = client.post("/api/telemetry", content=MOCKUP.read_bytes(), headers={"content-type": "text/plain"})
    assert plain.status_code in (415, 422)
    assert client.get("/api/datasets").json() == []
