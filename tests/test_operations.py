"""Cross-feature tests. Mail is captured in memory and all files are temporary."""
from contextlib import closing
import csv
from datetime import datetime, timedelta
import io
import os
import sqlite3
from unittest.mock import Mock, patch
from urllib.parse import urlencode

from app import connect, dashboard, downtime_csv, initialize
from backups import Backups, recover
from clinic import default_week
from dispatch import policy
import jobs
from support import signed_in_app
from test_workspace import Base, Client

START = datetime(2024, 4, 1, 9)


class Operations(Base):
    def setUp(self):
        super().setUp()
        self.manager = Backups(self.path, self.path.parent / 'snapshots')
        self.client = Client(signed_in_app(self.path, manager=self.manager))
        self.save('equipment', asset_tag='TEST', name='Monitor', location='Room 3')
        with closing(connect(self.path)) as db, db:
            db.execute("INSERT INTO users(email,name,role) VALUES('tech@example.org','Sam','Technician')")
            db.execute("INSERT INTO users(email,name,role) VALUES('view@example.org','Kim','Viewer')")

    def save(self, path, **data):
        return self.client.call(path, data, 201)

    def fault(self, start=START, priority='Critical', owner=2):
        self.save('faults', equipment_id=1, timestamp=start.isoformat(timespec='minutes'),
                  priority=priority, owner=owner, note='Test fault')

    def report(self, now=START+timedelta(days=1, hours=8)):
        with closing(connect(self.path)) as db:
            return dashboard(db, 7, now)

    def test_hours_preserved_across_change_and_restart(self):
        self.fault()
        before = self.report(START+timedelta(hours=8))
        original = default_week()
        changed = [['11:00','15:00'] if pair else None for pair in original]
        payload = dict(previous=original, week=changed, effective_on='2024-04-02', versions=[])
        self.save('schedule', **payload)
        initialize(self.path)
        self.assertEqual(self.report(START+timedelta(hours=8))['equipment'], before['equipment'])
        after = self.report()
        self.assertEqual([d['minutes'] for d in after['daily'][-2:]], [480,240])
        self.assertEqual(after['equipment'][0]['minutes'], 720)
        self.assertEqual(after['equipment'][0]['reliability']['scheduled_minutes'], 2160)
        self.client.call('schedule', payload, 400)
        self.save('holidays', day='2024-04-01', name='Closed', action='save')
        self.assertEqual(self.report()['equipment'][0]['minutes'], 240)

    def test_future_hours_do_not_apply_early_or_overwrite_concurrently(self):
        original = default_week()
        payload = dict(previous=original, week=[None]*7, effective_on='2099-05-01')
        self.save('schedule', **payload)
        self.client.call('schedule', payload, 400)
        live = self.report()
        self.assertEqual(live['schedule']['week'], original)
        self.assertEqual(self.report(datetime(2099,5,10))['equipment'][0]['reliability']['scheduled_minutes'],0)
        versions = live['schedule']['versions']
        self.client.call('schedule', dict(payload,versions=versions,effective_on='2099-02-30'),400)
        self.save('schedule', **dict(payload, versions=versions, week=original))
        self.assertEqual(self.report(datetime(2099,5,10))['schedule']['week'], original)

    def test_assign_reassign_and_disable(self):
        self.fault(owner=None)
        data = dict(fault_id=1, previous=None, owner=2)
        for invalid in (1,3,True,987):
            self.client.call('assign',dict(data,owner=invalid),400)
        self.save('assign', **data)
        self.client.call('assign', data, 400)
        self.assertEqual(self.report()['faults'][0]['owner'],2)
        self.save('team', action='edit', id=2, enabled=False, role='Technician')
        self.assertIsNone(self.report()['faults'][0]['owner'])
        self.assertFalse(self.report()['technicians'])
        self.client.call('assign',data,400)
        self.client.call('faults',dict(equipment_id=1,owner=3,note='Invalid',timestamp='2024-04-01T11:00'),400)
        self.assertEqual(len(self.report()['faults']),1)

    def test_critical_deadline_and_resolution(self):
        self.fault()
        self.fault(priority='High')
        self.save('escalation',hours=2,email=False)
        self.assertFalse(any(f['overdue'] for f in self.report(START+timedelta(minutes=119))['faults']))
        self.assertEqual([f['id'] for f in self.report(START+timedelta(hours=2))['faults'] if f['overdue']], [1])
        self.save('repairs',fault_id=1,kind='restored',timestamp='2024-04-01T11:20',note='Fixed')
        self.client.call('assign',dict(fault_id=1,previous=2,owner=None),400)
        self.assertFalse(any(f['overdue'] for f in self.report()['faults']))
        for invalid in (0,169,True,1.2):
            self.client.call('escalation',dict(hours=invalid,email=False),400)

    @patch('jobs.configured',return_value=True)
    def test_escalations_once_per_recipient_and_retry(self, configured):
        self.fault()
        send = Mock()
        due = START+timedelta(hours=4)
        with closing(connect(self.path)) as db:
            jobs.deliver(db, due, send)
            send.assert_not_called()
            self.save('escalation',hours=4,email=True)
            jobs.deliver(db,due-timedelta(seconds=1),send)
            send.assert_not_called()
            send.side_effect = [None,OSError(),None]
            jobs.deliver(db, due, send)
            jobs.deliver(db, due+timedelta(minutes=1),send)
            self.assertEqual(send.call_count,2)
            jobs.deliver(db, due+timedelta(minutes=15),send)
            jobs.deliver(db, due+timedelta(hours=1),send)
            self.assertEqual(send.call_count,3)
            self.assertEqual(send.call_args_list[1].args[0],'tech@example.org')
            self.assertEqual(send.call_args_list[2].args[0],'tech@example.org')
            self.fault()
            self.save('repairs',fault_id=2,kind='restored',timestamp='2024-04-01T10:00',note='Done')
            jobs.deliver(db,due+timedelta(days=1),send)
            self.assertEqual(send.call_count,3)

    @patch.dict(os.environ, {'RELAY_SMTP_HOST':'smtp.example.org','RELAY_SMTP_USER':'sender',
                            'RELAY_SMTP_PASSWORD':'test-only','RELAY_SMTP_FROM':'sender@example.org',
                            'RELAY_SMTP_PORT':'465'})
    @patch('jobs.smtplib.SMTP_SSL')
    def test_mail_without_real_network(self, smtp):
        self.assertTrue(jobs.configured())
        jobs.send_alert('tech@example.org',17,START)
        server = smtp.return_value.__enter__.return_value
        msg = server.send_message.call_args.args[0]
        self.assertEqual(msg['To'],'tech@example.org')
        self.assertIn('#17',msg['Subject'])
        self.assertNotIn('test-only',msg.as_string())

    def test_multi_fault_cost_once_and_time_correction(self):
        self.fault()
        self.fault()
        self.save('repairs',fault_id=1,kind='progress',timestamp='2024-04-01T10:00',note='Parts',cost='15.01')
        payload=dict(equipment_id=1,fault_ids=[2,1],timestamp='2024-04-01T12:00',note='Repair')
        for bad in ('-1','1.001','nan','1e3',1.23):
            self.client.call('restore',dict(payload,cost=bad),400)
        self.assertEqual(self.report()['equipment'][0]['open'],2)
        self.save('restore',**payload,cost='10.09')
        self.assertEqual(self.report()['equipment'][0]['cost_paise'],2510)
        self.assertEqual(self.report()['equipment'][0]['reliability']['failures'],1)
        self.fault(start=START+timedelta(hours=5))
        self.assertEqual(self.report()['equipment'][0]['reliability']['failures'],2)
        self.save('corrections', fault_id=1, repair_id=1, previous='2024-04-01T10:00',
                  timestamp='2024-04-01T11:00',reason='Invoice time')
        later = self.report(START+timedelta(days=8))['equipment'][0]
        self.assertEqual((later['cost_paise'], later['lifetime_paise']),(0,2510))

    def test_late_invoice_and_concurrent_cost_changes(self):
        self.fault()
        self.save('repairs',fault_id=1,kind='restored',timestamp='2024-04-01T13:00',note='Repair')
        self.save('cost',repair_id=1,previous_paise=None,cost='1025.50')
        self.client.call('cost',dict(repair_id=1,previous_paise=None,cost='111'),400)
        self.save('cost',repair_id=1,previous_paise=102550,cost='1100')
        self.assertEqual(self.report()['equipment'][0]['cost_paise'],110000)
        self.assertIn('previous_paise=102550',self.client.call('audit')['entries'][0]['target'])
        self.save('retire',equipment_id=1)
        self.client.call('cost',dict(repair_id=1,previous_paise=110000,cost='50'),400)

    def test_coverage_csv_and_expiry(self):
        self.save('coverage',equipment_id=1, vendor='=Risk', contact='Call 0123',
                  warranty_end='2024-04-01',contract='ABC',contract_end='2024-05-02')
        self.client.call('coverage',dict(equipment_id=1,contract_end='2024-04-31'),400)
        self.fault()
        self.save('repairs',fault_id=1,kind='restored',timestamp='2024-04-01T12:30',note='Part',cost='23.17')
        snap = self.report()
        c = snap['equipment'][0]['coverage']
        self.assertEqual((c['warranty_end_days'],c['contract_end_days']),(-1,30))
        row = next(csv.DictReader(io.StringIO(downtime_csv(snap).decode('utf-8-sig'))))
        self.assertEqual((row['Vendor'],row['Repair cost (INR)'],row['Service contract']),("'=Risk",'23.17','ABC'))
        self.save('retire',equipment_id=1)
        self.assertEqual(self.report()['retired'][0]['coverage']['contact'],'Call 0123')
        self.client.call('coverage',dict(equipment_id=1,vendor='X'),400)

    def test_permissions(self):
        for role in ('Viewer','Technician'):
            client = Client(signed_in_app(self.path,role=role))
            client.call('backups',status=403)
            for route in ['backups','escalation']+(['coverage','assign','cost'] if role=='Viewer' else []):
                client.call(route,{},403)
        Client(signed_in_app(self.path,role='Technician')).call('coverage',dict(equipment_id=1,vendor='Lab'),201)

    def test_daily_and_manual_snapshots_and_safe_restore(self):
        self.fault()
        self.save('escalation',hours=5,email=True)
        name = self.manager.make(START,daily=True)
        self.assertIsNone(Backups(self.path,self.path.parent/'snapshots').make(START,daily=True))
        self.manager.make(START+timedelta(days=1),daily=True)
        self.save('backups')
        preview = self.client.call('backups',headers={'QUERY_STRING':urlencode({'name':name})})
        self.assertEqual(len(preview['files']),3)
        self.assertEqual(preview['counts']['equipment'],1)
        self.client.call('backups',status=400,headers={'QUERY_STRING':'name=../other.sqlite3'})
        snapshot = self.manager.folder / name
        target = self.path.parent / 'recovered.sqlite3'
        recover(snapshot,target)
        with self.assertRaises(FileExistsError):
            recover(snapshot,self.path)
        with closing(connect(target)) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM sessions').fetchone()[0],0)
            self.assertEqual(db.execute('SELECT count(*) FROM fault_owners').fetchone()[0],1)
            self.assertEqual(policy(db),dict(hours=5,email=False))
        self.assertTrue(self.client.call('session')['user'])
        self.assertTrue(self.report()['escalation']['email'])

    def test_damaged_snapshot_is_rejected(self):
        name = self.manager.make()
        broken = self.manager.folder / name
        broken.write_bytes(b'damaged copy')
        self.assertTrue(self.manager.preview(name)['invalid'])
        dest = self.path.parent / 'new.sqlite3'
        with self.assertRaises((ValueError,sqlite3.Error)):
            recover(broken,dest)
        self.assertFalse(dest.exists())
