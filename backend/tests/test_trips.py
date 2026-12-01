from datetime import datetime

import pytest

from app.calculate import MODES, Track, stitch
from app.geo import distance_nm
from app.telemetry import LOCAL
from test_calculate import calculate, location, prepared

# Locations one degree apart on latitude 7; None is open sea.
NAMES = ["Port1", "A", "B", "C", "D", "Port2", "E", "F", "LQ1", "LQ2", "H", "J", "K"]
LOCATIONS = [
    location(name, 100.0 + i, "port" if name.startswith("Port") else "LQ" if name.startswith("LQ") else "Platform")
    for i, name in enumerate(NAMES)
]
SEA = 99.0


def track(stops, month="2026-10", day=1, vessel="MV A"):
    """One position per stop, an hour apart."""
    year, number = map(int, month.split("-"))
    start = int(datetime(year, number, day, tzinfo=LOCAL).timestamp())
    lons = [SEA if s is None else 100.0 + NAMES.index(s) for s in stops]
    return Track(1, vessel, month, [start + i * 3600 for i in range(len(lons))], [7.0] * len(lons), lons, [8.0] * len(lons))


def run(mode, *tracks):
    return MODES[mode](list(tracks), LOCATIONS)


def paths(routes):
    return [[r["legs"][0]["from"], *(leg["to"] for leg in r["legs"])] for r in routes]


def test_specification_example_splits_into_two_trips():
    sequence = "Port1 A B C D B C D Port2 E F Port1".split()
    routes, warnings = run("Port-Port", track(["A", None, *sequence, "E", None]))

    assert warnings == []
    assert paths(routes) == [sequence[:9], sequence[8:]]
    assert [r["unique_fk"] for r in routes] == ["Route_MV A_2026_10_Port_1", "Route_MV A_2026_10_Port_2"]
    assert routes[0]["end_ts"] == routes[1]["start_ts"]  # shared cut: nothing lost or counted twice


@pytest.mark.parametrize("mode, sequence, trip", [
    ("Port-Port", "A B C Port1 D E F E D H Port1 J K", "Port1 D E F E D H Port1"),
    ("LQ-LQ", "C LQ1 D E F E D LQ1 H J", "LQ1 D E F E D LQ1"),
])
def test_only_the_span_between_boundary_visits_is_a_route(mode, sequence, trip):
    routes, warnings = run(mode, track(sequence.split()))

    assert warnings == []
    assert paths(routes) == [trip.split()]


def test_round_trip_to_the_same_port():
    (route,), _ = run("Port-Port", track(["Port1", None, "Port1"]))

    assert paths([route]) == [["Port1", "Port1"]]
    assert (route["segmental_nm"], route["deviation_pct"]) == (0, None)
    assert route["actual_nm"] == pytest.approx(2 * distance_nm(7, 100, 7, SEA))


def test_lq_mode_uses_lq_visits_only():
    routes, _ = run("LQ-LQ", track(["Port1", "LQ1", "A", "Port2", "LQ2", "A"]))

    assert paths(routes) == [["LQ1", "A", "Port2", "LQ2"]]
    assert routes[0]["unique_fk"] == "Route_MV A_2026_10_LQ_1"


@pytest.mark.parametrize("stops", [["A", "B"], ["A", "Port1", "B"], [None]])
def test_too_few_boundary_visits_warns(stops):
    routes, warnings = run("Port-Port", track(stops))

    assert routes == []
    assert warnings == ["MV A 2026-10: fewer than two Port visits, no trip."]


def test_trip_crossing_a_month_belongs_to_the_departure_month():
    october = track(["Port1", "A", "Port2", "B"], "2026-10", day=31)
    november = track(["C", "Port1", "A", "Port2"], "2026-11", day=1, vessel="mv a")

    routes, _ = run("Port-Port", november, october)

    assert [(r["unique_fk"], r["month"]) for r in routes] == [
        ("Route_MV A_2026_10_Port_1", "2026-10"),
        ("Route_MV A_2026_10_Port_2", "2026-10"),  # left in October, arrived in November
        ("Route_MV A_2026_11_Port_1", "2026-11"),
    ]
    assert paths(routes)[1] == ["Port2", "B", "C", "Port1"]
    assert "signal_gap" in routes[1]["flags"]


def test_months_join_across_new_year_but_not_over_a_missing_month_or_vessels():
    tracks = [
        track(["A"], "2026-12"), track(["B"], "2027-01"), track(["C"], "2027-03"),
        track(["D"], "2027-04", vessel="MV B"),
    ]

    assert [(t.vessel, months, len(t.ts)) for t, months in stitch(tracks)] == [
        ("MV A", "2026-12 to 2027-01", 2), ("MV A", "2027-03", 1), ("MV B", "2027-04", 1),
    ]


def test_month_mode_never_joins_months():
    routes, _ = run("Month", track(["A", "B"], "2026-10"), track(["C", "D"], "2026-11"))

    assert [r["unique_fk"] for r in routes] == ["Route_MV A_2026_10", "Route_MV A_2026_11"]


@pytest.mark.parametrize(
    "mode, unique_fk, actual, segmental",
    [
        ("Port-Port", "Route_MV_NauticalStar_2026_10_Port_1", 286.835, 286.818),
        ("LQ-LQ", "Route_MV_NauticalStar_2026_10_LQ_1", 40.897, 40.897),
    ],
)
def test_mockup_trips_match_the_expected_values(tmp_path, mode, unique_fk, actual, segmental):
    result = calculate(prepared(tmp_path), mode).json()
    (route,) = result["routes"]

    assert (result["mode"], route["unique_fk"]) == (mode, unique_fk)
    assert (route["actual_nm"], route["segmental_nm"]) == pytest.approx((actual, segmental), abs=0.01)
