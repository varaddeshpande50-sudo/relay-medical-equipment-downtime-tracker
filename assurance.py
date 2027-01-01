"""Safety holds, quarterly inspections, training and verifiable local certificates."""
from datetime import date, datetime
import hashlib
import hmac
import json
import os
import secrets
import sqlite3

import operations
import planning
from maintenance import calendar_date
from workshop import attach, number, text

ROUTES={'/api/safety':'Updated safety quarantine','/api/course':'Recorded practical training',
        '/api/round':'Updated quarterly inspection','/api/seal':'Updated certificate',
        '/api/callback':'Updated callback','/api/building':'Assigned hospital floor'}


def require(user,role):
    if user['role']!=role:
        raise ValueError(f'{role} access required.')


def one(cursor):
    if cursor.rowcount!=1:
        raise ValueError('This record changed or is unavailable. Refresh and check its status.')


def stamp():
    return datetime.now().isoformat(timespec='seconds')


def hold(db,fid,actor):
    db.execute('INSERT INTO safety_flags(fault,reporter) VALUES(?,?)',(fid,actor))
    planning.admins(db,f'Critical safety flag #{fid} · device quarantined','assurance3')


def safety(db,d,user):
    key=number(d.get('id'))
    note=text(d.get('note'),500)
    if d.get('action')=='inspect':
        require(user,'Technician')
        one(db.execute("""UPDATE safety_flags SET technician=?,inspection=?,inspected=?
            WHERE fault=? AND technician IS NULL AND admin IS NULL""",(user['id'],note,stamp(),key)))
        planning.admins(db,f'Safety inspection #{key} ready for clearance','assurance3')
    elif d.get('action')=='clear':
        require(user,'Admin')
        one(db.execute("""UPDATE safety_flags SET admin=?,decision=?,cleared=?
            WHERE fault=? AND technician IS NOT NULL AND technician<>? AND admin IS NULL""",
            (user['id'],note,stamp(),key,user['id'])))
    else:
        raise ValueError('Choose inspection or clearance.')


def inspection(db,d,user):
    action=d.get('action')
    uid=user['id']
    if action=='schedule':
        require(user,'Admin')
        device=number(d.get('equipment_id'))
        operations.active(db,device)
        lead=number(d.get('lead'))
        if not db.execute("SELECT 1 FROM users WHERE id=? AND enabled AND role='Technician'",(lead,)).fetchone():
            raise ValueError('Assign an active technician.')
        due=calendar_date(d.get('due'))
        period=f'{due.year}-Q{(due.month+2)//3}'
        try:
            d['id']=db.execute('INSERT INTO inspections(device,due,period,lead) VALUES(?,?,?,?)',
                               (device,due.isoformat(),period,lead)).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError('Already scheduled for that quarter.') from None
        planning.notify(db,lead,f'{period} inspection due {due}','assurance3')
        return
    key=number(d.get('id'))
    row=db.execute('SELECT * FROM inspections WHERE id=?',(key,)).fetchone()
    if not row:
        raise ValueError('Unknown inspection.')
    note=text(d.get('note'),500)
    if action=='inspect':
        require(user,'Technician')
        if row['lead']!=uid:
            raise ValueError('Only the assigned technician can submit this inspection.')
        if d.get('field') is True:
            import standards
            if row['findings']:
                raise ValueError('This inspection is already submitted.')
            standards.field_check(db,d,user)
            doc=db.execute('SELECT photo FROM field_checks WHERE inspection=?',(key,)).fetchone()[0]
        else:
            doc=attach(db,row['device'],uid,'inspection',d.get('file'))
        one(db.execute('UPDATE inspections SET findings=?,document=?,inspected=? WHERE id=? AND findings IS NULL',
                       (note,doc,stamp(),key)))
    elif action=='correct':
        one(db.execute("""UPDATE inspections SET remedy=?,action_by=?,fixed=? WHERE id=?
            AND findings IS NOT NULL AND remedy IS NULL""",(note,uid,stamp(),key)))
    elif action=='verify':
        require(user,'Admin')
        one(db.execute("""UPDATE inspections SET ruling=?,reviewer=?,verified=? WHERE id=?
            AND remedy IS NOT NULL AND verified IS NULL AND lead<>?""",(note,uid,stamp(),key,uid)))
    else:
        raise ValueError('Unknown inspection action.')


def record_for(db,kind,source):
    tables={'Training':'training','Inspection':'inspections'}
    if kind not in tables:
        raise ValueError('Select a course or inspection.')
    row=db.execute(f"""SELECT r.*,e.asset_tag,e.name,d.payload FROM {tables[kind]} r
        JOIN equipment e ON r.device=e.id JOIN documents d ON d.id=r.document WHERE r.id=?""",(source,)).fetchone()
    if not row or (kind=='Inspection' and not row['verified']):
        raise ValueError('Complete the record and its evidence first.')
    info=dict(row)
    info['file_sha256']=hashlib.sha256(info.pop('payload')).hexdigest()
    return info


def signature(db,cert):
    data=record_for(db,cert['kind'],cert['source'])
    key=os.getenv('RELAY_CERT_KEY')
    if not key:
        key=db.execute("SELECT value FROM workspace_info WHERE key='cert_key'").fetchone()[0]
    values=[cert[k] for k in ('code','kind','source','approver','issued')]
    return hmac.new(key.encode(),json.dumps([values,data],sort_keys=True).encode(),'sha256').hexdigest()


def certificate(db,d,user):
    require(user,'Admin')
    if d.get('action')=='revoke':
        one(db.execute("UPDATE attestations SET revoked=?, reason=? WHERE code=? AND revoked IS NULL",
                       (stamp(),text(d.get('note'),500),text(d.get('code')))))
        return
    kind=text(d.get('kind'))
    source=number(d.get('id'))
    record_for(db,kind,source)
    code=secrets.token_hex(12)
    db.execute("INSERT OR IGNORE INTO workspace_info VALUES('cert_key',?)",(secrets.token_hex(32),))
    one(db.execute('INSERT OR IGNORE INTO attestations(code,kind,source,approver) VALUES(?,?,?,?)',
                   (code,kind,source,user['id'])))
    cert=db.execute('SELECT * FROM attestations WHERE code=?',(code,)).fetchone()
    db.execute('UPDATE attestations SET digest=? WHERE code=?',(signature(db,cert),code))


def verify(db,code):
    cert=db.execute('SELECT * FROM attestations WHERE code=?',(code,)).fetchone()
    if not cert:
        raise ValueError('No matching certificate in this hospital.')
    valid=hmac.compare_digest(signature(db,cert),cert['digest'])
    return dict(code=code,valid=valid and not cert['revoked'],status='Revoked' if cert['revoked'] else
                'Verified' if valid else 'Record changed',reason=cert['reason'],issued=cert['issued'],
                kind=cert['kind'],source=cert['source'],approver=cert['approver'],
                record=record_for(db,cert['kind'],cert['source']) if valid else None)


def save(db,route,d,user):
    if route=='/api/safety':
        safety(db,d,user)
    elif route=='/api/round':
        inspection(db,d,user)
    elif route=='/api/seal':
        certificate(db,d,user)
    elif route=='/api/course' and d.get('action')=='schedule':
        require(user,'Admin')
        device=number(d.get('equipment_id'))
        operations.active(db,device)
        planned=planning.stamp(d.get('planned'))
        lead=number(d.get('lead'))
        if planned<stamp()[:16] or not db.execute("SELECT 1 FROM users WHERE id=? AND enabled AND role='Technician'",(lead,)).fetchone():
            raise ValueError('Choose a future time and an active technician.')
        cursor=db.execute('INSERT OR IGNORE INTO classes(device,course,planned,lead,creator) VALUES(?,?,?,?,?)',
                          (device,text(d.get('course')),planned,lead,user['id']))
        one(cursor)
        d['id']=cursor.lastrowid
        planning.notify(db,lead,f'Practical training scheduled for {planned}','assurance3')
    elif route=='/api/course':
        key=number(d.get('equipment_id'))
        held=calendar_date(d.get('held'))
        renewal=calendar_date(d.get('renewal'))
        if held>date.today() or held>=renewal:
            raise ValueError('Choose a completed session and a later renewal date.')
        doc=attach(db,key,user['id'],'training',d.get('file'))
        d['id']=db.execute("""INSERT INTO training(device,course,attendees,trainer,held,renewal,document)
          VALUES(?,?,?,?,?,?,?)""",(key,text(d.get('course')),text(d.get('attendees'),1000),user['id'],
                                    held.isoformat(),renewal.isoformat(),doc)).lastrowid
        if d.get('session') is not None:
            one(db.execute('''UPDATE classes SET completed=? WHERE id=? AND lead=? AND device=? AND course=?
                            AND completed IS NULL''',(d['id'],number(d['session']),user['id'],key,text(d['course']))))
    elif route=='/api/building':
        floor=text(d.get('floor'),60)
        if not db.execute('SELECT 1 FROM rooms WHERE floor=?',(floor,)).fetchone():
            raise ValueError('Map a room on this floor first.')
        if text(d.get('building'),80).casefold()=='unmapped':
            raise ValueError('Use a different building name.')
        db.execute('INSERT OR REPLACE INTO buildings VALUES(?,?,?)',
                   (floor,text(d.get('building'),80),number(d.get('level'),-10,200)))
    elif route=='/api/callback':
        key=number(d.get('id'))
        if d.get('action')=='finish':
            one(db.execute("""UPDATE calls SET operator=?,completed=?,outcome=? WHERE ticket=?
                AND callback IS NOT NULL AND completed IS NULL""",(user['id'],stamp(),text(d.get('note'),500),key)))
        else:
            when=planning.stamp(d.get('callback'))
            if when<stamp()[:16]:
                raise ValueError('Schedule a future callback.')
            one(db.execute("""INSERT OR IGNORE INTO calls(external,ticket,callback,operator)
                SELECT ?,id,?,? FROM helpdesk WHERE id=? AND NOT EXISTS
                (SELECT 1 FROM calls WHERE ticket=? AND completed IS NOT NULL)
                ON CONFLICT(ticket) DO UPDATE SET callback=excluded.callback,operator=excluded.operator""",
                ('desk-'+str(key),when,user['id'],key,key)))


def report(db,user):
    def rows(sql):
        return [dict(r) for r in db.execute(sql)]
    info=dict(buildings=rows('SELECT * FROM buildings'),flags=rows('SELECT * FROM safety_flags ORDER BY fault DESC'))
    if user['role']!='Viewer':
        info.update(classes=rows('SELECT * FROM classes WHERE completed IS NULL ORDER BY planned'),
                    training=rows('SELECT * FROM training ORDER BY id DESC'),
                    inspections=rows('SELECT * FROM inspections ORDER BY due'),
                    certificates=rows('SELECT code,kind,source,issued,revoked FROM attestations'),
                    calls=rows("""SELECT h.id,h.fault_id,h.channel,h.caller,c.callback,c.completed,c.outcome
                          FROM helpdesk h LEFT JOIN calls c ON c.ticket=h.id ORDER BY h.id DESC"""))
    return info

def ivrs(db,branch,d,record):
    """Only invoked after checking this hospital's gateway secret in auth."""
    import auth
    import fieldwork
    operator=os.getenv(f'RELAY_IVRS_OPERATOR_{branch}','')
    user=db.execute("SELECT * FROM users WHERE email=? AND enabled=1 AND role='Technician'",(operator,)).fetchone()
    if not user:
        raise ValueError('Configure an enabled IVRS technician.')
    ref='ivr-'+text(d.get('call_id'),80)
    prior=db.execute('SELECT ticket,fault_id FROM calls JOIN helpdesk ON id=ticket WHERE external=?',(ref,)).fetchone()
    if prior:
        return dict(prior,duplicate=True)
    row=db.execute('SELECT id FROM equipment WHERE asset_tag=? COLLATE NOCASE',(text(d.get('asset_tag'),30),)).fetchone()
    if not row:
        raise ValueError('Unknown asset tag.')
    ticket=dict(channel='IVRS',caller=text(d.get('caller'),100),equipment_id=row[0],
                timestamp=d.get('timestamp',stamp()[:16]),note=text(d.get('issue'),500),
                safety=d.get('safety') is True)
    fieldwork.save(db,'/api/ticket',ticket,user,record)
    db.execute('INSERT INTO calls(external,ticket,callback) VALUES(?,?,?)',
               (ref,ticket['id'],planning.stamp(d['callback']) if d.get('callback') else None))
    auth.audit(db,user['id'],'Registered IVRS call',str(ticket['id']))
    return dict(ticket=ticket['id'],fault_id=ticket['fault_id'],acknowledged=True)
