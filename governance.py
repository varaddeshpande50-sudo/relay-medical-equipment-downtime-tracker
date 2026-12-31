"""Primary register and bounded regional views. No bank operations."""
import base64
from contextlib import closing
from datetime import date,datetime,timedelta
import math
import re
import sqlite3

import auth
import hospitals
import lifecycle
from dispatch import parse_cost
from workshop import number,text

ROUTES={'/api/site':'Configured hospital','/api/officer':'Created regional officer',
        '/api/invoice':'Recorded invoice activity','/api/decision':'Reviewed invoice'}
LEVELS=('Hospital','Block','District','State','Approved')


def registry(db,primary,branch):
    if not branch:
        return ''
    db.execute('ATTACH DATABASE ? AS central_book',(str(primary),))
    return 'central_book.'


def eligible(row,officer):
    return (officer['level']=='State' or
            (row['district']==officer['district'] and
             (officer['level']=='District' or row['block']==officer['block'])))


def officer(db,user):
    return db.execute('SELECT * FROM officers WHERE account=?',(user['id'],)).fetchone()


def coordinate(v,limit):
    if type(v) not in (int,float) or not math.isfinite(v) or abs(v)>limit:
        raise ValueError('Enter valid coordinates.')
    return v


def save(db,route,d,user,primary,branch):
    prefix=registry(db,primary,branch)
    if route=='/api/site':
        if not user.get('central'):
            raise ValueError('The Super Admin assigns sites.')
        district=d.get('district')
        if district not in lifecycle.DISTRICTS:
            raise ValueError('Select a district.')
        block=text(d.get('block'),80)
        db.execute(f'INSERT OR REPLACE INTO {prefix}facilities VALUES(?,?,?,?,?)',
                   (branch,district,block,coordinate(d.get('latitude'),85.0511),coordinate(d.get('longitude'),180)))
        db.execute("INSERT OR REPLACE INTO workspace_info VALUES('district',?)",(district,))
        import regional_review
        regional_review.enrol_pending(db,prefix,branch)
        d['name']=district+' / '+block
    elif route=='/api/officer':
        if branch or not user.get('central'):
            raise ValueError('Use the primary Super Admin account.')
        level=d.get('level')
        if level not in LEVELS[1:4]:
            raise ValueError('Choose an approval level.')
        district=block=''
        if level!='State':
            site=db.execute('SELECT * FROM facilities WHERE hospital=?',(number(d.get('hospital'),0),)).fetchone()
            if not site:
                raise ValueError('Enrol the hospital first.')
            district=site['district']
            if level=='Block':
                block=site['block']
        account=auth.add_user(db,dict(d,role='Viewer'))
        db.execute('INSERT INTO officers VALUES(?,?,?,?)',(account,level,district,block))
        d['id']=account
    elif route=='/api/invoice':
        invoice(db,prefix,branch,d,user)
    else:
        review(db,prefix,branch,d,user)


def invoice(db,p,branch,d,user):
    site=db.execute(f'SELECT * FROM {p}facilities WHERE hospital=?',(branch,)).fetchone()
    if not site:
        raise ValueError('Enrol this hospital before submitting invoices.')
    key=number(d.get('source_id'))
    amount=parse_cost(d.get('cost'))
    kind=d.get('kind')
    if kind=='Supply':
        row=db.execute("SELECT supplier,cost FROM supplies WHERE id=? AND stage='Received'",(key,)).fetchone()
        if not row or amount!=row['cost']:
            raise ValueError('Match the full received supply order total.')
    elif kind=='Work':
        row=db.execute("""SELECT u.name AS supplier FROM work_orders w JOIN users u ON u.id=w.vendor
                       WHERE w.id=? AND w.state='Closed'""",(key,)).fetchone()
        if not row:
            raise ValueError('Select a closed vendor order.')
    else:
        raise ValueError('Choose a source record.')
    reference=text(d.get('reference'),80)
    raw=d.get('file')
    if not amount or not isinstance(raw,str) or not raw.startswith('data:application/pdf;base64,'):
        raise ValueError('Provide an invoice amount and PDF.')
    evidence=base64.b64decode(raw.split(',',1)[1],validate=True)
    if not evidence.startswith(b'%PDF-') or not 16<=len(evidence)<=4194304:
        raise ValueError('Choose a PDF of at most 4 MiB.')
    try:
        d['id']=db.execute(f"""INSERT INTO {p}invoices(hospital,district,block,supplier,reference,source,amount,
            stage,submitted,evidence) VALUES(?,?,?,?,?,?,?,'Hospital',?,?)""",(branch,site['district'],site['block'],
            row['supplier'],reference,f'{kind} #{key}',amount,user['email'],evidence)).lastrowid
    except sqlite3.IntegrityError:
        raise ValueError('Existing invoice or source already billed.') from None


def review(db,p,branch,d,user):
    key=number(d.get('id'))
    row=db.execute(f'SELECT hospital,district,block,stage FROM {p}invoices WHERE id=?',(key,)).fetchone()
    level=row['stage'] if row else ''
    decision=d.get('decision')
    reason=text(d.get('reason'),240)
    if level in ('Hospital','Approved'):
        allowed=user['role']=='Admin' and row['hospital']==branch
    else:
        role=officer(db,user)
        allowed=role and not branch and role['level']==level and eligible(row,role)
    if not allowed or d.get('stage')!=level:
        raise ValueError('Invoice unavailable for this approval level.')
    if level=='Approved' and decision=='Paid':
        db.execute(f"UPDATE {p}invoices SET stage='Paid',payment=? WHERE id=?",(reason,key))
    elif level!='Approved' and decision in ('Approve','Reject'):
        stage=LEVELS[LEVELS.index(level)+1] if decision=='Approve' else 'Rejected'
        db.execute(f'UPDATE {p}invoices SET stage=? WHERE id=?',(stage,key))
    else:
        raise ValueError('Choose a valid decision.')
    db.execute(f"""INSERT INTO {p}clearances(invoice,level,action,actor,reason) VALUES(?,?,?,?,?)""",
               (key,level,decision,user['email'],reason))


def visible(row,user,branch,role):
    if role:
        return eligible(row,role)
    return user['role']=='Admin' and (user.get('central') or row['hospital']==branch)


def attachment(root,user,branch,key):
    role=officer(root,user) if user.get('role')=='Officer' else None
    row=root.execute('SELECT * FROM invoices WHERE id=?',(key,)).fetchone()
    if not row or not visible(row,user,branch,role):
        raise ValueError('Invoice unavailable.')
    return row['evidence']


def monthly(db,month):
    # Calendar month of complaint registration. Fixed 48-hour reporting target,
    # independent of contractual penalties and working-hours metrics.
    start=datetime.strptime(month,'%Y-%m')
    end=(start+timedelta(days=32)).replace(day=1)
    now=datetime.now()
    total=met=pending=0
    for r in db.execute("""SELECT f.started_at,MIN(r.occurred_at) FROM faults f LEFT JOIN repairs r
          ON f.id=r.fault_id AND r.kind='restored' WHERE f.started_at>=? AND f.started_at<?
          GROUP BY f.id""",(start.date().isoformat(),end.date().isoformat())):
        target=datetime.fromisoformat(r[0])+timedelta(hours=48)
        if not r[1] and now<target:
            pending+=1
            continue
        total+=1
        met+=int(bool(r[1]) and datetime.fromisoformat(r[1])<=target)
    pct=round(met*100/total,1) if total else None
    grade='—' if pct is None else 'A' if pct>=95 else 'B' if pct>=85 else 'C' if pct>=70 else 'D'
    return dict(total=total,met=met,pending=pending,percent=pct,grade=grade)


def report(primary,branch,user,connect,month=None):
    month=month or date.today().isoformat()[:7]
    if not re.fullmatch(r'(19|20)\d{2}-(0[1-9]|1[0-2])',month):
        raise ValueError('Choose a calendar month.')
    import regional_review
    previous=(datetime.strptime(month,'%Y-%m')-timedelta(days=1)).strftime('%Y-%m')
    with closing(connect(primary)) as root:
        root.execute('BEGIN')
        role=officer(root,user) if user.get('role')=='Officer' else None
        if user['role']=='Officer' and not role:
            raise ValueError('No approval assignment.')
        sites=[]
        names={h['id']:h['name'] for h in hospitals.directory(root)}
        for key,name in names.items():
            site=root.execute('SELECT * FROM facilities WHERE hospital=?',(key,)).fetchone()
            if role:
                if not site or not eligible(site,role):
                    continue
            elif not user.get('central') and key!=branch:
                continue
            path=hospitals.database(primary,key) if key else primary
            if not path.is_file():
                continue
            with closing(connect(path)) as db:
                db.execute('BEGIN')
                item=dict(site) if site else dict(district=lifecycle.district(db),block='')
                item.update(id=key,name=name,score=monthly(db,month),prior=monthly(db,previous))
                if role:
                    item['count']=db.execute('SELECT COUNT(*) FROM equipment WHERE retired_at IS NULL').fetchone()[0]
                sites.append(item)
        bills=[]
        if role or user['role']=='Admin':
            for r in root.execute("""SELECT id,hospital,district,block,reference,supplier,amount,stage,
                    submitted,stamp,payment,source FROM invoices ORDER BY id DESC"""):
                if visible(r,user,branch,role):
                    history=[dict(c) for c in root.execute('SELECT * FROM clearances WHERE invoice=? ORDER BY id',(r['id'],))]
                    bills.append(dict(r,history=history,site=names.get(r['hospital'],'Archived')))
        staff=[]
        if user.get('central') and not branch:
            staff=[dict(r) for r in root.execute("""SELECT o.*,u.name,u.enabled FROM officers o
                JOIN users u ON u.id=o.account""")]
        cases=regional_review.visible_cases(root,user,branch,role,names)
    return dict(sites=sites,cases=cases,ranks=regional_review.district_ranks(sites,previous),bills=bills,month=month,officers=staff,role=dict(role) if role else None)
