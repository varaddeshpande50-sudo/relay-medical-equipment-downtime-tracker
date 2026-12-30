"""Persist weekly shifts and correct timestamps inside a caller-owned transaction."""
import json
from datetime import datetime, time

from downtime import DEFAULT_SHIFTS


def default_week():
    return [[clock.strftime('%H:%M') for clock in DEFAULT_SHIFTS[day]]
            if day in DEFAULT_SHIFTS else None for day in range(7)]


def read_week(db):
    row = db.execute("SELECT value FROM workspace_info WHERE key='weekly_shifts'").fetchone()
    return json.loads(row[0]) if row else default_week()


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
    if data.get('previous') != read_week(db):
        raise ValueError('The schedule changed. Reload the page and try again.')
    db.execute("INSERT OR REPLACE INTO workspace_info(key,value) VALUES('weekly_shifts',?)",
               (json.dumps(week),))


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
