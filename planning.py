"""Calendar, purchasing and team workflows. The caller owns a single write transaction."""
from collections import defaultdict
from datetime import datetime, timedelta
from math import ceil
import sqlite3

import dispatch
from downtime import working_minutes
from maintenance import calendar_date
import operations
from operations import active
from workshop import number, text, open_fault

ACTIONS = {
    'handover':'Transferred repair', 'ack':'Acknowledged handover', 'mention':'Mentioned colleague',
    'alert':'Updated notification', 'book':'Booked calendar slot', 'cancel-slot':'Cancelled booking',
    'room':'Mapped room', 'transfer':'Moved equipment', 'cause':'Classified fault',
    'reserve':'Updated reserved stock', 'lead':'Updated lead time', 'purchase':'Requested parts',
    'quote':'Added supplier quote', 'order':'Decided purchase', 'receive':'Received purchase'
}


def notify(db, recipient, message, page):
    db.execute('INSERT INTO alerts(recipient,message,page) VALUES(?,?,?)',(recipient,message,page))


def admins(db, message, page):
    for row in db.execute("SELECT id FROM users WHERE enabled=1 AND role='Admin'"):
        notify(db,row[0],message,page)


def stamp(raw):
    try:
        moment = datetime.strptime(raw,'%Y-%m-%dT%H:%M')
    except (TypeError,ValueError):
        raise ValueError('Choose a valid date and time.') from None
    return moment.isoformat(timespec='minutes')


def book(db,d,uid):
    start,end = stamp(d.get('start')), stamp(d.get('end'))
    if end<=start or end<=datetime.now().isoformat(timespec='minutes'):
        raise ValueError('The end must be after the start and in the future.')
    tech,device,fid = d.get('technician'),d.get('equipment_id'),d.get('fault_id')
    if fid is not None:
        device=open_fault(db,fid)
    if device is not None:
        active(db,device)
        if fid is None:
            operations.check_hold(db,device)
        if db.execute('SELECT 1 FROM lent_assets WHERE equipment=?',(device,)).fetchone():
            raise ValueError('Equipment is on loan.')
    if tech is not None:
        if not db.execute("SELECT 1 FROM users WHERE id=? AND enabled=1 AND role='Technician'",
                          (number(tech),)).fetchone():
            raise ValueError('Choose an active technician.')
    if tech is None and device is None:
        raise ValueError('Choose equipment or a technician.')
    conflict=db.execute("""SELECT id FROM calendar_slots WHERE cancelled_by IS NULL AND start<? AND end>?
                           AND (equipment_id=? OR technician=?)""",(end,start,device,tech)).fetchone()
    if conflict:
        raise ValueError(f'Equipment or technician already booked in slot #{conflict[0]}.')
    title=text(d.get('title'),120)
    slot=db.execute('''INSERT INTO calendar_slots(equipment_id,technician,creator,fault_id,start,end,title)
                       VALUES(?,?,?,?,?,?,?)''',(device,tech,uid,fid,start,end,title)).lastrowid
    if tech:
        notify(db,tech,f'Scheduled · {title} · {start.replace("T"," ")}','planner')
    d.update(id=slot,equipment_id=device)


def last_move(db,device):
    return db.execute('SELECT * FROM transfers WHERE equipment_id=? ORDER BY id DESC LIMIT 1',(device,)).fetchone()


def move(db,d,uid):
    device=d.get('equipment_id')
    active(db,device)
    current=db.execute('''SELECT e.location,l.code FROM equipment e JOIN equipment_labels l ON l.equipment_id=e.id
                        WHERE e.id=?''',(device,)).fetchone()
    if current['code']!=d.get('code'):
        raise ValueError('Scan the label for this device.')
    latest=last_move(db,device)
    if (latest['id'] if latest else None)!=d.get('previous') or current['location']!=d.get('origin'):
        raise ValueError('Location or custody changed. Scan the device again.')
    kind=d.get('kind')
    out=latest and latest['kind']=='Checkout'
    if kind=='Return' and out:
        destination=latest['origin']
        person=''
    elif kind in ('Checkout','Transfer') and not out:
        destination=text(d.get('destination'),80)
        person=text(d.get('custodian'),80,kind=='Checkout')
        if destination.casefold()==current['location'].casefold():
            raise ValueError('Choose another room.')
    else:
        raise ValueError('Return checked-out equipment before moving it again.')
    db.execute('INSERT INTO transfers(equipment_id,kind,origin,destination,custodian,actor) VALUES(?,?,?,?,?,?)',
               (device,kind,current['location'],destination,person,uid))
    db.execute('UPDATE equipment SET location=? WHERE id=?',(destination,device))


def protect_equipment(db,d,retire,uid):
    device=d.get('equipment_id')
    active(db,device)
    last=last_move(db,device)
    if last and last['kind']=='Checkout' and (retire or last['destination']!=d.get('location')):
        raise ValueError('Return checked-out equipment first.')
    if not retire:
        origin=db.execute('SELECT location FROM equipment WHERE id=?',(device,)).fetchone()[0]
        destination=text(d.get('location'),80)
        if origin!=destination:
            db.execute("""INSERT INTO transfers(equipment_id,kind,origin,destination,custodian,actor)
                          VALUES(?,'Transfer',?,?,'',?)""",(device,origin,destination,uid))
    if retire and db.execute('''SELECT 1 FROM calendar_slots WHERE equipment_id=? AND cancelled_by IS NULL
                               AND end>?''',(device,datetime.now().isoformat(timespec='minutes'))).fetchone():
        raise ValueError('Cancel upcoming bookings before retirement.')


def issue(db,pid,fid,qty):
    """Consume a repair's own reservation first. Other repairs keep their holds."""
    own=db.execute('SELECT quantity FROM holds WHERE part_id=? AND fault_id=?',(pid,fid)).fetchone()
    if own:
        if own[0]<=qty:
            db.execute('DELETE FROM holds WHERE part_id=? AND fault_id=?',(pid,fid))
        else:
            db.execute('UPDATE holds SET quantity=quantity-? WHERE part_id=? AND fault_id=?',(qty,pid,fid))
    remaining=db.execute('SELECT COALESCE(SUM(quantity),0) FROM holds WHERE part_id=?',(pid,)).fetchone()[0]
    if not db.execute('SELECT 1 FROM stores WHERE id=? AND quantity>=?',(pid,qty+remaining)).fetchone():
        raise ValueError('Not enough free stock. Check reservations or request more parts.')


def purchasing(db,route,d,uid):
    fid=d.get('fault_id')
    if route in ('lead','reserve','purchase'):
        pid=number(d.get('part_id'))
        part=db.execute('SELECT * FROM stores WHERE id=?',(pid,)).fetchone()
        if not part:
            raise ValueError('Unknown part.')
        if route=='lead':
            db.execute('INSERT OR REPLACE INTO lead_times VALUES(?,?)',(pid,number(d.get('days'),1,365)))
            return
        if fid is not None:
            open_fault(db,fid)
        qty=number(d.get('quantity'),0 if route=='reserve' else 1)
        if route=='reserve':
            if fid is None:
                raise ValueError('Choose a repair.')
            db.execute('DELETE FROM holds WHERE part_id=? AND fault_id=?',(pid,fid))
            if qty:
                issue(db,pid,fid,qty)
                db.execute('INSERT INTO holds VALUES(?,?,?)',(pid,fid,qty))
        else:
            d['id']=db.execute('INSERT INTO purchases(part_id,fault_id,quantity,creator) VALUES(?,?,?,?)',
                               (pid,fid,qty,uid)).lastrowid
            admins(db,f"Request #{d['id']} · {qty} × {part['sku']}",'purchasing')
        return
    key=number(d.get('id'))
    req=db.execute('SELECT * FROM purchases WHERE id=?',(key,)).fetchone()
    if not req:
        raise ValueError('Unknown purchase.')
    if route=='receive':
        if req['state']!='Approved':
            raise ValueError('Only approved, unreceived orders can be received.')
        pid,qty=req['part_id'],req['quantity']
        db.execute("UPDATE purchases SET state='Received',received=datetime('now','localtime') WHERE id=?",(key,))
        db.execute('UPDATE stores SET quantity=quantity+? WHERE id=?',(qty,pid))
        db.execute('INSERT INTO movements(part_id,delta,actor) VALUES(?,?,?)',(pid,qty,uid))
        notify(db,req['creator'],f'Parts received for request #{key}','purchasing')
        return
    if req['state']!='Requested':
        raise ValueError('This request already has a decision.')
    if route=='quote':
        amount=dispatch.parse_cost(d.get('amount'))
        if not amount:
            raise ValueError('Enter a positive total price.')
        db.execute('INSERT INTO quotes(purchase_id,supplier,paise,lead) VALUES(?,?,?,?)',
                   (key,text(d.get('supplier')),amount,number(d.get('lead'),1,365)))
        admins(db,f'Quote added to request #{key}','purchasing')
        return
    if d.get('decision')=='reject':
        db.execute("UPDATE purchases SET state='Rejected',approver=? WHERE id=?",(uid,key))
    elif d.get('decision')=='approve':
        quote=db.execute('SELECT * FROM quotes WHERE purchase_id=? AND id=?',(key,number(d.get('quote_id')))).fetchone()
        eta=calendar_date(d.get('eta'))
        if not quote or eta<datetime.now().date():
            raise ValueError('Choose a matching quote and a current or future delivery date.')
        db.execute("UPDATE purchases SET state='Approved',approver=?,selected=?,eta=? WHERE id=?",
                   (uid,quote['id'],eta.isoformat(),key))
        db.execute('INSERT OR REPLACE INTO lead_times VALUES(?,?)',(req['part_id'],quote['lead']))
    else:
        raise ValueError('Approve or reject the request.')
    notify(db,req['creator'],f"Purchase #{key} · "+('Approved' if d['decision']=='approve' else 'Rejected'),'purchasing')


def change(db,route,d,user):
    uid=user['id']
    fid=d.get('fault_id')
    if route in ('purchase','quote','order','receive','reserve','lead'):
        purchasing(db,route,d,uid)
    elif route=='handover':
        open_fault(db,fid)
        recipient=number(d.get('recipient'))
        if recipient==uid:
            raise ValueError('Choose a different technician.')
        dispatch.assign(db,fid,recipient,d.get('previous'))
        step=text(d.get('next_step'),500)
        db.execute('INSERT INTO handovers(fault_id,sender,recipient,blocker,next_step) VALUES(?,?,?,?,?)',
                   (fid,uid,recipient,text(d.get('blocker',''),300,False),step))
        notify(db,recipient,f"{user['name']} handed over report #{fid} · {step}",'handover')
    elif route=='ack':
        if not db.execute("""UPDATE handovers SET acknowledged=datetime('now','localtime')
                             WHERE id=? AND recipient=? AND acknowledged IS NULL""",(number(d.get('id')),uid)).rowcount:
            raise ValueError('Handover already acknowledged or unavailable.')
    elif route=='mention':
        recipient=number(d.get('recipient'))
        if not db.execute('SELECT 1 FROM users WHERE id=? AND enabled=1 AND id NOT IN (SELECT account FROM vendors)',(recipient,)).fetchone():
            raise ValueError('Choose an active colleague.')
        if fid is not None:
            open_fault(db,fid,True)
        prefix=f'Report #{fid} · ' if fid else ''
        notify(db,recipient,prefix+user['name']+' mentioned you · '+text(d.get('message'),500),'tasks' if fid else 'inbox')
    elif route=='alert':
        action=d.get('action')
        if action not in ('read','unread','snooze'):
            raise ValueError('Invalid notification action.')
        wake=(datetime.now()+timedelta(hours=1)).isoformat(timespec='minutes') if action=='snooze' else None
        if not db.execute('UPDATE alerts SET seen=?,wake=? WHERE id=? AND recipient=?',
                          (action=='read',wake,number(d.get('id')),uid)).rowcount:
            raise ValueError('Unknown notification.')
    elif route=='book':
        book(db,d,uid)
    elif route=='cancel-slot':
        key=number(d.get('id'))
        slot=db.execute('SELECT * FROM calendar_slots WHERE id=? AND cancelled_by IS NULL',(key,)).fetchone()
        if not slot or (user['role']!='Admin' and uid not in (slot['creator'],slot['technician'])):
            raise ValueError('Only the creator, assigned technician or admin can cancel.')
        db.execute('UPDATE calendar_slots SET cancelled_by=? WHERE id=?',(uid,key))
        if slot['technician']:
            notify(db,slot['technician'],'Cancelled · '+slot['title'],'planner')
    elif route=='room':
        if text(d.get('floor'),60).casefold()=='unmapped':
            raise ValueError('Choose a named floor. Unmapped is reserved.')
        try:
            db.execute('''INSERT INTO rooms(floor,name,x,y) VALUES(?,?,?,?)
                          ON CONFLICT(name) DO UPDATE SET floor=excluded.floor,x=excluded.x,y=excluded.y''',
                       (text(d.get('floor'),60),text(d.get('name'),80),number(d.get('x'),1,6),number(d.get('y'),1,6)))
        except sqlite3.IntegrityError:
            raise ValueError('Another room occupies that cell on this floor.') from None
    elif route=='transfer':
        move(db,d,uid)
    elif route=='cause':
        if not db.execute('SELECT 1 FROM faults WHERE id=?',(number(fid),)).fetchone():
            raise ValueError('Unknown fault.')
        db.execute('INSERT OR REPLACE INTO causes VALUES(?,?)',(fid,text(d.get('cause'),80)))


def breakdown(db, faults, beginning, now, shifts, holidays):
    """One cause per report. Collapse overlaps within the same device and cause."""
    labels=dict(db.execute('SELECT fault_id,cause FROM causes'))
    spans=defaultdict(list)
    names={}
    for f in faults:
        f['cause']=labels.get(f['id'],'Unclassified')
        f['repeat']=False
        key=f['cause'].casefold()
        names.setdefault(key,f['cause'])
        end=next((datetime.fromisoformat(u['occurred_at']) for u in f['updates'] if u['kind']=='restored'),None)
        spans[f['equipment_id'],key].append((datetime.fromisoformat(f['started_at']),end,f))
    result={}
    for (_,key),rows in spans.items():
        group=result.setdefault(key,dict(cause=names[key],minutes=0,reports=0,repeats=0))
        group['minutes']+=working_minutes([(a,b) for a,b,_ in rows],beginning,now,shifts,holidays=holidays)
        episodes=[]
        for a,b,f in sorted(rows,key=lambda r:r[0]):
            if a>now:
                continue
            if a>=beginning:
                group['reports']+=1
            if episodes and (episodes[-1] is None or a<=episodes[-1]):
                episodes[-1]=max(episodes[-1],b) if b and episodes[-1] else None
            else:
                if episodes and key!='unclassified' and a-episodes[-1]<=timedelta(days=30):
                    f['repeat']=True
                    if a>=beginning:
                        group['repeats']+=1
                episodes.append(b)
    return sorted((g for g in result.values() if g['reports'] or g['minutes']),key=lambda g:-g['minutes'])


def overview(db,devices,shop,now):
    def rows(query,args=()):
        return [dict(row) for row in db.execute(query,args)]
    by_id={device['id']:device for device in devices}
    for device in devices:
        device['transfers']=[]
    for item in rows('SELECT t.*,u.name AS operator FROM transfers t JOIN users u ON u.id=t.actor ORDER BY t.id DESC'):
        by_id[item['equipment_id']]['transfers'].append(item)
    requests=rows('''SELECT p.*,s.sku,s.name,u.name AS requester,a.name AS approver_name
                     FROM purchases p JOIN stores s ON s.id=p.part_id JOIN users u ON u.id=p.creator
                     LEFT JOIN users a ON a.id=p.approver ORDER BY p.id DESC''')
    quotes=defaultdict(list)
    for q in rows('SELECT * FROM quotes ORDER BY paise'):
        quotes[q['purchase_id']].append(q)
    inbound=defaultdict(int)
    for p in requests:
        p['quotes']=quotes[p['id']]
        if p['state']=='Approved':
            inbound[p['part_id']]+=p['quantity']
    lead=dict(db.execute('SELECT part_id,days FROM lead_times'))
    held=defaultdict(int)
    holds=rows('SELECT h.*,s.sku FROM holds h JOIN stores s ON s.id=h.part_id')
    for h in holds:
        held[h['part_id']]+=h['quantity']
    usage=dict(db.execute('''SELECT part_id,-SUM(delta) FROM movements WHERE delta<0 AND stamp>=? AND stamp<=?
                             GROUP BY part_id''',((now-timedelta(days=90)).isoformat(' ',timespec='seconds'),
                                                  now.isoformat(' ',timespec='seconds'))))
    for p in shop['parts']:
        pid=p['id']
        p.update(reserved=held[pid],free=p['quantity']-held[pid],lead=lead.get(pid,7),
                 used=usage.get(pid,0),incoming=inbound[pid])
        demand=ceil(p['used']*p['lead']/90)
        p['forecast']=demand
        p['reorder']=max(0,demand+p['minimum']-p['free']-p['incoming'])
    return dict(rooms=rows('SELECT * FROM rooms ORDER BY floor,y,x'),holds=holds,purchases=requests,
                people=rows('SELECT id,name,role FROM users WHERE enabled=1 AND id NOT IN (SELECT account FROM vendors) ORDER BY name'),
                slots=rows('''SELECT c.*,u.name AS staff,p.name AS booked_by FROM calendar_slots c
                              LEFT JOIN users u ON u.id=c.technician JOIN users p ON p.id=c.creator
                              WHERE cancelled_by IS NULL ORDER BY start'''),
                handovers=rows('''SELECT h.*,s.name AS sent_by,r.name AS sent_to FROM handovers h
                                  JOIN users s ON h.sender=s.id JOIN users r ON h.recipient=r.id
                                  ORDER BY h.id DESC'''))
