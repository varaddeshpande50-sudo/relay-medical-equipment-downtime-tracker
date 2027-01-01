"""Enterprise 3 permissions and state transitions via real hospital routes."""
from contextlib import closing
from datetime import date, timedelta
import os
from unittest.mock import patch

from app import connect, create_app, initialize
from support import signed_in_app
from test_regional import PROOF
from test_workspace import Base, Client
import treasury


class Enterprise3(Base):
    def setUp(self):
        super().setUp()
        self.root=Client(signed_in_app(self.path))
        self.a=self.root.call
        self.t=Client(signed_in_app(self.path,role='Technician')).call
        self.v=Client(signed_in_app(self.path,role='Viewer')).call
        self.item=dict(name='Ventilator',asset_tag='V1',location='ICU')
        self.a('equipment',self.item,201)
        self.fault=dict(equipment_id=1,timestamp='2025-01-01T10:00',note='Check power',safety=True)
        self.today=date.today().isoformat()
        self.later=(date.today()+timedelta(days=60)).isoformat()

    def branch(self):
        self.a('branch',dict(name='Satellite'),201)
        def app(env,start):
            return self.root.app(dict(env,PATH_INFO='/b1'+env['PATH_INFO']),start)
        return Client(app).call

    def test_hold_is_independent_of_priority_and_solo_mode(self):
        self.t('faults',self.fault,201)
        self.a('priority',dict(fault_id=1,priority='Normal'),201)
        self.assertTrue(self.a('dashboard')['equipment'][0]['quarantine'])
        fix=dict(fault_id=1,kind='restored',note='Device ready',timestamp='2025-01-02T10:00')
        self.a('repairs',fix,400)
        self.a('restore',dict(fix,equipment_id=1,fault_ids=[1]),400)
        self.a('equipment/edit',dict(self.item,equipment_id=1,location='West'),400)
        self.t('usage',dict(equipment_id=1,day=self.today,minutes=5,capacity=30,cases=1),400)
        clear=dict(action='clear',id=1,note='Approved')
        inspect=dict(action='inspect',id=1,note='Corrected')
        self.a('safety',clear,400)
        self.a('safety',inspect,400)
        self.t('safety',inspect,201)
        self.t('safety',clear,400)
        self.a('safety',clear,201)
        self.assertEqual(self.a('dashboard')['counts']['unavailable'],1)
        self.a('repairs',fix,201)
        self.assertEqual(self.a('dashboard')['counts']['available'],1)

    def test_inspection_quarter_and_evidence(self):
        req=dict(action='schedule',equipment_id=1,lead=2,due=self.today)
        self.t('round',req,400)
        self.a('round',req,201)
        self.a('round',req,400)
        action=dict(id=1,action='inspect',note='Missing record')
        self.t('round',action,400)
        self.t('round',dict(action,file=PROOF),201)
        verify=dict(action,action='verify')
        self.a('round',verify,400)
        self.t('round',dict(action,action='correct',note='Reconciled'),201)
        self.t('round',verify,400)
        self.a('round',verify,201)
        self.a('seal',dict(id=1,kind='Inspection'),201)
        self.assertTrue(self.a('dashboard')['hub']['inspections'][0]['verified'])

    def test_training_revocation_and_tamper_detection(self):
        req=dict(equipment_id=1,attendees='Staff A',course='Service',held=self.today,renewal=self.later,file=PROOF)
        self.a('course',dict(action='schedule',equipment_id=1,course='Service',planned=self.later+'T10:00',lead=2),201)
        self.a('course',dict(req,session=1),400)
        self.t('course',dict(req,session=1),201)
        self.assertEqual(self.a('dashboard')['hub']['classes'],[])
        cert=dict(kind='Training',id=1)
        self.t('seal',cert,403)
        self.a('seal',cert,201)
        code=self.a('dashboard')['hub']['certificates'][0]['code']
        def check():
            return self.v('check',headers={'QUERY_STRING':'code='+code})
        self.assertTrue(check()['valid'])
        self.assertNotIn('training',self.v('dashboard')['hub'])
        initialize(self.path,False)
        self.assertTrue(check()['valid'])
        with closing(connect(self.path)) as db,db:
            db.execute("UPDATE training SET attendees='Staff B'")
        self.assertEqual(check()['status'],'Record changed')
        self.a('seal',dict(action='revoke',note='Withdrawn',code=code),201)
        self.assertEqual(check()['status'],'Revoked')

    def test_ivr_gateway_and_callbacks(self):
        client=Client(create_app(self.path))
        call=dict(call_id='77',asset_tag='V1',issue='No power',caller='Ward',safety=True)
        with closing(connect(self.path)) as db:
            email=db.execute('SELECT email FROM users WHERE id=2').fetchone()[0]
        client.call('ivrs',call,403)
        token='a'*32
        headers={'HTTP_AUTHORIZATION':'Bearer '+token,'HTTP_X_RELAY':''}
        with patch.dict(os.environ,RELAY_IVRS_TOKEN_0=token,RELAY_IVRS_OPERATOR_0=email):
            self.assertTrue(client.call('ivrs',call,headers=headers)['acknowledged'])
            self.assertTrue(client.call('ivrs',call,headers=headers)['duplicate'])
        self.assertEqual(len(self.a('dashboard')['faults']),1)
        self.t('callback',dict(id=1,callback=self.later+'T12:00'),201)
        self.t('callback',dict(id=1,action='finish',note='Confirmed'),201)
        self.a('callback',dict(id=1,callback=self.later+'T12:00'),400)

    def test_depot_atomic_receipt(self):
        b=self.branch()
        stock=dict(action='stock',quantity=10,minimum=3,zone='West',sku='A1',name='Tube',reference='R1')
        self.t('depot',stock,403)
        self.a('depot',stock,201)
        self.a('depot',stock,400)
        ship=dict(action='dispatch',id=1,quantity=7,reference='R2',destination=1)
        self.a('depot',ship,201)
        self.a('depot',dict(ship,reference='R3'),400)
        receipt=dict(action='receive',id=2)
        self.a('depot',receipt,400)
        b('depot',receipt,201)
        b('depot',receipt,400)
        self.assertEqual(self.a('network')['depots'][0]['balance'],3)
        self.assertEqual(b('dashboard')['shop']['parts'][0]['quantity'],7)

    def test_network_reserve_and_redistribution(self):
        b=self.branch()
        b('forecast',dict(kind='Ventilator',department='ICU',volume=4,capacity=1,growth=0),201)
        self.a('equipment',dict(self.item,asset_tag='V2'),201)
        n=self.a('network')
        self.assertEqual(len(n['suggestions']),1)
        self.assertEqual(self.a('dashboard')['region']['moves'],[])
        self.v('network',status=403)
        self.t('faults',self.fault,201)
        self.assertFalse(self.a('network')['suggestions'])
        self.a('shipment',dict(action='request',equipment_id=1,destination=1,reference='Q1'),400)

    @patch('intelligence.summarize',return_value='Aggregate only.')
    def test_assistant_scope_and_preview(self,cloud):
        self.branch()
        self.t('faults',self.fault,201)
        question=dict(question='Which hospitals have ventilators down over 24 hours?')
        result=self.a('ask',question)
        self.assertEqual((result['sites'],result['total']),(2,1))
        self.assertEqual(self.v('ask',question)['sites'],1)
        cloud.assert_not_called()
        with patch.dict(os.environ,OPENAI_API_KEY='test'):
            self.a('ai-settings',dict(enabled=True),201)
            self.a('ask',dict(question,confirm=True,preview={}),400)
            self.a('ask',dict(question,confirm=True,preview=result['preview']))
            cloud.assert_called_once_with(dict(intent='down',hours=24,total=1,sites=2,hospitals_with_matches=1))

    def test_dashboard_uses_single_primary_snapshot(self):
        import app
        import sqlite3
        readers=[]
        def reader(path):
            for connection in readers:
                try:
                    active=connection.in_transaction
                except sqlite3.ProgrammingError:  # already closed
                    continue
                self.assertFalse(active, 'Reopening the primary DB can block a pending writer')
            db=connect(path)
            readers.append(db)
            return db
        with patch.object(app,'connect',reader):
            self.assertEqual(len(self.a('dashboard')['equipment']),1)
        self.assertTrue(readers)

    def test_building_and_capital(self):
        self.a('room',dict(name='ICU',floor='G',x=1,y=2),201)
        self.a('building',dict(floor='G',building='Wing A',level=0),201)
        req=dict(equipment_id=1,action='plan',cost='900',year=treasury.fy(),note='Budget')
        self.a('capital',dict(req,year=treasury.fy()+5),400)
        self.a('capital',req,201)
        approve=dict(equipment_id=1,decision='Approve',year=treasury.fy(),price=90000,rationale='Budget')
        self.a('capital',dict(approve,price=100),400)
        self.a('capital',approve,201)
        self.a('capital',approve,400)
        h=self.a('dashboard')['hub']
        self.assertEqual(h['buildings'][0]['building'],'Wing A')
        self.assertEqual(h['capital'][0]['decision'],'Approve')
        self.assertNotIn('capital',self.t('dashboard')['hub'])

    def test_signals_and_manual_decisions(self):
        for i in range(3):
            self.a('supply',dict(action='create',name='Meter',supplier='Partner',cost='5',qty=1,due=self.later,reference=str(i)),201)
        item=self.a('dashboard')['hub']['anomalies'][0]
        decision=dict(fingerprint=item['id'],decision='Escalate',note='Check references')
        self.t('anomaly',decision,403)
        self.a('anomaly',decision,201)
        self.a('anomaly',decision,400)
        self.assertTrue(self.a('dashboard')['hub']['anomalies'][0]['review'])

    def test_incentive_recheck(self):
        self.t('faults',self.fault,201)
        with closing(connect(self.path)) as db,db:
            db.execute("INSERT INTO users(id,email,name,role) VALUES(4,'v@test.org','Service','Viewer')")
            db.execute("INSERT INTO vendors VALUES(4)")
            db.execute("INSERT INTO contracts(vendor,title,ack,attend,resolve,rate,cap,actor) VALUES(4,'AMC',1,2,4,1,500,1)")
            db.execute("""INSERT INTO work_orders(fault_id,scope,vendor,creator,state,approved_at,signed_at,closed_at)
             VALUES(1,'Maintenance',4,1,'Closed','2024-01-01T10:00','2024-01-01T11:00','2024-01-02T12:00')""")
            db.execute("INSERT INTO clocks(work_id,contract_id) VALUES(1,1)")
            db.execute("INSERT INTO assessments(work_id,decision,amount,reason,reviewer) VALUES(1,'Confirm',500,'Late',1)")
        self.a('reward',dict(action='propose',vendor=4,quarter='2024-Q1',speed=50,target=90,rebate=20),201)
        self.assertEqual(self.a('dashboard')['hub']['rewards'][0]['snapshot']['rebate_paise'],100)
        self.a('reward',dict(id=1,decision='Approve',note='Verified'),201)
        self.a('reward',dict(id=1,decision='Approve',note='Duplicate'),400)
