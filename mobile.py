"""A separate, opt-in, read-only viewer for fictional devices on a trusted LAN."""
from collections import deque
from contextlib import closing, contextmanager
from datetime import date
from html import escape
from ipaddress import IPv4Address, IPv4Network
from pathlib import Path
import re
import auth
import socket
from socketserver import ThreadingMixIn
import sqlite3
from threading import Lock, Thread
import time
from urllib.parse import parse_qs
from wsgiref.simple_server import make_server, WSGIServer

PRIVATE = tuple(map(IPv4Network, ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')))
STYLE = (Path(__file__).parent / 'static' / 'mobile.css').read_text(encoding='utf-8')


def lan_address(host):
    candidates = socket.gethostbyname_ex(socket.gethostname())[2] if host == 'auto' else [host]
    addresses = {ip for ip in candidates if any(IPv4Address(ip) in net for net in PRIVATE)}
    if len(addresses) != 1:
        raise ValueError('Specify the private Wi-Fi IPv4 address of this computer, e.g. --mobile 192.168.1.23')
    return addresses.pop()


def page(content):
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Relay · Equipment history</title><style>{STYLE}</style></head><body>
    <header><strong>Relay</strong><span>Read only</span></header>
    <main>{content}</main><footer>Local demo · Fictional equipment</footer></body></html>""".encode()


def unlock(message=''):
    return f"""<section><small>Equipment history</small><h1>Open this device</h1>
    <p>Sign in on the computer and choose Get phone PIN on this device’s QR label. Enter that one-time PIN here.</p>
    <form method="post"><label>One-time PIN<input name="pin" type="password" required
        inputmode="numeric" pattern="[0-9]{{8}}" maxlength="8" autocomplete="off"></label>
    <p role="alert">{message}</p><button>View history</button></form></section>"""


def device_history(db, code):
    device = db.execute('''SELECT e.id, e.name, e.asset_tag, e.location, e.retired_at, p.due_on
                           FROM equipment_labels l JOIN equipment e ON e.id=l.equipment_id
                           LEFT JOIN service_plans p ON p.equipment_id=e.id WHERE l.code=?''',
                        (code,)).fetchone()
    if not device:
        return None
    key = device['id']
    faults = db.execute('''SELECT id, started_at, description, priority FROM faults WHERE equipment_id=?
                           ORDER BY started_at DESC,id DESC''', (key,)).fetchall()
    updates = {}
    for row in db.execute('''SELECT r.* FROM repairs r JOIN faults f ON r.fault_id=f.id
                             WHERE f.equipment_id=? ORDER BY r.occurred_at,r.id''', (key,)):
        updates.setdefault(row['fault_id'], []).append(row)
    services = db.execute('''SELECT completed_on,note FROM service_history WHERE equipment_id=?
                             ORDER BY completed_on DESC,id DESC''', (key,)).fetchall()
    opened = 0
    repairing = False
    stages = dict(db.execute('SELECT fault_id,stage FROM work_stages'))
    articles = []
    for fault in faults:
        repairs = updates.get(fault['id'], [])
        closed = any(r['kind']=='restored' for r in repairs)
        if not closed:
            opened += 1
            repairing |= bool(repairs) or stages.get(fault['id'],'New') != 'New'
        entries = ''.join(f"""<div><time>{r['occurred_at'].replace('T',' ')}</time>
            <b>{'Restored' if r['kind']=='restored' else 'Repair update'}</b>
            <p>{escape(r['note'])}</p></div>""" for r in repairs)
        articles.append(f"""<article><time>{fault['started_at'].replace('T',' ')}</time>
            <b>{'Closed' if closed else 'Open'} · {escape(fault['priority'])} · {escape(fault['description'])}</b>{entries}</article>""")
    status = 'In repair' if repairing else 'Out of service' if opened else 'Available'
    if device['retired_at']:
        status = 'Retired'
    due = device['due_on']
    due_text = ('Overdue · ' if due and due < date.today().isoformat() else '') + (due or 'No service scheduled')
    log = ''.join(f"""<article><time>{s['completed_on']}</time>
        <p>{escape(s['note']) or 'Service completed'}</p></article>""" for s in services)
    return f"""<section><small>{escape(device['asset_tag'])} · {escape(device['location'])}</small>
        <h1>{escape(device['name'])}</h1><span class="{'warn' if opened else 'ok'}">{status}</span>
        <p>Open faults <b>{opened}</b></p><p>Next service <b>{due_text}</b></p></section>
        <h2>Faults and repairs</h2>{''.join(articles) or '<p>No faults recorded.</p>'}
        <h2>Service history</h2>{log or '<p>No completed services.</p>'}"""


def viewer(path):
    # A single small budget for this demo server, independent of label codes.
    attempts = deque()
    lock = Lock()

    def application(env, start):
        def respond(status, content):
            body = page(content)
            start(status, [('Content-Type','text/html; charset=utf-8'), ('Cache-Control','no-store'),
                           ('Referrer-Policy','no-referrer'), ('Content-Length',str(len(body))),
                           ('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; "
                            "form-action 'self'; frame-ancestors 'none'; base-uri 'none'")])
            return [body]

        match = re.fullmatch(r'/d/([0-9a-f]{12})', env['PATH_INFO'])
        if not match:
            return respond('404 Not Found', '<p>Scan a Relay equipment label.</p>')
        if env['REQUEST_METHOD'] == 'GET':
            return respond('200 OK', unlock())
        if env['REQUEST_METHOD'] != 'POST':
            return respond('405 Method Not Allowed', '<p>Unsupported method.</p>')
        length = env.get('CONTENT_LENGTH') or ''
        if not re.fullmatch(r'[0-9]{1,2}', length) or not 0 < int(length) <= 64:
            return respond('400 Bad Request', unlock('Enter the session PIN.'))
        form = parse_qs(env['wsgi.input'].read(int(length)).decode('ascii', errors='replace'))
        candidate = form.get('pin', [''])[0]
        with lock:
            now = time.monotonic()
            while attempts and now - attempts[0] >= 60:
                attempts.popleft()
            if len(attempts) >= 10:
                return respond('429 Too Many Requests', unlock('Try again in one minute.'))
            try:
                with closing(sqlite3.connect(path)) as db, db:
                    db.row_factory = sqlite3.Row
                    allowed = auth.redeem(db,match[1],candidate)
            except sqlite3.Error:
                return respond('503 Service Unavailable','<p>History is unavailable. Please retry.</p>')
            if not allowed:
                attempts.append(now)
                return respond('403 Forbidden', unlock('Invalid or expired PIN. Get a new one in Relay.'))
        try:
            with closing(sqlite3.connect(path.resolve().as_uri() + '?mode=ro', uri=True)) as db:
                db.row_factory = sqlite3.Row
                db.execute('BEGIN')
                content = device_history(db, match[1])
        except sqlite3.Error:
            return respond('503 Service Unavailable', '<p>History is unavailable. Please retry.</p>')
        if content is None:
            return respond('404 Not Found', '<p>Unknown label in this workspace.</p>')
        return respond('200 OK', content)
    return application


class PhoneServer(ThreadingMixIn, WSGIServer):
    daemon_threads = True

    def get_request(self):
        client, addr = super().get_request()
        client.settimeout(10)
        return client, addr


@contextmanager
def phone_server(path, host, port):
    if not host:
        yield None
        return
    address = lan_address(host)
    with make_server(address, port, viewer(path), server_class=PhoneServer) as server:
        url = f'http://{address}:{server.server_port}'
        print(f'Phone viewer {url}\n'
              'Unencrypted HTTP. Use fictional data on a trusted private network only.', flush=True)
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield url
        finally:
            server.shutdown()
            thread.join()
