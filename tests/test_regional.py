"""Regional workflows through the real role and hospital boundaries."""
import base64
from contextlib import closing
from datetime import datetime, timedelta
from io import BytesIO
import json
from zipfile import ZipFile

from app import connect, initialize, create_app
from lifecycle import CHECKS, DISTRICTS
from support import signed_in_app
from test_workspace import Base, Client

PDF=b'%PDF-1.4\nevidence sample'
PROOF='data:application/pdf;base64,'+base64.b64encode(PDF).decode()


class Regional(Base):
    def setUp(self):
        super().setUp()
        self.admin=Client(signed_in_app(self.path))
        self.tech=Client(signed_in_app(self.path,role='Technician'))
        self.viewer=Client(signed_in_app(self.path,role='Viewer'))
        self.admin.call('equipment',dict(name='Monitor',asset_tag='M1',location='East'),201)

    def test_scope_and_aggregate(self):
        self.assertEqual(len(set(DISTRICTS)),41)
        self.admin.call('branch',dict(name='West'),201)
        self.admin.call('district',dict(name='Jaipur'),201)
        self.admin.call('district',dict(name='Other'),400)
        self.tech.call('district',dict(name='Jodhpur'),403)
        self.admin.call('district',dict(name='Udaipur'),201,dict(PATH_INFO='/b1/api/district'))
        for priority in ('Normal','Critical'):
            self.tech.call('faults',dict(equipment_id=1,timestamp='2025-01-01T12:00',note='test',priority=priority),201)
        sites=self.admin.call('command')['sites']
        self.assertEqual([r['district'] for r in sites],['Jaipur','Udaipur'])
        self.assertEqual(len(sites[0]['devices']),1)
        self.assertEqual(sites[0]['devices'][0]['critical'],1)
        self.assertEqual(sites[0]['devices'][0]['issues'],2)
        self.assertEqual(len(self.viewer.call('command')['sites']),1)
        self.assertNotIn('West',json.dumps(self.tech.call('command')))

    def test_forecasting_and_bulk_atomicity(self):
        plan=dict(department='Ward',kind='monitor',volume=100,capacity=50,growth=10)
        self.viewer.call('forecast',plan,403)
        self.tech.call('forecast',dict(plan,capacity=0),400)
        self.tech.call('forecast',plan,201)
        self.admin.call('departments',dict(items=[1,20],department='Ward'),400)
        def gap():
            return self.admin.call('dashboard')['region']['forecasts'][0]['gap']
        self.assertEqual(gap(),3)
        self.tech.call('departments',dict(items=[1],department='Ward'),403)
        self.admin.call('departments',dict(items=[1],department='Ward'),201)
        self.assertEqual(gap(),2)
        self.tech.call('faults',dict(equipment_id=1,timestamp='2025-01-01T12:00',note='test'),201)
        self.assertEqual(gap(),3)

    def step(self,stage,status=201,staff=None,**kwargs):
        (staff or self.admin).call('lifecycle',dict(equipment_id=1,note='Signed 123',stage=stage,**kwargs),status)

    def test_install_and_accept(self):
        self.step('Checklist',checks=CHECKS[:3])
        self.step('Installed',400,file=PROOF)
        self.step('Checklist',checks=CHECKS,staff=self.tech)
        self.step('Installed',400)
        self.step('Installed',file=PROOF,staff=self.tech)
        self.step('Accepted',400,file=PROOF)
        self.step('Inspected',staff=self.tech)
        self.step('Accepted',400,staff=self.tech,file=PROOF)
        self.step('Accepted',file=PROOF)
        initialize(self.path,False)
        result=self.admin.call('dashboard')
        self.assertEqual(result['region']['events'][0]['stage'],'Accepted')
        self.assertFalse(result['equipment'][0]['manuals'])

    def test_cancel_and_rejection_preserve_readiness(self):
        self.step('Checklist',checks=CHECKS)
        self.step('Proposed',staff=self.tech)
        self.step('Rejected')
        self.admin.call('branch',dict(name='West'),201)
        self.admin.call('shipment',dict(action='request',destination=1,equipment_id=1,reference='T'),201)
        self.admin.call('shipment',dict(action='cancel',id=1),201)
        self.step('Installed',file=PROOF,staff=self.tech)
        self.assertEqual(self.admin.call('dashboard')['region']['events'][0]['stage'],'Installed')

    def test_committee_auction_and_disposal(self):
        self.step('Proposed',staff=self.tech)
        self.step('Disposed',400,file=PROOF)
        self.step('Committee approval',400,staff=self.tech,file=PROOF)
        self.step('Committee approval',file=PROOF)
        self.admin.call('departments',dict(department='New',items=[1]),201)
        self.admin.call('retire',dict(equipment_id=1),400)
        self.step('Auction',400,cost='-1')
        self.step('Auction',cost='432.50')
        self.step('Disposed',file=PROOF)
        self.assertEqual(len(self.admin.call('dashboard')['retired']),1)
        self.step('Disposed',400,file=PROOF)

    def test_evidence_is_scoped(self):
        self.viewer.call('evidence',status=403)
        self.tech.call('evidence',status=403)
        self.step('Proposed')
        self.step('Committee approval',file=PROOF)
        raw=b''.join(self.admin.app(dict(REQUEST_METHOD='GET',PATH_INFO='/api/evidence',
                    HTTP_HOST='localhost:8765',QUERY_STRING=''),lambda *args:None))
        with ZipFile(BytesIO(raw)) as files:
            info=json.loads(files.read('records.json'))
            self.assertEqual(files.read(info['documents'][0]['path']),PDF)
            self.assertIn(b'Committee approval',files.read('inspection.txt'))
            for secret in ['password_hash','sessions','consignments','token_hash']:
                self.assertNotIn(secret,json.dumps(info))

    def test_direction_and_duplicate_receipt(self):
        a=self.admin.call
        a('branch',dict(name='West'),201)
        def west(data,status=201):
            a('shipment',data,status,dict(PATH_INFO='/b1/api/shipment'))
        request=dict(action='request',destination=1,equipment_id=1,reference='TR-1')
        accept=dict(action='receive',id=1,asset_tag='M1',location='Ward')
        a('shipment',dict(request,destination=9),400)
        a('shipment',request,201)
        a('shipment',request,400)
        a('retire',dict(equipment_id=1),400)
        west(accept,400)
        west(dict(action='dispatch',id=1),400)
        a('shipment',dict(action='dispatch',id=1),201)
        a('shipment',accept,400)
        west(accept)
        west(accept,400)
        self.assertFalse(a('dashboard')['equipment'])
        self.assertEqual(a('dashboard')['region']['moves'][0]['state'],'Received')
        west(dict(request,destination=0))
        west(dict(action='dispatch',id=2))
        a('shipment',dict(accept,id=2),400)
        a('shipment',dict(accept,id=2,asset_tag='M2'),201)
        self.assertEqual(a('dashboard')['equipment'][0]['name'],'Monitor')

    def test_contract_snapshots_penalty_and_vendor_access(self):
        fields=dict(name='Acme',role='Vendor',password='a-secure-test-password',email='supplier@example.test')
        a=self.admin.call
        a('team',dict(fields,action='add'),201)
        vendor=Client(create_app(self.path))
        vid=vendor.call('sign-in',fields)['user']['id']
        vendor.call('command',status=403)
        terms=dict(vendor=vid,name='AMC',ack=1,attend=2,resolve=3,rate='250',cap='425')
        a('contract',dict(terms,ack=5),400)
        self.tech.call('contract',terms,403)
        a('contract',terms,201)
        a('contract',dict(terms,name='CMC'),201)
        a('faults',dict(equipment_id=1,timestamp='2025-01-01T12:00',note='test'),201)
        a('work',dict(action='create',vendor=vid,fault_id=1,scope='repair'),201)
        a('work',dict(action='approve',id=1),400)
        a('work',dict(action='approve',id=1,contract_id=1),201)
        a('contract',dict(terms,ack=2,cap='999'),201)
        with closing(connect(self.path)) as db,db:
            db.execute('UPDATE work_orders SET approved_at=?',((datetime.now()-timedelta(hours=6)).isoformat(),))
        self.assertEqual(a('command')['sites'][0]['late'],[1])
        self.assertNotIn('proposed',vendor.call('vendor')['orders'][0]['sla'])
        def mark(action,status=201):
            vendor.call('work',dict(action=action,id=1,completion='done'),status)
        self.tech.call('work',dict(action='acknowledge',id=1),400)
        mark('sign',400)
        mark('attend',400)
        mark('acknowledge')
        mark('acknowledge',400)
        mark('attend')
        mark('sign')
        decision=dict(id=1,decision='Confirm',reason='Verified')
        a('assessment',decision,400)
        a('work',dict(action='close',id=1,rating=8),201)
        self.tech.call('assessment',decision,403)
        a('assessment',decision,201)
        a('assessment',decision,400)
        sla=a('dashboard')['hospital']['orders'][0]['sla']
        self.assertEqual(sla['amount'],42500)
        self.assertTrue(sla['breach'])
        self.assertFalse(sla['active'])
        appeal=dict(id=1,note="Signed on arrival")
        vendor.call("appeal",appeal,201)
        vendor.call("appeal",appeal,400)
        vendor.call("ruling",appeal,403)
        a("ruling",dict(appeal,decision="Reverse"),201)
        a("ruling",dict(appeal,decision="Uphold"),400)
        updated=a("dashboard")["hospital"]["orders"][0]
        self.assertEqual(updated["penalty"],42500)
        self.assertEqual(updated["sla"]["amount"],0)
        self.assertEqual(vendor.call("vendor")["orders"][0]["appeal"]["decision"],"Reverse")

    def test_default_internal_no_payment(self):
        a=self.admin.call
        a('contract',dict(name='Hospital',ack=1,attend=2,resolve=4,rate='250',cap='400'),201)
        a('faults',dict(equipment_id=1,timestamp='2025-01-01T12:00',note='test'),201)
        a('work',dict(action='create',fault_id=1,scope='repair'),201)
        a('work',dict(action='approve',id=1),201)
        for action in ('acknowledge','attend','sign'):
            self.tech.call('work',dict(action=action,id=1,completion='done'),201)
        a('work',dict(action='return',id=1,reason='recheck'),201)
        sla=a('dashboard')['hospital']['orders'][0]['sla']
        self.assertIsNone(sla['steps'][2]['done'])
        self.assertEqual(sla['proposed'],0)
