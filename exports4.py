"""Calendar-period operational reports for an authorised hospital or network."""
from contextlib import closing
from datetime import datetime,timedelta,time
from email.message import EmailMessage
from email.headerregistry import Address
from io import BytesIO
import os
import secrets
import sqlite3
import smtplib
from email.errors import MessageError

import hospitals
from workshop import number,text

EXCEL='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
HEAD=['Hospital','Active now','New faults','Restored','Device h','Service gap h']
CADENCES=('Daily','Weekly','Monthly')


def boundary(now,cadence):
    if cadence not in CADENCES:
        raise ValueError('Choose Daily, Weekly or Monthly.')
    day=now.replace(hour=0,minute=0,second=0,microsecond=0)
    if cadence=='Weekly':
        return day-timedelta(days=day.weekday())
    return day.replace(day=1) if cadence=='Monthly' else day


def next_run(now,cadence,clock):
    try:
        when=time.fromisoformat(text(clock,5))
        if when.strftime('%H:%M')!=clock:
            raise ValueError
    except ValueError:
        raise ValueError('Enter a time as HH:MM.') from None
    start=boundary(now,cadence)
    at=datetime.combine(start,when)
    if at<=now:
        at=boundary(start+timedelta(days={'Daily':1,'Weekly':7,'Monthly':32}[cadence]),cadence)
        at=datetime.combine(at,when)
    return at.isoformat(timespec='minutes')


def areas(db,user,branch):
    options=['Hospital']
    if not branch and user['id']==hospitals.branch_owner(db):
        options+=['State']+['District · '+r[0] for r in db.execute('SELECT DISTINCT district FROM facilities ORDER BY district')]
    return options


def admins(db):
    return [dict(r) for r in db.execute("""SELECT id,name,email FROM users WHERE enabled AND role='Admin'
        AND id NOT IN (SELECT account FROM officers) AND id NOT IN (SELECT account FROM vendors)
        AND NOT (id=1 AND EXISTS(SELECT 1 FROM workspace_info WHERE key='branch_proxy'))
        AND email NOT LIKE '%.invalid' ORDER BY name""")]


def settings(db,user,branch):
    import jobs
    return dict(areas=areas(db,user,branch),recipients=admins(db),smtp=jobs.configured(),
        plans=[dict(r) for r in db.execute("""SELECT p.*,u.name FROM dispatch_plans p JOIN users u ON u.id=p.recipient
                   WHERE p.owner=? ORDER BY p.id DESC""",(user['id'],))],
        history=[dict(r) for r in db.execute("""SELECT h.* FROM report_history h JOIN dispatch_plans p ON h.plan=p.id
                   WHERE p.owner=? ORDER BY h.id DESC LIMIT 20""",(user['id'],))])


def recipient(db,branch,p):
    users={u['id']:u for u in admins(db)}
    # A branch mirror of the Super Admin is session-only and cannot receive email.
    if p['recipient'] not in users or not db.execute("SELECT 1 FROM users WHERE id=? AND enabled AND role='Admin'",(p['owner'],)).fetchone():
        raise ValueError('Check administrator access.')
    if p['area'] not in areas(db,dict(id=p['owner']),branch) or p['area'] not in areas(db,users[p['recipient']],branch):
        raise ValueError('The owner and recipient must both have access to this area.')
    return users[p['recipient']]['email']


def save(db,d,user,branch):
    if d.get('action')=='stop':
        if not db.execute('UPDATE dispatch_plans SET enabled=0 WHERE id=? AND owner=? AND enabled',
                          (number(d.get('id')),user['id'])).rowcount:
            raise ValueError('Choose your active schedule.')
        return
    cadence,clock=d.get('cadence'),d.get('clock')
    due=next_run(datetime.now(),cadence,clock)
    p=dict(owner=user['id'],area=text(d.get('area')),recipient=number(d.get('recipient')))
    recipient(db,branch,p)
    if db.execute("""SELECT 1 FROM dispatch_plans WHERE enabled AND recipient=? AND area=? AND cadence=?""",
                  (p['recipient'],p['area'],cadence)).fetchone():
        raise ValueError('This recipient already has a schedule for that period and area.')
    d['id']=db.execute("""INSERT INTO dispatch_plans(owner,recipient,area,cadence,clock,next_run) VALUES(?,?,?,?,?,?)""",
                       (p['owner'],p['recipient'],p['area'],cadence,clock,due)).lastrowid


def totals(db,start,end):
    active=db.execute('SELECT count(*) FROM equipment WHERE retired_at IS NULL').fetchone()[0]
    new=restored=hours=gap=0
    last={}
    for r in db.execute("""SELECT f.equipment_id,f.started_at,r.occurred_at FROM faults f LEFT JOIN repairs r
                           ON r.fault_id=f.id AND r.kind='restored' ORDER BY f.started_at"""):
        key,a,b=r
        a=datetime.fromisoformat(a)
        b=datetime.fromisoformat(b) if b else end
        new+=start<=a<end
        restored+=start<=b<end
        hours+=max(0,(min(b,end)-max(a,last.get(key,start),start)).total_seconds())
        last[key]=max(b,last.get(key,start))
    for a,b in db.execute('SELECT start,stop FROM service_gaps'):
        gap+=max(0,(min(end,datetime.fromisoformat(b) if b else end)-max(start,datetime.fromisoformat(a))).total_seconds())
    return [active,new,restored,round(hours/3600,2),round(gap/3600,2)]


def report(db,now,primary,branch,connect,user,area,cadence):
    if area not in areas(db,user,branch):
        raise ValueError('Select an authorised area.')
    end=boundary(now,cadence)
    start=boundary(end-timedelta(days=1),cadence)
    period=f'{start.date()} to {(end-timedelta(days=1)).date()}'
    rows=[]
    if area=='Hospital':
        rows.append(['Local hospital',*totals(db,start,end)])
    else:
        districts=dict(db.execute('SELECT hospital,district FROM facilities'))
        for site in hospitals.directory(db):
            key=site['id']
            if area!='State' and districts.get(key)!=area.removeprefix('District · '):
                continue
            if not key:
                figures=totals(db,start,end)
            else:
                path=hospitals.database(primary,key)
                if not path.is_file():
                    raise ValueError('A branch database is unavailable.')
                with closing(connect(path)) as other:
                    other.execute('BEGIN')
                    figures=totals(other,start,end)
            rows.append([site['name'],*figures])
    if not rows:
        raise ValueError('No hospitals for this area.')
    return (f'Relay   /   {area}   /   {cadence}',period,rows)


def render(data,fmt):
    title,period,rows=data
    output=BytesIO()
    try:
        if fmt=='xlsx':
            from openpyxl import Workbook
            from openpyxl.styles import PatternFill,Font
            book=Workbook()
            sheet=book.active
            sheet.title='Operations'
            sheet.freeze_panes='B4'
            for i,values in enumerate([[title],[period],HEAD,*rows],1):
                for j,v in enumerate(values,1):
                    cell=sheet.cell(i,j,v)
                    if isinstance(v,str):
                        cell.data_type='s'
                    if i<=3:
                        cell.fill=PatternFill('solid',fgColor='096B69')
                        cell.font=Font(bold=True,color='FFFFFF')
            for col in 'ABCDEF':
                sheet.column_dimensions[col].width=55 if col=='A' else 20
            sheet.merge_cells('A1:F1')
            sheet.merge_cells('A2:F2')
            sheet.auto_filter.ref=f'A3:F{len(rows)+3}'
            book.save(output)
        elif fmt=='pdf':
            from reportlab.pdfgen.canvas import Canvas
            from reportlab.lib.pagesizes import landscape,A4
            from reportlab.lib.utils import simpleSplit
            pdf=Canvas(output,pagesize=landscape(A4))
            pdf.setTitle(title)
            y=0
            for row in rows:
                if y<80:
                    if y:
                        pdf.showPage()
                    pdf.setFillColorRGB(.02,.32,.33)
                    pdf.rect(0,480,842,116,fill=1,stroke=0)
                    pdf.setFillColorRGB(1,1,1)
                    pdf.setFont('Helvetica-Bold',16)
                    pdf.drawString(32,553,title)
                    pdf.setFont('Helvetica',11)
                    pdf.drawString(32,528,period+'    /    Calendar hours, overlapping downtime counted once per device')
                    for x,label in zip([32,339,431,530,617,711],HEAD):
                        pdf.drawString(x,494,label)
                    pdf.setFillColorRGB(.04,.22,.24)
                    y=452
                lines=simpleSplit(row[0],'Helvetica',11,292)
                for i,line in enumerate(lines):
                    pdf.drawString(32,y-14*i,line)
                for x,value in zip([368,465,553,643,747],row[1:]):
                    pdf.drawCentredString(x,y,str(value))
                y-=20+14*len(lines)
            pdf.save()
        else:
            raise ValueError('Choose PDF or Excel.')
    except ImportError:
        raise ValueError('Install reportlab and openpyxl for government reports.') from None
    return output.getvalue()


def deliver(db,now,primary,branch,connect):
    import jobs
    if not jobs.configured():
        return
    at=now.isoformat(timespec='seconds')
    for p in db.execute('SELECT * FROM dispatch_plans WHERE enabled AND next_run<=?',(at,)).fetchall():
        token=secrets.token_hex(12)
        with db:
            claimed=db.execute('UPDATE dispatch_plans SET claim=?,next_run=? WHERE id=? AND enabled AND next_run=?',
                    (token,(now+timedelta(minutes=15)).isoformat(),p['id'],p['next_run'])).rowcount
        if not claimed:
            continue
        error=None
        period=''
        try:
            address=recipient(db,branch,p)
            data=report(db,now,primary,branch,connect,dict(id=p['owner']),p['area'],p['cadence'])
            period=data[1]
            msg=EmailMessage()
            msg['From']=os.environ['RELAY_SMTP_FROM']
            msg['To']=Address(addr_spec=address)
            msg['Subject']=f'{data[0]} · {period}'
            msg.set_content('Attached are the completed period’s hospital equipment and service figures.')
            for fmt,mime in [('pdf','pdf'),('xlsx',EXCEL.split('/')[1])]:
                msg.add_attachment(render(data,fmt),maintype='application',subtype=mime,filename=f'Relay-{period}.{fmt}')
            if recipient(db,branch,p)!=address or not db.execute('SELECT 1 FROM dispatch_plans WHERE claim=? AND enabled',(token,)).fetchone():
                continue
            jobs.send_message(msg,address)
        except (sqlite3.Error,ValueError,OSError,smtplib.SMTPException,MessageError,OverflowError):
            error='Delivery failed. Check access, report packages and SMTP. Retrying in 15 minutes.'
        with db:
            due=(now+timedelta(minutes=15)).isoformat() if error else next_run(now,p['cadence'],p['clock'])
            db.execute('UPDATE dispatch_plans SET claim=NULL,last_run=?,next_run=?,error=? WHERE claim=?',(at,due,error,token))
            db.execute('INSERT INTO report_history(plan,stamp,status,period) VALUES(?,?,?,?)',(p['id'],at,'Retry' if error else 'Sent',period))
