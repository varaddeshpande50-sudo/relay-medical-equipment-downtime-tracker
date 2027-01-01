"""Record checks, idle equipment, repair targets, bulk import and the on-time score.

These answer the gaps an audit usually finds: missed checks, unverified records,
unused equipment and repairs that wait without a reason.
"""
from datetime import date, datetime
import json

import dispatch
import operations
import workshop
from maintenance import calendar_date

IDLE_REASONS = ('Spare parts', 'Trained staff', 'No demand', 'Space or power', 'Other')
WAITING = ('Spare parts', 'Vendor visit', 'Trained staff', 'Approval or budget')
TARGETS = dict(High=48, Normal=168, Low=336)  # Hours. Critical uses the escalation setting.
COVERAGE = ('vendor', 'contact', 'contract', 'warranty_end', 'contract_end')
MAX_IMPORT = 300


def read_targets(db):
    row = db.execute("SELECT value FROM workspace_info WHERE key='repair_targets'").fetchone()
    return json.loads(row[0]) if row else dict(TARGETS)


def save_targets(db, data):
    targets = {key: workshop.number(data.get(key), 1, 8760) for key in TARGETS}
    db.execute("INSERT OR REPLACE INTO workspace_info VALUES('repair_targets',?)", (json.dumps(targets),))


def added(db, device):
    """Start the verification clock for a new device."""
    db.execute('INSERT INTO record_checks(equipment_id,added_on) VALUES(?,?)', (device, date.today().isoformat()))


def verify(db, data, uid):
    device = data.get('equipment_id')
    operations.active(db, device)
    db.execute('''INSERT INTO record_checks(equipment_id,verified_on,verified_by) VALUES(?,?,?)
                  ON CONFLICT(equipment_id) DO UPDATE SET verified_on=excluded.verified_on,
                  verified_by=excluded.verified_by''', (device, date.today().isoformat(), uid))


def set_idle(db, data):
    device, idle, reason = data.get('equipment_id'), data.get('idle'), data.get('reason')
    operations.active(db, device)
    if type(idle) is not bool or (idle and reason not in IDLE_REASONS):
        raise ValueError('Choose why the device is not used.')
    db.execute('DELETE FROM idle_devices WHERE equipment_id=?', (device,))
    if idle:
        db.execute('INSERT INTO idle_devices VALUES(?,?,?)', (device, reason, date.today().isoformat()))


def set_waiting(db, data):
    fault, reason = data.get('fault_id'), data.get('waiting_for')
    workshop.open_fault(db, fault)
    if reason not in ('', *WAITING):
        raise ValueError('Choose what the repair is waiting for.')
    db.execute('DELETE FROM fault_waits WHERE fault_id=?', (fault,))
    if reason:
        db.execute('INSERT INTO fault_waits VALUES(?,?)', (fault, reason))


def import_devices(db, data, add_device):
    """Add every row or none. add_device saves one device and returns its ID."""
    rows = data.get('rows')
    if not isinstance(rows, list) or not 1 <= len(rows) <= MAX_IMPORT:
        raise ValueError(f'Import 1 to {MAX_IMPORT} devices at a time.')
    for number, row in enumerate(rows, 1):
        try:
            if not isinstance(row, dict):
                raise ValueError('This row could not be read.')
            device = add_device(row)
            if any(row.get(key) for key in COVERAGE):
                dispatch.save_coverage(db, {**{key: row.get(key, '') for key in COVERAGE}, 'equipment_id': device})
            if row.get('next_service'):
                db.execute('INSERT INTO service_plans(equipment_id,due_on,remind_days) VALUES(?,?,7)',
                           (device, calendar_date(row['next_service']).isoformat()))
            if row.get('next_calibration'):
                db.execute("INSERT INTO calibrations(equipment_id,due,reminder,note) VALUES(?,?,30,'')",
                           (device, calendar_date(row['next_calibration']).isoformat()))
        except ValueError as exc:
            raise ValueError(f'Row {number}: {exc} Nothing was imported.') from None


def score(devices, first, today):
    """Of the checks that fell due from first to today, how many were done on time?

    A check that is still outstanding counts as missed, however long ago it was due.
    """
    service, calibration = dict(due=0, on_time=0), dict(due=0, on_time=0)

    def count(group, due, done):
        if (done is None and due < today) or (done is not None and first <= due <= today):
            group['due'] += 1
            group['on_time'] += done is not None and done <= due

    for device in devices:
        for entry in device['services']:
            count(service, entry['due_on'], entry['completed_on'])
        if device['plan']:
            count(service, device['plan']['due_on'], None)
        planned = None
        for entry in reversed(device['calibrations']):  # Oldest first. Each entry sets the next due date.
            if planned and entry['completed']:
                count(calibration, planned, entry['completed'])
            planned = entry['due']
        if planned:
            count(calibration, planned, None)
    return dict(maintenance=service, calibration=calibration)


def enrich(db, devices, faults, rules, beginning, now):
    targets = dict(read_targets(db), Critical=rules['hours'])
    waits = dict(db.execute('SELECT fault_id,reason FROM fault_waits'))
    checks = {row['equipment_id']: dict(row) for row in db.execute(
        '''SELECT c.*,u.name AS verifier FROM record_checks c LEFT JOIN users u ON u.id=c.verified_by''')}
    idle = {row['equipment_id']: dict(row) for row in db.execute('SELECT * FROM idle_devices')}
    today = now.date()
    for fault in faults:
        fault['waiting_for'] = None if fault['closed'] else waits.get(fault['id']) or (
            'Spare parts' if fault['stage'] == 'Waiting for parts' else None)
        late = (now - datetime.fromisoformat(fault['started_at'])).total_seconds() / 3600 - targets[fault['priority']]
        fault['late_hours'] = int(late) if not fault['closed'] and late >= 0 else None
    for device in devices:
        check = checks.get(device['id'], {})
        device['record'] = dict(added_on=check.get('added_on'), verified_on=check.get('verified_on'),
                                verifier=check.get('verifier'))
        device['idle'] = idle.get(device['id'])
        if device['idle']:
            device['idle']['days'] = (today - date.fromisoformat(device['idle']['since'])).days
    active = [d for d in devices if not d['retired_at']]
    return dict(targets=targets, scores=score(active, beginning.date().isoformat(), today.isoformat()))
