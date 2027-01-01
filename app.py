"""Run with python app.py. Python 3.12 or 3.13 and a browser are all you need."""
import argparse
import secrets
import auth
import operations
import ssl
import re
import workshop
import insights
import backups
import jobs
import dispatch
import clinic
import compliance
import csv
import io
import json
import sqlite3
from collections import Counter, defaultdict
from contextlib import closing
from datetime import datetime, time, timedelta
from pathlib import Path
from urllib.parse import parse_qs
from wsgiref.simple_server import make_server

from demo import seed
from downtime import working_minutes
from clinic import correct_time, parse_week, read_week, save_week
import recalls
from maintenance import read_service, update_service
from labels import qr_svg
from mobile import phone_server, lan_address

ROOT = Path(__file__).resolve().parent
STATIC = {
    '/studio.js': ('studio.js','text/javascript'),
    '/field.js': ('field.js','text/javascript'),
    '/studio.css': ('studio.css','text/css'),
    '/language.js': ('language.js','text/javascript'),
    '/screen-floor.webp': ('screen-floor.webp','image/webp'),
    '/screen-floor-m.webp': ('screen-floor-m.webp','image/webp'),
    '/screen-repairs.webp': ('screen-repairs.webp','image/webp'),
    '/screen-repairs-m.webp': ('screen-repairs-m.webp','image/webp'),
    '/screen-checks.webp': ('screen-checks.webp','image/webp'),
    '/screen-checks-m.webp': ('screen-checks-m.webp','image/webp'),
    '/screen-service.webp': ('screen-service.webp','image/webp'),
    '/screen-service-m.webp': ('screen-service-m.webp','image/webp'),
    '/home.js': ('home.js','text/javascript'),
    '/helpers.js': ('helpers.js','text/javascript'),
    '/art.js': ('art.js','text/javascript'),
    '/equipment3d.js': ('equipment3d.js','text/javascript'),
    '/three.module.min.js': ('three.module.min.js','text/javascript'),
    '/welcome.css': ('welcome.css','text/css'),
    '/welcome.js': ('welcome.js','text/javascript'),
    '/': ('index.html', 'text/html'),
    '/style.css': ('style.css', 'text/css'),
    '/access.js': ('access.js', 'text/javascript'),
    '/tasks.js': ('tasks.js', 'text/javascript'),
    '/workspace.js': ('workspace.js', 'text/javascript'),
    '/workspace.css': ('workspace.css', 'text/css'),
    '/dashboard.js': ('dashboard.js', 'text/javascript'),
    '/dashboard.css': ('dashboard.css', 'text/css'),
    '/equipment.js': ('equipment.js', 'text/javascript'),
    '/compliance.js': ('compliance.js', 'text/javascript'),
    '/ui.js': ('ui.js', 'text/javascript'),
    '/recalls.js': ('recalls.js', 'text/javascript'),
    '/status.js': ('status.js', 'text/javascript'),
}
DEVICE_DETAILS = ('manufacturer', 'model', 'serial_number')
POST_ROUTES = tuple('/api/'+name for name in workshop.ACTIONS) + ('/api/cost', '/api/assign', '/api/coverage', '/api/escalation', '/api/backups',
               '/api/equipment', '/api/faults', '/api/repairs', '/api/schedule', '/api/corrections',
               '/api/import', '/api/verify', '/api/idle', '/api/waiting', '/api/targets', '/api/equipment/details', '/api/notices', '/api/notices/delete',
               '/api/recall-reviews', '/api/maintenance', '/api/restore', '/api/holidays',
               '/api/equipment/edit', '/api/retire', '/api/team', '/api/mobile-pass', '/api/priority')


def connect(path):
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys = ON')
    return db


def initialize(path, demo=True):
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(connect(path)) as db, db:
        db.executescript((ROOT / 'schema.sql').read_text())
        db.execute('BEGIN IMMEDIATE')
        operations.migrate(db)
        # Databases created before recall matching lack the device identity columns.
        columns = {row['name'] for row in db.execute('PRAGMA table_info(equipment)')}
        for column in DEVICE_DETAILS:
            if column not in columns:
                db.execute(f"ALTER TABLE equipment ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")
        if db.execute('PRAGMA user_version').fetchone()[0] == 0:
            if demo:
                seed(db, datetime.now())
            db.execute('INSERT INTO workspace_info(key,value) VALUES(?,?)',
                       ('initial_records', 'demo' if demo else 'empty'))
            db.execute('PRAGMA user_version = 1')


def dashboard(db, days, now):
    week = read_week(db, now.date())
    changes = clinic.versions(db)
    shifts = clinic.calendar_shifts(db, changes)
    closures = [dict(r) for r in db.execute('SELECT * FROM holidays ORDER BY day')]
    holidays = {datetime.fromisoformat(r['day']).date() for r in closures}
    corrections = defaultdict(list)
    for row in db.execute('SELECT * FROM time_corrections ORDER BY id'):
        corrections[row['fault_id']].append(dict(row))
    beginning = datetime.combine(now.date() - timedelta(days=days - 1), time.min)
    devices = [dict(row) for row in db.execute('''SELECT e.*, l.code AS label_code FROM equipment e
                                                 JOIN equipment_labels l ON l.equipment_id=e.id ORDER BY e.id''')]
    read_service(db, devices, now.date())
    faults = [dict(row) for row in db.execute('SELECT * FROM faults ORDER BY started_at DESC,id DESC')]
    repairs = db.execute('SELECT * FROM repairs ORDER BY occurred_at,id').fetchall()
    history = defaultdict(list)
    for row in repairs:
        history[row['fault_id']].append(dict(row))
    intervals = defaultdict(list)
    open_count = Counter()
    in_repair = set()
    events = []
    for fault in faults:
        device = fault['equipment_id']
        updates = history[fault['id']]
        restored = next((r for r in updates if r['kind'] == 'restored'), None)
        end = datetime.fromisoformat(restored['occurred_at']) if restored else None
        intervals[device].append((datetime.fromisoformat(fault['started_at']), end))
        if not restored:
            open_count[device] += 1
            if updates:
                in_repair.add(device)
        fault['closed'] = bool(restored)
        fault['updates'] = updates
        fault['corrections'] = corrections[fault['id']]
        events.append(dict(device=device, fault=fault['id'], kind='fault', stamp=fault['started_at'],
                           note=fault['description'], priority=fault['priority'], sequence=0))
        for r in updates:
            events.append(dict(device=device, fault=fault['id'], kind=r['kind'], stamp=r['occurred_at'],
                               note=r['note'], sequence=r['id']))
    staff, rules = dispatch.enrich(db, devices, faults, beginning, now)
    shop = workshop.enrich(db,devices,faults,now)
    for f in faults:
        if not f['closed'] and f['stage']!='New':
            in_repair.add(f['equipment_id'])
    checks = compliance.enrich(db,devices,faults,rules,beginning,now)
    daily = {beginning.date() + timedelta(days=i): 0 for i in range(days)}
    capacity = working_minutes([(beginning,now)],beginning,now,shifts,holidays=holidays)
    retired = []
    for device in devices:
        key = device['id']
        retired_at = device['retired_at']
        end = min(datetime.fromisoformat(retired_at),now) if retired_at else now
        device['minutes'] = working_minutes(intervals[key], beginning, end, shifts, None if retired_at else daily, holidays)
        available = working_minutes([(beginning,end)],beginning,end,shifts,holidays=holidays) if retired_at else capacity
        device['reliability'] = operations.reliability(intervals[key],beginning,end,shifts,holidays,available,device['minutes'])
        device['open'] = open_count[key]
        device['status'] = ('In repair' if key in in_repair else 'Out of service') if open_count[key] else 'Available'
        if retired_at:
            device['status']='Retired'
            retired.append(device)
    groups = insights.summarize(devices,intervals,beginning,now,shifts,holidays)
    devices = [d for d in devices if not d['retired_at']]
    events.sort(key=lambda e: (e['stamp'], e['sequence'], e['fault']), reverse=True)
    origin = db.execute("SELECT value FROM workspace_info WHERE key='initial_records'").fetchone()
    counts = Counter(d['status'] for d in devices)
    return dict(equipment=devices, retired=retired, holidays=closures, shop=shop, departments=groups,
                counts=dict(available=counts['Available'], down=counts['Out of service'],
                            repair=counts['In repair'],unavailable=counts['Out of service']+counts['In repair']), faults=faults, events=events, days=days,
                daily=[dict(date=day.isoformat(), minutes=value) for day, value in daily.items()],
                initial_records=origin[0] if origin else 'unknown',
                compliance=checks,
                as_of=now.isoformat(timespec='minutes'), beginning=beginning.date().isoformat(),
                technicians=staff, escalation=rules,
                schedule=dict(week=week, days=list(parse_week(week)), versions=changes, baseline=clinic.baseline(db),
                              start=next((pair[0] for pair in week if pair), None),
                              end=next((pair[1] for pair in week if pair), None)))


def downtime_csv(report):
    """Export the full fleet, including devices outside the top-five chart."""
    def spreadsheet_text(value):
        # User-entered labels should not be interpreted as spreadsheet formulas.
        if value.lstrip().startswith(('=', '+', '-', '@')) or value.startswith(('\t', '\r', '\n')):
            return "'" + value
        return value

    output = io.StringIO(newline='')
    writer = csv.writer(output)
    writer.writerow(['Asset tag', 'Equipment', 'Location', 'Status', 'Open faults',
                     'Minutes lost', 'Hours lost', 'Period start', 'As of', 'Availability (%)', 'MTTR (hours)', 'MTBF (hours)', 'Failures',
                     'Repair cost (INR)', 'Vendor', 'Service contract', 'Warranty ends', 'Contract ends'])
    for device in report['equipment']:
        labels = [spreadsheet_text(device[key]) for key in ('asset_tag', 'name', 'location')]
        writer.writerow([*labels, device['status'], device['open'], device['minutes'],
                         f"{device['minutes'] / 60:.2f}", report['beginning'], report['as_of'],
                         *(device['reliability'][k] for k in ('availability','mttr','mtbf','failures')),
                         f"{device['cost_paise']//100}.{device['cost_paise']%100:02d}",
                         *(spreadsheet_text(device['coverage'].get(k) or '')
                           for k in ('vendor','contract','warranty_end','contract_end'))])
    # Include the UTF-8 signature so Excel recognises non-ASCII device names.
    return output.getvalue().encode('utf-8-sig')


def field(data, key, limit):
    value = data.get(key)
    if not isinstance(value, str) or not value.strip() or len(value.strip()) > limit:
        raise ValueError(f'Enter {key.replace("_", " ")} (1–{limit} characters).')
    return value.strip()


def event_time(data):
    raw = field(data, 'timestamp', 16)
    try:
        stamp = datetime.strptime(raw, '%Y-%m-%dT%H:%M')
    except ValueError:
        raise ValueError('Enter a date and time to the nearest minute.') from None
    if stamp > datetime.now():
        raise ValueError('Event time must be in the past or present.')
    return stamp.isoformat(timespec='minutes')


def add_device(db, data):
    values = (field(data, 'asset_tag', 30), field(data, 'name', 80), field(data, 'location', 80),
              *(recalls.text(data, key, 80) for key in DEVICE_DETAILS))
    try:
        device = db.execute('''INSERT INTO equipment(asset_tag,name,location,manufacturer,model,serial_number)
                               VALUES(?,?,?,?,?,?)''', values).lastrowid
    except sqlite3.IntegrityError:
        raise ValueError('That asset tag already exists.') from None
    compliance.added(db, device)
    return device


def record(db, route, data, user):
    if not isinstance(data, dict):
        raise ValueError('Send a JSON object.')
    if route[5:] in workshop.ACTIONS:
        return workshop.change(db,route[5:],data,user)
    if route in ('/api/maintenance','/api/faults','/api/recall-reviews'):
        operations.active(db,data.get('equipment_id'))
    if route == '/api/import':
        return compliance.import_devices(db, data, lambda row: add_device(db, row))
    if route == '/api/verify':
        return compliance.verify(db, data, user['id'])
    if route == '/api/idle':
        return compliance.set_idle(db, data)
    if route == '/api/waiting':
        return compliance.set_waiting(db, data)
    if route == '/api/targets':
        return compliance.save_targets(db, data)
    if route == '/api/cost':
        return dispatch.revise_cost(db, data)
    if route == '/api/assign':
        workshop.open_fault(db,data.get('fault_id'))
        return dispatch.assign(db, data.get('fault_id'), data.get('owner'), data.get('previous'))
    if route == '/api/coverage':
        return dispatch.save_coverage(db, data)
    if route == '/api/escalation':
        return dispatch.set_policy(db, data)
    if route=='/api/restore':
        workshop.approve(db,data.get('fault_ids'),user,data)
        operations.restore(db,data,event_time(data),field(data,'note',500))
        return dispatch.add_cost(db, data)
    if route=='/api/holidays':
        return operations.change_holiday(db,data,field)
    if route in ('/api/equipment/edit','/api/retire'):
        return operations.change_equipment(db,data,field,route=='/api/retire')
    if route in ('/api/faults','/api/priority'):
        priority = data.get('priority','Normal')
        if priority not in operations.PRIORITIES:
            raise ValueError('Choose Critical, High, Normal or Low.')
        if route=='/api/priority':
            fid = data.get('fault_id')
            if type(fid) is not int or not db.execute('''UPDATE faults SET priority=? WHERE id=? AND NOT EXISTS
                (SELECT 1 FROM repairs WHERE fault_id=faults.id AND kind='restored')''',(priority,fid)).rowcount:
                raise ValueError('Choose an open fault.')
            return
    if route == '/api/maintenance':
        update_service(db, data, datetime.now().date())
        return
    if route == '/api/schedule':
        save_week(db, data)
        return
    if route == '/api/corrections':
        if type(data.get('fault_id')) is int and db.execute(
                'SELECT 1 FROM signoffs WHERE fault_id=? AND decision IS NULL',(data['fault_id'],)).fetchone():
            raise ValueError('Return the signed work before changing its times.')
        correct_time(db, data, event_time(data), field(data, 'reason', 500))
        return
    if route == '/api/equipment':
        add_device(db, data)
        return
    handlers = {'/api/equipment/details': recalls.save_details,
                '/api/notices': recalls.save_notice, '/api/notices/delete': recalls.delete_notice}
    if route in handlers:
        handlers[route](db, data)
        return
    if route == '/api/recall-reviews':
        recalls.save_review(db, data, event_time)
        return
    stamp = event_time(data)
    note = field(data, 'note', 500)
    if route == '/api/faults':
        device = data.get('equipment_id')
        if type(device) is not int or not db.execute('SELECT id FROM equipment WHERE id=?', (device,)).fetchone():
            raise ValueError('Choose an existing device.')
        fid = db.execute('INSERT INTO faults(equipment_id,started_at,description,priority) VALUES(?,?,?,?)',
                         (device, stamp, note, priority)).lastrowid
        if data.get('photo'):
            workshop.attach(db,device,user['id'],'photo',data['photo'],fid)
        data['fault_id']=fid
        if data.get('owner') is not None:
            dispatch.assign(db, fid, data['owner'])
        return
    fault_id = data.get('fault_id')
    if type(fault_id) is not int:
        raise ValueError('Choose an open fault.')
    fault = db.execute('SELECT started_at FROM faults WHERE id=?', (fault_id,)).fetchone()
    if not fault or db.execute("SELECT id FROM repairs WHERE fault_id=? AND kind='restored'", (fault_id,)).fetchone():
        raise ValueError('This fault is missing or already closed. Refresh and select an open fault.')
    kind = data.get('kind')
    if kind not in ('progress', 'restored'):
        raise ValueError('Choose a repair outcome.')
    if kind=='restored':
        workshop.approve(db,[fault_id],user,data)
    else:
        device = workshop.open_fault(db,fault_id)
        workshop.set_stage(db,fault_id,'In progress')
        if data.get('photo'):
            workshop.attach(db,device,user['id'],'photo',data['photo'],fault_id)
    last = db.execute('SELECT MAX(occurred_at) FROM repairs WHERE fault_id=?', (fault_id,)).fetchone()[0]
    if stamp < (last or fault['started_at']):
        raise ValueError('The update must be at or after the latest event for this fault.')
    db.execute('INSERT INTO repairs(fault_id,occurred_at,kind,note) VALUES(?,?,?,?)', (fault_id, stamp, kind, note))
    dispatch.add_cost(db, data)


AUDIT_ACTIONS = {
    '/api/cost': 'Edited repair cost',
    '/api/assign': 'Changed technician', '/api/coverage': 'Updated vendor and coverage',
    '/api/escalation': 'Changed critical alerts', '/api/backups': 'Created backup',
    '/api/equipment': 'Added equipment', '/api/equipment/edit': 'Edited equipment',
    '/api/equipment/details': 'Updated equipment identification', '/api/retire': 'Retired equipment',
    '/api/faults': 'Reported fault', '/api/priority': 'Changed priority',
    '/api/repairs': 'Recorded repair', '/api/restore': 'Restored device',
    '/api/corrections': 'Corrected event time', '/api/import': 'Imported equipment',
    '/api/verify': 'Verified record', '/api/idle': 'Changed idle status', '/api/waiting': 'Changed waiting reason',
    '/api/targets': 'Changed repair targets',
    '/api/recall-reviews': 'Reviewed recall', '/api/notices': 'Added notice',
    '/api/notices/delete': 'Deleted notice', '/api/schedule': 'Changed clinic schedule',
    '/api/mobile-pass': 'Issued phone PIN',
}


def audit_action(route, data):
    # The server chooses the action label. Never log passwords, PINs or free-form notes.
    if route[5:] in workshop.ACTIONS:
        return workshop.ACTIONS[route[5:]]
    if route == '/api/team':
        return 'Added user' if data['action'] == 'add' else 'Edited access'
    if route == '/api/holidays':
        return 'Saved holiday' if data['action'] == 'save' else 'Removed holiday'
    if route == '/api/maintenance':
        return {'save': 'Scheduled service', 'complete': 'Logged service',
                'cancel': 'Cancelled service'}[data['action']]
    return AUDIT_ACTIONS[route]


def audit_target(db,route,data):
    parts = []
    if route=='/api/equipment':
        # The tag is unique. last_insert_rowid() would point at the verification record.
        parts.append('#'+str(db.execute('SELECT id FROM equipment WHERE asset_tag=?',(data['asset_tag'].strip(),)).fetchone()[0]))
    if route=='/api/notices':
        parts.append('#'+str(db.execute('SELECT last_insert_rowid()').fetchone()[0]))
    if route=='/api/import':
        parts.append(f"{len(data['rows'])} devices")
    for key in ('equipment_id','fault_id','fault_ids','asset_tag','name','location','priority','kind',
                'stage','sku','part_id','quantity','solo','due','department','review_id','repair_id','previous_paise','owner','hours','email','vendor','contract','warranty_end','contract_end','cost','effective_on',
                'source_key','decision','day','idle','waiting_for','High','Normal','Low','due_on','completed_on','timestamp','id'):
        if key in data:
            parts.append(f'{key}={data[key]}')
    if route=='/api/bulk-assign':
        parts.append('Reports '+', '.join(str(item['id']) for item in data['items']))
    if route=='/api/equipment/details':
        parts.append('Devices '+', '.join(str(item['id']) for item in data['items']))
    if route=='/api/schedule':
        parts.append(str(data['week']))
    return ' · '.join(parts)


def create_app(path, fetch=recalls.fetch_json, mobile_url=None, setup_code=None, manager=None, https_host=None):
    manager = manager or backups.Backups(path)
    cache = recalls.FDACache(fetch)

    def application(env, start_response):
        route, method = env.get('PATH_INFO'), env.get('REQUEST_METHOD')
        status = '200 OK'
        content_type = 'application/json'
        headers = []
        try:
            if method == 'GET' and route in STATIC:
                filename, content_type = STATIC[route]
                body = (ROOT / 'static' / filename).read_bytes()
            elif method == 'GET' and route in ('/api/dashboard', '/api/downtime.csv', '/api/maintenance.pdf'):
                query = parse_qs(env.get('QUERY_STRING', ''), keep_blank_values=True)
                days = int(query.get('days', ['30'])[0])
                if days not in (7, 30, 90):
                    raise ValueError('Choose a 7, 30 or 90 day period.')
                with closing(connect(path)) as db:
                    db.execute('BEGIN')
                    result = dashboard(db, days, datetime.now())
                if route == '/api/downtime.csv':
                    body = downtime_csv(result)
                    content_type = 'text/csv'
                    filename = f"relay-downtime-{days}d-{result['as_of'][:10]}.csv"
                    headers.append(('Content-Disposition', f'attachment; filename="{filename}"'))
                elif route == '/api/maintenance.pdf':
                    device_id = int(query['device'][0]) if 'device' in query else None
                    try:
                        from reports import maintenance_pdf
                    except ModuleNotFoundError as exc:
                        if (exc.name or '').partition('.')[0] != 'reportlab':
                            raise
                        raise ValueError('PDF export needs ReportLab. Run python -m pip install -r requirements.txt '
                                         'in the Relay folder, then restart Relay.') from None
                    body = maintenance_pdf(result, device_id)
                    content_type = 'application/pdf'
                    scope = f'device-{device_id}' if device_id is not None else 'fleet'
                    filename = f"relay-maintenance-{scope}-{days}d-{result['as_of'][:10]}.pdf"
                    headers.append(('Content-Disposition', f'attachment; filename="{filename}"'))
                else:
                    if env['relay.user']['role'] == 'Admin':
                        result['smtp_configured'] = jobs.configured()
                        result['backup_error'] = manager.error
                        with closing(connect(path)) as db:
                            result['mail_pending'] = db.execute('''SELECT COUNT(*) FROM escalations e
                                JOIN faults f ON f.id=e.fault_id JOIN users u ON u.id=e.user_id
                                LEFT JOIN fault_owners o ON o.fault_id=f.id
                                WHERE sent_at IS NULL AND f.priority='Critical' AND u.enabled=1
                                AND (u.role='Admin' OR o.user_id=u.id)
                                AND NOT EXISTS (SELECT 1 FROM repairs WHERE fault_id=f.id AND kind='restored')''').fetchone()[0]
                    result['workspace'] = manager.folder.name
                    result['secure_url'] = 'https://'+https_host if https_host else None
                    result['mobile_url'] = mobile_url
                    result['recall_summary'] = cache.summary
                    body = json.dumps(result).encode()
            elif method == 'GET' and route == '/api/file':
                did=int(parse_qs(env.get('QUERY_STRING','')).get('id',['0'])[0])
                with closing(connect(path)) as db:
                    doc=db.execute('SELECT category,mime,payload FROM documents WHERE id=?',(did,)).fetchone()
                if not doc:
                    raise ValueError('Unknown attachment.')
                ext={'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'}[doc['mime']]
                body=doc['payload']
                content_type='application/octet-stream'
                headers.extend([('Content-Disposition',f'attachment; filename="relay-{doc["category"]}-{did}.{ext}"'),
                                ('X-Content-Type-Options','nosniff')])
            elif method == 'GET' and route == '/api/backups':
                name = parse_qs(env.get('QUERY_STRING', '')).get('name', [None])[0]
                body = json.dumps(manager.preview(name)).encode()
            elif method == 'GET' and route == '/api/label.svg':
                code = parse_qs(env.get('QUERY_STRING', '')).get('code', [''])[0]
                with closing(connect(path)) as db:
                    if not db.execute('SELECT 1 FROM equipment_labels WHERE code=?', (code,)).fetchone():
                        raise ValueError('Unknown equipment label.')
                # Only configured destinations can be encoded, never the request's Host header.
                link = (f'{mobile_url}/d/{code}' if mobile_url else
                        f"http://127.0.0.1:{int(env['SERVER_PORT'])}/#asset/{code}")
                if https_host:
                    link=f'https://{https_host}/#asset/{code}'
                body = qr_svg(link)
                content_type = 'image/svg+xml'
            elif method == 'GET' and route == '/api/recalls':
                fresh = parse_qs(env.get('QUERY_STRING', '')).get('refresh') == ['1']
                with closing(connect(path)) as db:
                    result = recalls.recall_report(db, cache, fresh)
                body = json.dumps(result).encode()
            elif method == 'POST' and route in POST_ROUTES:
                data = auth.read_json(env)
                actor = env['relay.user']['id']
                result = dict(saved=True)
                if route == '/api/backups':
                    result['file'] = manager.make()
                with closing(connect(path)) as db, db:
                    db.execute('BEGIN IMMEDIATE')
                    if route == '/api/backups':
                        target = result['file']
                    elif route=='/api/team':
                        uid = auth.edit_user(db, data, actor)
                        member = db.execute('SELECT email, role, enabled FROM users WHERE id=?', (uid,)).fetchone()
                        state = 'Active' if member['enabled'] else 'Disabled'
                        target = f"{member['email']} · {member['role']} · {state}"
                        if data['action'] == 'edit' and data.get('password'):
                            target += ' · Password reset'
                    elif route=='/api/mobile-pass':
                        if not mobile_url:
                            raise ValueError('Restart with --mobile for phone access.')
                        target = data.get('label')
                        result['pin'] = auth.phone_pass(db,env['relay.session'],target)
                    else:
                        duplicate = False
                        if route in ('/api/faults','/api/repairs') and 'reference' in data:
                            ref=data['reference']
                            if (not isinstance(ref,str) or not re.fullmatch('[a-zA-Z0-9-]{16,80}',ref)
                                or data.get('workspace')!=manager.folder.name or data.get('actor')!=actor):
                                raise ValueError('Sign in with the original account and workspace to sync.')
                            duplicate = not db.execute('INSERT OR IGNORE INTO offline_submissions VALUES(?,?)',
                                                       (actor,ref)).rowcount
                        if duplicate:
                            result['duplicate']=True
                            target='Already synced'
                        else:
                            record(db, route, data, env['relay.user'])
                            target = audit_target(db,route,data)
                    if not result.get('duplicate'):
                        auth.audit(db, actor, audit_action(route, data), target)
                if route in ('/api/equipment','/api/import','/api/equipment/edit','/api/equipment/details','/api/retire'):
                    cache.summary = None
                status, body = '201 Created', json.dumps(result).encode()
            else:
                status, body = '404 Not Found', b'{"error":"Page not found."}'
        except (ValueError, UnicodeError) as exc:
            status, body = '400 Bad Request', json.dumps({'error': str(exc)}).encode()
        except OSError:
            status, body = '503 Service Unavailable', b'{"error":"File unavailable. Check storage permissions and space."}'
        except sqlite3.OperationalError:
            status, body = '503 Service Unavailable', b'{"error":"Database unavailable. Try again."}'
        if content_type not in ('application/pdf','application/octet-stream'):
            content_type += '; charset=utf-8'
        headers.extend([('Content-Type', content_type),
                        ('Cache-Control', 'no-store'), ('Content-Length', str(len(body)))])
        start_response(status, headers)
        return [body]
    return auth.protect(application,path,connect,setup_code,https_host)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description='Relay equipment downtime tracker')
    parser.add_argument('--db', type=Path, default=ROOT / 'data' / 'clinic.sqlite3')
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--empty', action='store_true', help='Skip demo records when creating a database')
    parser.add_argument('--mobile', nargs='?', const='auto', metavar='LAN_IP',
                        help='Enable read-only phone access on trusted private Wi-Fi (fictional data only)')
    parser.add_argument('--mobile-port', type=int, default=8766, help='Separate phone viewer port')
    parser.add_argument('--backup-dir', type=Path, help='Folder for daily and manual snapshots')
    parser.add_argument('--restore', type=Path, help='Recover a backup to a new --db file, then exit')
    parser.add_argument('--https-ip', help='Serve the signed-in app on this private IPv4 address over HTTPS')
    parser.add_argument('--cert', help='Trusted PEM certificate chain for that IP')
    parser.add_argument('--key', help='Private key PEM path')
    args = parser.parse_args()
    if args.https_ip and (not args.cert or not args.key or args.mobile or not args.port):
        parser.error('Use --https-ip with --cert and --key, a fixed port, and without --mobile.')
    if args.restore:
        try:
            counts = backups.recover(args.restore, args.db)
        except (ValueError, OSError, sqlite3.Error) as exc:
            parser.error(f'Restore failed. Use a trusted Relay snapshot and a new --db path. {exc}')
        print(f'Recovered {counts} to {args.db}. Start Relay with --db "{args.db}" to inspect it.')
        raise SystemExit(0)
    auth.load_google_client(ROOT / 'data')
    initialize(args.db, demo=not args.empty)
    setup = None
    with closing(connect(args.db)) as db:
        if not db.execute('SELECT 1 FROM users').fetchone():
            setup = secrets.token_urlsafe(12)
            print(f'First administrator setup code: {setup}', flush=True)
    try:
        address = lan_address(args.https_ip) if args.https_ip else '127.0.0.1'
        https_host = f'{address}:{args.port}' if args.https_ip else None
        manager = backups.Backups(args.db, args.backup_dir)
        with phone_server(args.db, args.mobile, args.mobile_port) as mobile_url:
            with make_server(address, args.port, create_app(args.db, mobile_url=mobile_url,setup_code=setup,manager=manager,https_host=https_host)) as server:
                url=f'http://localhost:{server.server_port}'
                if https_host:
                    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                    ctx.load_cert_chain(args.cert,args.key)
                    server.socket=ctx.wrap_socket(server.socket,server_side=True)
                    url='https://'+https_host
                print(f'Open {url}  (Ctrl+C to stop)', flush=True)
                stop = jobs.start(manager, connect)
                try:
                    server.serve_forever()
                finally:
                    stop.set()
    except KeyboardInterrupt:
        pass
    except (OSError, ValueError, OverflowError) as exc:
        parser.error(str(exc))
