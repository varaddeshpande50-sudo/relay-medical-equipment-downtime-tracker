"""Persist weekly shifts and correct timestamps inside a caller-owned transaction."""
import json
from datetime import date, datetime, time
from maintenance import calendar_date

from downtime import DEFAULT_SHIFTS


def default_week():
    return [[clock.strftime('%H:%M') for clock in DEFAULT_SHIFTS[day]]
            if day in DEFAULT_SHIFTS else None for day in range(7)]


def baseline(db):
    row = db.execute("SELECT value FROM workspace_info WHERE key='weekly_shifts'").fetchone()
    return json.loads(row[0]) if row else default_week()


def read_week(db, on=None):
    day = (on or date.today()).isoformat()
    row = db.execute('SELECT week FROM clinic_hours WHERE effective_on<=? ORDER BY effective_on DESC LIMIT 1',
                     (day,)).fetchone()
    return json.loads(row[0]) if row else baseline(db)


def versions(db):
    return [dict(effective_on=day, week=json.loads(week))
            for day, week in db.execute('SELECT effective_on, week FROM clinic_hours ORDER BY effective_on')]


def calendar_shifts(db, changes):
    from bisect import bisect_right
    days = [date.fromisoformat(v['effective_on']) for v in changes]
    plans = [parse_week(baseline(db))] + [parse_week(v['week']) for v in changes]
    return lambda day: plans[bisect_right(days, day)].get(day.weekday())


def parse_week(week):
    if not isinstance(week, list) or len(week) != 7:
        raise ValueError('Supply one entry per weekday, Monday through Sunday.')
    shifts = {}
    for day, pair in enumerate(week):
        if pair is None:
            continue
        if not isinstance(pair, list) or len(pair) != 2:
            raise ValueError('Each open day needs an opening and closing time.')
        for value in pair:
            if not isinstance(value, str) or len(value) != 5:
                raise ValueError('Use 24-hour times such as 09:00.')
        try:
            opening, closing = (time.fromisoformat(value) for value in pair)
        except ValueError:
            raise ValueError('Use 24-hour times such as 09:00.') from None
        if [value.strftime('%H:%M') for value in (opening, closing)] != pair or closing <= opening:
            raise ValueError('Each shift must start and finish on the same day, in order.')
        shifts[day] = opening, closing
    return shifts


def save_week(db, data):
    week = data.get('week')
    parse_week(week)
    effective = calendar_date(data.get('effective_on', date.today().isoformat()))
    if data.get('previous') != read_week(db) or data.get('versions', []) != versions(db):
        raise ValueError('The schedule changed. Reload the page and try again.')
    db.execute('INSERT OR REPLACE INTO clinic_hours(effective_on,week) VALUES(?,?)',
               (effective.isoformat(), json.dumps(week)))


def correct_time(db, data, stamp, reason):
    fault_id = data.get('fault_id')
    repair_id = data.get('repair_id')
    if type(fault_id) is not int or (repair_id is not None and type(repair_id) is not int):
        raise ValueError('Choose a valid event.')
    fault = db.execute('SELECT f.started_at FROM faults f JOIN equipment e ON e.id=f.equipment_id '
                       'WHERE f.id=? AND e.retired_at IS NULL', (fault_id,)).fetchone()
    if not fault:
        raise ValueError('Choose a fault on an active device.')
    # ID order is entry order. New repair entries must follow previous entries in time.
    updates = db.execute('SELECT id,occurred_at FROM repairs WHERE fault_id=? ORDER BY id',
                         (fault_id,)).fetchall()
    ids = [None] + [row['id'] for row in updates]
    times = [fault['started_at']] + [row['occurred_at'] for row in updates]
    if repair_id not in ids:
        raise ValueError('This repair does not belong to the selected fault.')
    index = ids.index(repair_id)
    old = times[index]
    if data.get('previous') != old:
        raise ValueError('The event changed. Reload the page and check its current time.')
    if old == stamp:
        raise ValueError('Choose a different timestamp.')
    times[index] = stamp
    if times != sorted(times):
        raise ValueError('The fault and its repair updates must stay in chronological order.')
    if repair_id is None:
        db.execute('UPDATE faults SET started_at=? WHERE id=?', (stamp, fault_id))
    else:
        db.execute('UPDATE repairs SET occurred_at=? WHERE id=?', (stamp, repair_id))
    db.execute('''INSERT INTO time_corrections
                  (fault_id,repair_id,old_time,new_time,reason,changed_at) VALUES(?,?,?,?,?,?)''',
               (fault_id, repair_id, old, stamp, reason, datetime.now().isoformat(timespec='seconds')))
