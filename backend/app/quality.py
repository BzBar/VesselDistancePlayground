"""Spike and signal-gap detection on time-ordered, unique-timestamp points."""

from .geo import distance_nm, step_distances_nm

MAX_KNOTS = 50.0
GAP_SECONDS = 2 * 3600
REPORTED, IMPLIED = 1, 2  # bit flags


def flag_spikes(ts: list[int], lats: list[float], lons: list[float], speeds: list) -> list[int]:
    """Flag each point: reported speed over the limit and/or an impossible jump
    from the last accepted point."""
    count = len(ts)
    steps = step_distances_nm(lats, lons)
    flags = [REPORTED if s is not None and s > MAX_KNOTS else 0 for s in speeds]

    def too_fast(a: int, b: int) -> bool:
        nm = steps[a] if b == a + 1 else distance_nm(lats[a], lons[a], lats[b], lons[b])
        return nm * 3600 > MAX_KNOTS * (ts[b] - ts[a])

    candidates = [i for i in range(count) if not flags[i]]

    def chain_end(start: int) -> int:
        """Index in candidates just past the run of mutually reachable points."""
        end = start + 1
        while end < len(candidates) and not too_fast(candidates[end - 1], candidates[end]):
            end += 1
        return end

    # A bad first fix must not reject everything after it: drop a leading run that is
    # shorter than the run after it, unless the track returns to it afterwards.
    start = 0
    while start < len(candidates):
        first = chain_end(start)
        if first == len(candidates):
            break
        second = chain_end(first)
        returns = second < len(candidates) and not too_fast(candidates[first - 1], candidates[second])
        if second - first <= first - start or returns:
            break
        for i in candidates[start:first]:
            flags[i] |= IMPLIED
        start = first

    last = None
    for i in range(count):
        if flags[i] & IMPLIED:
            continue
        if last is not None and too_fast(last, i):
            flags[i] |= IMPLIED
        elif not flags[i]:
            last = i
    return flags


def signal_gaps(ts: list[int]) -> tuple[int, int]:
    """(number of gaps over two hours, longest of them in seconds)."""
    gaps = [b - a for a, b in zip(ts, ts[1:]) if b - a > GAP_SECONDS]
    return len(gaps), max(gaps, default=0)
