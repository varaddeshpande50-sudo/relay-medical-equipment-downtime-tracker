"""Compliance: record checks, idle devices, waiting reasons, targets, import and scores."""
from contextlib import closing
from datetime import date, datetime, timedelta
import json
import unittest

from app import connect, dashboard
from backups import Backups
from support import signed_in_app
from test_workspace import Base, Client


def ago(days):
    return (date.today() - timedelta(days=days)).isoformat()


class Compliance(Base):
    def setUp(self):
        super().setUp()
        self.client = Client(signed_in_app(self.path, manager=Backups(self.path, self.path.parent / 'snapshots')))
        self.save('equipment', asset_tag='A', name='Monitor', location='ICU')

    def save(self, path, status=201, **data):
        return self.client.call(path, data, status)

    def report(self, days=30):
        with closing(connect(self.path)) as db:
            return dashboard(db, days, datetime.now())

    def test_verify_and_idle(self):
        device = self.report()['equipment'][0]
        self.assertEqual((device['record']['added_on'], device['record']['verified_on']), (ago(0), None))
        self.save('verify', equipment_id=1)
        self.assertEqual(self.report()['equipment'][0]['record'],
                         dict(added_on=ago(0), verified_on=ago(0), verifier='Test user'))
        self.save('verify', 400, equipment_id=9)
        self.save('idle', 400, equipment_id=1, idle=True, reason='Bored')
        self.save('idle', equipment_id=1, idle=True, reason='Trained staff')
        self.assertEqual(self.report()['equipment'][0]['idle']['reason'], 'Trained staff')
        self.save('idle', equipment_id=1, idle=False)
        self.assertIsNone(self.report()['equipment'][0]['idle'])

    def test_waiting_reason_and_targets(self):
        start = (datetime.now() - timedelta(hours=50)).isoformat(timespec='minutes')
        self.save('faults', equipment_id=1, timestamp=start, priority='High', note='No display')
        fault = self.report()['faults'][0]
        self.assertEqual((fault['late_hours'], fault['waiting_for']), (2, None))
        self.save('targets', 400, High=0, Normal=1, Low=1)
        self.save('targets', High=72, Normal=168, Low=336)
        self.assertIsNone(self.report()['faults'][0]['late_hours'])
        self.save('stage', fault_id=1, stage='Waiting for parts')
        self.assertEqual(self.report()['faults'][0]['waiting_for'], 'Spare parts')
        self.save('waiting', 400, fault_id=1, waiting_for='Magic')
        self.save('waiting', fault_id=1, waiting_for='Vendor visit')
        self.assertEqual(self.report()['faults'][0]['waiting_for'], 'Vendor visit')

    def test_on_time_score(self):
        with closing(connect(self.path)) as db, db:
            db.executemany('INSERT INTO service_history(equipment_id,due_on,completed_on,note) VALUES(1,?,?,?)',
                           [(ago(10), ago(11), ''), (ago(9), ago(5), ''), (ago(80), ago(80), '')])
            db.execute('INSERT INTO service_plans(equipment_id,due_on,remind_days) VALUES(1,?,7)', (ago(60),))
            db.executemany("INSERT INTO calibrations(equipment_id,completed,due,reminder,note) VALUES(1,?,?,30,'')",
                           [(None, ago(20)), (ago(21), ago(-300))])
        scores = self.report()['compliance']['scores']
        self.assertEqual(scores['maintenance'], dict(due=3, on_time=1))  # The old plan is still outstanding.
        self.assertEqual(scores['calibration'], dict(due=1, on_time=1))

    def test_import_is_all_or_nothing(self):
        rows = [dict(asset_tag=f'N{n}', name='Pump', location='Ward', vendor='Sample', contract_end='2027-01-31',
                     next_service='2027-02-01', next_calibration='2027-03-01') for n in range(3)]
        error = self.save('import', 400, rows=[*rows, rows[0]])
        self.assertIn('Row 4', json.dumps(error))
        self.assertEqual(len(self.report()['equipment']), 1)
        self.save('import', rows=rows)
        device = self.report()['equipment'][-1]
        self.assertEqual((device['coverage']['contract_end'], device['plan']['due_on'], device['calibrations'][0]['due']),
                         ('2027-01-31', '2027-02-01', '2027-03-01'))
        self.save('import', 400, rows=[dict(rows[0], asset_tag='Z', next_service='01/02/2027')])

    def test_roles(self):
        for role, allowed in (('Viewer', ()), ('Technician', ('verify', 'idle', 'waiting'))):
            client = Client(signed_in_app(self.path, role=role))
            for route in ('verify', 'idle', 'waiting', 'import', 'targets'):
                client.call(route, dict(x=1), 400 if route in allowed else 403)


if __name__ == '__main__':
    unittest.main()
