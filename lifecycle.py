"""Hospital-specific equipment lifecycle and shared custody register."""
from contextlib import closing
import json
import math
import sqlite3

import contracts
import hospitals
import operations
import planning
from dispatch import parse_cost
from workshop import attach, number, text

DISTRICTS = ('Ajmer|Alwar|Balotra|Banswara|Baran|Barmer|Beawar|Bharatpur|Bhilwara|Bikaner|Bundi|'
             'Chittorgarh|Churu|Dausa|Deeg|Dholpur|Didwana-Kuchaman|Dungarpur|Hanumangarh|Jaipur|'
             'Jaisalmer|Jalore|Jhalawar|Jhunjhunu|Jodhpur|Karauli|Khairthal-Tijara|Kota|Kotputli-Behror|'
             'Nagaur|Pali|Phalodi|Pratapgarh|Rajsamand|Salumbar|Sawai Madhopur|Sikar|Sirohi|'
             'Sri Ganganagar|Tonk|Udaipur').split('|')
ACTIONS={'/api/district':'Changed district','/api/lifecycle':'Recorded equipment milestone',
         '/api/forecast':'Saved demand forecast','/api/shipment':'Inter-hospital transfer',
         '/api/contract':'Set SLA terms','/api/assessment':'Reviewed proposed penalty',
         '/api/departments':'Assigned departments'}
CHECKS=['Power','Space','Infrastructure','Trained operator']
NEXT={'Ready':'Installed','Installed':'Inspected','Inspected':'Accepted',
      'Proposed':'Committee approval','Committee approval':'Auction','Auction':'Disposed'}


def district(db):
    row=db.execute("SELECT value FROM workspace_info WHERE key='district'").fetchone()
    return row[0] if row else ''


def stage(db,key):
    # Rejected proposals and cancelled shipments preserve the previous commissioning state.
    steps=db.execute("""SELECT stage FROM asset_events WHERE equipment_id=? AND stage!='Department'
        ORDER BY id DESC""",(key,))
    for row in steps:
        if row[0] in ('Rejected','Cancelled'):
            prior=next(steps,None)
            if prior and prior[0]=='Committee approval':
                next(steps,None)
        else:
            return row[0]
    return ''


def log(db,key,step,note,actor,doc=None):
    db.execute('INSERT INTO asset_events(equipment_id,stage,note,actor,document) VALUES(?,?,?,?,?)',
               (key,step,note,actor,doc))


def retire(db,key,actor):
    request=dict(equipment_id=key)
    planning.protect_equipment(db,request,True,actor)
    operations.change_equipment(db,request,None,True)


def milestone(db,d,user):
    key=number(d.get('equipment_id'))
    operations.active(db,key)
    prev=stage(db,key)
    step=d.get('stage')
    actor=user['id']
    admin=user['role']=='Admin'
    locked=prev in ('Proposed','Committee approval','Auction','Transfer requested')
    note=text(d.get('note'),500)
    doc=None
    if step=='Checklist' and not locked and prev not in ('Installed','Inspected','Accepted'):
        checks=d.get('checks')
        if not isinstance(checks,list) or any(c not in CHECKS for c in checks):
            raise ValueError('Select valid checks.')
        note=', '.join(c+(' ✓' if c in checks else ' ✗') for c in CHECKS)+' · '+note
        if all(c in checks for c in CHECKS):
            step='Ready'
    elif step=='Proposed' and not locked:
        operations.block_dispatch(db,key,True)
    elif step=='Rejected' and prev in ('Proposed','Committee approval') and admin:
        pass
    elif step and NEXT.get(prev)==step and (admin or step in ('Installed','Inspected')):
        if step in ('Installed','Accepted','Committee approval','Disposed'):
            doc=attach(db,key,actor,'lifecycle',d.get('file'))
        if step=='Auction':
            note+=f" · INR {parse_cost(d.get('cost'))/100:.2f}"
        if step=='Disposed':
            retire(db,key,actor)
    else:
        raise ValueError('Check the required previous step and your permissions.')
    d['stage']=step
    log(db,key,step,note,actor,doc)


def shipments(db,primary,branch):
    if branch:
        db.execute('ATTACH DATABASE ? AS registry',(str(primary),))
        return 'registry.consignments'
    return 'consignments'


def identity(db,key):
    return dict(db.execute("""SELECT name,asset_tag,manufacturer,model,serial_number
        FROM equipment WHERE id=?""",(key,)).fetchone())


def ship(db,d,user,primary,branch):
    table=shipments(db,primary,branch)
    directory={r['id']:r['name'] for r in hospitals.directory(db)} if not branch else {
        0:'Primary hospital',**dict(db.execute('SELECT id,name FROM registry.branches'))}
    uid=user['id']
    action=d.get('action')
    if action=='request' and user.get('central'):
        key=number(d.get('equipment_id'))
        operations.active(db,key)
        operations.block_dispatch(db,key,True)
        to=number(d.get('destination'),0,9999)
        if to==branch or to not in directory or stage(db,key) in ('Proposed','Committee approval','Auction','Transfer requested'):
            raise ValueError('Choose a different hospital and an eligible device.')
        ref=text(d.get('reference'))
        d['id']=db.execute(f"""INSERT INTO {table}(origin,destination,device,snapshot,state,reference)
            VALUES(?,?,?,?,'Requested',?)""",(branch,to,key,json.dumps(identity(db,key)),ref)).lastrowid
        log(db,key,'Transfer requested',directory[to]+' · '+ref,uid)
        return
    row=db.execute(f'SELECT * FROM {table} WHERE id=?',(number(d.get('id')),)).fetchone()
    if row and row['origin']==branch and row['state']=='Requested' and action in ('dispatch','cancel'):
        key=row['device']
        if action=='dispatch':
            if identity(db,key)!=json.loads(row['snapshot']):
                raise ValueError('Device details changed. Cancel and request again.')
            retire(db,key,uid)
        state='Dispatched' if action=='dispatch' else 'Cancelled'
        db.execute(f'UPDATE {table} SET state=? WHERE id=?',(state,row['id']))
        log(db,key,state,directory[row['destination']]+' · '+row['reference'],uid)
    elif row and row['destination']==branch and row['state']=='Dispatched' and action=='receive':
        asset=json.loads(row['snapshot'])
        tag=text(d.get('asset_tag'),30)
        try:
            key=db.execute("""INSERT INTO equipment(name,asset_tag,location,manufacturer,model,serial_number)
                VALUES(?,?,?,?,?,?)""",(asset['name'],tag,text(d.get('location'),80),asset['manufacturer'],
                asset['model'],asset['serial_number'])).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError('Use a unique receiving asset tag.') from None
        db.execute(f"UPDATE {table} SET state='Received',received=? WHERE id=?",(key,row['id']))
        log(db,key,'Received',directory[row['origin']]+' · '+asset['asset_tag']+' · '+row['reference'],uid)
        d['equipment_id']=key
    else:
        raise ValueError('Transfer unavailable for this hospital or stage.')


def save(db,route,d,user,primary,branch):
    actor=user['id']
    if route=='/api/district':
        if d.get('name') not in DISTRICTS:
            raise ValueError('Choose a Rajasthan district.')
        db.execute("INSERT OR REPLACE INTO workspace_info VALUES('district',?)",(d['name'],))
    elif route=='/api/lifecycle':
        milestone(db,d,user)
    elif route=='/api/shipment':
        ship(db,d,user,primary,branch)
    elif route=='/api/contract':
        contracts.configure(db,d,actor)
    elif route=='/api/assessment':
        contracts.decide(db,d,actor)
    elif route=='/api/forecast':
        d['id']=db.execute("""INSERT INTO forecasts(department,kind,volume,capacity,growth,actor)
            VALUES(?,?,?,?,?,?)""",(text(d.get('department'),80),text(d.get('kind'),80),number(d.get('volume'),0),
            number(d.get('capacity')),number(d.get('growth'),0,1000),actor)).lastrowid
    elif route=='/api/departments':
        dept=text(d.get('department'),80)
        keys=d.get('items')
        if not isinstance(keys,list) or not 1<=len(keys)<=500:
            raise ValueError('Choose 1 to 500 devices.')
        for key in keys:
            operations.active(db,key)
            db.execute("""INSERT INTO asset_profiles(equipment_id,department,guide) VALUES(?,?,'')
                ON CONFLICT(equipment_id) DO UPDATE SET department=excluded.department""",(key,dept))
            log(db,key,'Department',dept,actor)
        d['equipment_id']=keys


def overview(db,devices,primary,branch,connect,user):
    forecasts=[]
    for row in db.execute('SELECT * FROM forecasts ORDER BY id DESC'):
        r=dict(row)
        stock=[d for d in devices if (d['profile'].get('department') or d['location']).casefold()==r['department'].casefold()
               and r['kind'].casefold() in (d['name'].casefold(),d['model'].casefold())]
        required=math.ceil(r['volume']*(100+r['growth'])/(100*r['capacity']))
        ready=sum(not d['open'] for d in stock)
        forecasts.append(dict(r,required=required,stock=len(stock),ready=ready,gap=max(0,required-ready)))
    moves=[]
    if user['role']=='Admin':
        with closing(connect(primary)) as root:
            names={r['id']:r['name'] for r in hospitals.directory(root)}
            for r in root.execute("""SELECT * FROM consignments WHERE origin=? OR
                    (destination=? AND state IN ('Dispatched','Received')) ORDER BY id DESC""",(branch,branch)):
                moves.append(dict(r,source=names[r['origin']],target=names[r['destination']],asset=json.loads(r['snapshot'])))
    events=[dict(r) for r in db.execute("""SELECT a.*,u.name AS author FROM asset_events a
        JOIN users u ON a.actor=u.id ORDER BY a.id DESC""")]
    return dict(district=district(db),districts=DISTRICTS,forecasts=forecasts,events=events,moves=moves,
                contracts=contracts.rules(db))
