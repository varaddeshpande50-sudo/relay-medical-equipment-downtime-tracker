"""Review imported Google Forms responses against the local, active equipment register."""
import csv
from datetime import datetime
import hashlib
import io
import json
import re
from urllib.parse import parse_qsl,urlsplit

import operations
from workshop import text,number

ROUTES={'/api/form-settings':'Configured Google Forms','/api/responses':'Imported Google Forms response',
        '/api/device-issue':'Reported detailed outage'}
IMPACTS=('Service stopped','Backup in use','Service delayed')
KEYS=('Hospital','Asset tag','Device name','Label code','Reported by','Issue details','Priority',
      'Service impact','Downtime date','Downtime time','Needed by date','Needed by time')


def configure(db,d):
    url=text(d.get('url'),4096,False)
    if url:
        if not re.fullmatch(r'https://docs\.google\.com/forms/d/(?:e/)?[a-zA-Z0-9_-]+/viewform\?[^#\s]+',url):
            raise ValueError('Paste the prefilled Google Forms link from the setup script.')
        pairs=parse_qsl(urlsplit(url).query)
        fields=[(k,v) for k,v in pairs if re.fullmatch(r'entry\.\d+',k)]
        required={'RELAY_LABEL','RELAY_HOSPITAL','RELAY_TAG','RELAY_DEVICE'}
        if len(fields)!=4 or len(dict(fields))!=4 or {v for k,v in fields}!=required:
            raise ValueError('The form link must contain all four Relay placeholders.')
    db.execute("INSERT OR REPLACE INTO workspace_info VALUES('google_issue_form',?)",(url,))


def detail(db,d,user,record,submitted=None,key=None):
    started=text(d.get('timestamp'),16)
    needed=text(d.get('required_by'),16)
    if not all(re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\d',v) for v in (started,needed)):
        raise ValueError('Use YYYY-MM-DD and HH:MM in hospital time.')
    try:
        begin=datetime.fromisoformat(started)
        end=datetime.fromisoformat(needed)
    except ValueError:
        raise ValueError('Invalid date or time.') from None
    if begin>datetime.now() or end<=begin:
        raise ValueError('Downtime must have started and the requested fix must be later than the start.')
    if d.get('impact') not in IMPACTS or d.get('priority') not in operations.PRIORITIES:
        raise ValueError('Check service impact and priority.')
    estimate=d.get('estimate')
    if estimate is not None:
        number(estimate,1,999999)
    checks=text(d.get('checks',''),500,False)
    d['caller']=text(d.get('caller'),100)
    d['note']=text(d.get('note'),500)
    operations.active(db,d.get('equipment_id'))
    if record:
        record(db,'/api/faults',d,user)
        d['id']=db.execute('INSERT INTO helpdesk(fault_id,channel,caller,operator) VALUES(?,?,?,?)',
            (d['fault_id'],'Google Forms' if key else 'Relay',d['caller'],user['id'])).lastrowid
        db.execute('INSERT INTO issue_details VALUES(?,?,?,?,?,?,?)',
                   (d['id'],d['impact'],needed,estimate,checks,key,submitted))


def response(db,row,hospital):
    if row['Hospital'].strip()!=hospital:
        raise ValueError('Different hospital.')
    label=row['Label code'].strip().lower()
    device=db.execute("""SELECT e.* FROM equipment e JOIN equipment_labels l ON l.equipment_id=e.id
         WHERE l.code=? AND e.retired_at IS NULL""",(label,)).fetchone()
    if not device or device['asset_tag']!=row['Asset tag'].strip() or device['name']!=row['Device name'].strip():
        raise ValueError('Label, device name or tag does not match an active device here.')
    estimate=row.get('Estimated repair minutes','').strip()
    if estimate and not re.fullmatch('[0-9]{1,6}',estimate):
        raise ValueError('Check estimated minutes.')
    data=dict(equipment_id=device['id'],asset_tag=device['asset_tag'],caller=row['Reported by'],
              timestamp=row['Downtime date'].strip()+'T'+row['Downtime time'].strip(),
              required_by=row['Needed by date'].strip()+'T'+row['Needed by time'].strip(),
              impact=row['Service impact'],priority=row['Priority'],note=row['Issue details'],
              checks=row.get('Checks already tried',''),estimate=int(estimate) if estimate else None)
    detail(db,data,None,None)
    fingerprint=[label,data['timestamp'],data['caller'],data['note']]
    key=hashlib.sha256(json.dumps(fingerprint).encode()).hexdigest()
    if db.execute('SELECT 1 FROM issue_details WHERE response_key=?',(key,)).fetchone():
        raise ValueError('Already imported.')
    return dict(data,key=key)


def import_rows(db,d,hospital,user,record):
    source=text(d.get('csv'),1000000).lstrip('\ufeff')
    reader=csv.DictReader(io.StringIO(source,newline=''))
    result=[]
    chosen=d.get('key')
    seen=set()
    try:
        headers=reader.fieldnames or []
        if not set(KEYS).issubset(headers) or len(headers)!=len(set(headers)):
            raise ValueError('Use the responses CSV from the Relay Google Form. Keep the original question titles.')
        for line,row in enumerate(reader,2):
            if line>501:
                raise ValueError('Import at most 500 responses at once.')
            try:
                if None in row or None in row.values():
                    raise ValueError('Incomplete response.')
                item=response(db,row,hospital)
                key=item.pop('key')
                if key in seen:
                    raise ValueError('Duplicate in this CSV.')
                seen.add(key)
            except ValueError as err:
                result.append(dict(line=line,error=str(err)))
                continue
            if chosen==key:
                detail(db,item,user,record,row.get('Timestamp','')[:100],key)
                d.update(id=item['id'],equipment_id=item['equipment_id'],fault_id=item['fault_id'])
                return dict(saved=True,id=item['id'])
            result.append(dict(item,line=line,key=key))
    except csv.Error:
        raise ValueError('Invalid response CSV.') from None
    if chosen:
        raise ValueError('Response already imported or no longer valid. Preview again.')
    return dict(preview=True,rows=result)


def report(db):
    row=db.execute("SELECT value FROM workspace_info WHERE key='google_issue_form'").fetchone()
    details=[dict(r) for r in db.execute('SELECT ticket,impact,required_by,estimate,checks,submitted FROM issue_details')]
    return dict(url=row[0] if row else '',details=details,impacts=IMPACTS)
