"""Local, explainable maintenance recommendations and conflict-safe booking."""
from datetime import date,datetime,timedelta
from statistics import median

import clinic
import operations
import planning
from workshop import number,text

ROUTES={'/api/reschedule':'Moved calendar booking','/api/plan-visit':'Approved suggested visit'}


def suggest(db,key,now=None):
    operations.active(db,key)
    operations.check_hold(db,key)
    now=now or datetime.now()
    if db.execute("""SELECT 1 FROM lent_assets WHERE equipment=? UNION ALL
          SELECT 1 FROM faults f WHERE equipment_id=? AND NOT EXISTS
          (SELECT 1 FROM repairs WHERE fault_id=f.id AND kind='restored')""",(key,key)).fetchone():
        raise ValueError('Choose equipment that is available for planned maintenance.')
    due=db.execute('SELECT due_on FROM service_plans WHERE equipment_id=?',(key,)).fetchone()
    due=date.fromisoformat(due[0]) if due else now.date()+timedelta(days=14)
    history=db.execute("""SELECT COUNT(*) FROM faults WHERE equipment_id=? AND started_at>=?""",
        (key,(now.date()-timedelta(days=365)).isoformat())).fetchone()[0]
    patterns=[[] for _ in range(7)]
    for r in db.execute('SELECT * FROM utilisation WHERE equipment_id=? AND day>=?',(key,(now.date()-timedelta(days=90)).isoformat())):
        patterns[date.fromisoformat(r['day']).weekday()].append(100*r['minutes']/r['capacity'])
    staff=list(db.execute("""SELECT id,name FROM users WHERE role='Technician' AND enabled ORDER BY id"""))
    if not staff:
        raise ValueError('Add an active technician first.')
    busy=list(db.execute('SELECT * FROM calendar_slots WHERE cancelled_by IS NULL AND end>?',(now.isoformat(timespec='minutes'),)))
    holidays={r[0] for r in db.execute('SELECT day FROM holidays')}
    windows=[]
    first=max(now.date(),due-timedelta(days=14))
    for offset in range(28):
        day=first+timedelta(days=offset)
        hours=clinic.read_week(db,day)[day.weekday()]
        if not hours or day.isoformat() in holidays:
            continue
        start=datetime.fromisoformat(day.isoformat()+'T'+hours[0])
        close=datetime.fromisoformat(day.isoformat()+'T'+hours[1])
        pattern=patterns[day.weekday()]
        use=round(median(pattern),1) if pattern else None
        for uid,name in staff:
            load=sum(r['technician']==uid and r['start'][:10]==day.isoformat() for r in busy)
            at=start
            while at+timedelta(hours=1)<=close:
                end=at+timedelta(hours=1)
                a,b=at.isoformat(timespec='minutes'),end.isoformat(timespec='minutes')
                if at>now and not any(r['start']<b and r['end']>a and
                          (r['technician']==uid or r['equipment_id']==key) for r in busy):
                    score=(use if use is not None else 50)+load*12+offset*(1+min(6,history))+max(0,(day-due).days)*100
                    windows.append(dict(equipment_id=key,technician=uid,name=name,start=a,end=b,
                        use=use,load=load,history=history,due=due.isoformat(),score=score))
                    break
                at+=timedelta(minutes=30)
    windows.sort(key=lambda r:(r['score'],r['start'],r['technician']))
    selected={}
    for row in windows:
        selected.setdefault(row['start'][:10],row)
    return list(selected.values())[:3]


def save(db,route,d,user):
    if route=='/api/plan-visit':
        device=number(d.get('equipment_id'))
        row=next((r for r in suggest(db,device) if r['start']==d.get('start') and
                  r['technician']==number(d.get('technician'))),None)
        if not row:
            raise ValueError('Schedule changed. Request fresh recommendations.')
        data=dict(equipment_id=device,technician=row['technician'],start=row['start'],end=row['end'],
                  title='Preventive maintenance')
    else:
        old=db.execute('SELECT * FROM calendar_slots WHERE id=? AND cancelled_by IS NULL',(number(d.get('id')),)).fetchone()
        if not old or user['role']!='Admin' and user['id'] not in (old['technician'],old['creator']):
            raise ValueError('This slot cannot be changed.')
        if old['start']<=datetime.now().isoformat(timespec='minutes'):
            raise ValueError('Choose a future appointment.')
        start=planning.stamp(d.get('start'))
        if start<=datetime.now().isoformat(timespec='minutes') or start==old['start']:
            raise ValueError('Choose a new future time.')
        duration=datetime.fromisoformat(old['end'])-datetime.fromisoformat(old['start'])
        try:
            end=(datetime.fromisoformat(start)+duration).isoformat(timespec='minutes')
        except OverflowError:
            raise ValueError('Invalid appointment end.') from None
        data=dict(start=start,end=end,**{k:old[k] for k in ('title','technician','equipment_id','fault_id')})
        db.execute('UPDATE calendar_slots SET cancelled_by=? WHERE id=?',(user['id'],old['id']))
    planning.book(db,data,user['id'])
    d.update(data)
