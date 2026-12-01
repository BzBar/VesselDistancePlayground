import pytest

from test_app import client_for
from test_telemetry import MOCKUP, upload

SYMBOL = {"vessel": "MV A", "color": "#ff0000", "shape": "arrow", "size": 40, "style": "outline"}


def test_a_symbol_survives_a_restart_and_ignores_case(tmp_path):
    client = client_for(tmp_path)
    assert client.get("/api/vessel-symbols").json() == []

    assert client.put("/api/vessel-symbols", json=SYMBOL).status_code == 204
    changed = {**SYMBOL, "vessel": "mv a", "color": None, "shape": "circle"}
    assert client.put("/api/vessel-symbols", json=changed).status_code == 204

    assert client_for(tmp_path).get("/api/vessel-symbols").json() == [changed]


@pytest.mark.parametrize("field, value", [
    ("color", 'red"/><script>'), ("color", "#fff"), ("color", "#ff0000\n"), ("shape", "star"),
    ("style", "dashed"), ("size", 15), ("size", 49), ("vessel", ""),
])
def test_unsafe_or_unknown_values_are_refused(tmp_path, field, value):
    client = client_for(tmp_path)

    assert client.put("/api/vessel-symbols", json={**SYMBOL, field: value}).status_code == 422
    assert client.get("/api/vessel-symbols").json() == []


def test_a_symbol_does_not_make_results_stale(tmp_path):
    client = client_for(tmp_path)
    upload(client, MOCKUP.read_bytes())
    assert client.post("/api/calculate", json={"mode": "Month"}).status_code == 200

    client.put("/api/vessel-symbols", json=SYMBOL)
    client.put("/api/vessel-symbols", json={**SYMBOL, "size": 20})

    assert client.get("/api/results").json()["stale"] is False
