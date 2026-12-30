"""Match device recalls (US FDA and locally recorded notices) to the clinic's equipment.

The matching rules are plain functions so they can be tested without a network:
- a recall must name the same manufacturer as the device;
- it is a "serial" match when the device's serial or lot number is listed,
- a "model" match when the device's model number appears in the recall,
- a "type" match when only the device type (for example "infusion pump") appears.
"""
import json
import re
import threading
import time as clock
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta

FDA_URL = 'https://api.fda.gov/device/enforcement.json'
COUNTRIES = ('IN',)
NOTICE_SOURCES = ('CDSCO alert', 'Manufacturer notice (FSN)', 'Distributor notice',
                  'State health department', 'Other')
CLASSES = ('Class I', 'Class II', 'Class III')
LEVELS = {'serial': 0, 'model': 1, 'type': 2}
SUFFIXES = {'inc', 'incorporated', 'ltd', 'limited', 'pvt', 'private', 'llc', 'llp', 'corp',
            'corporation', 'co', 'company', 'gmbh', 'ag', 'sa', 'bv', 'plc', 'kg', 'spa', 'srl',
            'india', 'usa', 'us', 'the'}
GENERIC = {'system', 'systems', 'machine', 'unit', 'device', 'devices', 'equipment', 'set', 'kit',
           'the', 'and', 'for', 'with', 'portable', 'digital'}
FIELDS = ('recall_number', 'report_date', 'recalling_firm', 'product_description', 'classification',
          'status', 'reason_for_recall', 'code_info', 'more_code_info', 'distribution_pattern',
          'recall_initiation_date', 'action', 'product_quantity')


def words(text):
    return re.findall(r'[a-z0-9]+', (text or '').lower())


def compact(text):
    return ''.join(words(text))


def stem(word):
    return word[:-1] if len(word) > 3 and word.endswith('s') else word


def firm_key(name):
    """The distinctive part of a company name: 'Philips Healthcare' -> 'philips', 'B. Braun' -> 'b braun'."""
    parts = [w for w in words(name) if w not in SUFFIXES]
    if not parts:
        return ''
    return parts[0] if len(parts[0]) >= 3 or len(parts) == 1 else ' '.join(parts[:2])


def has_phrase(hay, phrase):
    size = len(phrase)
    return size > 0 and any(hay[i:i + size] == phrase for i in range(len(hay) - size + 1))


def device_kind(name):
    return {stem(w) for w in words(name) if w not in GENERIC and len(w) > 2}


def match(device, recall):
    """Return (level, reasons) when the recall may cover this device, else None."""
    maker = words(firm_key(device.get('manufacturer')))
    description = recall.get('product_description') or ''
    if not maker or not (has_phrase(words(recall.get('recalling_firm')), maker)
                         or has_phrase(words(description), maker)):
        return None
    codes = ' '.join(recall.get(key) or '' for key in ('code_info', 'more_code_info'))
    reasons = ['Same manufacturer']
    level = None
    model = compact(device.get('model'))
    tokens = {compact(t) for t in re.split(r'[\s,;:()]+', description + ' ' + codes)}
    if (len(model) >= 4 and model in compact(description + ' ' + codes)) or (len(model) == 3 and model in tokens):
        level = 'model'
        reasons.append(f'Model {device["model"].strip()} is named in the recall')
    else:
        kind = device_kind(device.get('name'))
        if kind and kind <= {stem(w) for w in words(description)}:
            level = 'type'
            reasons.append(f'Recall covers a {device["name"].strip().lower()} from this maker')
    serial = compact(device.get('serial_number'))
    if len(serial) >= 3 and serial in {compact(t) for t in re.split(r'[\s,;:()]+', codes)}:
        level = 'serial'
        reasons.append(f'Serial/lot {device["serial_number"].strip()} is listed')
    return (level, reasons) if level else None


def india_reach(pattern):
    text = (pattern or '').lower()
    if 'india' in text:
        return 'listed'
    if any(w in text for w in ('worldwide', 'world wide', 'international', 'foreign', 'global')):
        return 'worldwide'
    return None


def fda_day(value):
    return f'{value[:4]}-{value[4:6]}-{value[6:]}' if value and re.fullmatch(r'\d{8}', value) else value or ''


def clean(record):
    row = {key: str(record.get(key) or '').strip()[:1500] for key in FIELDS}
    row['report_date'] = fda_day(row['report_date'])
    row['recall_initiation_date'] = fda_day(row['recall_initiation_date'])
    return row


def fetch_json(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'Relay-equipment-tracker'})
    try:
        with urllib.request.urlopen(request, timeout=12) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:  # openFDA answers 404 when a search has no results
            return {}
        raise


class FDACache:
    """Keeps openFDA answers for 30 minutes so pages stay fast and within FDA rate limits."""

    def __init__(self, fetch=fetch_json, ttl=1800):
        self.fetch, self.ttl, self.store, self.lock = fetch, ttl, {}, threading.Lock()
        self.summary = None

    def search(self, search, limit, fresh=False):
        params = {'sort': 'report_date:desc', 'limit': limit}
        if search:
            params['search'] = search
        url = FDA_URL + '?' + urllib.parse.urlencode(params)
        with self.lock:
            hit = self.store.get(url)
        if hit and not fresh and clock.time() - hit[0] < self.ttl:
            return hit[1]
        body = self.fetch(url)
        rows = [clean(r) for r in body.get('results', []) if r.get('recall_number')]
        with self.lock:
            self.store[url] = (clock.time(), rows)
        return rows


def quoted(text):
    return '"' + ' '.join(words(text)) + '"'


def device_searches(device, today):
    maker = firm_key(device.get('manufacturer'))
    if not maker:
        return []
    firm = f'recalling_firm:{quoted(maker)}'
    searches = []
    codes = [v for v in (device.get('model'), device.get('serial_number')) if len(compact(v)) >= 3]
    if codes:
        terms = ' '.join(f'{field}:{quoted(v)}' for v in codes
                         for field in ('product_description', 'code_info', 'more_code_info'))
        searches.append((f'{firm} AND ({terms})', 25))
    kind = device_kind(device.get('name'))
    if kind:
        since = (today - timedelta(days=3 * 365)).strftime('%Y%m%d')
        product = ' AND '.join(f'product_description:{quoted(w)}' for w in sorted(kind))
        searches.append((f'{firm} AND {product} AND report_date:[{since} TO {today:%Y%m%d}]', 25))
    return searches


def notice_as_recall(notice):
    return {'recalling_firm': notice['manufacturer'],
            'product_description': notice['product'] + ' ' + notice['models'],
            'code_info': notice['lots']}


def entry_from_fda(row):
    return dict(key='FDA:' + row['recall_number'], source='US FDA', reference=row['recall_number'],
                firm=row['recalling_firm'], product=row['product_description'],
                classification=row['classification'], status=row['status'],
                reason=row['reason_for_recall'], date=row['report_date'], codes=row['code_info'],
                distribution=row['distribution_pattern'], action=row['action'],
                quantity=row['product_quantity'], india=india_reach(row['distribution_pattern']),
                url=FDA_URL + '?' + urllib.parse.urlencode({'search': f'recall_number:"{row["recall_number"]}"'}))


def entry_from_notice(n):
    return dict(key=f'NOTICE:{n["id"]}', source=n['source'], reference=n['reference'],
                firm=n['manufacturer'], product=' '.join(filter(None, (n['product'], n['models']))),
                classification=n['classification'], status='Recorded by clinic', reason=n['action'],
                date=n['issued_on'], codes=n['lots'], distribution='', action=n['action'], quantity='',
                india='listed' if n['source'] in ('CDSCO alert', 'State health department') else None,
                url=n['url'], notice_id=n['id'])


def recall_report(db, cache, fresh=False, today=None):
    today = today or date.today()
    country = (db.execute("SELECT value FROM workspace_info WHERE key='country' AND value='IN'").fetchone() or [None])[0]
    devices = [dict(r) for r in db.execute('SELECT * FROM equipment WHERE retired_at IS NULL ORDER BY name, id')]
    notices = [dict(r) for r in db.execute('SELECT * FROM recall_notices ORDER BY issued_on DESC, id DESC')]
    reviews = {(r['source_key'], r['equipment_id']): dict(r) for r in db.execute('SELECT * FROM recall_reviews')}

    jobs = {(search, limit) for d in devices for search, limit in device_searches(d, today)}
    jobs.add(('', 30))
    results, errors = {}, []

    def run(job):
        try:
            return job, cache.search(*job, fresh=fresh), None
        except Exception:  # network down, FDA busy, bad answer: keep the page usable
            return job, [], job

    with ThreadPoolExecutor(max_workers=6) as pool:
        for job, rows, failed in pool.map(run, sorted(jobs)):
            results[job] = rows
            if failed:
                errors.append(failed)

    for device in devices:
        candidates = {}
        for job in device_searches(device, today):
            for row in results.get(job, []):
                candidates[row['recall_number']] = row
        found = []
        for row in candidates.values():
            hit = match(device, row)
            if hit:
                found.append(dict(entry_from_fda(row), level=hit[0], reasons=hit[1]))
        for notice in notices:
            hit = match(device, notice_as_recall(notice))
            if hit:
                found.append(dict(entry_from_notice(notice), level=hit[0], reasons=hit[1]))
        for item in found:
            item['review'] = reviews.get((item['key'], device['id']))
        found.sort(key=lambda m: (m['review'] is not None, LEVELS[m['level']],
                                  m['classification'] or 'Class Z', _neg(m['date'])))
        device['matches'] = found
        device['checkable'] = bool(firm_key(device.get('manufacturer')))

    feed = [entry_from_fda(row) for row in results.get(('', 30), [])]
    pending = [m for d in devices for m in d['matches'] if not m['review']]
    affected = sum(1 for d in devices for m in d['matches'] if m['review'] and m['review']['decision'] == 'affected')
    summary = dict(attention=sum(m['level'] != 'type' for m in pending),
                   possible=sum(m['level'] == 'type' for m in pending), affected=affected,
                   checked=sum(d['checkable'] for d in devices), total=len(devices))
    cache.summary = summary
    return dict(country=country, devices=devices, notices=notices, feed=feed, summary=summary,
                online=not errors, partial=bool(errors) and len(errors) < len(jobs),
                checked_at=datetime.now().isoformat(timespec='minutes'))


def _neg(day):
    return ''.join(chr(255 - ord(c)) for c in day or '')


def text(data, key, limit, required=False):
    value = data.get(key, '')
    if value is None:
        value = ''
    if not isinstance(value, str) or len(value.strip()) > limit or (required and not value.strip()):
        label = key.replace('_', ' ')
        raise ValueError(f'Enter {label} (1–{limit} characters).' if required
                         else f'{label.capitalize()} must be at most {limit} characters.')
    return value.strip()


def save_country(db, data):
    country = data.get('country')
    if country not in COUNTRIES:
        raise ValueError('Only India is supported.')
    db.execute("INSERT OR REPLACE INTO workspace_info(key,value) VALUES('country',?)", (country,))


def save_details(db, data):
    items = data.get('items')
    if not isinstance(items, list) or not items or len(items) > 500:
        raise ValueError('Send the devices to update.')
    for item in items:
        if not isinstance(item, dict) or type(item.get('id')) is not int:
            raise ValueError('Choose an existing device.')
        values = [text(item, key, 80) for key in ('manufacturer', 'model', 'serial_number')]
        if not db.execute('UPDATE equipment SET manufacturer=?,model=?,serial_number=? WHERE id=? AND retired_at IS NULL',
                          (*values, item['id'])).rowcount:
            raise ValueError('Choose an existing device.')


def save_notice(db, data):
    source = data.get('source')
    if source not in NOTICE_SOURCES:
        raise ValueError('Choose where the notice came from.')
    classification = data.get('classification')
    if classification not in CLASSES:
        raise ValueError('Choose how serious the recall is.')
    issued = text(data, 'issued_on', 10, True)
    try:
        if date.fromisoformat(issued) > date.today():
            raise ValueError
    except ValueError:
        raise ValueError('Enter the notice date (today or earlier).') from None
    url = text(data, 'url', 500)
    if url and not re.match(r'https?://', url, re.I):
        raise ValueError('Links must start with http:// or https://')
    db.execute('''INSERT INTO recall_notices(source,reference,manufacturer,product,models,lots,
                  classification,issued_on,action,url,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)''',
               (source, text(data, 'reference', 80), text(data, 'manufacturer', 80, True),
                text(data, 'product', 200, True), text(data, 'models', 300), text(data, 'lots', 1000),
                classification, issued, text(data, 'action', 1000), url,
                datetime.now().isoformat(timespec='seconds')))


def delete_notice(db, data):
    notice = data.get('id')
    if type(notice) is not int or not db.execute('DELETE FROM recall_notices WHERE id=?', (notice,)).rowcount:
        raise ValueError('That notice was already removed.')
    db.execute('DELETE FROM recall_faults WHERE source_key=?', (f'NOTICE:{notice}',))
    db.execute('DELETE FROM recall_reviews WHERE source_key=?', (f'NOTICE:{notice}',))


def save_review(db, data, stamp_for):
    key = text(data, 'source_key', 120, True)
    if not re.fullmatch(r'(FDA:[A-Z0-9-]+|NOTICE:\d+)', key):
        raise ValueError('Unknown recall.')
    device = data.get('equipment_id')
    if type(device) is not int or not db.execute('SELECT id FROM equipment WHERE id=? AND retired_at IS NULL', (device,)).fetchone():
        raise ValueError('Choose an existing device.')
    decision = data.get('decision')
    if decision not in ('affected', 'not_affected', 'undo'):
        raise ValueError('Choose whether the recall affects this device.')
    previous = db.execute('''SELECT fault_id FROM recall_faults WHERE source_key=? AND equipment_id=?
        AND NOT EXISTS (SELECT 1 FROM repairs r WHERE r.fault_id=recall_faults.fault_id AND r.kind='restored')''',
        (key, device)).fetchone()
    if decision == 'undo':
        db.execute('DELETE FROM recall_reviews WHERE source_key=? AND equipment_id=?', (key, device))
        return
    note, title = text(data, 'note', 500), text(data, 'title', 300, True)
    fault_id = previous['fault_id'] if previous else None
    if decision == 'affected' and data.get('out_of_service') is True and fault_id is None:
        fault_id = db.execute("INSERT INTO faults(equipment_id,started_at,description,priority) VALUES(?,?,?,'High')",
                              (device, stamp_for(data), ('Recall: ' + title)[:500])).lastrowid
        db.execute('INSERT OR REPLACE INTO recall_faults VALUES(?,?,?)',(key,device,fault_id))
    db.execute('''INSERT INTO recall_reviews(source_key,equipment_id,decision,note,title,fault_id,reviewed_at)
                  VALUES(?,?,?,?,?,?,?) ON CONFLICT(source_key,equipment_id) DO UPDATE SET
                  decision=excluded.decision, note=excluded.note, title=excluded.title,
                  fault_id=excluded.fault_id, reviewed_at=excluded.reviewed_at''',
               (key, device, decision, note, title, fault_id, datetime.now().isoformat(timespec='minutes')))
