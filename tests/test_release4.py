"""Enterprise 4 regression checks using real role sessions and isolated stores."""
import base64
from datetime import date,datetime,timedelta
from importlib.util import find_spec
from io import BytesIO
import os
import socket
import threading
from unittest import skipUnless
from unittest.mock import patch

from app import connect,create_app
import exports4
import telemetry
from support import signed_in_app
from test_regional import PROOF
from test_workspace import Base,Client


class Enterprise4(Base):
    def setUp(self):
        super().setUp()
        self.a=Client(signed_in_app(self.path)).call
        self.t=Client(signed_in_app(self.path,role='Technician')).call
        self.v=Client(signed_in_app(self.path,role='Viewer')).call
        self.a('equipment',dict(name='Pump',asset_tag='P1',location='ICU'),201)
        self.fault=dict(equipment_id=1,timestamp='2025-01-01T10:00',note='Check')
        self.channel=dict(channel='pump',equipment_id=1,metric='rpm',low=1,high=5,silence=5)
        self.now=date.today().isoformat()
        self.db=connect(self.path)
        self.addCleanup(self.db.close)

    def test_gateway_review_and_silence(self):
        self.t('channel',self.channel,403)
        self.a('channel',self.channel,201)
        gateway=Client(create_app(self.path)).call
        event=dict(channel='pump',seq=1,value=6)
        gateway('telemetry',event,403)
        auth={'HTTP_AUTHORIZATION':'Bearer '+'x'*40,'HTTP_X_RELAY':''}
        with patch.dict(os.environ,RELAY_TELEMETRY_TOKEN_0='x'*40):
            gateway('telemetry',dict(event,value=True),400,auth)
            self.assertEqual(gateway('telemetry',event,200,auth)['state'],'High')
            self.assertTrue(gateway('telemetry',event,200,auth)['duplicate'])
            gateway('telemetry',dict(event,seq=2),200,auth)
        self.assertEqual(len(self.a('live')['events']),1)
        self.assertEqual(self.t('dashboard')['counts']['down'],0)
        self.assertEqual(self.db.execute("SELECT count(*) FROM alerts WHERE recipient=2 AND page='signals4'").fetchone()[0],1)
        d=dict(id=1,decision='Confirm',note='Checked motor',timestamp='2025-01-01T10:00')
        self.v('detection',d,403)
        self.t('detection',dict(d,timestamp='bad'),400)
        self.t('detection',d,201)
        self.t('detection',d,400)
        self.assertEqual(self.a('dashboard')['counts']['down'],1)
        with self.db:
            telemetry.silence(self.db,datetime.now()+timedelta(minutes=6))
            telemetry.silence(self.db,datetime.now()+timedelta(minutes=7))
        self.assertEqual(self.a('live')['events'][0]['reason'],'Silent')
        self.a('detection',dict(d,id=2,decision='Dismiss'),201)
        self.assertEqual(len(self.a('dashboard')['faults']),1)

    def test_limit_change_rechecks_reading(self):
        self.a('channel',self.channel,201)
        with self.db:
            telemetry.ingest(self.db,dict(channel='pump',seq=1,value=4),'MQTT')
        self.a('channel',dict(id=1,action='limits',low=0,high=3,silence=5),201)
        self.assertEqual(self.a('live')['events'][0]['reason'],'High')
        self.a('channel',dict(id=1,action='disable'),201)
        self.assertFalse(self.a('live')['channels'])
        self.assertEqual(len(self.t('live')['events']),1)

    def test_mqtt_qos_one_and_retained(self):
        stop=threading.Event()
        messages=[]
        topic='relay/0/readings'
        client,broker=socket.socketpair()
        with client,broker,broker.makefile('rb') as stream:
            broker.settimeout(4)
            worker=threading.Thread(target=telemetry.subscribe,args=(client,topic,messages.append,stop),daemon=True)
            worker.start()
            try:
                self.assertEqual(telemetry.receive(stream)[0],16)
                broker.sendall(telemetry.packet(32,bytes(2)))
                self.assertEqual(telemetry.receive(stream)[0],130)
                broker.sendall(telemetry.packet(144,bytes([0,1,1])))
                broker.sendall(telemetry.packet(49,telemetry.string(topic)+b'old'))
                broker.sendall(telemetry.packet(50,telemetry.string(topic)+bytes([0,2])+b'live'))
                self.assertEqual(telemetry.receive(stream),(64,bytes([0,2])))
                self.assertEqual(messages,[b'live'])
            finally:
                stop.set()
                worker.join(3)
            self.assertFalse(worker.is_alive())

    def test_appointment_recommendation_approval_and_collision(self):
        query={'QUERY_STRING':'equipment_id=1'}
        r,s,*_=self.t('suggestions',headers=query)
        self.assertFalse(self.a('dashboard')['plan']['slots'])
        self.t('plan-visit',r,403)
        self.a('plan-visit',r,201)
        self.a('plan-visit',r,400)
        self.a('book',dict(s,title='B'),201)
        self.t('reschedule',dict(id=1,start=s['start']),400)
        self.assertEqual(len(self.a('dashboard')['plan']['slots']),2)
        self.t('reschedule',dict(id=1,start=s['end']),201)
        self.assertEqual(len(self.a('dashboard')['plan']['slots']),2)

    def test_interruption_independent_and_issued_part(self):
        self.t('faults',self.fault,201)
        g=dict(department='ICU',timestamp='2025-01-01T11:00',fault_id=1,note='No service')
        self.t('service-gap',g,201)
        self.t('service-gap',g,400)
        self.t('service-gap',dict(id=1,action='close',timestamp='2025-01-01T12:00',note='Backup available'),201)
        self.a('faults',dict(self.fault,timestamp='2025-01-01T11:00'),201)
        self.assertEqual(exports4.totals(self.db,datetime(2025,1,1),datetime(2025,1,2)),[1,2,0,14,1])
        with self.db:
            self.db.execute("INSERT INTO stores VALUES(1,'K','Kit',2,1)")
            self.db.execute('INSERT INTO movements(part_id,delta,fault_id,actor) VALUES(1,-1,1,2)')
        d=dict(id=1,maker='Acme',batch='B1',reference='I1',file=PROOF)
        self.v('origin',d,403)
        self.t('origin',d,201)
        self.t('origin',d,400)
        self.assertEqual(self.a('dashboard')['station']['origins'][0]['batch'],'B1')

    def test_expiry_and_onsite_attestation(self):
        d=dict(name='Lab',equipment_id=1,accreditation='A1',expires=self.now,
               instrument='SN001',valid_until=self.now,file=PROOF)
        self.a('laboratory',dict(d,expires='2020-01-01'),400)
        self.a('laboratory',d,201)
        with self.db:
            self.db.execute("INSERT INTO calibrations VALUES(1,1,?,?,10,NULL,'checked')",(self.now,self.now))
        self.a('lab-run',dict(id=1,lab=1),201)
        self.a('round',dict(action='schedule',equipment_id=1,lead=2,due=self.now),201)
        png='data:image/png;base64,'+base64.b64encode(b'\x89PNG\r\n\x1a\n000000000').decode()
        req=dict(id=1,action='inspect',field=True,file=png,latitude=26,longitude=74,accuracy=42,note='Checked')
        self.t('round',req,400)
        self.t('round',dict(req,acknowledge=True,latitude=92),400)
        self.t('round',dict(req,acknowledge=True),201)
        self.assertEqual(len(self.a('dashboard')['station']['checks']),1)
        self.assertNotIn('checks',self.v('dashboard')['station'])

    def test_asset_rate_standby_verification_and_financial_review(self):
        a=self.a
        fields=dict(name='Acme',role='Vendor',password='a-secure-test-password',email='supplier@example.test')
        a('team',dict(fields,action='add'),201)
        vendor=Client(create_app(self.path)).call
        vid=vendor('sign-in',fields)['user']['id']
        a('credential',dict(vendor=vid,category='Insurance',reference='AC1',equipment_id=1,expires=self.now,file=PROOF),201)
        self.t('credential',dict(id=1,verdict='Accept',note='Valid'),403)
        a('credential',dict(id=1,verdict='Accept',note='Verified'),201)
        a('contract',dict(vendor=vid,name='AMC',ack=1,attend=2,resolve=3,rate='1',cap='900',
                         asset_rates=True,threshold='1000',standard='100',premium='200',deduction=50),201)
        a('faults',self.fault,201)
        a('work',dict(action='create',vendor=vid,fault_id=1,scope='repair'),201)
        a('work',dict(action='approve',id=1),400)
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO asset_profiles VALUES(1,'ICU',NULL,150000,NULL,'')")
        a('work',dict(action='approve',id=1),201)
        a('custody',dict(kind='Standby',vendor='V',fault_id=1,reference='P2',due=self.now),201)
        back=(datetime.now()-timedelta(hours=6)).isoformat()
        with self.db:
            self.db.execute('UPDATE work_orders SET approved_at=?',(back,))
        def sla():
            return a('dashboard')['hospital']['orders'][0]['sla']
        self.assertEqual(sla()['proposed'],20000)
        a('standby-check',dict(id=1,compatible=True,note='Verified',file=PROOF),201)
        with self.db:
            self.db.execute('UPDATE coverage_checks SET confirmed=?',(back,))
        self.assertNotIn('asset_quote',vendor('vendor')['orders'][0]['sla'])
        for action in ('acknowledge','attend','sign'):
            vendor('work',dict(action=action,id=1,completion='done'),201)
        a('work',dict(action='close',id=1,rating=8),201)
        self.assertEqual(sla()['proposed'],10000)
        self.assertIsNone(sla()['decision'])
        decision=dict(id=1,decision='Confirm',reason='Verified')
        a('assessment',dict(decision,expected=20000),400)
        a('assessment',dict(decision,expected=10000),201)

    def test_authorised_scope_and_periods(self):
        a=self.a
        other=Client(signed_in_app(self.path)).call
        p=dict(recipient=4,cadence='Weekly',area='State',clock='07:45')
        other('mail-plan',p,400)
        a('mail-plan',p,400)
        self.t('publication',status=403)
        a('mail-plan',dict(p,recipient=1),201)
        other('mail-plan',dict(id=1,action='stop'),400)
        a('mail-plan',dict(id=1,action='stop'),201)
        now=datetime(2026,12,31,10)
        self.assertEqual(exports4.next_run(now,'Monthly','08:00'),'2027-01-01T08:00')
        self.assertEqual(exports4.next_run(now,'Weekly','08:00'),'2027-01-04T08:00')
        with self.db:
            self.db.execute("INSERT INTO facilities VALUES(0,'Jaipur','B',26,75)")
        a('branch',dict(name='North'),201)
        for area,n in [('State',2),('District · Jaipur',1)]:
            _,period,rows=exports4.report(self.db,now,self.path,0,connect,dict(id=1),area,'Monthly')
            self.assertEqual(len(rows),n)
            self.assertEqual(period,'2026-11-01 to 2026-11-30')

    @skipUnless(find_spec('openpyxl') and find_spec('reportlab'),'optional report packages')
    def test_delivery_attachments_retry_dedup_and_revocation(self):
        from openpyxl import load_workbook
        self.a('mail-plan',dict(recipient=1,cadence='Daily',area='Hospital',clock='08:00'),201)
        now=datetime.now()+timedelta(days=2)
        def run(at):
            exports4.deliver(self.db,at,self.path,0,connect)
        with patch.dict(os.environ,RELAY_SMTP_FROM='relay@example.test'),patch('jobs.configured',return_value=True),patch('jobs.send_message') as send:
            send.side_effect=OSError()
            run(now)
            run(now+timedelta(minutes=5))
            self.assertEqual(send.call_count,1)
            send.side_effect=None
            run(now+timedelta(minutes=16))
            run(now+timedelta(minutes=16))
            self.assertEqual(send.call_count,2)
            pdf,excel=send.call_args.args[0].iter_attachments()
            self.assertTrue(pdf.get_payload(decode=True).startswith(b'%PDF'))
            book=load_workbook(BytesIO(excel.get_payload(decode=True)))
            self.assertEqual(book.active['B4'].value,1)
            with self.db:
                self.db.execute('UPDATE users SET enabled=0 WHERE id=1')
            run(now+timedelta(days=2))
            self.assertEqual(send.call_count,2)
