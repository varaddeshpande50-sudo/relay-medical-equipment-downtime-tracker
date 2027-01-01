"""Central capacity planning. Transfers always use Relay's manual dispatch workflow."""
from contextlib import closing
from datetime import datetime
from math import ceil, radians, sin, cos, asin, sqrt
import sqlite3

import governance
import hospitals
import lifecycle
import regional_review
from assurance import one
from workshop import number,text


def depot(db,d,user,primary,branch):
    action=d.get('action')
    prefix=governance.registry(db,primary,branch)
    if action=='receive':
        key=number(d.get('id'))
        row=db.execute(f"""SELECT l.qty,d.sku,d.name FROM {prefix}depot_log l JOIN {prefix}depots d ON l.depot=d.id
                WHERE l.id=? AND l.destination=? AND l.received IS NULL""",(key,branch)).fetchone()
        if not row:
            raise ValueError('Shipment unavailable or already delivered.')
        part=db.execute('SELECT * FROM stores WHERE sku=?',(row['sku'],)).fetchone()
        if part and part['name'].casefold()!=row['name'].casefold():
            raise ValueError('SKU names differ. Reconcile the local register before receipt.')
        if part:
            pid=part['id']
            db.execute('UPDATE stores SET quantity=quantity+? WHERE id=?',(row['qty'],pid))
        else:
            pid=db.execute('INSERT INTO stores(sku,name,quantity,minimum) VALUES(?,?,?,0)',
                           (row['sku'],row['name'],row['qty'])).lastrowid
        db.execute('INSERT INTO movements(part_id,delta,actor) VALUES(?,?,?)',(pid,row['qty'],user['id']))
        one(db.execute(f"""UPDATE {prefix}depot_log SET received=datetime('now','localtime'),receiver=?
            WHERE id=? AND received IS NULL""",(user['email'],key)))
        return
    if not user.get('central') or branch:
        raise ValueError('Open the primary Super Admin workspace.')
    qty=number(d.get('quantity'))
    destination=None
    if action=='stock':
        zone,sku,name=text(d.get('zone'),80),text(d.get('sku'),40),text(d.get('name'),80)
        minimum=number(d.get('minimum'),0)
        prior=db.execute('SELECT * FROM depots WHERE zone=? AND sku=?',(zone,sku)).fetchone()
        if prior and prior['name'].casefold()!=name.casefold():
            raise ValueError('Different part registered against this SKU.')
        db.execute("""INSERT INTO depots(zone,sku,name,balance,minimum) VALUES(?,?,?,?,?)
              ON CONFLICT(zone,sku) DO UPDATE SET balance=balance+excluded.balance,minimum=excluded.minimum""",
                   (zone,sku,name,qty,minimum))
        key=db.execute('SELECT id FROM depots WHERE zone=? AND sku=?',(zone,sku)).fetchone()[0]
    elif action=='dispatch':
        key=number(d.get('id'))
        destination=number(d.get('destination'),0,9999)
        if destination not in {s['id'] for s in hospitals.directory(db)}:
            raise ValueError('Unknown hospital.')
        one(db.execute('UPDATE depots SET balance=balance-? WHERE id=? AND balance>=?',(qty,key,qty)))
    else:
        raise ValueError('Unknown warehouse action.')
    ref=text(d.get('reference'))
    if db.execute('SELECT 1 FROM depot_log WHERE reference=? COLLATE NOCASE',(ref,)).fetchone():
        raise ValueError('Warehouse reference already recorded.')
    d['id']=db.execute('INSERT INTO depot_log(depot,qty,destination,reference,actor) VALUES(?,?,?,?,?)',
                       (key,qty,destination,ref,user['email'])).lastrowid


def km(a,b):
    if a.get('latitude') is None or b.get('latitude') is None:
        return None
    x,y=radians(a['latitude']),radians(b['latitude'])
    lng=radians(a['longitude']-b['longitude'])
    return round(12742*asin(sqrt(min(1,sin((x-y)/2)**2+cos(x)*cos(y)*sin(lng/2)**2))))


def census(db,reserved=()):
    busy={r[0] for r in db.execute("""SELECT DISTINCT equipment_id FROM faults f WHERE NOT EXISTS
          (SELECT 1 FROM repairs r WHERE r.kind='restored' AND r.fault_id=f.id)""")}
    ages=dict(db.execute('''SELECT equipment_id,MAX((julianday('now','localtime')-julianday(started_at))*24)
         FROM faults f WHERE NOT EXISTS(SELECT 1 FROM repairs r WHERE r.kind='restored' AND r.fault_id=f.id)
         GROUP BY equipment_id'''))
    import operations
    held=operations.holds(db)
    usage={r[0]:round(100*r[1]/r[2],1) for r in db.execute("""SELECT equipment_id,SUM(minutes),SUM(capacity)
          FROM utilisation WHERE day>=date('now','localtime','-29 days') GROUP BY equipment_id""") if r[2]}
    fleet=[]
    for r in db.execute("""SELECT e.id,e.name,e.asset_tag,e.model,coalesce(nullif(p.department,''),e.location) dept
           FROM equipment e LEFT JOIN asset_profiles p ON e.id=p.equipment_id WHERE e.retired_at IS NULL"""):
        key=r['id']
        eligible=key not in reserved
        try:
            regional_review.available(db,key)
        except ValueError:
            eligible=False
        if lifecycle.stage(db,key) in ('Ready','Installed','Inspected','Received'):
            eligible=False
        fleet.append(dict(r,down=key in busy,eligible=eligible,hours=ages.get(key,0),quarantine=key in held,usage=usage.get(key)))
    demand=[]
    for f in db.execute("""SELECT * FROM forecasts WHERE id IN
            (SELECT MAX(id) FROM forecasts GROUP BY lower(department),lower(kind))"""):
        required=ceil(f['volume']*(100+f['growth'])/(100*f['capacity']))
        matches=[a['id'] for a in fleet if a['eligible'] and a['dept'].casefold()==f['department'].casefold()
                 and f['kind'].casefold() in (a['name'].casefold(),a['model'].casefold())]
        demand.append(dict(kind=f['kind'],department=f['department'],required=required,
                           gap=max(0,required-len(matches)),matches=matches))
    return fleet,demand


def recommendations(sites):
    # Greedy assignment with no repeated asset or donor department below its reserve.
    picks=[]
    used=set()
    for b in sorted(sites,key=lambda s:-s['gap']):
        for need in b['demand']:
            if not need['gap']:
                continue
            candidates=[]
            for a in sites:
                if a==b:
                    continue
                distance=km(a,b)
                for item in a['fleet']:
                    if not item['eligible'] or need['kind'].casefold() not in (item['name'].casefold(),item['model'].casefold()):
                        continue
                    load=item['usage']
                    if load is not None and load>30:
                        continue
                    score=(load if load is not None else 50)+(distance if distance is not None else 500)/20
                    candidates.append((score,a,item,distance))
            left=need['gap']
            for _,a,item,distance in sorted(candidates,key=lambda c:c[0]):
                def free(key):
                    return (a['id'],key) not in used
                if not left or not free(item['id']):
                    continue
                peers=[d for d in a['fleet'] if d['eligible'] and d['dept']==item['dept']
                       and d['name'].casefold()==item['name'].casefold() and free(d['id'])]
                if len(peers)<2 or any(item['id'] in f['matches'] and sum(map(free,f['matches']))<=f['required']
                                      for f in a['demand']):
                    continue
                picks.append(dict(origin=a['id'],destination=b['id'],asset=item,km=distance,
                                  department=need['department'],gap=need['gap']))
                used.add((a['id'],item['id']))
                left-=1
    return picks


def network(primary,branch,user,connect):
    central=user.get('central')
    sites=[]
    missing=[]
    with closing(connect(primary)) as root:
        directory=hospitals.directory(root)
        logs=[dict(r) for r in root.execute("""SELECT l.*,d.zone,d.name,d.sku FROM depot_log l JOIN depots d
              ON l.depot=d.id WHERE ? OR l.destination=? ORDER BY l.id DESC""",(bool(central),branch))]
        depots=[dict(r,shortfall=max(0,r['minimum']+r['issued']-r['balance'])) for r in root.execute("""
           SELECT d.*,coalesce((SELECT SUM(qty) FROM depot_log WHERE destination IS NOT NULL AND depot=d.id
             AND sent>=datetime('now','localtime','-90 days')),0) issued FROM depots d""")] if central else []
        for h in directory:
            key=h['id']
            if not central and key!=branch:
                continue
            path=hospitals.database(primary,key) if key else primary
            site=root.execute('SELECT * FROM facilities WHERE hospital=?',(key,)).fetchone()
            if not path.is_file():
                missing.append(h['name'])
                continue
            try:
                with closing(connect(path)) as db:
                    db.execute('BEGIN')
                    reserved={r[0] for r in root.execute("SELECT equipment FROM loans WHERE lender=? AND stage='Approved'",(key,))}
                    fleet,demand=census(db,reserved)
            except sqlite3.OperationalError:
                missing.append(h['name'])
                continue
            sites.append({**h,**(dict(site) if site else {}),'fleet':fleet,'demand':demand,
                          'down':sum(a['down'] for a in fleet),'gap':sum(f['gap'] for f in demand)})
    return dict(sites=sites,suggestions=recommendations(sites),depots=depots,logs=logs,
                missing=missing,updated=datetime.now().isoformat(timespec='seconds'))

def answer(sites,question):
    """Read-only intent matching over authorised hospital records."""
    import re
    query=text(question,200).casefold()
    match=re.search(r'(\d+)\s*(?:h|hour|घंट)',query)
    limit=int(match.group(1)) if match else 0
    if re.search('short|need|demand|कमी',query):
        intent='shortages'
    elif re.search('quarant|safety|सुरक्षा',query):
        intent='quarantine'
    elif re.search('down|offline|fault|unavailable|repair|outage|खराब|बंद',query):
        intent='down'
    elif re.search('available|ready|spare|उपलब्ध',query):
        intent='available'
    elif re.search('inventory|fleet|equipment|stock|devices',query):
        intent='fleet'
    else:
        raise ValueError('Ask about downtime, available units, quarantine, shortages or fleet size.')
    def words(s):
        return {w.rstrip('s') for w in re.findall(r'[a-z0-9-]+',s.casefold()) if len(w)>2}
    vocabulary=set()
    for site in sites:
        for d in site['fleet']:
            vocabulary.update(words(d['name']+' '+d['model']+' '+d['asset_tag']))
        for f in site['demand']:
            vocabulary.update(words(f['kind']))
    tokens=(words(query)&vocabulary)-{'equipment','device','available','down','repair','hospital','unit','primary'}
    generic={'unit','device','equipment','inventory','machine','stock','fleet','hospital','site','type'}
    if not tokens and not (words(query)&generic) and re.search(r'\b(?:which|are|how|have|the)\b',query) and not re.search('short|demand|need|quarant|safety',query):
        raise ValueError('No matching equipment name. Use a registered name or ask about all devices.')
    found=[]
    for site in sites:
        if intent=='shortages':
            count=sum(r['gap'] for r in site['demand'] if not tokens or tokens&words(r['kind']))
        else:
            def include(d):
                if tokens and not tokens&words(d['name']+' '+d['model']+' '+d['asset_tag']):
                    return False
                return (intent=='fleet' or (intent=='available' and d['eligible']) or
                        (intent=='quarantine' and d['quarantine']) or
                        (intent=='down' and d['down'] and d['hours']>=limit))
            count=sum(map(include,site['fleet']))
        if count:
            found.append(dict(name=site['name'],count=count))
    return dict(intent=intent,hours=limit if intent=='down' else 0,matched=sorted(tokens),
                results=sorted(found,key=lambda x:-x['count']),total=sum(r['count'] for r in found),sites=len(sites))
