"""Inventory ledger, calibration history, attachments and repair approvals."""
import base64
from datetime import date, datetime
import re
import sqlite3
import dispatch
from maintenance import calendar_date
from operations import active

ACTIONS = {'parts':'Registered part', 'stock':'Changed inventory', 'calibration':'Saved calibration',
           'profile':'Updated device profile', 'stage':'Moved task', 'signoff':'Signed repair checklist',
           'reject':'Returned repair', 'approval-policy':'Changed approval policy',
           'bulk-assign':'Assigned tasks', 'document':'Attached file'}
STAGES = ('New','In progress','Waiting for parts','Review','Resolved')


def number(n, low=1, high=1000000):
    if type(n) is not int or not low <= n <= high:
        raise ValueError(f'Choose a whole number from {low} to {high}.')
    return n


def text(value, limit=160, required=True):
    if not isinstance(value, str) or len(value.strip()) > limit or (required and not value.strip()):
        raise ValueError(f'Enter up to {limit} characters.')
    return value.strip()


def attach(db, device, actor, category, raw, fid=None):
    active(db, device)
    if not isinstance(raw, str) or not raw.startswith('data:') or ';base64,' not in raw:
        raise ValueError('Choose a PDF, JPEG or PNG file.')
    mime, content = raw[5:].split(';base64,', 1)
    types = {'image/jpeg': b'\xff\xd8\xff', 'image/png': b'\x89PNG\r\n\x1a\n'}
    if category != 'photo':
        types['application/pdf'] = b'%PDF-'
    body = base64.b64decode(content, validate=True)
    if mime not in types or not body.startswith(types[mime]) or not 16 <= len(body) <= 4*1024**2:
        raise ValueError('Invalid file type or file over 4 MiB.')
    return db.execute('''INSERT INTO documents(equipment_id,fault_id,category,mime,payload,author)
                         VALUES(?,?,?,?,?,?)''', (device,fid,category,mime,body,actor)).lastrowid


def open_fault(db, fid, pending=False):
    if type(fid) is not int:
        raise ValueError('Choose a fault.')
    row = db.execute("""SELECT equipment_id FROM faults WHERE id=? AND NOT EXISTS
        (SELECT 1 FROM repairs WHERE fault_id=faults.id AND kind='restored')""",(fid,)).fetchone()
    if not row:
        raise ValueError('This fault is closed or missing.')
    if not pending and db.execute('SELECT 1 FROM signoffs WHERE fault_id=? AND decision IS NULL',(fid,)).fetchone():
        raise ValueError('An admin must approve or return this repair before further work.')
    active(db, row[0])
    return row[0]


def strict(db):
    if db.execute("SELECT 1 FROM workspace_info WHERE key='review_limits'").fetchone():
        return True
    return not db.execute("SELECT 1 FROM workspace_info WHERE key='solo_admin' AND value='yes'").fetchone()


def set_stage(db, fid, stage):
    db.execute('INSERT OR REPLACE INTO work_stages VALUES(?,?)',(fid,stage))


def approve(db, ids, actor, data):
    if actor['role'] != 'Admin':
        raise ValueError('Submit the repair checklist for administrator approval.')
    if not isinstance(ids,list) or not ids or any(type(i) is not int for i in ids):
        raise ValueError('Choose the faults to restore.')
    from operations import check_hold
    required = strict(db)
    for fid in ids:
        device=db.execute('SELECT equipment_id FROM faults WHERE id=?',(fid,)).fetchone()
        if device:
            check_hold(db,device[0])
        if db.execute("""SELECT 1 FROM custody c JOIN faults f ON c.equipment_id=f.equipment_id
                   WHERE f.id=? AND c.kind='Gate pass' AND c.returned IS NULL""",(fid,)).fetchone():
            raise ValueError('Confirm equipment return before restoring service.')
        pending = db.execute('SELECT id,technician,submitted FROM signoffs WHERE fault_id=? AND decision IS NULL',
                             (fid,)).fetchone()
        if not pending and required:
            raise ValueError('Every fault needs technician sign-off before approval.')
        if pending:
            if pending['technician'] == actor['id']:
                raise ValueError('A different admin must approve your sign-off.')
            reviews = data.get('review_ids')
            if not isinstance(reviews,dict) or reviews.get(str(fid)) != pending['id']:
                raise ValueError('Review the latest checklist before approving.')
            if not isinstance(data.get('timestamp'),str) or data['timestamp'] < pending['submitted'][:16].replace(' ','T'):
                raise ValueError('Choose a restoration time at or after sign-off.')
            decide(db,fid,actor['id'],'Approved',text(data.get('note'),500))


def decide(db,fid,uid,result,reason):
    if not db.execute("""UPDATE signoffs SET decision=?,reviewer=?,reason=?,reviewed=datetime('now','localtime')
                         WHERE fault_id=? AND decision IS NULL""",(result,uid,reason,fid)).rowcount:
        raise ValueError('The review has changed. Refresh and try again.')


def change(db, route, d, user):
    uid = user['id']
    fid = d.get('fault_id')
    device = d.get('equipment_id')
    if route == 'approval-policy':
        if d.get('solo') and db.execute("SELECT 1 FROM workspace_info WHERE key='review_limits'").fetchone():
            raise ValueError('Regional deadlines require technician sign-off.')
        if type(d.get('solo')) is not bool:
            raise ValueError('Choose an approval policy.')
        db.execute("INSERT OR REPLACE INTO workspace_info VALUES('solo_admin',?)", ('yes' if d['solo'] else 'no',))
    elif route == 'parts':
        try:
            pid = db.execute('INSERT INTO stores(sku,name,quantity,minimum) VALUES(?,?,?,?)',
                (text(d.get('sku'),40), text(d.get('name')), number(d.get('quantity'),0),
                 number(d.get('minimum'),0))).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError('Part code already registered.') from None
        db.execute('INSERT INTO movements(part_id,delta,actor) VALUES(?,?,?)',(pid,d['quantity'],uid))
    elif route == 'stock':
        pid = number(d.get('part_id'))
        delta = number(d.get('quantity'))
        if fid is not None:
            open_fault(db,fid)
            delta = -delta
        elif user['role'] != 'Admin':
            raise ValueError('Only an administrator can receive stock.')
        if not db.execute('UPDATE stores SET quantity=quantity+? WHERE id=? AND quantity+?>=0',
                          (delta,pid,delta)).rowcount:
            raise ValueError('Part unavailable or insufficient stock.')
        db.execute('INSERT INTO movements(part_id,fault_id,delta,actor) VALUES(?,?,?,?)',(pid,fid,delta,uid))
    elif route == 'calibration':
        active(db,device)
        done = calendar_date(d['completed']) if d.get('completed') else None
        due = calendar_date(d.get('due'))
        if done and (done>date.today() or done>=due):
            raise ValueError('Completion must be today or earlier and before the next due date.')
        cert = attach(db,device,uid,'certificate',d['file']) if d.get('file') else None
        db.execute('''INSERT INTO calibrations(equipment_id,completed,due,reminder,certificate,note)
                      VALUES(?,?,?,?,?,?)''',(device,done.isoformat() if done else None,due.isoformat(),
                      number(d.get('reminder'),0,365),cert,text(d.get('note',''),400,False)))
    elif route == 'document':
        attach(db,device,uid,'manual',d.get('file'))
    elif route == 'profile':
        active(db,device)
        bought = calendar_date(d['purchased']) if d.get('purchased') else None
        if bought and bought>date.today():
            raise ValueError('Purchase date cannot be in the future.')
        db.execute('INSERT OR REPLACE INTO asset_profiles VALUES(?,?,?,?,?,?)',
                   (device,text(d.get('department',''),80,False),bought.isoformat() if bought else None,
                    dispatch.parse_cost(d['paid']) if d.get('paid') else None,
                    dispatch.parse_cost(d['replacement']) if d.get('replacement') else None,
                    text(d.get('guide',''),2000,False)))
    elif route == 'bulk-assign':
        rows = d.get('items')
        if not isinstance(rows,list) or not 1<=len(rows)<=200 or any(not isinstance(r,dict) for r in rows):
            raise ValueError('Select up to 200 tasks.')
        for item in rows:
            open_fault(db,item.get('id'))
            dispatch.assign(db,item.get('id'),d.get('owner'),item.get('owner'))
    elif route == 'stage':
        open_fault(db,fid)
        current = db.execute('SELECT stage FROM work_stages WHERE fault_id=?',(fid,)).fetchone()
        progress = db.execute('SELECT 1 FROM repairs WHERE fault_id=?',(fid,)).fetchone()
        old = current[0] if current else 'In progress' if progress else 'New'
        if d.get('previous',old)!=old:
            raise ValueError('Task moved since your last refresh. Refresh and try again.')
        stage = d.get('stage')
        if stage not in STAGES[:3]:
            raise ValueError('Sign off or approve the repair to move it to that column.')
        set_stage(db,fid,stage)
    elif route == 'signoff':
        open_fault(db,fid)
        if user['role']!='Technician' or any(d.get(k) is not True for k in ('work','checks','records')):
            raise ValueError('A technician must confirm all checklist entries.')
        db.execute('INSERT INTO signoffs(fault_id,technician,summary) VALUES(?,?,?)',
                   (fid,uid,text(d.get('summary'),500)))
        set_stage(db,fid,'Review')
    elif route == 'reject':
        open_fault(db,fid,True)
        if not db.execute('SELECT 1 FROM signoffs WHERE id=? AND fault_id=? AND decision IS NULL',
                          (number(d.get('review_id')),fid)).fetchone():
            raise ValueError('Review the current submission.')
        decide(db,fid,uid,'Returned',text(d.get('reason'),500))
        set_stage(db,fid,'In progress')
    else:
        raise ValueError('Unknown action.')


def enrich(db, devices, faults, now):
    assets = {d['id']:d for d in devices}
    tasks = {f['id']:f for f in faults}
    stages = dict(db.execute('SELECT fault_id,stage FROM work_stages'))
    for f in faults:
        f.update(stage='Resolved' if f['closed'] else stages.get(f['id'],'In progress' if f['updates'] else 'New'),
                 reviews=[],photos=[],parts=[])
    for row in db.execute('''SELECT s.*,u.name AS signer,a.name AS approver FROM signoffs s
        JOIN users u ON s.technician=u.id LEFT JOIN users a ON a.id=s.reviewer ORDER BY s.id DESC'''):
        tasks[row['fault_id']]['reviews'].append(dict(row))
    for d in devices:
        d.update(profile={},calibrations=[],manuals=[])
    for row in db.execute('SELECT * FROM asset_profiles'):
        assets[row['equipment_id']]['profile']=dict(row)
    for row in db.execute('SELECT * FROM calibrations ORDER BY id DESC'):
        days=(calendar_date(row['due'])-now.date()).days
        assets[row['equipment_id']]['calibrations'].append(dict(row,days=days,alert=days<=row['reminder']))
    for row in db.execute("SELECT id,fault_id,equipment_id,category,stamp FROM documents WHERE category='manual' OR category='photo'"):
        if row['fault_id']:
            tasks[row['fault_id']]['photos'].append(dict(row))
        else:
            assets[row['equipment_id']]['manuals'].append(dict(row))
    parts=[dict(r) for r in db.execute('SELECT * FROM stores ORDER BY name')]
    moves=[]
    for row in db.execute('''SELECT m.*,s.name,u.name AS operator,s.sku FROM movements m JOIN stores s
            ON m.part_id=s.id JOIN users u ON u.id=m.actor ORDER BY m.id DESC'''):
        if row['fault_id']:
            tasks[row['fault_id']]['parts'].append(dict(row))
        if len(moves)<100:
            moves.append(dict(row))
    return dict(parts=parts,movements=moves,strict=strict(db))
