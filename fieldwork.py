"""Hospital service desk, gate passes, usage, purchase orders and coverage changes."""
from datetime import date,timedelta
import sqlite3

from dispatch import parse_cost
from maintenance import calendar_date
import operations
import planning
from workshop import number,text,open_fault

ROUTES={'/api/ticket':'Logged helpdesk complaint','/api/custody':'Updated external custody',
        '/api/usage':'Recorded utilisation','/api/supply':'Updated equipment supply',
        '/api/renewal':'Updated maintenance renewal'}


def future(value):
    day=calendar_date(value)
    if day<date.today():
        raise ValueError('Choose today or a later date.')
    return day.isoformat()


def save(db,route,d,user,record):
    uid=user['id']
    if route=='/api/ticket':
        channel=d.get('channel')
        if channel not in ('Telephone','IVRS','Walk-in','Email'):
            raise ValueError('Choose a contact channel.')
        caller=text(d.get('caller'),100)
        record(db,'/api/faults',d,user)
        d['id']=db.execute('INSERT INTO helpdesk(fault_id,channel,caller,operator) VALUES(?,?,?,?)',
                           (d['fault_id'],channel,caller,uid)).lastrowid
    elif route=='/api/usage':
        device=number(d.get('equipment_id'))
        operations.active(db,device)
        day=calendar_date(d.get('day'))
        if day>date.today():
            raise ValueError('Cannot log future usage.')
        capacity=number(d.get('capacity'),1,1440)
        try:
            d['id']=db.execute("""INSERT INTO utilisation(equipment_id,day,minutes,capacity,cases,note,actor)
                VALUES(?,?,?,?,?,?,?)""",(device,day.isoformat(),number(d.get('minutes'),0,capacity),capacity,
                number(d.get('cases'),0),text(d.get('note',''),200,False),uid)).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError('This device already has a log for that date.') from None
    elif route=='/api/custody':
        custody(db,d,uid)
    elif route=='/api/supply':
        supply(db,d,user,record)
    else:
        renewal(db,d,user)


def custody(db,d,uid):
    if d.get('action')=='return':
        if not db.execute("""UPDATE custody SET returned=datetime('now','localtime'),receiver=?,receipt=?
                WHERE id=? AND returned IS NULL""",(uid,text(d.get('receipt')),number(d.get('id')))).rowcount:
            raise ValueError('No outstanding handover.')
        return
    kind=d.get('kind')
    if kind not in ('Gate pass','Standby'):
        raise ValueError('Choose a gate pass or replacement.')
    key=open_fault(db,d.get('fault_id'))
    last=planning.last_move(db,key)
    if kind=='Gate pass' and last and last['kind']=='Checkout':
        raise ValueError('Return the device before external dispatch.')
    reference=text(d.get('reference'),100)
    if kind=='Standby' and db.execute("""SELECT 1 FROM custody WHERE kind='Standby' AND returned IS NULL
            AND reference=? COLLATE NOCASE""",(reference,)).fetchone():
        raise ValueError('That replacement is already on loan.')
    try:
        d['id']=db.execute("""INSERT INTO custody(fault_id,equipment_id,kind,vendor,reference,due,actor)
            VALUES(?,?,?,?,?,?,?)""",(d['fault_id'],key,kind,text(d.get('vendor')),reference,future(d.get('due')),uid)).lastrowid
    except sqlite3.IntegrityError:
        raise ValueError('An active record already exists for this device.') from None


def block_dispatch(db,key,retiring=False):
    if db.execute("""SELECT 1 FROM custody WHERE equipment_id=? AND returned IS NULL
                    AND (kind='Gate pass' OR ?)""",(key,retiring)).fetchone():
        raise ValueError('Confirm the outstanding equipment return first.')


def supply(db,d,user,record):
    uid=user['id']
    action=d.get('action')
    if action=='create':
        try:
            d['id']=db.execute("""INSERT INTO supplies(name,supplier,cost,qty,due,reference,creator)
                 VALUES(?,?,?,?,?,?,?)""",(text(d.get('name'),80),text(d.get('supplier')),parse_cost(d.get('cost')),
                 number(d.get('qty'),1,10000),future(d.get('due')),text(d.get('reference'),80),uid)).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError('Supply reference already exists.') from None
        return
    key=number(d.get('id'))
    row=db.execute('SELECT * FROM supplies WHERE id=?',(key,)).fetchone()
    if not row:
        raise ValueError('Unknown supply order.')
    stage=row['stage']
    if action=='receive' and stage in ('Shipped','Partial'):
        item=dict(asset_tag=d.get('asset_tag'),name=row['name'],location=d.get('location'),
                  serial_number=d.get('serial_number',''),received=date.today().isoformat())
        record(db,'/api/equipment',item,user)
        device=db.execute('SELECT id FROM equipment WHERE asset_tag=?',(item['asset_tag'].strip(),)).fetchone()[0]
        d['equipment_id']=device
        db.execute('INSERT INTO deliveries(equipment_id,supply,actor) VALUES(?,?,?)',(device,key,uid))
        count=db.execute('SELECT COUNT(*) FROM deliveries WHERE supply=?',(key,)).fetchone()[0]
        new='Received' if count==row['qty'] else 'Partial'
    elif action=='cancel' and stage in ('Draft','Issued'):
        new='Cancelled'
    elif action=='issue' and stage=='Draft':
        new='Issued'
    elif action=='ship' and stage=='Issued':
        new='Shipped'
    else:
        raise ValueError('Invalid supply transition.')
    db.execute('UPDATE supplies SET stage=? WHERE id=?',(new,key))
    d['stage']=new


def renewal(db,d,user):
    uid=user['id']
    if d.get('action')=='request':
        device=number(d.get('equipment_id'))
        operations.active(db,device)
        coverage=db.execute('SELECT contract_end FROM coverage WHERE equipment_id=?',(device,)).fetchone()
        until=future(d.get('until_day'))
        if not coverage or not coverage[0] or until<=coverage[0] or d.get('kind') not in ('AMC','CMC'):
            raise ValueError('Set existing coverage and extend the contract end date.')
        try:
            d['id']=db.execute("""INSERT INTO renewals(equipment_id,previous,contract,kind,until_day,cost,requested)
                VALUES(?,?,?,?,?,?,?)""",(device,coverage[0],text(d.get('contract')),d['kind'],until,
                parse_cost(d.get('cost')),uid)).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError('Renewal already pending.') from None
        planning.admins(db,'Contract renewal awaiting approval','procurement')
        return
    key=number(d.get('id'))
    decision=d.get('decision')
    r=db.execute('SELECT * FROM renewals WHERE id=? AND decision IS NULL',(key,)).fetchone()
    if not r or decision not in ('Approve','Reject') or user['role']!='Admin':
        raise ValueError('Choose a pending renewal as administrator.')
    if decision=='Approve':
        operations.active(db,r['equipment_id'])
        future(r['until_day'])
        if not db.execute("""UPDATE coverage SET contract=?,contract_end=?
                WHERE equipment_id=? AND contract_end=?""",(r['kind']+' '+r['contract'],r['until_day'],
                r['equipment_id'],r['previous'])).rowcount:
            raise ValueError('Coverage changed. Reject this request and submit a new one.')
    db.execute('UPDATE renewals SET decision=?,reviewer=? WHERE id=?',(decision,uid,key))


def summary(db):
    result={}
    for table in ('custody','utilisation','helpdesk','supplies','deliveries','renewals'):
        result[table]=[dict(r) for r in db.execute('SELECT * FROM '+table+' ORDER BY rowid DESC')]
    result['expiring']=[dict(r) for r in db.execute("""SELECT c.* FROM coverage c JOIN equipment e ON e.id=c.equipment_id
        WHERE e.retired_at IS NULL AND c.contract_end IS NOT NULL AND c.contract_end<=?
        AND NOT EXISTS(SELECT 1 FROM renewals r WHERE r.equipment_id=e.id AND r.decision IS NULL)
        ORDER BY c.contract_end""",((date.today()+timedelta(days=60)).isoformat(),))]
    return result
