"""Role checks and regression cases for Relay's equipment and repair workflows."""
from contextlib import closing
from datetime import datetime
from http.cookies import SimpleCookie
from pathlib import Path
from unittest.mock import patch
import io
import json
import os
import tempfile
import time
import unittest

from app import initialize, create_app, connect, dashboard
from support import signed_in_app
from auth import google_identity


class Client:
    def __init__(self, app):
        self.app = app
        self.cookies = SimpleCookie()

    def call(self, route, data=None, status=200, headers=None):
        raw = json.dumps(data).encode() if data is not None else b''
        env = dict(REQUEST_METHOD='POST' if data is not None else 'GET', PATH_INFO='/api/'+route,
                   HTTP_HOST='localhost:8765', HTTP_X_RELAY='1', CONTENT_TYPE='application/json',
                   CONTENT_LENGTH=str(len(raw)), HTTP_COOKIE=self.cookies.output(header='',sep=';').strip(),
                   QUERY_STRING='')
        env['wsgi.input'] = io.BytesIO(raw)
        env.update(headers or {})
        def start(code, fields):
            self.status = int(code[:3])
            for name, value in fields:
                if name=='Set-Cookie':
                    self.cookies.load(value)
        result = b''.join(self.app(env,start))
        assert self.status==status, (self.status,route,result[:200])
        return json.loads(result)


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)/'relay.db'
        initialize(self.path,False)


class AccessTests(Base):
    def setUp(self):
        super().setUp()
        self.app = create_app(self.path,setup_code='first-admin')
        self.root = Client(self.app)
        self.login = dict(email='owner@example.com',name='Owner',password='a long test password')

    def bootstrap(self):
        user = self.root.call('sign-in',dict(self.login,setup_code='first-admin',role='Viewer'))['user']
        self.assertEqual(user['role'],'Admin')

    def test_private_routes_and_first_login(self):
        for route in ['dashboard','label.svg','maintenance.pdf','downtime.csv','team','audit','recalls']:
            self.root.call(route,status=401)
        self.root.call('sign-in',self.login,400)
        self.assertTrue(self.root.call('session')['setup'])
        self.bootstrap()
        self.assertFalse(self.root.call('session')['setup'])
        self.root.call('team',dict(action='edit',id=1,role='Admin',enabled=False),400)
        self.root.call('equipment',{},403,dict(HTTP_X_RELAY=''))
        self.root.call('equipment',{},403,dict(HTTP_ORIGIN='http://other.invalid'))
        self.root.call('logout',{})
        self.root.call('dashboard',status=401)
        self.root.call('sign-in',dict(self.login,email='nobody@example.com',setup_code='first-admin'),401)
        self.root.call('sign-in',self.login)
        self.assertNotIn(self.login['password'],str(self.root.call('team')))
        with closing(connect(self.path)) as db:
            self.assertNotIn(self.login['password'], db.execute('SELECT password FROM users').fetchone()[0])

    def test_admin_adds_and_revokes_users(self):
        self.bootstrap()
        tech = dict(name='Sam',email='tech@example.com',password='technician-password',role='Technician')
        self.root.call('team',dict(tech,action='add'),201)
        other = Client(self.app)
        other.call('sign-in',dict(tech,role='Admin'))
        other.call('team',status=403)
        other.call('audit',status=403)
        other.call('holidays',{},403)
        other.call('retire',{},403)
        other.call('equipment',dict(name='Pump',location='Room',asset_tag='A'),201)
        self.assertEqual(self.root.call('audit')['entries'][0]['email'],tech['email'])
        self.assertNotIn(tech['password'],str(self.root.call('audit')))
        self.root.call('team',dict(action='edit',id=2,role='Viewer',enabled=True),201)
        other.call('dashboard',status=401)
        other.call('sign-in',tech)
        self.assertEqual(len(other.call('dashboard')['equipment']),1)
        for route in ('equipment','maintenance','restore','priority','faults','recall-reviews','team'):
            other.call(route,{},403)
        self.root.call('team',dict(action='edit',id=2,role='Viewer',enabled=False),201)
        other.call('dashboard',status=401)
        other.call('sign-in',tech,401)

    @patch.dict(os.environ,{'RELAY_GOOGLE_CLIENT_ID':'test-client'})
    def test_google_allowlist_and_sub_binding(self):
        self.app = create_app(self.path,setup_code='first-admin')
        self.root = Client(self.app)
        self.bootstrap()
        other = Client(self.app)
        with patch('auth.google_identity',return_value=('person@gmail.com','sub-1','Person')) as verify:
            nonce = other.call('session')['nonce']
            other.call('sign-in',dict(credential='token'),401)
            verify.assert_called_with('token','test-client',nonce)
            self.root.call('team',dict(action='add',email='person@gmail.com',name='Person',role='Viewer'),201)
            other.call('session')
            self.assertEqual(other.call('sign-in',dict(credential='token'))['user']['role'],'Viewer')
            other.call('logout',{})
            verify.return_value=('person@gmail.com','sub-2','Someone else')
            other.call('session')
            other.call('sign-in',dict(credential='token'),401)
        with self.assertRaises(ValueError):
            google_identity('bad','','')

    def test_change_own_password(self):
        self.bootstrap()
        viewer = dict(email='view@example.com',password='viewer password 1')
        self.root.call('team',dict(viewer,action='add',name='View',role='Viewer'),201)
        here, there = Client(self.app), Client(self.app)
        here.call('sign-in',viewer)
        there.call('sign-in',viewer)
        self.assertTrue(here.call('session')['user']['has_password'])
        here.call('password',dict(current='wrong password 1',password='brand new pass 2'),400)
        here.call('password',dict(password='brand new pass 2'),400)
        here.call('password',dict(current=viewer['password'],password='short'),400)
        here.call('password',dict(current=viewer['password'],password=viewer['password']),400)
        there.call('dashboard')
        here.call('password',dict(current=viewer['password'],password='brand new pass 2'))
        here.call('dashboard')
        there.call('dashboard',status=401)
        there.call('sign-in',viewer,401)
        there.call('sign-in',dict(viewer,password='brand new pass 2'))
        Client(self.app).call('password',dict(password='brand new pass 3'),401)

    def test_stay_signed_in_is_opt_in(self):
        self.bootstrap()
        for extra, seconds in (({},8*3600),(dict(remember='yes'),8*3600),(dict(remember=True),7*86400)):
            client = Client(self.app)
            client.call('sign-in',dict(self.login,**extra))
            self.assertEqual(client.cookies['relay']['max-age'],str(seconds))
            with closing(connect(self.path)) as db:
                left = db.execute('SELECT max(expires) FROM sessions').fetchone()[0]-time.time()
            self.assertAlmostEqual(left,seconds,delta=30)

    def test_saved_google_client(self):
        import auth
        folder = self.path.parent
        with patch.dict(os.environ):
            os.environ.pop('RELAY_GOOGLE_CLIENT_ID',None)
            auth.load_google_client(folder)
            (folder/'google-client-id.txt').write_text('GOCSPX-secret')
            auth.load_google_client(folder)
            self.assertNotIn('RELAY_GOOGLE_CLIENT_ID',os.environ)
            (folder/'google-client-id.txt').write_text('123-abc.apps.googleusercontent.com\n')
            auth.load_google_client(folder)
            self.assertEqual(os.environ['RELAY_GOOGLE_CLIENT_ID'],'123-abc.apps.googleusercontent.com')

    def test_logout_revokes_phone_pass(self):
        from auth import redeem
        self.app = create_app(self.path,setup_code='first-admin',mobile_url='http://192.168.1.23:8766')
        self.root = Client(self.app)
        self.bootstrap()
        self.root.call('equipment',dict(name='Pump',location='Room',asset_tag='A'),201)
        code = self.root.call('dashboard')['equipment'][0]['label_code']
        pin = self.root.call('mobile-pass',dict(label=code),201)['pin']
        self.root.call('logout',{})
        with closing(connect(self.path)) as db:
            self.assertFalse(redeem(db,code,pin))

    def test_limits_failed_password_signins(self):
        for _ in range(10):
            self.root.call('sign-in',self.login,400)
        self.root.call('sign-in',self.login,429)


class Workflows(Base):
    def setUp(self):
        super().setUp()
        self.client = Client(signed_in_app(self.path))
        self.save('equipment',name='Monitor',asset_tag='A',location='ICU')

    def save(self,route,**fields):
        return self.client.call(route,fields,201)

    def fault(self, hour, priority='Normal'):
        self.save('faults',equipment_id=1, timestamp='2024-04-01T'+hour,note='Fault',priority=priority)

    def snapshot(self):
        with closing(connect(self.path)) as db:
            return dashboard(db,7,datetime(2024,4,2,17,0))

    def test_mark_fixed_uses_all_open_faults_or_none(self):
        self.fault('09:00')
        self.fault('10:00','High')
        self.save('repairs',fault_id=2,kind='progress',timestamp='2024-04-01T12:00',note='Checking')
        payload = dict(fault_ids=[1,2],equipment_id=1,timestamp='2024-04-01T13:00',note='Restored')
        for change in (dict(fault_ids=[2]),dict(fault_ids=[1,1]),dict(timestamp='2024-04-01T11:00')):
            self.client.call('restore',payload|change,400)
            self.assertEqual(self.snapshot()['equipment'][0]['open'],2)
        self.save('restore',**payload)
        device = self.snapshot()['equipment'][0]
        self.assertEqual((device['open'],device['status'],device['minutes']),(0,'Available',240))
        self.client.call('restore',payload,400)

    def test_recall_undo_keeps_open_fault_link(self):
        review = dict(source_key='FDA:Z-12',equipment_id=1,decision='affected',out_of_service=True,
                      timestamp='2024-04-01T09:00',title='Recall')
        self.save('recall-reviews',**review)
        self.save('recall-reviews',**dict(review,decision='undo'))
        initialize(self.path)
        self.save('recall-reviews',**review)
        self.assertEqual(len(self.snapshot()['faults']),1)
        self.save('restore',equipment_id=1,fault_ids=[1],timestamp='2024-04-01T11:00',note='Resolved')
        self.save('recall-reviews',**dict(review,timestamp='2024-04-01T12:00'))
        self.assertEqual(self.snapshot()['equipment'][0]['open'],1)

    def test_down_and_repair_counts_are_disjoint(self):
        self.fault('09:00')
        self.fault('10:00')
        self.save('equipment',name='Pump',asset_tag='B',location='ICU')
        self.save('faults',equipment_id=2,timestamp='2024-04-01T09:00',note='Down')
        self.save('repairs',fault_id=1,kind='progress',timestamp='2024-04-01T11:00',note='Checking')
        self.assertEqual(self.snapshot()['counts'],dict(available=0,unavailable=2,down=1,repair=1))
        self.save('restore',equipment_id=1,fault_ids=[1,2],timestamp='2024-04-01T12:00',note='Done')
        self.assertEqual(self.snapshot()['counts'],dict(available=1,unavailable=1,down=1,repair=0))

    def test_reliability_counts_overlaps_once(self):
        self.fault('09:00')
        self.fault('10:00')
        self.save('restore',equipment_id=1,fault_ids=[1,2],timestamp='2024-04-01T13:00',note='Done')
        r = self.snapshot()['equipment'][0]['reliability']
        self.assertEqual(r,dict(availability=90,mttr=4,mtbf=36,scheduled_minutes=2400,failures=1))

    def test_holiday_applies_to_schedule_and_chart(self):
        self.fault('09:00')
        self.save('holidays',day='2024-04-01',name='Closed',action='save')
        s=self.snapshot()
        self.assertEqual(s['equipment'][0]['minutes'],480)
        self.assertEqual(sum(d['minutes'] for d in s['daily']),480)
        self.assertEqual(s['equipment'][0]['reliability']['scheduled_minutes'],1920)
        self.save('holidays',day='2024-04-01',action='remove')
        self.assertEqual(self.snapshot()['equipment'][0]['minutes'],960)

    def test_priority_and_retirement_preserve_history_and_label(self):
        code=self.snapshot()['equipment'][0]['label_code']
        self.save('equipment/edit',equipment_id=1,name='Monitor 2',asset_tag='A2',location='Ward')
        self.fault('09:00','Critical')
        self.assertEqual(self.snapshot()['faults'][0]['priority'],'Critical')
        self.save('priority',fault_id=1,priority='Low')
        self.client.call('retire',dict(equipment_id=1),400)
        self.save('restore',equipment_id=1,fault_ids=[1],timestamp='2024-04-01T10:00',note='Done')
        self.save('retire',equipment_id=1)
        self.client.call('corrections',dict(fault_id=1,previous='2024-04-01T09:00',
                                           timestamp='2024-04-01T09:15',reason='Archived'),400)
        self.client.call('maintenance',dict(equipment_id=1,action='save',due_on='2024-04-02',remind_days=7),400)
        self.client.call('faults',dict(equipment_id=1,timestamp='2024-04-02T10:00',note='Old asset'),400)
        s=self.snapshot()
        self.assertFalse(s['equipment'])
        self.assertEqual(s['retired'][0]['label_code'],code)
        self.assertEqual(s['retired'][0]['asset_tag'],'A2')
        self.assertEqual(s['faults'][0]['priority'],'Low')
