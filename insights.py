"""Explainable review signals. These are operational summaries, not safety assessments."""
from datetime import datetime, timedelta
from downtime import working_minutes


def summarize(devices, intervals, beginning, now, shifts, holidays):
    previous_start = beginning - (now-beginning)
    this_month = now.replace(day=1,hour=0,minute=0,second=0,microsecond=0)
    last_month = (this_month-timedelta(days=1)).replace(day=1)
    last_end = min(this_month,last_month+(now-this_month))
    groups={}
    for d in devices:
        if d['retired_at']:
            continue
        dept=d['profile'].get('department') or d['location']
        d['department']=dept
        spans=intervals[d['id']]
        def lost(a,b,daily=None):
            return working_minutes(spans,a,b,shifts,daily,holidays)
        prior=lost(previous_start,beginning)
        failures=d['reliability']['failures']
        amount=d['cost_paise']
        points=0
        reasons=[]
        if failures>=2:
            points+=min(40,failures*10)
            reasons.append(f'{failures} distinct outages')
        if d['minutes']>prior:
            points+=30
            reasons.append(f"Downtime rose from {prior} to {d['minutes']} min")
        if amount:
            points+=min(30,(amount+99999)//100000)
            reasons.append(f'INR {amount/100:,.2f} spent on repairs')
        d['risk']=dict(score=points,reasons=reasons,previous=prior)
        group=groups.setdefault(dept,dict(name=dept, count=0, minutes=0, current=0, previous=0,
                                           weekdays=[0]*7,cost=0))
        daily={beginning.date()+timedelta(days=i):0 for i in range((now.date()-beginning.date()).days+1)}
        group['minutes']+=lost(beginning,now,daily)
        group['current']+=lost(this_month,now)
        group['previous']+=lost(last_month,last_end)
        group['cost']+=amount
        group['count']+=1
        d['weekdays']=[0]*7
        for day,value in daily.items():
            d['weekdays'][day.weekday()]+=value
            group['weekdays'][day.weekday()]+=value
    return sorted(groups.values(),key=lambda g:-g['minutes'])
