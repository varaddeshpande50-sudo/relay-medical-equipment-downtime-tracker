"""Evidence tied to actual maintenance, inventory and vendor records."""
from datetime import date,datetime
import math
import sqlite3
from assurance import one
from maintenance import calendar_date
from planning import stamp
from workshop import attach,number,text,open_fault

ROUTES={'/api/standby-check':'Verified standby compatibility','/api/service-gap':'Updated service interruption',
        '/api/origin':'Traced issued part','/api/laboratory':'Registered calibration laboratory',
        '/api/lab-run':'Linked calibration instrument','/api/credential':'Reviewed vendor compliance'}


def coords(d):
    fields=[]
    for name,limit in [('latitude',90),('longitude',180),('accuracy',1000000)]:
        v=d.get(name)
        if type(v) not in (int,float) or not -limit<=v<=limit or name=='accuracy' and v<0:
            raise ValueError('Use the location captured by the browser.')
        fields.append(v)
    return fields


def field_check(db,d,user):
    key=number(d.get('id'))
    row=db.execute('SELECT device FROM inspections WHERE id=? AND lead=?',(key,user['id'])).fetchone()
    if not row or d.get('acknowledge') is not True:
        raise ValueError('The assigned technician must acknowledge the inspection.')
    doc=attach(db,row[0],user['id'],'photo',d.get('file'))
    db.execute("""INSERT INTO field_checks(inspection,latitude,longitude,accuracy,acknowledgement,photo)
           VALUES(?,?,?,?,?,?)""",(key,*coords(d),user['email'],doc))


def save(db,route,d,user):
    actor=user['id']
    key=number(d.get('id')) if 'id' in d else None
    if route=='/api/standby-check':
        row=db.execute("SELECT * FROM custody WHERE id=? AND kind='Standby' AND returned IS NULL",(key,)).fetchone()
        if not row or d.get('compatible') is not True:
            raise ValueError('Confirm a current compatible standby unit.')
        doc=attach(db,row['equipment_id'],actor,'standby',d.get('file'))
        one(db.execute("""INSERT OR IGNORE INTO coverage_checks VALUES(?,datetime('now','localtime'),?,?,?)""",
                       (key,actor,text(d.get('note'),500),doc)))
    elif route=='/api/service-gap':
        at=stamp(d.get('timestamp'))
        if at>datetime.now().isoformat(timespec='minutes'):
            raise ValueError('Use a time in the past or present.')
        note=text(d.get('note'),500)
        if d.get('action')=='close':
            one(db.execute('UPDATE service_gaps SET stop=?,recovery=?,closer=? WHERE id=? AND stop IS NULL AND start<=?',
                           (at,note,actor,key,at)))
        else:
            fid=number(d.get('fault_id'))
            open_fault(db,fid,True)
            dept=text(d.get('department'),80)
            if db.execute('SELECT started_at FROM faults WHERE id=?',(fid,)).fetchone()[0]>at:
                raise ValueError('Service interruption predates this fault.')
            if db.execute("""SELECT 1 FROM service_gaps WHERE department=? COLLATE NOCASE AND
                           (stop IS NULL OR stop>?)""",(dept,at)).fetchone():
                raise ValueError('This department already has an overlapping interruption.')
            d['id']=db.execute('INSERT INTO service_gaps(fault,department,start,impact,actor) VALUES(?,?,?,?,?)',
                               (fid,dept,at,note,actor)).lastrowid
    elif route=='/api/origin':
        item=db.execute("""SELECT f.equipment_id FROM movements m JOIN faults f ON f.id=m.fault_id
                         WHERE m.id=? AND m.delta<0""",(key,)).fetchone()
        if not item:
            raise ValueError('Choose a part issued to a repair.')
        doc=attach(db,item[0],actor,'part-origin',d.get('file'))
        one(db.execute('INSERT OR IGNORE INTO part_origins VALUES(?,?,?,?,?,?,?)',
            (key,text(d.get('maker')),text(d.get('batch')),text(d.get('serial',''),160,False),
             text(d.get('reference')),doc,actor)))
    elif route=='/api/laboratory':
        until=calendar_date(d.get('expires'))
        valid=calendar_date(d.get('valid_until'))
        if min(until,valid)<date.today():
            raise ValueError('Register valid accreditation and calibration evidence.')
        doc=attach(db,number(d.get('equipment_id')),actor,'laboratory',d.get('file'))
        try:
            d['id']=db.execute('INSERT INTO labs(name,accreditation,expires,instrument,valid_until,proof) VALUES(?,?,?,?,?,?)',
                (text(d.get('name')),text(d.get('accreditation')),until.isoformat(),text(d.get('instrument')),
                 valid.isoformat(),doc)).lastrowid
        except sqlite3.IntegrityError:
            raise ValueError('Use a unique accreditation and instrument reference.') from None
    elif route=='/api/lab-run':
        lab=number(d.get('lab'))
        one(db.execute("""INSERT OR IGNORE INTO lab_runs SELECT c.id,l.id FROM calibrations c JOIN labs l ON l.id=?
             WHERE c.id=? AND c.completed IS NOT NULL AND c.completed<=min(l.expires,l.valid_until)
             AND date('now','localtime')<=min(l.expires,l.valid_until)""",(lab,key)))
    elif route=='/api/credential':
        if key:
            if d.get('verdict') not in ('Accept','Reject'):
                raise ValueError('Choose a decision.')
            one(db.execute("""UPDATE credentials SET reviewer=?,verdict=?,reason=? WHERE id=? AND verdict IS NULL
                   AND (expires>=date('now','localtime') OR ?='Reject')""",
                   (actor,d['verdict'],text(d.get('note'),500),key,d['verdict'])))
            return
        vendor=number(d.get('vendor'))
        if not db.execute('SELECT 1 FROM vendors WHERE account=?',(vendor,)).fetchone():
            raise ValueError('Choose a vendor.')
        category=d.get('category')
        if category not in ('Licence','Insurance','Accreditation','Contract obligation'):
            raise ValueError('Choose a compliance category.')
        doc=attach(db,number(d.get('equipment_id')),actor,'compliance',d.get('file'))
        d['id']=db.execute("""INSERT INTO credentials(vendor,category,reference,expires,proof,creator)
                     VALUES(?,?,?,?,?,?)""",(vendor,category,text(d.get('reference')),calendar_date(d.get('expires')).isoformat(),doc,actor)).lastrowid


def report(db,user):
    def rows(query):
        return [dict(r) for r in db.execute(query)]
    info=dict(gaps=rows("SELECT * FROM service_gaps ORDER BY id DESC"),
          standby=rows("""SELECT c.*,v.confirmed,v.actor verified_by,v.note,v.proof FROM custody c LEFT JOIN coverage_checks v
                          ON c.id=v.custody WHERE c.kind='Standby' ORDER BY c.id DESC"""),
          origins=rows("""SELECT m.id,m.fault_id,m.stamp,s.sku,s.name,-m.delta quantity,o.* FROM movements m
                    JOIN stores s ON m.part_id=s.id LEFT JOIN part_origins o ON o.movement=m.id
                    WHERE m.delta<0 AND m.fault_id IS NOT NULL ORDER BY m.id DESC"""),
          labs=rows('SELECT * FROM labs ORDER BY id DESC'),
          runs=rows("""SELECT c.id,c.equipment_id,c.completed,l.lab FROM calibrations c LEFT JOIN lab_runs l ON l.calibration=c.id
                   WHERE c.completed IS NOT NULL ORDER BY c.id DESC"""))
    if user['role']!='Viewer':
        info['checks']=rows('SELECT * FROM field_checks')
    if user['role']=='Admin':
        info['credentials']=rows("""SELECT c.*,u.name FROM credentials c JOIN users u ON u.id=c.vendor ORDER BY c.id DESC""")
        info['rates']=rows('SELECT * FROM asset_rates')
    return info


def penalty(db,work,start,late,cap,finish):
    rate=db.execute('SELECT * FROM asset_quotes WHERE work=?',(work,)).fetchone()
    if not rate:
        return None
    end=finish or datetime.now()
    seconds=0
    for r in db.execute("""SELECT v.confirmed,c.returned FROM coverage_checks v JOIN custody c ON v.custody=c.id
            JOIN work_orders w ON c.fault_id=w.fault_id WHERE w.id=?""",(work,)):
        begin=max(start,datetime.fromisoformat(r['confirmed']))
        until=min(end,datetime.fromisoformat(r['returned'])) if r['returned'] else end
        seconds+=max(0,int((until-begin).total_seconds()))
    gross=min(cap,math.ceil(late/86400)*rate['daily'])
    # Only verified coverage during this order can earn a time-proportional deduction.
    span=max(1,int((end-start).total_seconds()))
    credit=gross*rate['deduction']*min(seconds,span)//(100*span)
    return dict(basis=rate['basis'],daily=rate['daily'],gross=gross,credit=credit,
                seconds=seconds,net=gross-credit)
