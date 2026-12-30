import csv
import io
import json
import tempfile
import unittest
from contextlib import closing
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from app import connect, create_app, dashboard, initialize
from downtime import working_minutes
import recalls

dt = datetime.fromisoformat
MONDAY = '2024-04-01T'


class WorkingHoursTests(unittest.TestCase):
    def test_nested_overlapping_duplicate_and_touching_intervals(self):
        spans = [('09:00', '12:00'), ('11:00', '14:00'), ('10:00', '11:00'),
                 ('09:00', '12:00'), ('14:00', '15:00')]
        reports = [(dt(MONDAY + a), dt(MONDAY + b)) for a, b in spans]
        self.assertEqual(working_minutes(reports, dt(MONDAY + '00:00'), dt(MONDAY + '18:00')), 360)

    def test_open_report_at_reporting_boundaries(self):
        # Began on Friday; the period starts Saturday and ends Monday at 10:20.
        reports = [(dt('2024-03-29T13:00'), None)]
        self.assertEqual(working_minutes(reports, dt('2024-03-30T00:00'), dt(MONDAY + '10:20')), 80)

    def test_friday_to_monday(self):
        reports = [(dt('2024-03-29T16:00'), dt(MONDAY + '10:30'))]
        self.assertEqual(working_minutes(reports, dt('2024-03-01T00:00'), dt(MONDAY + '17:00')), 150)

    def test_outside_hours_and_outside_period(self):
        reports = [(dt(MONDAY + '06:00'), dt(MONDAY + '09:00')),
                   (dt('2024-03-29T10:00'), dt('2024-03-29T14:00'))]
        self.assertEqual(working_minutes(reports, dt(MONDAY + '00:00'), dt(MONDAY + '17:00')), 0)


class AppTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'test.sqlite3'
        initialize(self.path, demo=False)
        self.app = create_app(self.path)

    def call(self, route, data=None):
        body = json.dumps(data).encode() if data is not None else b''
        env = {'REQUEST_METHOD': 'POST' if data is not None else 'GET', 'PATH_INFO': route,
               'QUERY_STRING': '', 'CONTENT_TYPE': 'application/json', 'CONTENT_LENGTH': str(len(body)),
               'wsgi.input': io.BytesIO(body)}
        status = []
        result = b''.join(self.app(env, lambda code, headers: status.append(code)))
        return int(status[0][:3]), json.loads(result)

    def device(self, tag):
        return self.call('/api/equipment', dict(name='Monitor', asset_tag=tag, location='Triage'))[0]

    def fault(self, device, clock):
        return self.call('/api/faults', dict(equipment_id=device, timestamp=MONDAY + clock, note='Signal lost'))[0]

    def repair(self, fault, clock, kind):
        return self.call('/api/repairs', dict(fault_id=fault, timestamp=MONDAY + clock,
                                               kind=kind, note='Bench check'))[0]

    def snapshot(self):
        with closing(connect(self.path)) as db:
            return dashboard(db, 7, dt(MONDAY + '16:00'))

    def export(self, query):
        env = {'REQUEST_METHOD': 'GET', 'PATH_INFO': '/api/downtime.csv', 'QUERY_STRING': query}
        response = []
        with patch('app.datetime', wraps=datetime) as clock:
            clock.now.return_value = dt(MONDAY + '16:00')
            body = b''.join(self.app(env, lambda status, headers: response.append((status, dict(headers)))))
        return (*response[0], body)

    def test_csv_matches_dashboard_for_each_period(self):
        name = 'Monitor, "Café"'
        self.call('/api/equipment', dict(name=name, asset_tag='MON-1', location='Triage'))
        self.device('MON-2')
        self.fault(1, '09:00')
        self.fault(1, '11:00')
        self.repair(1, '12:00', 'restored')
        self.repair(2, '14:01', 'restored')
        for days in (7, 30, 90):
            with self.subTest(days=days), closing(connect(self.path)) as db:
                report = dashboard(db, days, dt(MONDAY + '16:00'))
                status, headers, body = self.export(f'days={days}')
                self.assertEqual(status, '200 OK')
                self.assertEqual(headers['Content-Type'], 'text/csv; charset=utf-8')
                self.assertEqual(headers['Content-Disposition'],
                                 f'attachment; filename="relay-downtime-{days}d-2024-04-01.csv"')
                self.assertTrue(body.startswith(b'\xef\xbb\xbf'))
                rows = list(csv.DictReader(io.StringIO(body.decode('utf-8-sig'))))
                self.assertEqual([r['Equipment'] for r in rows], [name, 'Monitor'])
                self.assertEqual([r['Hours lost'] for r in rows], ['5.02', '0.00'])
                for row, device in zip(rows, report['equipment'], strict=True):
                    self.assertEqual(row['Asset tag'], device['asset_tag'])
                    self.assertEqual(int(row['Minutes lost']), device['minutes'])
                    self.assertEqual(row['Period start'], report['beginning'])
                    self.assertEqual(row['As of'], report['as_of'])

    def test_csv_treats_formula_like_labels_as_text(self):
        self.call('/api/equipment', dict(name='=1+2', asset_tag='+123', location='@Desk\nRoom 2'))
        self.fault(1, '09:00')
        _, _, body = self.export('')
        row, = csv.DictReader(io.StringIO(body.decode('utf-8-sig')))
        self.assertEqual(row['Asset tag'], "'+123")
        self.assertEqual(row['Equipment'], "'=1+2")
        self.assertEqual(row['Location'], "'@Desk\nRoom 2")
        self.assertEqual(row['Open faults'], '1')
        self.assertEqual(row['Status'], 'Out of service')
        self.assertEqual(row['Minutes lost'], '420')

    def test_csv_empty_fleet_and_invalid_period(self):
        _, _, body = self.export('')
        header, = csv.reader(io.StringIO(body.decode('utf-8-sig')))
        self.assertIn('Minutes lost', header)
        status, headers, body = self.export('days=14')
        self.assertEqual(status, '400 Bad Request')
        self.assertNotIn('Content-Disposition', headers)
        self.assertIn('error', json.loads(body))

    def test_two_faults_and_independent_devices(self):
        self.assertEqual(self.device('A'), 201)
        self.assertEqual(self.device('B'), 201)
        self.assertEqual(self.fault(1, '09:00'), 201)
        self.assertEqual(self.fault(1, '11:00'), 201)
        self.assertEqual(self.fault(2, '09:00'), 201)
        self.assertEqual(self.repair(1, '10:00', 'progress'), 201)
        self.assertEqual(self.snapshot()['equipment'][0]['status'], 'In repair')
        self.assertEqual(self.repair(1, '12:00', 'restored'), 201)
        first, second = self.snapshot()['equipment']
        self.assertEqual((first['open'], first['status'], first['minutes']), (1, 'Out of service', 420))
        self.assertEqual(second['minutes'], 420)
        self.assertEqual(self.repair(2, '14:00', 'restored'), 201)
        self.assertEqual(self.snapshot()['equipment'][0]['minutes'], 300)
        self.assertEqual(self.snapshot()['equipment'][0]['status'], 'Available')
        self.assertEqual(len(self.snapshot()['events']), 6)

    def test_invalid_entries_and_duplicate_closures(self):
        self.device('A')
        self.assertEqual(self.device('a'), 400)
        self.assertEqual(self.fault(99, '10:00'), 400)
        self.fault(1, '10:00')
        self.assertEqual(self.repair(1, '09:00', 'restored'), 400)
        self.assertEqual(self.repair(1, '13:00', 'progress'), 201)
        self.assertEqual(self.repair(1, '12:00', 'restored'), 400)
        self.assertEqual(self.repair(1, '14:00', 'restored'), 201)
        self.assertEqual(self.repair(1, '15:00', 'restored'), 400)
        self.assertEqual(len(self.call('/api/dashboard')[1]['events']), 3)

    def test_seed_only_once_and_preserve_empty_database(self):
        initialize(self.path)
        self.assertEqual(self.snapshot()['equipment'], [])
        self.assertEqual(self.snapshot()['initial_records'], 'empty')
        other = self.path.with_name('demo.sqlite3')
        initialize(other)
        initialize(other)
        with closing(connect(other)) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM equipment').fetchone()[0], 8)
            self.assertEqual(dashboard(db, 30, datetime.now())['initial_records'], 'demo')

    def test_older_workspace_preserves_records_and_unknown_origin(self):
        self.device('OWN-01')
        with closing(connect(self.path)) as db, db:
            db.execute('DROP TABLE workspace_info')
            db.execute('DROP TABLE time_corrections')
        initialize(self.path)
        snapshot = self.snapshot()
        self.assertEqual(snapshot['initial_records'], 'unknown')
        self.assertEqual([d['asset_tag'] for d in snapshot['equipment']], ['OWN-01'])

    def test_weekly_schedule_recalculates_existing_saturday(self):
        self.device('SAT')
        for route, fields in [
            ('faults', dict(equipment_id=1, timestamp='2024-03-30T12:00')),
            ('repairs', dict(fault_id=1, timestamp='2024-03-30T15:00', kind='restored'))
        ]:
            self.assertEqual(self.call('/api/'+route, dict(fields, note='Practice'))[0], 201)
        self.assertEqual(self.snapshot()['equipment'][0]['minutes'], 0)
        old = self.snapshot()['schedule']['week']
        week = old.copy()
        week[5] = ['09:00', '13:00']
        self.assertEqual(self.call('/api/schedule', dict(previous=old, week=week))[0], 201)
        initialize(self.path)
        self.assertEqual(self.snapshot()['equipment'][0]['minutes'], 60)
        self.assertEqual(self.call('/api/schedule', dict(previous=old, week=old))[0], 400)
        invalid = week.copy()
        invalid[2] = ['20:00', '08:00']
        self.assertEqual(self.call('/api/schedule', dict(previous=week, week=invalid))[0], 400)
        self.assertEqual(self.snapshot()['schedule']['week'], week)

    def test_correction_preserves_audit_and_recalculates_hours(self):
        self.device('MON')
        self.fault(1, '09:00')
        self.repair(1, '11:00', 'restored')
        self.assertEqual(self.snapshot()['equipment'][0]['minutes'], 120)
        change = dict(fault_id=1, repair_id=1, previous=MONDAY+'11:00',
                      timestamp=MONDAY+'14:00', reason='Checked the service log')
        self.assertEqual(self.call('/api/corrections', change)[0], 201)
        self.assertEqual(self.call('/api/corrections', change)[0], 400)
        snapshot = self.snapshot()
        self.assertEqual(snapshot['equipment'][0]['minutes'], 300)
        audit, = snapshot['faults'][0]['corrections']
        self.assertEqual((audit['old_time'], audit['new_time'], audit['reason']),
                         (change['previous'], change['timestamp'], change['reason']))
        self.assertEqual(len(snapshot['events']), 2)

    def test_editing_start_and_progress_respects_neighbors(self):
        self.device('MON')
        self.fault(1, '09:00')
        self.repair(1, '10:00', 'progress')
        self.repair(1, '11:00', 'restored')
        start = dict(fault_id=1, previous=MONDAY+'09:00', reason='Transcription error')
        self.assertEqual(self.call('/api/corrections', dict(start, timestamp=MONDAY+'10:30'))[0], 400)
        self.assertEqual(self.call('/api/corrections', dict(start, timestamp=MONDAY+'09:30'))[0], 201)
        update = dict(fault_id=1, repair_id=1, previous=MONDAY+'10:00', reason='Reviewed notes')
        self.assertEqual(self.call('/api/corrections', dict(update, timestamp=MONDAY+'12:00'))[0], 400)
        self.assertEqual(self.call('/api/corrections', dict(update, timestamp=MONDAY+'10:30'))[0], 201)
        self.assertEqual(self.snapshot()['equipment'][0]['minutes'], 90)


PUMP_RECALL = {
    'recall_number': 'Z-0001-2026', 'report_date': '20260301', 'recalling_firm': 'B. Braun Medical Inc.',
    'product_description': 'Infusomat Space Large Volume Infusion Pump, REF 8713050U',
    'classification': 'Class I', 'status': 'Ongoing', 'reason_for_recall': 'Pump may stop',
    'code_info': 'Serial numbers: 401234, 401235', 'distribution_pattern': 'Worldwide distribution including India.',
}
OTHER_PUMP = dict(PUMP_RECALL, recall_number='Z-0002-2026', product_description='Perfusor Space syringe infusion pump',
                  code_info='', distribution_pattern='US Nationwide')


class RecallMatchingTests(unittest.TestCase):
    def device(self, **extra):
        return dict(dict(name='Infusion pump', manufacturer='B. Braun', model='', serial_number=''), **extra)

    def test_levels(self):
        self.assertEqual(recalls.match(self.device(model='Infusomat Space'), PUMP_RECALL)[0], 'model')
        self.assertEqual(recalls.match(self.device(model='Infusomat Space', serial_number='401235'), PUMP_RECALL)[0], 'serial')
        self.assertEqual(recalls.match(self.device(model='Infusomat Space'), OTHER_PUMP)[0], 'type')
        self.assertIsNone(recalls.match(self.device(manufacturer='Philips'), PUMP_RECALL))
        self.assertIsNone(recalls.match(self.device(manufacturer=''), PUMP_RECALL))
        self.assertIsNone(recalls.match(self.device(name='Centrifuge'), PUMP_RECALL))
        # A serial that is only part of a listed number is not a match.
        self.assertEqual(recalls.match(self.device(serial_number='4012'), PUMP_RECALL)[0], 'type')

    def test_company_names_and_india_reach(self):
        self.assertEqual(recalls.firm_key('Philips India Pvt. Ltd.'), 'philips')
        self.assertEqual(recalls.firm_key('B. Braun'), 'b braun')
        self.assertEqual(recalls.india_reach(PUMP_RECALL['distribution_pattern']), 'listed')
        self.assertEqual(recalls.india_reach('Worldwide - US Nationwide'), 'worldwide')
        self.assertIsNone(recalls.india_reach('US Nationwide'))


class RecallAppTests(unittest.TestCase):
    call, device, snapshot = AppTests.call, AppTests.device, AppTests.snapshot

    def setUp(self):
        AppTests.setUp(self)
        self.urls = []

        def fetch(url):
            self.urls.append(url)
            return {'results': [PUMP_RECALL, OTHER_PUMP]}
        self.app = create_app(self.path, fetch)
        self.assertEqual(self.call('/api/equipment', dict(name='Infusion pump', asset_tag='INF-1', location='ICU',
                                                          manufacturer='B. Braun', model='Infusomat Space'))[0], 201)
        self.device('MON-1')

    def test_country_details_matches_and_review(self):
        self.assertEqual(self.call('/api/settings', dict(country='FR'))[0], 400)
        self.assertEqual(self.call('/api/settings', dict(country='IN'))[0], 201)
        status, report = self.call('/api/recalls')
        self.assertEqual((status, report['country'], report['online']), (200, 'IN', True))
        pump, monitor = (d for d in report['devices'] if d['asset_tag'] in ('INF-1', 'MON-1'))
        self.assertEqual([m['level'] for m in pump['matches']], ['model', 'type'])
        self.assertEqual(pump['matches'][0]['india'], 'listed')
        self.assertEqual((monitor['checkable'], monitor['matches']), (False, []))
        self.assertEqual(report['summary'], dict(attention=1, possible=1, affected=0, checked=1, total=2))
        self.assertEqual(self.call('/api/dashboard')[1]['recall_summary']['attention'], 1)

        review = dict(source_key='FDA:Z-0001-2026', equipment_id=1, decision='affected', title='Z-0001-2026 · Pump',
                      out_of_service=True, timestamp=MONDAY + '09:00')
        self.assertEqual(self.call('/api/recall-reviews', review)[0], 201)
        self.assertEqual(self.call('/api/recall-reviews', review)[0], 201)  # changing a review adds no second fault
        snapshot = self.snapshot()
        self.assertEqual((snapshot['equipment'][0]['status'], len(snapshot['faults'])), ('Out of service', 1))
        self.assertEqual(snapshot['faults'][0]['description'], 'Recall: Z-0001-2026 · Pump')
        self.assertEqual(self.call('/api/recalls')[1]['summary']['affected'], 1)
        self.assertEqual(self.call('/api/recall-reviews', dict(review, decision='undo'))[0], 201)
        self.assertEqual(self.call('/api/recalls')[1]['summary']['attention'], 1)

        details = dict(items=[dict(id=2, manufacturer='B. Braun', model='', serial_number='401234')])
        self.assertEqual(self.call('/api/equipment/details', details)[0], 201)
        self.assertEqual(self.call('/api/equipment/details', dict(items=[dict(id=99)]))[0], 400)

    def test_notices_match_and_offline(self):
        notice = dict(source='CDSCO alert', reference='MDA-7', manufacturer='B. Braun', product='Infusion pump',
                      models='Infusomat Space', lots='', classification='Class II', issued_on='2026-01-05',
                      action='Inspect pumps', url='https://cdsco.gov.in/x')
        self.assertEqual(self.call('/api/notices', dict(notice, url='javascript:alert(1)'))[0], 400)
        self.assertEqual(self.call('/api/notices', dict(notice, issued_on='2999-01-01'))[0], 400)
        self.assertEqual(self.call('/api/notices', notice)[0], 201)

        def offline(url):
            raise OSError('no network')
        self.app = create_app(self.path, offline)
        report = self.call('/api/recalls')[1]
        self.assertFalse(report['online'])
        pump = next(d for d in report['devices'] if d['asset_tag'] == 'INF-1')
        self.assertEqual([(m['source'], m['level'], m['india']) for m in pump['matches']], [('CDSCO alert', 'model', 'listed')])
        self.assertEqual(self.call('/api/notices/delete', dict(id=1))[0], 201)
        self.assertEqual(self.call('/api/notices/delete', dict(id=1))[0], 400)

    def test_old_database_gets_new_columns(self):
        old = self.path.with_name('old.sqlite3')
        with closing(connect(old)) as db, db:
            db.execute('CREATE TABLE equipment (id INTEGER PRIMARY KEY, asset_tag TEXT NOT NULL UNIQUE, name TEXT NOT NULL, location TEXT NOT NULL)')
            db.execute("INSERT INTO equipment(asset_tag,name,location) VALUES('X','Pump','ICU')")
        initialize(old)
        with closing(connect(old)) as db:
            row = db.execute('SELECT * FROM equipment').fetchone()
        self.assertEqual((row['asset_tag'], row['manufacturer'], row['serial_number']), ('X', '', ''))


if __name__ == '__main__':
    unittest.main()
