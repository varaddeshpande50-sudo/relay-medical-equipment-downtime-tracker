"""Tests with a temporary workspace. No network, camera or physical printer required."""
from contextlib import closing
from datetime import datetime
from importlib.util import find_spec
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from urllib.parse import urlencode

from app import connect, dashboard, initialize
from support import signed_in_app as create_app
from labels import qr_svg
from mobile import lan_address, viewer


def request(application, path, fields=None):
    route, _, query = path.partition('?')
    body = urlencode(fields or {}).encode()
    env = dict(PATH_INFO=route, QUERY_STRING=query, SERVER_PORT='8765',
               REQUEST_METHOD='GET' if fields is None else 'POST', CONTENT_LENGTH=str(len(body)))
    env['wsgi.input'] = io.BytesIO(body)
    response = []
    raw = b''.join(application(env, lambda status, headers: response.append((int(status[:3]), dict(headers)))))
    return (*response[0], raw)


class Workspace(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / 'clinic.sqlite3'
        initialize(self.path)
        self.desktop = create_app(self.path)
        self.phone = viewer(self.path)
        with closing(connect(self.path)) as db, db:
            self.code = db.execute('SELECT code FROM equipment_labels WHERE equipment_id=1').fetchone()[0]
            db.execute("UPDATE equipment SET name='Monitor <One>' WHERE id=1")
            db.execute("UPDATE equipment SET name='Other asset' WHERE id=2")
            db.execute("INSERT INTO service_history(equipment_id,due_on,completed_on,note) "
                       "VALUES(1,'2024-03-29','2024-04-01','Checked <display> & cable')")
        self.link = '/d/' + self.code
        from auth import phone_pass, digest
        with closing(connect(self.path)) as db, db:
            self.pin = phone_pass(db,digest(self.desktop.token),self.code)

    def test_lan_selection(self):
        self.assertEqual(lan_address('192.168.1.11'), '192.168.1.11')
        for ip in ['0.0.0.0', '127.0.0.1', '8.8.8.8', '169.254.1.2', '::1', 'example.invalid']:
            with self.assertRaises(ValueError):
                lan_address(ip)
        with patch('mobile.socket.gethostbyname_ex', return_value=('host', [], ['192.168.1.11','10.1.2.3'])):
            with self.assertRaises(ValueError):
                lan_address('auto')

    def test_label_destination_depends_on_mode(self):
        host = 'http://192.168.100.201:65535'
        app = create_app(self.path, mobile_url=host)
        self.assertEqual(request(app, '/api/label.svg?code='+self.code)[2], qr_svg(host+self.link))
        for client, url in [(self.desktop, None), (app, host)]:
            data = json.loads(request(client, '/api/dashboard')[2])
            self.assertEqual(data['mobile_url'], url)
            self.assertNotIn('pin', data)

    def test_phone_limits_history_to_scanned_equipment(self):
        status, headers, body = request(self.phone, self.link)
        self.assertEqual(status, 200)
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.assertNotIn(b'Monitor', body)
        self.assertNotIn(self.pin.encode(),body)
        self.assertEqual(request(self.phone, self.link, {'pin':'wrong'})[0], 403)
        status, _, body = request(self.phone, self.link, {'pin':self.pin})
        self.assertEqual(status, 200)
        self.assertIn(b'Monitor &lt;One&gt;', body)
        self.assertIn(b'Checked &lt;display&gt; &amp; cable', body)
        self.assertIn(b'Replaced signal board', body)
        self.assertNotIn(b'Other asset', body)
        self.assertNotIn(b'Cycle pressure unstable', body)
        self.assertEqual(request(self.phone, self.link, {'pin':self.pin})[0], 403)
        self.assertEqual(request(self.phone, '/d/000000000000', {'pin':self.pin})[0], 403)

    def test_phone_has_no_desktop_routes(self):
        for route in ['/', '/api/dashboard', '/api/maintenance.pdf', '/api/equipment', '/api/maintenance']:
            self.assertEqual(request(self.phone, route)[0], 404)
            self.assertEqual(request(self.phone, route, {'pin':self.pin})[0], 404)
        for _ in range(10):
            self.assertEqual(request(self.phone, self.link, {'pin':'wrong'})[0], 403)
        self.assertEqual(request(self.phone, self.link, {'pin':'wrong'})[0], 429)

    def test_chart_matches_merged_downtime(self):
        with closing(connect(self.path)) as db, db:
            db.execute('DELETE FROM repairs')
            db.execute('DELETE FROM faults')
            db.executemany("INSERT INTO faults(equipment_id,started_at,description) VALUES(?,?,'Test')",
                           [(1,'2024-03-29T16:00'),(1,'2024-04-01T09:00'),(2,'2024-04-01T10:00')])
            for days in (7,30,90):
                result = dashboard(db, days, datetime(2024,4,1,11,30))
                series = result['daily']
                self.assertEqual(len(series), days)
                self.assertEqual(series[0]['date'], result['beginning'])
                self.assertEqual([d['minutes'] for d in series[-4:]], [60,0,0,240])
                self.assertEqual(sum(d['minutes'] for d in series), sum(d['minutes'] for d in result['equipment']))

    @unittest.skipUnless(find_spec('reportlab'), 'Install requirements.txt to run PDF checks')
    def test_pdf_downloads(self):
        for query in ['days=7', 'days=30&device=1', 'days=90']:
            status, headers, body = request(self.desktop, '/api/maintenance.pdf?'+query)
            self.assertEqual(status, 200)
            self.assertEqual(headers['Content-Type'], 'application/pdf')
            self.assertIn('device-1' if 'device' in query else 'fleet', headers['Content-Disposition'])
            self.assertEqual(len(body), int(headers['Content-Length']))
            self.assertTrue(body.startswith(b'%PDF-'))
            self.assertTrue(body.rstrip().endswith(b'%%EOF'))
        for query in ['days=1','device=444','device=','device=fleet']:
            self.assertEqual(request(self.desktop, '/api/maintenance.pdf?'+query)[0], 400)

    def test_pdf_dependency_is_optional(self):
        with patch.dict(sys.modules, {'reportlab': None}):
            sys.modules.pop('reports', None)
            for module in list(sys.modules):
                if module.startswith('reportlab.'):
                    del sys.modules[module]
            status, _, body = request(self.desktop, '/api/maintenance.pdf')
            self.assertEqual(status, 400)
            self.assertIn(b'requirements.txt', body)
            self.assertEqual(request(self.desktop, '/api/dashboard')[0], 200)
