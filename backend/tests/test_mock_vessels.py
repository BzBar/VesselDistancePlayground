"""The extra mockup vessels (see tickets/00-mockup-expected.md). Never runs the generator."""

import pytest

from app.telemetry import parse
from test_calculate import calculate
from test_locations import MOCKUP, mockup_files, post, unlocked
from test_telemetry import OCTET

FILES = [
    "MV_SeaSwift_2026_10.csv", "MV_CrewRunner_2026_10.csv",
    "MV_GulfTrader_2026_10.csv", "MV_GulfTrader_2026_11.csv",
]


@pytest.mark.parametrize("name", FILES)
def test_file_is_clean_and_reports_every_ten_minutes(name):
    data = parse((MOCKUP / name).read_bytes())

    assert (data.duplicates, data.bad_coords, data.bad_time, data.gaps) == (0, 0, 0, 0)
    assert len(data.points) == data.rows_read
    assert {b.ts - a.ts for a, b in zip(data.points, data.points[1:])} == {600}
    assert max(p.speed for p in data.points) < 15


def routes_of(client, mode):
    return {r["unique_fk"].removeprefix("Route_MV_"): r for r in calculate(client, mode).json()["routes"]}


# unique_fk without "Route_MV_": (visits, actual Nm, segmental Nm)
EXPECTED = {
    "Month": {
        "CrewRunner_2026_10": ("LQ_ERW PLT_A LQ_ERW PLT_B LQ_ERW PLT_A PLT_B LQ_ERW PLT_B LQ_ERW", 164.228, 139.893),
        "GulfTrader_2026_10": ("PORT_SKL LQ_ERW PLT_A LQ_ERW", 155.377, 148.218),
        "GulfTrader_2026_11": ("PORT_SKL PLT_B LQ_ERW PORT_SKL", 325.945, 276.599),
        "SeaSwift_2026_10": ("PORT_SKL PLT_A PLT_B PORT_SKL PLT_A PLT_B PORT_SKL PLT_A PLT_B PORT_SKL", 990.304, 839.511),
    },
    "Port-Port": {
        "GulfTrader_2026_10_Port_1": ("PORT_SKL LQ_ERW PLT_A LQ_ERW PORT_SKL", 293.781, 271.178),
        "GulfTrader_2026_11_Port_1": ("PORT_SKL PLT_B LQ_ERW PORT_SKL", 325.945, 276.599),
        "SeaSwift_2026_10_Port_1": ("PORT_SKL PLT_A PLT_B PORT_SKL", 287.732, 279.837),
        "SeaSwift_2026_10_Port_2": ("PORT_SKL PLT_A PLT_B PORT_SKL", 321.069, 279.837),
        "SeaSwift_2026_10_Port_3": ("PORT_SKL PLT_A PLT_B PORT_SKL", 381.503, 279.837),
    },
    "LQ-LQ": {
        "CrewRunner_2026_10_LQ_1": ("LQ_ERW PLT_A LQ_ERW", 26.055, 25.257),
        "CrewRunner_2026_10_LQ_2": ("LQ_ERW PLT_B LQ_ERW", 42.638, 36.869),
        "CrewRunner_2026_10_LQ_3": ("LQ_ERW PLT_A PLT_B LQ_ERW", 57.530, 40.897),
        "CrewRunner_2026_10_LQ_4": ("LQ_ERW PLT_B LQ_ERW", 38.004, 36.869),
        "GulfTrader_2026_10_LQ_1": ("LQ_ERW PLT_A LQ_ERW", 29.445, 25.257),
        "GulfTrader_2026_10_LQ_2": ("LQ_ERW PORT_SKL PLT_B LQ_ERW", 338.430, 276.599),
    },
}

def test_modes_give_the_expected_routes(tmp_path):
    client = unlocked(tmp_path)
    post(client, mockup_files())
    for name in FILES:
        imported = client.post("/api/telemetry", content=(MOCKUP / name).read_bytes(), headers=OCTET).json()
        assert (imported["spikes"], imported["retained"]) == (0, imported["rows_read"])

    percents = []
    for mode, expected in EXPECTED.items():
        routes = routes_of(client, mode)
        assert sorted(routes) == sorted(expected)
        for key, (visits, actual, segmental) in expected.items():
            route = routes[key]
            assert [route["legs"][0]["from"], *(leg["to"] for leg in route["legs"])] == visits.split()
            assert (route["actual_nm"], route["segmental_nm"]) == pytest.approx((actual, segmental), abs=0.01)
            assert route["actual_nm"] > route["segmental_nm"]
            percents.append(route["deviation_pct"])
    # Every colour of the Summary table: normal, amber (over 10%) and red (over 25%).
    assert any(p <= 10 for p in percents) and any(10 < p <= 25 for p in percents) and any(p > 25 for p in percents)
