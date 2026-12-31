"""Hospital quality reviews, verified maintenance and inventory rounds."""
from datetime import date
import json

import dispatch
import operations
import workshop
from maintenance import update_service
from workshop import number, text

ROUTES={'/api/appeal':'Submitted penalty appeal','/api/ruling':'Decided penalty appeal',
        '/api/stocktake':'Updated annual stocktake','/api/feedback':'Rated repair',
        '/api/investigate':'Completed failure investigation'}
CHECKS=['Identification verified','Planned tasks completed','Test results recorded']


def service(db,d,user):
    key=d.get('equipment_id')
    update_service(db,d,date.today())
    if d['action']=='save':
        if d.get('verified') is True:
            db.execute('INSERT OR IGNORE INTO checked_plans VALUES(?)',(key,))
        return
    if d['action']=='complete' and db.execute('SELECT 1 FROM checked_plans WHERE equipment=?',(key,)).fetchone():
        if d.get('checklist')!=CHECKS:
            raise ValueError('Confirm all maintenance checks.')
        sid=db.execute('SELECT MAX(id) FROM service_history WHERE equipment_id=?',(key,)).fetchone()[0]
        doc=workshop.attach(db,key,user['id'],'maintenance',d.get('proof'))
        db.execute('INSERT INTO service_evidence VALUES(?,?,?)',(sid,doc,json.dumps(CHECKS)))
    if not db.execute('SELECT 1 FROM service_plans WHERE equipment_id=?',(key,)).fetchone():
        db.execute('DELETE FROM checked_plans WHERE equipment=?',(key,))


def stocktake(db,d,actor):
    year=number(d.get('year'),2000,date.today().year)
    current=db.execute('SELECT year FROM audit_rounds WHERE closed IS NULL').fetchone()
    action=d.get('action')
    if action=='Start':
        if current or year!=date.today().year or db.execute('SELECT 1 FROM audit_rounds WHERE year=?',(year,)).fetchone():
            raise ValueError('Only one round per year. Complete the open audit first.')
        db.execute('INSERT INTO audit_rounds(year) VALUES(?)',(year,))
        if not db.execute("""INSERT INTO audit_items(year,equipment,expected)
                    SELECT ?,id,location FROM equipment WHERE retired_at IS NULL""",(year,)).rowcount:
            raise ValueError('There are no active devices to audit.')
        return
    if not current or current[0]!=year:
        raise ValueError('Refresh the audit.')
    if action=='Scan':
        code=text(d.get('code'),512).split('/')[-1].lower()
        if not db.execute("""UPDATE audit_items SET actual=?,verifier=?,checked=datetime('now','localtime')
                WHERE year=? AND equipment=(SELECT equipment_id FROM equipment_labels WHERE code=?)
                AND checked IS NULL""",(text(d.get('location'),80),actor,year,code)).rowcount:
            raise ValueError('Label outside this round or already scanned.')
    elif action=='Close':
        pending=db.execute('SELECT COUNT(*) FROM audit_items WHERE year=? AND checked IS NULL',(year,)).fetchone()[0]
        if d.get('missing')!=pending:
            raise ValueError('Review the latest missing count before closing.')
        db.execute("UPDATE audit_rounds SET closed=datetime('now','localtime'),report=? WHERE year=?",
                   (text(d.get('report'),500),year))
    else:
        raise ValueError('Choose an inventory action.')


def save(db,route,d,user):
    actor=user['id']
    if route=='/api/stocktake':
        return stocktake(db,d,actor)
    key=number(d.get('id'))
    note=text(d.get('note'),500)
    if route=='/api/feedback':
        if not db.execute("""SELECT 1 FROM repairs WHERE fault_id=? AND kind='restored'""",(key,)).fetchone() or not db.execute(
            'INSERT OR IGNORE INTO repair_feedback(fault,department,rating,note,actor) VALUES(?,?,?,?,?)',
            (key,text(d.get('department'),80),number(d.get('rating'),1,10),note,actor)).rowcount:
            raise ValueError('Choose a restored repair without feedback.')
    elif route=='/api/investigate':
        if not db.execute("""UPDATE investigations SET actor=?,findings=?,stamp=datetime('now','localtime')
                WHERE fault=? AND actor IS NULL""",(actor,note,key)).rowcount:
            raise ValueError('Select a pending investigation.')
    elif route=='/api/appeal':
        if user['role']!='Vendor' or not db.execute("""SELECT 1 FROM assessments a JOIN work_orders w ON w.id=a.work_id
                WHERE w.vendor=? AND w.id=? AND a.decision='Confirm' AND a.amount>0""",(actor,key)).fetchone() or not db.execute(
                'INSERT OR IGNORE INTO penalty_appeals(work,claim) VALUES(?,?)',(key,note)).rowcount:
            raise ValueError('Choose your own confirmed penalty without an existing appeal.')
    elif route=='/api/ruling':
        decision=d.get('decision')
        if decision not in ('Uphold','Reverse') or not db.execute("""UPDATE penalty_appeals
                SET decision=?,reviewer=?,reason=?,decided=datetime('now','localtime')
                WHERE work=? AND decision IS NULL""",(decision,actor,note,key)).rowcount:
            raise ValueError('Select a pending appeal.')


def report(db):
    def rows(query):
        return [dict(r) for r in db.execute(query)]
    return dict(checks=CHECKS,feedback=rows('SELECT * FROM repair_feedback ORDER BY stamp DESC'),
        investigations=rows('SELECT * FROM investigations ORDER BY fault DESC'),
        rounds=rows('SELECT * FROM audit_rounds ORDER BY year DESC'),
        items=rows("""SELECT a.*,e.asset_tag,e.name,u.name AS operator FROM audit_items a
          JOIN equipment e ON a.equipment=e.id LEFT JOIN users u ON a.verifier=u.id ORDER BY e.asset_tag"""))


def analysis(db,d):
    key=number(d.get('equipment_id'))
    operations.active(db,key)
    price=dispatch.parse_cost(d.get('price'))
    quote=dispatch.parse_cost(d.get('quote'))
    if not price:
        raise ValueError('Enter a replacement cost greater than zero.')
    rows=db.execute("""SELECT f.id,COALESCE(SUM(c.paise),0) FROM faults f
        LEFT JOIN repairs r ON r.fault_id=f.id LEFT JOIN repair_costs c ON c.repair_id=r.id
        WHERE f.equipment_id=? AND datetime(f.started_at)>=datetime('now','localtime','-365 days')
        GROUP BY f.id HAVING MAX(r.kind='restored')=1""",(key,)).fetchall()
    spent=sum(r[1] for r in rows)
    return dict(restored_last_year=len(rows),repair_paise_last_year=spent,quote_paise=quote,
                replacement_paise=price,forecast_paise=quote+spent,
                forecast_percent=round(100*(quote+spent)/price,1))
