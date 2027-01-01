"""Equipment register, scheduled closures and fault workflows."""
from datetime import datetime
import sqlite3
from downtime import working_minutes
from maintenance import calendar_date

PRIORITIES = ('Critical', 'High', 'Normal', 'Low')


def migrate(db):
    for table, column, definition in (
            ('equipment','retired_at','TEXT'),
            ('faults','priority',"TEXT NOT NULL DEFAULT 'Normal'")):
        if column not in {r['name'] for r in db.execute(f'PRAGMA table_info({table})')}:
            db.execute(f'ALTER TABLE {table} ADD COLUMN {column} {definition}')


def active(db, device):
    if type(device) is not int or not db.execute(
            'SELECT 1 FROM equipment WHERE id=? AND retired_at IS NULL',(device,)).fetchone():
        raise ValueError('Choose an active device.')


def restore(db, data, stamp, note):
    device = data.get('equipment_id')
    active(db,device)
    ids = data.get('fault_ids')
    if not isinstance(ids,list) or not ids or any(type(i) is not int for i in ids):
        raise ValueError('Confirm all open reports before restoring.')
    rows = db.execute("""SELECT f.id, f.started_at, max(r.occurred_at) AS latest
        FROM faults f LEFT JOIN repairs r ON f.id=r.fault_id WHERE f.equipment_id=?
        GROUP BY f.id HAVING count(CASE WHEN r.kind='restored' THEN 1 END)=0 ORDER BY f.id""",
        (device,)).fetchall()
    if sorted(ids) != [r['id'] for r in rows]:
        raise ValueError('The open reports have changed. Refresh and review them again.')
    if any(stamp < (r['latest'] or r['started_at']) for r in rows):
        raise ValueError('Choose a time after the latest fault or repair update.')
    db.executemany("INSERT INTO repairs(fault_id,occurred_at,kind,note) VALUES(?,?,'restored',?)",
                   [(i,stamp,note) for i in ids])


def holds(db):
    return {r[0] for r in db.execute('SELECT equipment_id FROM safety_flags s JOIN faults f ON s.fault=f.id WHERE s.admin IS NULL')}


def check_hold(db,key):
    if key in holds(db):
        raise ValueError('Quarantined. Technician inspection and hospital admin clearance required.')


def block_dispatch(db,key,retiring=False):
    check_hold(db,key)
    if db.execute('SELECT 1 FROM lent_assets WHERE equipment=?',(key,)).fetchone():
        raise ValueError('Confirm the hospital loan return first.')
    if db.execute("""SELECT 1 FROM custody WHERE equipment_id=? AND returned IS NULL
                    AND (kind='Gate pass' OR ?)""",(key,retiring)).fetchone():
        raise ValueError('Confirm the outstanding equipment return first.')


def change_equipment(db,data,field,retire):
    device = data.get('equipment_id')
    active(db,device)
    if retire:
        block_dispatch(db,device,True)
        if db.execute("""SELECT 1 FROM faults f WHERE equipment_id=? AND NOT EXISTS
                         (SELECT 1 FROM repairs WHERE fault_id=f.id AND kind='restored')""",(device,)).fetchone():
            raise ValueError('Close open faults before retiring equipment.')
        db.execute('DELETE FROM service_plans WHERE equipment_id=?',(device,))
        db.execute('UPDATE equipment SET retired_at=? WHERE id=?',
                   (datetime.now().isoformat(timespec='minutes'),device))
    else:
        try:
            db.execute('UPDATE equipment SET asset_tag=?,name=?,location=? WHERE id=?',
                       (field(data,'asset_tag',30),field(data,'name',80),field(data,'location',80),device))
        except sqlite3.IntegrityError:
            raise ValueError('That asset tag already exists.') from None


def change_holiday(db,data,field):
    day = calendar_date(data.get('day')).isoformat()
    if data.get('action')=='remove':
        db.execute('DELETE FROM holidays WHERE day=?',(day,))
    elif data.get('action')=='save':
        db.execute('INSERT OR REPLACE INTO holidays VALUES(?,?)',(day,field(data,'name',80)))
    else:
        raise ValueError('Choose a holiday action.')


def reliability(intervals, beginning, now, shifts, holidays, capacity, minutes):
    """Merge incident overlap before counting outages. Only complete episodes enter MTTR."""
    episodes = []
    for start,end in sorted(intervals, key=lambda span: span[0]):
        if start > now:
            break
        if episodes and (episodes[-1][1] is None or start <= episodes[-1][1]):
            old_start, old_end = episodes[-1]
            episodes[-1] = old_start, max(old_end,end) if old_end and end else None
        else:
            episodes.append((start,end))
    started = [(a,b) for a,b in episodes if beginning<=a<=now]
    finished = [(a,b) for a,b in started if b and b<=now]
    repaired = working_minutes(finished,beginning,now,shifts,holidays=holidays)
    uptime = max(0,capacity-minutes)
    return dict(scheduled_minutes=capacity, failures=len(started),
                availability=round(100*uptime/capacity,2) if capacity else None,
                mttr=round(repaired/60/len(finished),2) if finished else None,
                mtbf=round(uptime/60/len(started),2) if started and capacity else None)
