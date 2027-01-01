"""Local, advisory financial reviews. Monetary values are integer paise."""
from collections import defaultdict
from datetime import date,datetime
import hashlib
import json
import re
import sqlite3
from statistics import median

import hospitals
import operations
from assurance import one,stamp
from dispatch import parse_cost
from workshop import number,text

ROUTES={'/api/reward':'Reviewed quarterly incentive','/api/anomaly':'Reviewed purchasing alert',
        '/api/capital':'Updated capital plan'}


def fy():
    today=date.today()
    return today.year-int(today.month<4)


def incentive(db,d):
    vendor=number(d.get('vendor'))
    quarter=text(d.get('quarter'))
    if not re.fullmatch(r'20[0-9]{2}-Q[1-4]',quarter):
        raise ValueError('Enter a calendar quarter such as 2026-Q1.')
    start=int(quarter[:4])*12+3*(int(quarter[-1])-1)
    now=date.today()
    if start+3>now.year*12+now.month-1:
        raise ValueError('Select a completed quarter.')
    rules={key:number(d.get(key),1,100) for key in ('target','speed','rebate')}
    work=[]
    for r in db.execute("""SELECT w.id,w.approved_at,w.signed_at,w.closed_at,c.resolve,
         a.amount,a.decision,p.decision appeal,p.claim FROM work_orders w JOIN clocks t ON w.id=t.work_id
         JOIN contracts c ON c.id=t.contract_id LEFT JOIN assessments a ON a.work_id=w.id
         LEFT JOIN penalty_appeals p ON p.work=w.id WHERE w.vendor=? AND w.state='Closed'""",(vendor,)):
        end=datetime.fromisoformat(r['closed_at'])
        if not start<=end.year*12+end.month-1<start+3:
            continue
        if r['claim'] and not r['appeal']:
            raise ValueError('Decide outstanding penalty appeals first.')
        spent=(datetime.fromisoformat(r['signed_at'])-datetime.fromisoformat(r['approved_at'])).total_seconds()
        met=0<=spent<=r['resolve']*36*rules['speed']
        penalty=r['amount'] if r['decision']=='Confirm' and r['appeal']!='Reverse' else 0
        work.append((r['id'],met,penalty))
    if not work:
        raise ValueError('No closed, timed orders for this vendor and quarter.')
    met=sum(row[1] for row in work)
    amount=sum(row[2] for row in work)
    eligible=met*100>=rules['target']*len(work)
    return dict(rules,vendor=vendor,quarter=quarter,total=len(work),met=met,penalties=amount,
                eligible=eligible,rebate_paise=(amount*rules['rebate']+50)//100 if eligible else 0,
                orders=sorted(row[0] for row in work))


def signals(db,primary,branch,connect):
    groups=defaultdict(list)
    alerts=[]
    def add(rule,ids,description):
        token=hashlib.sha256(json.dumps([rule,ids,description]).encode()).hexdigest()
        alerts.append(dict(id=token,rule=rule,details=description))
    with hospitals.primary_reader(db,primary,branch,connect) as book:
        for row in book.execute("""SELECT id,supplier,reference,amount,source FROM invoices
             WHERE hospital=? AND stage!='Rejected' ORDER BY id""",(branch,)):
            key=tuple(''.join(c for c in row[field].casefold() if c.isalnum()) for field in ('supplier','reference'))
            group=groups[key]
            if group:
                add('Similar invoices',[group[0],row['id']],f"{row['supplier']} · invoices #{group[0]} and #{row['id']} share a normalized reference")
            group.append(row['id'])
    prices=defaultdict(list)
    pairs=defaultdict(list)
    for r in db.execute("SELECT * FROM supplies WHERE stage!='Cancelled' ORDER BY id"):
        item=r['name'].casefold()
        cost=r['cost']/r['qty']
        past=prices[item]
        if len(past)>=2 and cost>1.5*median(past) and median(past)>0:
            add('High unit price',r['id'],f"{r['reference']} · {r['name']} · ₹{cost/100:,.2f} vs prior median ₹{median(past)/100:,.2f}")
        if r['stage']=='Received':
            past.append(cost)
        key=(item,r['supplier'].casefold(),r['stamp'][:10])
        pairs[key].append(r['id'])
        if len(pairs[key])==3:
            add('Repeated orders',pairs[key],f"{r['supplier']} · {r['name']} · 3 orders on {key[2]} · IDs {pairs[key]}")
    reviewed={r['fingerprint']:dict(r) for r in db.execute('SELECT * FROM anomaly_reviews')}
    for item in alerts:
        item['review']=reviewed.get(item['id'])
    return alerts


def report(db,primary,branch,connect):
    capital=[]
    year=fy()
    for r in db.execute("""SELECT e.id,a.purchased,a.replacement,a.paid,c.year,c.cost,c.rationale,c.actor,c.decision,
                 c.approved_by FROM equipment e LEFT JOIN asset_profiles a ON a.equipment_id=e.id
                 LEFT JOIN capital c ON c.device=e.id WHERE e.retired_at IS NULL"""):
        due=max(year,int(r['purchased'][:4])+7) if r['purchased'] else None
        capital.append(dict(r,suggested=due,price=r['cost'] or r['replacement'] or r['paid']))
    rewards=[dict(r,snapshot=json.loads(r['snapshot'])) for r in db.execute('SELECT * FROM incentive_reviews ORDER BY id DESC')]
    return dict(capital=capital,fy=year,rewards=rewards,anomalies=signals(db,primary,branch,connect))


def save(db,route,d,user,primary,branch,connect):
    action=d.get('action')
    uid=user['id']
    choice=d.get('decision')
    if route=='/api/anomaly':
        key=text(d.get('fingerprint'))
        if choice not in ('Escalate','Explained') or not any(a['id']==key for a in signals(db,primary,branch,connect)):
            raise ValueError('Select a current alert and decision.')
        one(db.execute('INSERT OR IGNORE INTO anomaly_reviews(fingerprint,reviewer,verdict,reason) VALUES(?,?,?,?)',
                       (key,uid,choice,text(d.get('note'),500))))
    elif route=='/api/capital':
        key=number(d.get('equipment_id'))
        operations.active(db,key)
        if action=='plan':
            cost=parse_cost(d.get('cost'))
            if not cost:
                raise ValueError('Enter a positive estimate.')
            one(db.execute("""INSERT INTO capital(device,year,cost,rationale,actor) VALUES(?,?,?,?,?)
                ON CONFLICT(device) DO UPDATE SET year=excluded.year,cost=excluded.cost,rationale=excluded.rationale,
                actor=excluded.actor,approved_by=NULL,decision=NULL,reviewed=NULL WHERE decision='Reject'""",
                (key,number(d.get('year'),fy(),fy()+4),cost,text(d.get('note'),500),uid)))
        elif choice in ('Approve','Reject'):
            one(db.execute("""UPDATE capital SET decision=?,approved_by=?,reviewed=?
                WHERE device=? AND decision IS NULL AND year=? AND cost=? AND rationale=?""",
                (choice,uid,stamp(),key,number(d.get('year')),number(d.get('price'),1,10**12),text(d.get('rationale'),500))))
        else:
            raise ValueError('Choose a decision.')
    elif action=='propose':
        snap=incentive(db,d)
        try:
            d['id']=db.execute('INSERT INTO incentive_reviews(vendor,quarter,snapshot,creator) VALUES(?,?,?,?)',
                 (snap['vendor'],snap['quarter'],json.dumps(snap),uid)).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError('A decision already exists or is pending.') from None
    elif choice in ('Approve','Reject'):
        key=number(d.get('id'))
        row=db.execute('SELECT * FROM incentive_reviews WHERE id=? AND decision IS NULL',(key,)).fetchone()
        if not row:
            raise ValueError('Choose a pending proposal.')
        snap=json.loads(row['snapshot'])
        if choice=='Approve' and (not snap['eligible'] or snap!=incentive(db,snap)):
            raise ValueError('Ineligible or outdated calculation. Reject and recalculate.')
        one(db.execute('UPDATE incentive_reviews SET decision=?,reviewer=?,note=?,reviewed=? WHERE id=? AND decision IS NULL',
                       (choice,uid,text(d.get('note'),500),stamp(),key)))
    else:
        raise ValueError('Choose a quarterly calculation or decision.')
