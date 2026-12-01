"""Ticket 19: optional text columns shown for a position in playback."""

import json

import pytest

from app import db
from test_app import client_for
from test_playback import day
from test_telemetry import HEADER, OCTET, csv_bytes, row

OWN = HEADER + ",Cargo,Captain Name"


def send(client, body, extra=None):
    params = {} if extra is None else {"extra": extra if isinstance(extra, str) else json.dumps(extra)}
    return client.post("/api/telemetry", content=body, headers=OCTET, params=params)


def test_chosen_columns_come_back_with_each_position(tmp_path):
    client = client_for(tmp_path)
    body = csv_bytes(row("2026-10-01 06:00") + ", ปูน ,Somchai", row("2026-10-01 07:00") + ",", header=OWN)

    assert send(client, body, ["captain name", "Cargo"]).status_code == 201

    (vessel,) = day(client, "2026-10-01", "MV A")
    assert [p[5:] for p in vessel["points"]] == [
        [None, {"Captain Name": "Somchai", "Cargo": "ปูน"}],
        [None, {"Captain Name": "", "Cargo": ""}],
    ]


def test_months_may_have_different_columns(tmp_path):
    client = client_for(tmp_path)
    send(client, csv_bytes(row("2026-10-31 23:00") + ",sand,x", header=OWN), ["Cargo"])
    send(client, csv_bytes(row("2026-11-01 01:00")))

    (vessel,) = day(client, "2026-10-31", "MV A")

    assert [p[6:] for p in vessel["points"]] == [[{"Cargo": "sand"}], []]


def test_nothing_is_stored_or_sent_when_none_is_chosen(tmp_path):
    client = client_for(tmp_path)
    send(client, csv_bytes(row() + ",sand,x", header=OWN), [])

    (vessel,) = day(client, "2026-10-01", "MV A")

    assert len(vessel["points"][0]) == 6
    with db.connect(tmp_path / "data" / "app.db") as connection:
        assert connection.execute("SELECT extra FROM points").fetchall() == [(None,)]
        assert connection.execute("SELECT extra_columns FROM datasets").fetchall() == [(None,)]


@pytest.mark.parametrize(
    "extra, message",
    [
        ("{", "not valid"),
        ('{"a": "b"}', "not valid"),
        ("[3]", "not valid"),
        (["nope"], "No column named 'nope'"),
        ([""], "No column named ''"),
        (["Speed"], "used twice"),
        (["Cargo", "cargo"], "used twice"),
    ],
)
def test_bad_extra_columns_are_refused(tmp_path, extra, message):
    client = client_for(tmp_path)

    response = send(client, csv_bytes(row() + ",sand,x", header=OWN + ","), extra)

    assert response.status_code == 422 and message in response.json()["detail"]
    assert client.get("/api/datasets").json() == []
