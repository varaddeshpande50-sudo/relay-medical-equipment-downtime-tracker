"""Regional decisions live in the primary book, bound to immutable local event IDs."""
from datetime import datetime, timedelta, date
import json

import governance
import hospitals
import lifecycle
import operations
import planning
import workshop
from maintenance import calendar_date
from workshop import number, text

LEVELS = governance.LEVELS[:-1]
DEFAULT = dict.fromkeys(LEVELS, 36)
ROUTES = {'/api/review-clock':'Updated review deadlines','/api/regional-review':'Decided regional case',
          '/api/loan':'Updated hospital loan'}


def now():
    return datetime.now().isoformat(timespec='seconds')


def entry(user, stage, reason):
    return dict(actor=user['email'], stage=stage, note=reason, stamp=now())


def limits(db):
    row=db.execute("SELECT value FROM workspace_info WHERE key='review_limits'").fetchone()
    return json.loads(row[0]) if row else DEFAULT


def clock(row):
    record=dict(row)
    record['history']=json.loads(row['history'])
    hours=json.loads(record.pop('limits'))
    if row['stage'] in LEVELS:
        start=datetime.fromisoformat(row['entered'])
        index=LEVELS.index(row['stage'])
        until=start+timedelta(hours=hours[row['stage']])
        record['due']=until.isoformat(timespec='minutes')
        record['overdue']=datetime.now()>=until
        # Escalate visibility only. The named approver must still sign.
        while index<3 and datetime.now()>=until:
            index+=1
            until+=timedelta(hours=hours[LEVELS[index]])
        record['attention']=LEVELS[index]
    return record


def visible_cases(db,user,branch,role,names):
    if not role and user['role']!='Admin':
        return []
    cases=[]
    for row in db.execute('SELECT * FROM review_board ORDER BY id DESC'):
        if governance.visible(row,user,branch,role):
            item=clock(row)
            item['site']=names.get(row['hospital'],'Archived')
            cases.append(item)
    return cases


def district_ranks(sites,prior):
    groups={}
    for site in sites:
        if not site.get('district'):
            continue
        group=groups.setdefault(site['district'],dict(current=[0,0],previous=[0,0]))
        for period,score in [('current',site['score']),('previous',site['prior'])]:
            group[period][0]+=score['met']
            group[period][1]+=score['total']
    def percent(pair):
        return round(100*pair[0]/pair[1],1) if pair[1] else None
    items=[dict(district=k,met=g['current'][0],total=g['current'][1],rate=percent(g['current']),
                previous=percent(g['previous']),month=prior) for k,g in groups.items()]
    items.sort(key=lambda x:(x['rate'] is None,-(x['rate'] or 0),x['district']))
    for i,item in enumerate(items):
        item['rank']=None if item['rate'] is None else (items[i-1]['rank']
            if i and items[i-1]['rate']==item['rate'] else i+1)
    return items


def enrol_pending(db,prefix,branch):
    # Assign pre-existing submissions just once, preserving the original signers on the local events.
    site=db.execute(f'SELECT * FROM {prefix}facilities WHERE hospital=?',(branch,)).fetchone()
    if not site:
        return
    for row in db.execute(f'''SELECT fault_id FROM signoffs WHERE decision IS NULL AND id NOT IN
        (SELECT source FROM {prefix}review_board WHERE hospital=? AND kind='Repair')''',(branch,)).fetchall():
        follow(db,(prefix,site),'/api/signoff',dict(fault_id=row[0]),branch)
    for key, in db.execute(f'''SELECT DISTINCT equipment_id FROM asset_events WHERE stage='Committee approval'
        AND id NOT IN (SELECT source FROM {prefix}review_board WHERE hospital=? AND kind='Disposal')''',(branch,)).fetchall():
        if lifecycle.stage(db,key) in ('Committee approval','Auction'):
            latest=db.execute("SELECT MAX(id) FROM asset_events WHERE equipment_id=? AND stage='Committee approval'",(key,)).fetchone()[0]
            if not db.execute(f"SELECT 1 FROM {prefix}review_board WHERE hospital=? AND kind='Disposal' AND source=?",
                              (branch,latest)).fetchone():
                follow(db,(prefix,site),'/api/lifecycle',dict(equipment_id=key,stage='Committee approval'),branch)


def check(db,route,d,user,primary,branch):
    """Called before a local action in its write transaction."""
    if route not in ('/api/signoff','/api/reject','/api/restore','/api/retire','/api/lifecycle','/api/repairs'):
        return
    if route=='/api/repairs' and d.get('kind')!='restored':
        return
    p=governance.registry(db,primary,branch)
    site=db.execute(f'SELECT * FROM {p}facilities WHERE hospital=?',(branch,)).fetchone()
    if not site:
        return
    if route=='/api/retire':
        raise ValueError('Use Lifecycle and obtain district approval before disposal.')
    if route=='/api/lifecycle':
        step=d.get('stage')
        if step=='Proposed' and user['role']!='Technician':
            raise ValueError('A technician must recommend disposal.')
        key=number(d.get('equipment_id'))
        operations.block_dispatch(db,key,True)
        if step in ('Auction','Disposed','Rejected') and lifecycle.stage(db,key) in ('Committee approval','Auction'):
            review=db.execute(f"""SELECT stage FROM {p}review_board WHERE kind='Disposal'
                AND hospital=? AND equipment=? ORDER BY id DESC LIMIT 1""",(branch,key)).fetchone()
            if not review or review[0]!=('Rejected' if step=='Rejected' else 'Approved'):
                raise ValueError('The district must first decide the committee recommendation in Approvals.')
    elif route in ('/api/restore','/api/repairs'):
        ids=d.get('fault_ids') if route=='/api/restore' else [d.get('fault_id')]
        if not isinstance(ids,list):
            raise ValueError('Choose signed repairs.')
        for fid in ids:
            signed=db.execute('SELECT id FROM signoffs WHERE fault_id=? AND decision IS NULL',(number(fid),)).fetchone()
            case=signed and db.execute(f"""SELECT stage FROM {p}review_board
                WHERE kind='Repair' AND hospital=? AND source=?""",(branch,signed[0])).fetchone()
            configured=db.execute("SELECT 1 FROM workspace_info WHERE key='review_limits'").fetchone()
            if not signed and not configured and not workshop.strict(db):
                continue
            if not case or case[0]!='Approved':
                raise ValueError('Complete Hospital, Block, District and State review in Approvals first.')
    return p,site


def follow(db,context,route,d,branch):
    if not context:
        return
    p,site=context
    if route=='/api/reject':
        db.execute(f"""UPDATE {p}review_board SET stage='Returned' WHERE kind='Repair'
            AND hospital=? AND source=?""",(branch,d['review_id']))
        return
    if route=='/api/signoff':
        row=db.execute("""SELECT s.id,s.summary,f.equipment_id,e.asset_tag,e.name,u.email FROM signoffs s JOIN users u ON u.id=s.technician
            JOIN faults f ON f.id=s.fault_id JOIN equipment e ON e.id=f.equipment_id
            WHERE s.fault_id=? AND decision IS NULL""",(d['fault_id'],)).fetchone()
        kind,stage='Repair','Hospital'
        title=f"Fault #{d['fault_id']} · {row['asset_tag']} · {row['name']}"
    elif route=='/api/lifecycle' and d['stage']=='Committee approval':
        row=db.execute("""SELECT a.id,a.note AS summary,a.equipment_id,e.asset_tag,e.name,u.email FROM asset_events a JOIN users u ON u.id=a.actor
            JOIN equipment e ON a.equipment_id=e.id WHERE a.equipment_id=? AND a.stage='Committee approval' ORDER BY a.id DESC LIMIT 1""",
            (d['equipment_id'],)).fetchone()
        title=f"{row['asset_tag']} · {row['name']}"
        kind,stage='Disposal','District'
    else:
        return
    history=[entry(row,'Signed' if kind=='Repair' else 'Committee approval',row['summary'])]
    db.execute(f"""INSERT INTO {p}review_board(hospital,district,block,kind,source,equipment,title,summary,
                  stage,limits,entered,history) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)""",
               (branch,site['district'],site['block'],kind,row['id'],row['equipment_id'],title,
                row['summary'],stage,json.dumps(limits(db)),now(),json.dumps(history)))


def save(db,route,d,user,primary,branch):
    if route=='/api/review-clock':
        p=governance.registry(db,primary,branch)
        if not db.execute(f'SELECT 1 FROM {p}facilities WHERE hospital=?',(branch,)).fetchone():
            raise ValueError('Enrol this hospital first.')
        values={k:number(d.get(k),1,720) for k in LEVELS}
        db.execute("INSERT OR REPLACE INTO workspace_info VALUES('review_limits',?)",(json.dumps(values),))
        return
    p=governance.registry(db,primary,branch)
    if route=='/api/loan':
        return loan(db,p,branch,d,user)
    key=number(d.get('id'))
    row=db.execute(f'SELECT * FROM {p}review_board WHERE id=?',(key,)).fetchone()
    role=governance.officer(db,user) if user['role']=='Officer' and not branch else None
    level=role['level'] if role else 'Hospital'
    if not row or level!=row['stage'] or d.get('stage')!=level or not (
            (role and governance.eligible(row,role)) or
            (user['role']=='Admin' and row['hospital']==branch)):
        raise ValueError('This case is unavailable at your review level.')
    decision=d.get('decision')
    if decision not in ('Approve','Reject'):
        raise ValueError('Choose a decision.')
    target='Rejected' if decision=='Reject' else ('Approved' if row['kind']=='Disposal'
            else governance.LEVELS[LEVELS.index(level)+1])
    history=json.loads(row['history'])
    history.append(entry(user,level+' · '+decision,text(d.get('reason'),500)))
    db.execute(f'UPDATE {p}review_board SET stage=?,history=?,entered=? WHERE id=?',
               (target,json.dumps(history),now(),key))


def available(db,key):
    operations.active(db,key)
    operations.block_dispatch(db,key,True)
    planning.protect_equipment(db,dict(equipment_id=key),True,None)
    if lifecycle.stage(db,key) in ('Proposed','Committee approval','Auction','Transfer requested') or db.execute(
            """SELECT 1 FROM faults f WHERE equipment_id=? AND NOT EXISTS(
            SELECT 1 FROM repairs WHERE fault_id=f.id AND kind='restored')""",(key,)).fetchone():
        raise ValueError('Choose operational equipment without a pending transfer or disposal.')


def loan(db,p,branch,d,user):
    action=d.get('action')
    if action=='Request':
        lender=number(d.get('lender'),0)
        if lender==branch or (lender and not db.execute(f'SELECT 1 FROM {p}branches WHERE id=?',(lender,)).fetchone()):
            raise ValueError('Choose another hospital.')
        due=calendar_date(d.get('due'))
        if due<date.today():
            raise ValueError('Choose a future return date.')
        note=text(d.get('request'),240)
        d['id']=db.execute(f"""INSERT INTO {p}loans(lender,borrower,request,due,stage,history)
             VALUES(?,?,?,?,'Requested',?)""",(lender,branch,note,due.isoformat(),json.dumps([entry(user,action,note)]))).lastrowid
        return
    key=number(d.get('id'))
    row=db.execute(f'SELECT * FROM {p}loans WHERE id=?',(key,)).fetchone()
    transitions={'Approve':('Requested','Approved'),'Reject':('Requested','Rejected'),
        'Dispatch':('Approved','Dispatched'),'Receive':('Dispatched','Received'),
        'Send back':('Received','Returning'),'Confirm return':('Returning','Returned'),
        'Cancel':('Approved','Cancelled')}
    if not row or not isinstance(action,str) or action not in transitions or row['stage']!=transitions[action][0] or (
            row['borrower'] if action in ('Receive','Send back') else row['lender'])!=branch:
        raise ValueError('Unavailable loan action. Refresh the list.')
    equipment,label,asset=row['equipment'],row['label'],row['asset']
    if action=='Approve':
        equipment=number(d.get('equipment_id'))
        available(db,equipment)
        if db.execute(f"""SELECT 1 FROM {p}loans WHERE lender=? AND equipment=? AND
                          stage IN ('Approved','Dispatched','Received','Returning')""",(branch,equipment)).fetchone():
            raise ValueError('Equipment already promised.')
        label,asset=db.execute("""SELECT code,asset_tag||' · '||name FROM equipment e
            JOIN equipment_labels l ON l.equipment_id=e.id WHERE e.id=?""",(equipment,)).fetchone()
    elif action not in ('Reject','Cancel'):
        if text(d.get('code'),512).split('/')[-1].lower()!=label:
            raise ValueError('Scan the matching equipment label.')
        if action=='Dispatch':
            available(db,equipment)
            if row['due']<date.today().isoformat():
                raise ValueError('Cancel and request a new return date.')
            db.execute('INSERT INTO lent_assets VALUES(?,?)',(equipment,key))
        if action=='Confirm return':
            if not db.execute('DELETE FROM lent_assets WHERE loan=? AND equipment=?',(key,equipment)).rowcount:
                raise ValueError('Loan custody mismatch.')
    history=json.loads(row['history'])
    history.append(entry(user,action,asset or ''))
    db.execute(f'UPDATE {p}loans SET stage=?,equipment=?,asset=?,label=?,history=? WHERE id=?',
               (transitions[action][1],equipment,asset,label,json.dumps(history),key))


def local_book(root,branch,user):
    if user['role']!='Admin':
        return {}
    names={r['id']:r['name'] for r in hospitals.directory(root)}
    loans=[]
    for row in root.execute("""SELECT id,lender,borrower,request,due,stage,asset,history FROM loans
            WHERE lender=? OR borrower=? ORDER BY id DESC""",(branch,branch)):
        reminder=row['stage'] in ('Dispatched','Received','Returning') and row['due']<=(date.today()+timedelta(days=2)).isoformat()
        loans.append(dict(row,history=json.loads(row['history']),reminder=reminder))
    reviews=[clock(r) for r in root.execute(
        "SELECT * FROM review_board WHERE hospital=? AND kind='Repair' ORDER BY id DESC",(branch,))]
    return dict(names=names,loans=loans,reviews=reviews,disposals=[dict(r,history=json.loads(r['history'])) for r in root.execute(
        "SELECT equipment,stage,history FROM review_board WHERE hospital=? AND kind='Disposal' ORDER BY id DESC",(branch,))])
