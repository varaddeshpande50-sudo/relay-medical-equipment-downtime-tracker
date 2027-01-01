"""Explainable operational indicators and an optional, previewed aggregate summary."""
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from statistics import median
import json
import os
import re
from urllib.request import Request, urlopen

import dispatch
import planning
from downtime import merged_intervals
from workshop import number, text


def condition(device, intervals, now):
    episodes=merged_intervals(intervals,datetime.min,now)
    recent=sum(start>=now-timedelta(days=90) for start,_ in episodes)
    deductions={}
    if recent:
        deductions['Outages in 90 days']=min(35,10*recent)
    if device['open']:
        deductions['Currently unavailable']=35
    if device['plan'] and device['plan']['days_left']<0:
        deductions['Service overdue']=15
    if device['calibrations'] and device['calibrations'][0]['days']<0:
        deductions['Calibration overdue']=15
    gaps=[(b[0]-a[1]).total_seconds()/86400 for a,b in zip(episodes,episodes[1:])]
    estimate=None
    if len(gaps)>=2 and not device['open']:
        spacing=median(gaps[-6:])
        estimate=(episodes[-1][1]+timedelta(days=spacing)).date().isoformat()
    return dict(score=100-sum(deductions.values()),deductions=deductions,estimate=estimate,
                gaps=min(6,len(gaps)),recent=recent)


def enrich(db,devices,faults,staff,intervals,plan,now):
    skills=dict(db.execute('SELECT account,skills FROM expertise'))
    jobs=Counter(f['owner'] for f in faults if not f['closed'])
    booked=Counter()
    for slot in plan['slots']:
        start=max(now,datetime.fromisoformat(slot['start']))
        end=min(now+timedelta(days=7),datetime.fromisoformat(slot['end']))
        if end>start:
            booked[slot['technician']]+=(end-start).total_seconds()/3600
    for member in staff:
        uid=member['id']
        member.update(skills=skills.get(uid,''),load=jobs[uid],booked=round(booked[uid],1))
    grouped=defaultdict(list)
    for f in faults:
        grouped[f['equipment_id']].append(f)
    levels=dict(db.execute('SELECT fault_id,max(level) FROM ladder_log GROUP BY fault_id'))
    for device in devices:
        key=device['id']
        device['health']=condition(device,intervals[key],now)
        history=grouped[key]
        causes=Counter(f['cause'] for f in history if f['cause']!='Unclassified')
        last=max((u for f in history for u in f['updates']),key=lambda u:u['occurred_at'],default=None)
        device['brief']=dict(reports=len(history),closed=sum(f['closed'] for f in history),
                             top=causes.most_common(3),latest=last['note'] if last else '',
                             when=last['occurred_at'] if last else '')
        for f in history:
            f['level']=levels.get(f['id'],0)
            if f['closed'] or not staff:
                continue
            source=' '.join((device['name'],device['model'],device['manufacturer'],f['description'],f['cause'])).casefold()
            def fit(person):
                return [s.strip() for s in person['skills'].split(',') if s.strip() and
                        re.search(r'(?<!\w)'+re.escape(s.strip().casefold())+r'(?!\w)',source)]
            def rank(person):
                return (person['load']*2+person['booked']-6*min(3,len(fit(person))),person['id'])
            best=min(staff,key=rank)
            f['suggestion']=dict(id=best['id'],matched=fit(best))


def save_skills(db,d):
    uid=number(d.get('technician'))
    if not db.execute("SELECT 1 FROM users WHERE enabled AND role='Technician' AND id=?",(uid,)).fetchone():
        raise ValueError('Select an active technician.')
    tags=list(dict.fromkeys(x.strip().lower() for x in text(d.get('skills'),300,False).split(',') if x.strip()))
    db.execute('INSERT OR REPLACE INTO expertise VALUES(?,?)',(uid,', '.join(tags)))


def save_ladder(db,d):
    previous=0
    db.execute('DELETE FROM ladder')
    for level in (2,3):
        hours=number(d.get(f'hours{level}'),previous+1,720)
        uid=number(d.get(f'user{level}'))
        if not db.execute("SELECT 1 FROM users WHERE id=? AND enabled AND role='Admin'",(uid,)).fetchone():
            raise ValueError('Choose active administrators.')
        db.execute('INSERT INTO ladder VALUES(?,?,?)',(level,hours,uid))
        previous=hours


def escalate(db,now):
    """Once per level, report and recipient, even after job restarts."""
    hours=dispatch.policy(db)['hours']
    rules=list(db.execute("""SELECT level,hours,recipient FROM ladder JOIN users ON id=recipient
                             WHERE enabled AND role='Admin' ORDER BY level"""))
    for f in db.execute("""SELECT f.id,f.started_at,o.user_id FROM faults f
              LEFT JOIN fault_owners o ON f.id=o.fault_id WHERE priority='Critical'
              AND NOT EXISTS (SELECT 1 FROM repairs WHERE fault_id=f.id AND kind='restored')"""):
        due=dispatch.due_at(f,hours)
        if due>now:
            continue
        first=[f['user_id']] if f['user_id'] else [a[0] for a in db.execute(
            "SELECT id FROM users WHERE enabled AND role='Admin'")]
        for level,delay,uid in [(1,0,i) for i in first]+rules:
            if now>=due+timedelta(hours=delay) and db.execute(
                    'INSERT OR IGNORE INTO ladder_log(fault_id,level,recipient) VALUES(?,?,?)',
                    (f['id'],level,uid)).rowcount:
                planning.notify(db,uid,f"Level {level} · Critical report #{f['id']} overdue",'tasks')


def ai_enabled(db):
    return bool(os.getenv('OPENAI_API_KEY') and db.execute(
        "SELECT 1 FROM workspace_info WHERE key='ai' AND value='on'").fetchone())


def set_ai(db,d):
    if type(d.get('enabled')) is not bool or (d['enabled'] and not os.getenv('OPENAI_API_KEY')):
        raise ValueError('Configure OPENAI_API_KEY on the server first.')
    db.execute("INSERT OR REPLACE INTO workspace_info VALUES('ai',?)",('on' if d['enabled'] else 'off',))


def aggregate(db,device):
    if not db.execute('SELECT 1 FROM equipment WHERE id=?',(number(device),)).fetchone():
        raise ValueError('Unknown device.')
    # Only fixed vocabulary and counts leave the server. Exclude identifiers and free text.
    rows=db.execute("""SELECT f.priority,c.cause,count(r.id),max(r.kind='restored')
        FROM faults f LEFT JOIN causes c ON c.fault_id=f.id LEFT JOIN repairs r ON r.fault_id=f.id
        WHERE f.equipment_id=? GROUP BY f.id""",(device,)).fetchall()
    categories=('Electrical','Mechanical','Software','Battery','Accessory','Environment')
    return dict(reports=len(rows),updates=sum(r[2] for r in rows),restored=sum(bool(r[3]) for r in rows),
                critical=sum(r[0]=='Critical' for r in rows),
                causes=dict(Counter(r[1] if r[1] in categories else 'Other or unknown' for r in rows)))


def summarize(payload):
    request=Request('https://api.openai.com/v1/responses',headers={
        'Authorization':'Bearer '+os.environ['OPENAI_API_KEY'],'Content-Type':'application/json'},
        data=json.dumps(dict(model=os.getenv('RELAY_OPENAI_MODEL','gpt-4.1-mini'),store=False,
            instructions=('Explain this aggregate equipment query in two sentences. Intent is a filter, hours is a minimum '
                          'downtime threshold, total is matching units. No clinical guidance or actions.'
                          if 'intent' in payload else 'Compare repair and replacement from the INR paise figures. The forecast adds the quote '
                          'to one repeat of last year’s repair costs. Explain uncertainty, missing costs and '
                          'the need for human review. No safety clearance. Three sentences.'
                          if 'forecast_paise' in payload else 'Summarize equipment repair history in three concise sentences. Use only these counts. '
                         'Flag open reports and recurring categories. No clinical advice or clearance.'),
            input=json.dumps(payload),max_output_tokens=350)).encode())
    try:
        with urlopen(request,timeout=12) as response:
            result=json.load(response)
        summary=' '.join(c['text'] for item in result['output'] for c in item.get('content',[])
                         if c.get('type')=='output_text').strip()
        if summary:
            return summary
    except (OSError,ValueError,KeyError,TypeError,AttributeError):
        pass
    raise ValueError('OpenAI unavailable. Your local summary is still available.')
