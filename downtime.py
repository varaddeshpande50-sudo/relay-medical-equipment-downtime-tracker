"""Count lost minutes on the clinic's weekly working calendar."""
from datetime import datetime, time, timedelta

WORKDAYS = {0, 1, 2, 3, 4}  # Monday is 0 in Python.
OPEN = time(9)
CLOSE = time(17)
DEFAULT_SHIFTS = {day: (OPEN, CLOSE) for day in WORKDAYS}


def merged_intervals(reports, beginning, as_of):
    """Clip to [beginning, as_of), then unite overlapping device reports."""
    intervals = []
    for start, end in reports:
        start = max(start, beginning)
        end = min(end or as_of, as_of)
        if start < end:
            intervals.append((start, end))

    merged = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            previous_start, previous_end = merged[-1]
            merged[-1] = previous_start, max(previous_end, end)
        else:
            merged.append((start, end))
    return merged


def working_minutes(reports, beginning, as_of, shifts=None, daily=None, holidays=()):
    """Optionally add the same merged minutes to fleet totals keyed by calendar date."""
    if shifts is None:
        shifts = DEFAULT_SHIFTS
    seconds = 0
    for start, end in merged_intervals(reports, beginning, as_of):
        day = start.date()
        while day <= end.date():
            shift = shifts(day) if callable(shifts) else shifts.get(day.weekday())
            if day not in holidays and shift:
                opening, closing = shift
                left = max(start, datetime.combine(day, opening))
                right = min(end, datetime.combine(day, closing))
                if right > left:
                    before = int(seconds // 60)
                    seconds += (right - left).total_seconds()
                    if daily is not None:
                        daily[day] += int(seconds // 60) - before
            day += timedelta(days=1)
    return int(seconds // 60)
