"""Branch-local service orders, vendor access, financial years and activity."""
from datetime import date

import contracts
import dispatch
import planning
from workshop import number, text, open_fault


def vendors(db):
    return [dict(row) for row in db.execute("""SELECT id,name FROM users JOIN vendors ON id=account
                                               WHERE enabled ORDER BY name""")]


def orders(db, vendor=None):
    predicate="WHERE w.vendor=? AND w.state IN ('Approved','Signed','Closed')"  if vendor else ''
    rows=[dict(row) for row in db.execute(f"""SELECT w.*,e.asset_tag,e.name AS device,
        c.name AS requested,v.name AS supplier,a.name AS approver,s.name AS signer,r.name AS reviewer
        FROM work_orders w JOIN faults f ON w.fault_id=f.id JOIN equipment e ON f.equipment_id=e.id
        JOIN users c ON c.id=w.creator LEFT JOIN users v ON v.id=w.vendor
        LEFT JOIN users a ON a.id=w.approved_by LEFT JOIN users s ON s.id=w.signed_by
        LEFT JOIN users r ON r.id=w.closed_by {predicate} ORDER BY w.id DESC""",(vendor,) if vendor else ())]
    returned={}
    for r in db.execute('''SELECT w.work_id,w.reason,w.returned_at,w.completion,w.signed_at,u.name AS signer
                           FROM work_returns w JOIN users u ON u.id=w.signer ORDER BY w.id'''):
        returned.setdefault(r['work_id'],[]).append(dict(r))
    ratings=dict(db.execute('SELECT work_id,rating FROM work_ratings'))
    visible={}
    appeals={r['work']:dict(r) for r in db.execute('SELECT work,claim,submitted,decision,reason,decided FROM penalty_appeals')}
    clocks=contracts.timers(db)
    for row in rows:
        if row['id'] in clocks:
            row['sla']=clocks[row['id']]
            if row['sla']['decision']=='Confirm':
                row['penalty']=row['sla']['amount']
                row['appeal']=appeals.get(row['id'])
                if row['appeal'] and row['appeal']['decision']=='Reverse':
                    row['sla'].update(amount=0,decision='Reversed')
            if vendor:
                row['sla'].pop('asset_quote',None)
                for attr in ('proposed','decision','reason','amount'):
                    row['sla'].pop(attr)
        if vendor:
            for key in ('fault_id','creator','requested','vendor','approved_by','approver','reviewer','closed_by','signed_by'):
                row.pop(key)
        row['returns']=returned.get(row['id'],[])
        row['rating']=ratings.get(row['id'])
        visible[row['id']]=row['notes']=[]
    for note in db.execute("""SELECT n.work_id,n.note,n.stamp,u.name FROM work_notes n
                              JOIN users u ON n.actor=u.id ORDER BY n.id"""):
        if note[0] in visible:
            visible[note[0]].append(dict(note))
    return rows


def work(db,d,user):
    uid=user['id']
    external=user['role']=='Vendor'
    action=d.get('action')
    if action=='create' and not external:
        fid=number(d.get('fault_id'))
        open_fault(db,fid)
        vendor=d.get('vendor')
        if vendor is not None and number(vendor) not in {v['id'] for v in vendors(db)}:
            raise ValueError('Select an active vendor.')
        key=db.execute('INSERT INTO work_orders(fault_id,scope,vendor,creator) VALUES(?,?,?,?)',
                       (fid,text(d.get('scope'),800),vendor,uid)).lastrowid
        d['id']=key
        planning.admins(db,f'WO-{key:05} awaiting approval','orders')
        return
    key=number(d.get('id'))
    row=db.execute('SELECT * FROM work_orders WHERE id=?',(key,)).fetchone()
    if not row or (external and (row['vendor']!=uid or row['state'] not in ('Approved','Signed'))):
        raise ValueError('Work order unavailable.')
    state=row['state']
    admin=user['role']=='Admin'
    now="datetime('now','localtime')"
    if action=='note' and state in ('Approved','Signed'):
        db.execute('INSERT INTO work_notes(work_id,actor,note) VALUES(?,?,?)',(key,uid,text(d.get('note'),500)))
        if external:
            planning.admins(db,f'WO-{key:05} vendor update','orders')
    elif action=='approve' and state=='Draft' and admin:
        open_fault(db,row['fault_id'])
        if row['vendor'] and row['vendor'] not in {v['id'] for v in vendors(db)}:
            raise ValueError('The vendor account is disabled.')
        contracts.release(db,row,d.get('contract_id'))
        db.execute(f"UPDATE work_orders SET approved_by=?,approved_at={now},state='Approved' WHERE id=?",(uid,key))
    elif action in ('acknowledge','attend') and state=='Approved':
        contracts.milestone(db,row,user,action)
    elif action=='sign' and state=='Approved' and (external or (not row['vendor'] and user['role']=='Technician')):
        contracts.milestone(db,row,user,action)
        db.execute(f"""UPDATE work_orders SET signed_by=?,signed_at={now},completion=?,state='Signed'
                       WHERE id=?""",(uid,text(d.get('completion'),800),key))
        planning.admins(db,f'WO-{key:05} signed and ready for review','orders')
    elif action=='return' and state=='Signed' and admin:
        reason=text(d.get('reason'),500)
        db.execute("""INSERT INTO work_returns(work_id,signer,signed_at,completion,reviewer,reason)
                      VALUES(?,?,?,?,?,?)""",(key,row['signed_by'],row['signed_at'],row['completion'],uid,reason))
        db.execute("""UPDATE work_orders SET state='Approved',signed_at=NULL,signed_by=NULL,
                      completion=NULL WHERE id=?""",(key,))
        if not row['vendor']:
            planning.notify(db,row['signed_by'],f'WO-{key:05} returned for correction','orders')
    elif admin and ((action=='close' and state=='Signed' and row['signed_by']!=uid) or
                    (action=='cancel' and state in ('Draft','Approved'))):
        if action=='close' and d.get('rating') is not None:
            db.execute('INSERT INTO work_ratings VALUES(?,?)',(key,number(d.get('rating'),1,10)))
        db.execute(f'UPDATE work_orders SET closed_by=?,closed_at={now},state=? WHERE id=?',
                   (uid,'Closed' if action=='close' else 'Cancelled',key))
    else:
        raise ValueError('Action unavailable for this role or order state.')


def budgets(db, today):
    year=today.year-int(today.month<4)
    start,end=date(year,4,1),date(year+1,4,1)
    groups={}
    def group(name):
        return groups.setdefault(name.casefold(),dict(department=name,allocated=0,spent=0))
    for row in db.execute('SELECT * FROM budgets WHERE year=?',(year,)):
        group(row['department'])['allocated']=row['paise']
    departments={}
    for item in db.execute("""SELECT e.id,COALESCE(NULLIF(p.department,''),e.location) AS dept
                              FROM equipment e LEFT JOIN asset_profiles p ON e.id=p.equipment_id"""):
        departments[item[0]]=item[1]
        group(item[1])
    for item in db.execute("""SELECT f.equipment_id,c.paise FROM repair_costs c JOIN repairs r ON r.id=c.repair_id
                              JOIN faults f ON f.id=r.fault_id WHERE r.occurred_at>=? AND r.occurred_at<?""",
                           (start.isoformat(),end.isoformat())):
        group(departments[item[0]])['spent']+=item[1]
    for item in groups.values():
        item['projected']=round(item['spent']*(end-start).days/((today-start).days+1))
    return dict(year=year,items=sorted(groups.values(),key=lambda g:g['department'].casefold()))


def save_budget(db,d):
    year=number(d.get('year'),1900,9998)
    if year!=budgets(db,date.today())['year']:
        raise ValueError('Financial year changed. Refresh and try again.')
    value=dispatch.parse_cost(d.get('amount'))
    db.execute('INSERT OR REPLACE INTO budgets VALUES(?,?,?)',(text(d.get('department'),80),year,value))


def activity(db):
    return [dict(r) for r in db.execute("""SELECT a.id,a.action,a.stamp,u.name FROM audit a
        JOIN users u ON a.actor=u.id WHERE a.action NOT IN ('Signed in','Signed out','Updated notification',
        'Changed access','Added user','Edited access','Issued phone PIN','Mentioned colleague')
        ORDER BY a.id DESC LIMIT 16""")]


def inventory(db, data, actor):
    from maintenance import calendar_date
    from operations import active
    key=number(data.get('equipment_id'))
    active(db,key)
    current=db.execute('SELECT * FROM inventory_checks WHERE equipment_id=?',(key,)).fetchone()
    if current and current['verified']:
        raise ValueError('This receipt has already been verified.')
    if data.get('previous')!=(current['received'] if current else None):
        raise ValueError('Receipt changed. Refresh and review it again.')
    if data.get('action')=='verify':
        if actor['role']!='Admin' or not current or data.get('confirmed') is not True:
            raise ValueError('An administrator must confirm the recorded receipt.')
        if current['received']>date.today().isoformat():
            raise ValueError('Verification cannot precede receipt.')
        db.execute("""UPDATE inventory_checks SET verified=datetime('now','localtime'),verifier=?
                      WHERE equipment_id=?""",(actor['id'],key))
    elif data.get('action')=='receipt' and (not current or actor['role']=='Admin'):
        received=calendar_date(data.get('received'))
        if received>date.today():
            raise ValueError('Receipt cannot be in the future.')
        db.execute("""INSERT OR REPLACE INTO inventory_checks(equipment_id,received,recorded_by)
                      VALUES(?,?,?)""",(key,received.isoformat(),actor['id']))
    else:
        raise ValueError('Only an administrator may correct a pending receipt date.')


def verification_queue(db, devices, today):
    items={row['equipment_id']:dict(row) for row in db.execute("""
        SELECT i.*,u.name AS recorded,v.name AS checked FROM inventory_checks i
        JOIN users u ON i.recorded_by=u.id LEFT JOIN users v ON i.verifier=v.id""")}
    for device in devices:
        entry=items.get(device['id'],{})
        if entry:
            elapsed=((date.fromisoformat(entry['verified'][:10]) if entry['verified'] else today)
                     -date.fromisoformat(entry['received'])).days
            entry.update(age=elapsed,late=max(0,elapsed-7))
        device['receipt']=entry
