"""Fault ownership, coverage and per-repair expenses."""
from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal
import json
import re

from maintenance import calendar_date
from operations import active


def policy(db):
    row = db.execute("SELECT value FROM workspace_info WHERE key='escalation'").fetchone()
    return json.loads(row[0]) if row else dict(hours=4, email=False)


def set_policy(db, data):
    hours, email = data.get('hours'), data.get('email')
    if type(hours) is not int or not 1 <= hours <= 168 or type(email) is not bool:
        raise ValueError('Choose a critical deadline of 1 to 168 hours and an email preference.')
    db.execute("INSERT OR REPLACE INTO workspace_info VALUES('escalation',?)",
               (json.dumps(dict(hours=hours, email=email)),))


def assign(db, fid, uid, previous=None):
    if type(fid) is not int or not db.execute(
            """SELECT 1 FROM faults f WHERE f.id=? AND NOT EXISTS
               (SELECT 1 FROM repairs WHERE fault_id=f.id AND kind='restored')""", (fid,)).fetchone():
        raise ValueError('Choose an open fault.')
    owner = db.execute('SELECT user_id FROM fault_owners WHERE fault_id=?', (fid,)).fetchone()
    if (owner[0] if owner else None) != previous:
        raise ValueError('Assignment changed. Refresh and try again.')
    if uid is None:
        db.execute('DELETE FROM fault_owners WHERE fault_id=?', (fid,))
        return
    if type(uid) is not int or not db.execute(
            "SELECT 1 FROM users WHERE id=? AND role='Technician' AND enabled=1", (uid,)).fetchone():
        raise ValueError('Select an active technician.')
    db.execute('INSERT OR REPLACE INTO fault_owners VALUES(?,?)', (fid, uid))


def save_coverage(db, data):
    device = data.get('equipment_id')
    active(db, device)
    fields = []
    for key in ('vendor', 'contact', 'contract'):
        value = data.get(key, '')
        if not isinstance(value, str) or len(value) > 160:
            raise ValueError('Use up to 160 characters per vendor or contract field.')
        fields.append(value.strip())
    for key in ('warranty_end', 'contract_end'):
        value = data.get(key)
        fields.append(None if value in (None, '') else calendar_date(value).isoformat())
    db.execute('INSERT OR REPLACE INTO coverage VALUES(?,?,?,?,?,?)', (device, *fields))


def parse_cost(value):
    if not isinstance(value, str) or not re.fullmatch(r'[0-9]{1,9}(?:\.[0-9]{1,2})?', value):
        raise ValueError('Enter an INR amount up to 999999999.99 with at most two decimal places.')
    return int(Decimal(value)*100)


def add_cost(db, data):
    # Called immediately after the repair insert. Bulk restoration incurs one charge.
    value = data.get('cost', '')
    if value != '':
        db.execute('INSERT INTO repair_costs VALUES(last_insert_rowid(),?)', (parse_cost(value),))


def revise_cost(db, data):
    rid = data.get('repair_id')
    if type(rid) is not int:
        raise ValueError('Select a repair.')
    current = db.execute("""SELECT c.paise, f.equipment_id FROM repairs r
        JOIN faults f ON r.fault_id=f.id LEFT JOIN repair_costs c ON c.repair_id=r.id
        WHERE r.id=?""", (rid,)).fetchone()
    if not current or current['paise'] != data.get('previous_paise'):
        raise ValueError('Repair or amount changed. Refresh and review the cost.')
    active(db, current['equipment_id'])
    amount = parse_cost(data.get('cost'))
    db.execute('INSERT OR REPLACE INTO repair_costs VALUES(?,?)', (rid, amount))


def due_at(fault, hours):
    return datetime.fromisoformat(fault['started_at']) + timedelta(hours=hours)


def enrich(db, devices, faults, beginning, now):
    rules = policy(db)
    staff = [dict(row) for row in db.execute(
        "SELECT id,name FROM users WHERE enabled=1 AND role='Technician' ORDER BY name,id")]
    owners = dict(db.execute('SELECT fault_id,user_id FROM fault_owners'))
    coverage = {row['equipment_id']: dict(row) for row in db.execute('SELECT * FROM coverage')}
    expenses = dict(db.execute('SELECT repair_id,paise FROM repair_costs'))
    totals = defaultdict(int)
    lifetime = defaultdict(int)
    for f in faults:
        f['owner'] = owners.get(f['id'])
        f['deadline'] = None
        f['overdue'] = False
        if f['priority'] == 'Critical' and not f['closed']:
            deadline = due_at(f, rules['hours'])
            f.update(deadline=deadline.isoformat(timespec='minutes'), overdue=now >= deadline)
        for update in f['updates']:
            amount = expenses.get(update['id'])
            update['paise'] = amount
            if amount is not None:
                lifetime[f['equipment_id']] += amount
                if beginning <= datetime.fromisoformat(update['occurred_at']) <= now:
                    totals[f['equipment_id']] += amount
    for device in devices:
        key = device['id']
        details = coverage.get(key, {})
        device.update(coverage=details, cost_paise=totals[key], lifetime_paise=lifetime[key])
        for field in ('warranty_end', 'contract_end'):
            if details.get(field):
                details[field+'_days'] = (calendar_date(details[field]) - now.date()).days
    return staff, rules
