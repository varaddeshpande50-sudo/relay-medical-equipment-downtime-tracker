"""Read-only regional rollups and a hospital-scoped inspection export."""
from contextlib import closing
from datetime import datetime
import io
import json
from zipfile import ZipFile, ZIP_DEFLATED

import contracts
import hospitals
import lifecycle


def fleet(db):
    return [dict(r) for r in db.execute("""WITH problems AS (
        SELECT f.equipment_id,COUNT(*) AS issues,SUM(f.priority='Critical') AS critical FROM faults f
        WHERE NOT EXISTS (SELECT 1 FROM repairs r WHERE r.fault_id=f.id AND r.kind='restored')
        GROUP BY f.equipment_id)
        SELECT e.id,e.name,e.asset_tag,e.location,l.code,COALESCE(NULLIF(p.department,''),e.location) AS department,
        COALESCE(f.issues,0) AS issues,COALESCE(f.critical,0) AS critical FROM equipment e
        JOIN equipment_labels l ON l.equipment_id=e.id LEFT JOIN problems f ON e.id=f.equipment_id
        LEFT JOIN asset_profiles p ON e.id=p.equipment_id WHERE e.retired_at IS NULL ORDER BY e.asset_tag""")]


def network(primary,branch,central,connect):
    with closing(connect(primary)) as root:
        directory=hospitals.directory(root)
    out=[]
    for h in directory:
        if not central and h['id']!=branch:
            continue
        path=hospitals.database(primary,h['id']) if h['id'] else primary
        if not path.is_file():
            out.append(dict(h,missing=True))
            continue
        with closing(connect(path)) as db:
            db.execute('BEGIN')
            # Branch upgrades normally run when the workspace is first opened.
            upgraded=db.execute("SELECT 1 FROM sqlite_master WHERE name='clocks'").fetchone()
            late=[k for k,t in contracts.timers(db).items() if t['active']] if upgraded else []
            out.append(dict(h,district=lifecycle.district(db),devices=fleet(db),late=late))
    return dict(sites=out,as_of=datetime.now().isoformat(timespec='seconds'))


def evidence(db,name):
    """Explicit allowlist. No session data, sign-in credentials or external API calls."""
    stamp=datetime.now().isoformat(timespec='seconds')
    report=dict(hospital=name,district=lifecycle.district(db),exported=stamp,deadlines=contracts.timers(db))
    for table in ('equipment','asset_profiles','asset_events','forecasts','faults','repairs','signoffs',
                  'audit','calibrations','service_history','work_orders','work_returns','work_notes',
                  'custody','utilisation','helpdesk','issue_details','supplies','deliveries','renewals',
                  'work_ratings','contracts','clocks','assessments','transfers','inventory_checks'):
        report[table]=[dict(r) for r in db.execute('SELECT * FROM '+table)]
    report['people']=[dict(r) for r in db.execute('SELECT id,name,role FROM users')]
    report['documents']=[]
    result=io.BytesIO()
    with ZipFile(result,'w',compression=ZIP_DEFLATED) as archive:
        for row in db.execute('SELECT * FROM documents'):
            meta=dict(row)
            ext={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'}[meta['mime']]
            path=f"documents/{meta['id']}.{ext}"
            archive.writestr(path,meta.pop('payload'))
            report['documents'].append(dict(meta,path=path))
        archive.writestr('records.json',json.dumps(report,ensure_ascii=False,indent=2))
        people={r['id']:r['name'] for r in report['people']}
        lines=[name+' · '+report['district'],stamp,'Inspection report · local time · INR amounts in paise']
        for table in ('asset_events','signoffs','work_orders','assessments','audit'):
            lines.append('\n'+table.upper())
            for r in report[table]:
                lines.append(' | '.join(k+'='+str(v)+(' ('+people[v]+')' if k in
                    ('actor','reviewer','technician','signed_by','approved_by','closed_by') and v in people else '')
                    for k,v in r.items() if v is not None))
        archive.writestr('inspection.txt','\n'.join(lines))
    return result.getvalue()
