"""One service plan per asset. Preventive service never changes fault status."""
from datetime import date, timedelta


def read_service(db, devices, today):
    by_id = {device['id']: device for device in devices}
    for device in devices:
        device.update(plan=None, services=[])
    checked={r[0] for r in db.execute('SELECT equipment FROM checked_plans')}
    evidence=dict(db.execute('SELECT service,document FROM service_evidence'))
    for row in db.execute('SELECT * FROM service_plans'):
        plan = dict(row,verified=row['equipment_id'] in checked)
        days = (date.fromisoformat(plan['due_on']) - today).days
        plan['days_left'] = days
        plan['state'] = ('Overdue' if days < 0 else 'Due today' if days == 0 else
                         'Due soon' if days <= plan['remind_days'] else 'Scheduled')
        by_id[row['equipment_id']]['plan'] = plan
    for row in db.execute('SELECT * FROM service_history ORDER BY completed_on DESC, id DESC'):
        by_id[row['equipment_id']]['services'].append(dict(row,proof=evidence.get(row['id'])))


def calendar_date(raw):
    try:
        parsed = date.fromisoformat(raw)
    except (TypeError, ValueError):
        raise ValueError('Enter a valid calendar date.') from None
    if parsed.isoformat() != raw:
        raise ValueError('Use a date in YYYY-MM-DD format.')
    return parsed


def update_service(db, data, today):
    """The caller holds a write transaction for the version check and all changes."""
    device = data.get('equipment_id')
    if type(device) is not int or not db.execute('SELECT 1 FROM equipment WHERE id=?', (device,)).fetchone():
        raise ValueError('Choose an existing device.')
    current = db.execute('SELECT * FROM service_plans WHERE equipment_id=?', (device,)).fetchone()
    previous = data.get('plan_id')
    if previous is not None and type(previous) is not int:
        raise ValueError('Invalid service plan.')
    if previous != (current['id'] if current else None):
        raise ValueError('The service plan changed. Refresh and try again.')

    action = data.get('action')
    if action == 'save':
        due = calendar_date(data.get('due_on'))
        repeat = data.get('repeat_days')
        reminder = data.get('remind_days')
        if repeat is not None and (type(repeat) is not int or not 1 <= repeat <= 3650):
            raise ValueError('Repeat every 1 to 3650 days or leave blank for one service.')
        if type(reminder) is not int or not 0 <= reminder <= 365:
            raise ValueError('Choose a reminder from 0 to 365 days before service.')
    elif action in ('complete', 'cancel') and current:
        if action == 'cancel':
            db.execute('DELETE FROM service_plans WHERE equipment_id=?', (device,))
            return
        completed = calendar_date(data.get('completed_on'))
        if completed > today:
            raise ValueError('Completion cannot be in the future.')
        last = db.execute('SELECT max(completed_on) FROM service_history WHERE equipment_id=?',
                          (device,)).fetchone()[0]
        if last and completed.isoformat() < last:
            raise ValueError('Completion cannot precede the last service.')
        note = data.get('note', '')
        if not isinstance(note, str) or len(note) > 500:
            raise ValueError('Use at most 500 characters for the service note.')
        db.execute('''INSERT INTO service_history(equipment_id,due_on,completed_on,note)
                      VALUES(?,?,?,?)''', (device, current['due_on'], completed.isoformat(), note.strip()))
        repeat, reminder = current['repeat_days'], current['remind_days']
        if repeat is None:
            db.execute('DELETE FROM service_plans WHERE equipment_id=?', (device,))
            return
        due = completed + timedelta(days=repeat)
    else:
        raise ValueError('Choose a valid service action and plan.')
    db.execute('''INSERT OR REPLACE INTO service_plans(equipment_id,due_on,repeat_days,remind_days)
                  VALUES(?,?,?,?)''', (device, due.isoformat(), repeat, reminder))
