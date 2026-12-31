"""Immutable contract versions and advisory, never collected, SLA assessments."""
from datetime import datetime, timedelta
from math import ceil

from dispatch import parse_cost
from workshop import number, text


def rules(db):
    return [dict(r) for r in db.execute("""SELECT c.*,u.name AS supplier FROM contracts c
        LEFT JOIN users u ON u.id=c.vendor WHERE c.id IN (
        SELECT MAX(id) FROM contracts GROUP BY vendor,CASE WHEN vendor IS NULL THEN '' ELSE lower(title) END)
        ORDER BY c.id DESC""")]


def configure(db,d,actor):
    vendor=d.get('vendor')
    if vendor is not None and not db.execute('SELECT 1 FROM vendors WHERE account=?',(number(vendor),)).fetchone():
        raise ValueError('Choose a vendor.')
    hours=[number(d.get(k),1,8760) for k in ('ack','attend','resolve')]
    if sorted(hours)!=hours:
        raise ValueError('Use increasing deadlines from release.')
    title=text(d.get('name'),80)
    d['id']=db.execute("""INSERT INTO contracts(vendor,title,ack,attend,resolve,rate,cap,actor)
        VALUES(?,?,?,?,?,?,?,?)""",(vendor,title,*hours,parse_cost(d.get('rate')),parse_cost(d.get('cap')),actor)).lastrowid


def release(db,order,choice):
    vendor=order['vendor']
    valid=rules(db)
    specific=[c for c in valid if vendor and c['vendor']==vendor]
    choices=specific or [c for c in valid if not c['vendor']]
    if choice is not None:
        choices=[c for c in choices if c['id']==number(choice)]
        if not choices:
            raise ValueError('Choose a current contract for this supplier.')
    if len(choices)>1:
        raise ValueError('Select a vendor contract for this order.')
    if choices:
        db.execute('INSERT INTO clocks(work_id,contract_id) VALUES(?,?)',(order['id'],choices[0]['id']))


def milestone(db,row,user,action):
    clock=db.execute('SELECT * FROM clocks WHERE work_id=?',(row['id'],)).fetchone()
    if action=='sign':
        if clock and not clock['attended']:
            raise ValueError('Record acknowledgement and attendance first.')
        return
    permitted=user['role']=='Vendor' if row['vendor'] else user['role']=='Technician'
    expected='attend' if clock and clock['acknowledged'] else 'acknowledge'
    if not permitted or not clock or action!=expected or clock['attended']:
        raise ValueError('This milestone is unavailable.')
    column='acknowledged' if action=='acknowledge' else 'attended'
    db.execute(f"UPDATE clocks SET {column}=datetime('now','localtime') WHERE work_id=?",(row['id'],))


def timers(db,now=None):
    now=now or datetime.now().replace(microsecond=0)
    result={}
    for r in db.execute("""SELECT c.*,t.*,w.approved_at,w.signed_at,w.vendor AS supplier_id,w.state,
        a.decision,a.reason,a.amount FROM clocks t JOIN contracts c ON c.id=t.contract_id
        JOIN work_orders w ON w.id=t.work_id LEFT JOIN assessments a ON a.work_id=t.work_id
        WHERE w.state!='Cancelled'"""):
        start=datetime.fromisoformat(r['approved_at'])
        steps=[]
        for key,column in [('ack','acknowledged'),('attend','attended'),('resolve','signed_at')]:
            deadline=start+timedelta(hours=r[key])
            done=r[column]
            delta=int((deadline-(datetime.fromisoformat(done) if done else now)).total_seconds())
            steps.append(dict(key=key,due=deadline.isoformat(),done=done,seconds=delta))
        # Charge only the largest delay, rounding up once, with a per-order ceiling.
        late=max(0,-min(s['seconds'] for s in steps))
        amount=min(r['cap'],ceil(late/3600)*r['rate']) if r['supplier_id'] else 0
        result[r['work_id']]=dict(title=r['title'],steps=steps,breach=bool(late),
            active=any(not s['done'] and s['seconds']<0 for s in steps),
            proposed=amount,decision=r['decision'],reason=r['reason'],amount=r['amount'],closed=r['state']=='Closed')
    return result


def decide(db,d,actor):
    key=number(d.get('id'))
    t=timers(db).get(key)
    decision=d.get('decision')
    if not t or not t['closed'] or not t['proposed'] or t['decision'] or decision not in ('Confirm','Waive'):
        raise ValueError('Select an unreviewed closed breach.')
    db.execute("""INSERT INTO assessments(work_id,decision,amount,reason,reviewer)
        VALUES(?,?,?,?,?)""",(key,decision,t['proposed'] if decision=='Confirm' else 0,text(d.get('reason'),500),actor))
