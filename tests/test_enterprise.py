"""Enterprise approval routing, hospital tenancy and field operations."""
from contextlib import closing
from datetime import date,timedelta
import json
import os
from unittest.mock import patch

from app import connect,create_app,initialize
from support import signed_in_app
from test_workspace import Client,Base
from test_regional import PROOF
import verification


class Enterprise(Base):
    def setUp(self):
        super().setUp()
        self.admin=Client(signed_in_app(self.path))
        self.tech=Client(signed_in_app(self.path,role='Technician'))
        self.viewer=Client(signed_in_app(self.path,role='Viewer'))
        self.admin.call('equipment',dict(name='Monitor',asset_tag='M1',location='East'),201)
        self.ticket=dict(equipment_id=1,caller='Ward A',channel='Telephone',note='Alarm',
                         timestamp='2025-04-10T12:00')
        self.fix=dict(kind='restored',fault_id=1,note='Done',timestamp='2025-04-11T12:00')
        self.today=date.today().isoformat()
        self.later=(date.today()+timedelta(days=50)).isoformat()
        self.site=dict(district='Jaipur',block='Amber',latitude=26.97,longitude=75.85)

    def test_custody_and_closure(self):
        a=self.admin.call
        self.tech.call('ticket',self.ticket,201)
        self.viewer.call('ticket',self.ticket,403)
        self.assertEqual(a('dashboard')['field']['helpdesk'][0]['fault_id'],1)
        opts=dict(vendor='V',fault_id=1,reference='P-1',due=self.today)
        self.tech.call('custody',dict(opts,kind='Gate pass'),403)
        for kind in ('Gate pass','Standby'):
            a('custody',dict(opts,kind=kind),201)
            a('custody',dict(opts,kind=kind),400)
        a('repairs',self.fix,400)
        a('restore',dict(self.fix,fault_ids=[1],equipment_id=1),400)
        a('custody',dict(action='return',id=1,receipt='Checked'),201)
        a('custody',dict(action='return',id=1,receipt='Checked'),400)
        a('repairs',self.fix,201)
        a('retire',dict(equipment_id=1),400)
        a('custody',dict(action='return',id=2,receipt='Checked'),201)
        a('retire',dict(equipment_id=1),201)

    @patch.dict(os.environ,{'RELAY_CLOSURE_OTP':'1'})
    @patch('jobs.configured',return_value=True)
    @patch('verification.deliver',return_value=False)
    def test_code_is_single_use_and_matches_current_repair(self,deliver,configured):
        a=self.admin.call
        a('ticket',self.ticket,201)
        a('repairs',self.fix,400)
        self.tech.call('closure-code',dict(fault_ids=[1]),403)
        a('closure-code',dict(fault_ids=[1]),201)
        code=deliver.call_args.args[1]
        a('closure-code',dict(fault_ids=[1]),400)
        a('repairs',dict(self.fix,otp='bad'),400)
        with closing(connect(self.path)) as db:
            row=db.execute('SELECT * FROM closure_codes').fetchone()
            self.assertEqual(row['attempts'],1)
            self.assertNotEqual(row['signature'],code)
        a('repairs',dict(self.fix,otp=code),201)
        with closing(connect(self.path)) as db:
            self.assertFalse(db.execute('SELECT * FROM closure_codes').fetchall())
            self.assertNotIn(code,str([tuple(r) for r in db.execute('SELECT * FROM audit')]))

    @patch.dict(os.environ,{'RELAY_CLOSURE_OTP':'1'})
    @patch('jobs.configured',return_value=True)
    @patch('verification.deliver',return_value=True)
    def test_bulk_code_attempts_expiry_and_selection(self,deliver,configured):
        a=self.admin.call
        a('ticket',self.ticket,201)
        a('ticket',self.ticket,201)
        a('closure-code',dict(fault_ids=[1,2]),201)
        code=deliver.call_args.args[1]
        a('repairs',dict(self.fix,otp=code),400)
        fix=dict(self.fix,equipment_id=1,fault_ids=[2,1],otp=code)
        for _ in range(5):
            a('restore',dict(fix,otp='no'),400)
        a('restore',fix,400)
        with closing(connect(self.path)) as db,db:
            db.execute('UPDATE closure_codes SET sent=0,attempts=0')
        a('restore',fix,400)
        a('closure-code',dict(fault_ids=[1,2]),201)
        a('restore',dict(fix,otp=deliver.call_args.args[1]),201)

    @patch.dict(os.environ,{'RELAY_SMTP_FROM':'relay@example.test','RELAY_SMS_URL':'https://sms.example.test',
                  'RELAY_SMS_TOKEN':'test','RELAY_SMS_NUMBERS':'{"admin@example.test":"+919876543210"}'})
    @patch('verification.build_opener')
    @patch('jobs.send_message')
    def test_email_sms_payload(self,send,opener):
        opener.return_value.open.return_value.__enter__.return_value.status=202
        self.assertTrue(verification.deliver('admin@example.test','012345',[1]))
        self.assertIn('012345',send.call_args.args[0].get_content())
        req=opener.return_value.open.call_args.args[0]
        self.assertEqual(json.loads(req.data)['to'],'+919876543210')
        self.assertFalse(verification.deliver('other@example.test','987654',[1]))
        self.assertEqual(opener.return_value.open.call_count,1)

    def test_utilisation_and_renewal(self):
        a=self.admin.call
        row=dict(equipment_id=1,day=self.today,capacity=420,minutes=180,cases=20)
        a('usage',dict(row,minutes=421),400)
        a('usage',dict(row,day=self.later),400)
        self.tech.call('usage',row,201)
        a('usage',row,400)
        a('coverage',dict(equipment_id=1,contract='AMC-old',contract_end=self.today),201)
        self.assertEqual(len(a('dashboard')['field']['expiring']),1)
        renewal=dict(action='request',equipment_id=1,contract='X',until_day=self.later,cost='790',kind='CMC')
        self.tech.call('renewal',renewal,201)
        self.tech.call('renewal',renewal,400)
        self.tech.call('renewal',dict(id=1,decision='Approve'),400)
        a('renewal',dict(id=1,decision='Approve'),201)
        self.assertEqual(a('dashboard')['equipment'][0]['coverage']['contract_end'],self.later)
        a('renewal',dict(id=1,decision='Reject'),400)

    def branch(self,n):
        def at(env,start):
            return self.admin.app(dict(env,PATH_INFO=f'/b{n}'+env['PATH_INFO']),start)
        return Client(at)

    def receive(self,c):
        supply=dict(action='create',name='Pump',reference='SO-8',supplier='Acme',qty=2,cost='345.50',due=self.later)
        c.call('supply',supply,201)
        c.call('supply',dict(id=1,action='ship'),400)
        for action in ('issue','ship'):
            c.call('supply',dict(id=1,action=action),201)
        item=dict(id=1,action='receive',asset_tag='P1',location='Ward')
        c.call('supply',item,201)
        c.call('supply',item,400)
        self.assertEqual(c.call('dashboard')['field']['supplies'][0]['stage'],'Partial')
        c.call('supply',dict(item,asset_tag='P2'),201)
        c.call('supply',dict(item,asset_tag='P3'),400)
        self.assertEqual(len(c.call('dashboard')['field']['deliveries']),2)

    def officer(self,level,n=1):
        details=dict(email=f'{level}{n}@example.org',password='approval-only-test',name=level,level=level,hospital=n)
        self.admin.call('officer',details,201)
        c=Client(create_app(self.path))
        self.assertEqual(c.call('sign-in',details)['user']['role'],'Officer')
        return c

    def test_hierarchy_invoices_and_payment(self):
        a=self.admin.call
        a('branch',dict(name='North'),201)
        a('branch',dict(name='South'),201)
        north=self.branch(1)
        north.call('site',self.site,201)
        self.branch(2).call('site',dict(self.site,district='Kota'),201)
        self.receive(north)
        bill=dict(kind='Supply',source_id=1,reference='INV-3',cost='345.50',file=PROOF)
        north.call('invoice',dict(bill,cost='345.51'),400)
        north.call('invoice',bill,201)
        north.call('invoice',bill,400)
        district=self.officer('District')
        block=self.officer('Block')
        other=self.officer('District',2)
        state=self.officer('State')
        self.assertEqual(len(district.call('oversight')['sites']),1)
        self.assertEqual(len(state.call('oversight')['sites']),2)
        self.assertEqual(other.call('oversight')['bills'],[])
        other.call('voucher',headers={'QUERY_STRING':'id=1'},status=400)
        district.call('dashboard',status=403)
        district.call('team',status=403)
        choice=dict(id=1,decision='Approve',reason='Checked')
        a('decision',dict(choice,stage='Hospital'),400)
        north.call('decision',dict(choice,stage='Hospital'),201)
        district.call('decision',dict(choice,stage='Block'),400)
        block.call('decision',dict(choice,stage='Block'),201)
        other.call('decision',dict(choice,stage='District'),400)
        district.call('decision',dict(choice,stage='District'),201)
        state.call('decision',dict(choice,stage='State'),201)
        payment=dict(choice,stage='Approved',decision='Paid',reason='UTR-10')
        state.call('decision',payment,400)
        north.call('decision',payment,201)
        north.call('decision',payment,400)
        summary=north.call('oversight')['bills'][0]
        self.assertEqual((summary['stage'],summary['payment'],len(summary['history'])),('Paid','UTR-10',5))

    def test_site_scope_and_reporting(self):
        a=self.admin.call
        a('site',dict(self.site,longitude=999),400)
        self.tech.call('site',self.site,403)
        self.tech.call('supply',{},403)
        a('site',self.site,201)
        a('district',dict(name='Baran'),400)
        a('ticket',self.ticket,201)
        a('repairs',self.fix,201)
        a('ticket',self.ticket,201)
        result=a('oversight',headers={'QUERY_STRING':'month=2025-04'})
        self.assertEqual(result['sites'][0]['score']['percent'],50)
        self.assertEqual(result['sites'][0]['score']['grade'],'D')
        a('oversight',headers={'QUERY_STRING':'month=2025-13'},status=400)
        initialize(self.path,False)
        self.assertEqual(a('dashboard')['field']['sites'][0]['block'],'Amber')

    def test_officer_scope_rejection_and_deactivation(self):
        a=self.admin.call
        a('site',self.site,201)
        self.receive(self.admin)
        bill=dict(kind='Supply',source_id=1,reference='REJ',cost='345.50',file=PROOF)
        a('invoice',bill,201)
        a('decision',dict(id=1,stage='Hospital',decision='Reject',reason='Incorrect document'),201)
        a('invoice',bill,201)
        items=a('oversight')['bills']
        self.assertEqual([b['stage'] for b in items],['Hospital','Rejected'])
        self.assertEqual(items[1]['history'][0]['reason'],'Incorrect document')
        c=self.officer('District',0)
        key=c.call('session')['user']['id']
        admin2=Client(signed_in_app(self.path))
        change=dict(action='edit',role='Officer',id=key,enabled=False)
        admin2.call('team',change,400)
        a('team',change,201)
        c.call('oversight',status=401)

    def test_install_assets(self):
        for path in ('/app.webmanifest','/worker.js','/offline.html','/relay-192.png','/relay-512.png'):
            responses=[]
            raw=b''.join(self.admin.app(dict(REQUEST_METHOD='GET',PATH_INFO=path,HTTP_HOST='localhost:8765'),
                lambda status,headers:responses.append(status)))
            self.assertEqual(responses,['200 OK'])
            if path.endswith('.png'):
                self.assertEqual(int.from_bytes(raw[16:20],'big'),int(path[7:10]))
            if path.endswith('.webmanifest'):
                self.assertEqual(json.loads(raw)['start_url'],'./#field')
