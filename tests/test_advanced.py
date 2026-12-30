"""End-to-end API exercises for the default team workflow and local inventory."""
from contextlib import closing
from datetime import datetime
from base64 import b64encode
from urllib.parse import urlencode

from app import connect, dashboard, create_app
from support import signed_in_app
from test_workspace import Base, Client
from test_mobile_reports import request

PHOTO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
PDF = 'data:application/pdf;base64,' + b64encode(b'%PDF-1.4\n%Calibration test\n%%EOF').decode()
CHECKS = dict(work=True,checks=True,records=True,summary='Reviewed records')
FAULT = dict(equipment_id=1,note='Fictional monitor',timestamp='2024-04-01T09:00')


class Advanced(Base):
    def setUp(self):
        super().setUp()
        self.api=signed_in_app(self.path,solo=False)
        self.admin=Client(self.api)
        self.tech=Client(signed_in_app(self.path,role='Technician',solo=False))
        self.admin.call('equipment',dict(asset_tag='M1',name='Monitor',location='West'),201)

    def now(self):
        return self.admin.call('dashboard')

    def test_approval_requires_signed_current_review(self):
        self.tech.call('faults',FAULT,201)
        close=dict(kind='restored',fault_id=1,timestamp=self.now()['as_of'],note='Accepted')
        self.admin.call('repairs',close,400)
        self.admin.call('signoff',dict(CHECKS,fault_id=1),400)
        self.tech.call('signoff',dict(CHECKS,fault_id=1,checks=False),400)
        self.tech.call('signoff',dict(CHECKS,fault_id=1),201)
        self.assertEqual(self.now()['faults'][0]['stage'],'Review')
        self.tech.call('signoff',dict(CHECKS,fault_id=1),400)
        self.tech.call('repairs',dict(close,kind='progress'),400)
        self.tech.call('repairs',dict(close,review_ids={'1':1}),400)
        self.tech.call('reject',dict(fault_id=1,review_id=1,reason='Redo'),403)
        self.admin.call('reject',dict(fault_id=1,review_id=1,reason='Redo'),201)
        self.tech.call('signoff',dict(CHECKS,fault_id=1),201)
        self.admin.call('repairs',dict(close,review_ids={'1':1}),400)
        self.admin.call('repairs',dict(close,timestamp=self.now()['as_of'],review_ids={'1':2}),201)
        result=self.now()
        self.assertEqual(result['counts']['available'],1)
        self.assertEqual(result['faults'][0]['stage'],'Resolved')
        self.assertEqual([s['decision'] for s in result['faults'][0]['reviews']],['Approved','Returned'])

    def test_bulk_approval_rolls_back_if_any_unsigned(self):
        for _ in range(2):
            self.tech.call('faults',FAULT,201)
        self.tech.call('signoff',dict(CHECKS,fault_id=1),201)
        close=dict(equipment_id=1,fault_ids=[1,2],timestamp=self.now()['as_of'],note='Confirmed',review_ids={'1':1,'2':2})
        self.admin.call('restore',close,400)
        self.assertEqual(self.now()['equipment'][0]['open'],2)
        self.tech.call('signoff',dict(CHECKS,fault_id=2),201)
        self.admin.call('restore',dict(close,timestamp=self.now()['as_of']),201)
        self.assertEqual(self.now()['equipment'][0]['open'],0)

    def test_inventory_and_atomic_issue(self):
        self.tech.call('faults',FAULT,201)
        part=dict(sku='S1',name='Seal',quantity=3,minimum=1)
        self.tech.call('parts',part,403)
        self.admin.call('parts',part,201)
        self.admin.call('parts',part,400)
        issue=dict(part_id=1,quantity=2,fault_id=1)
        self.tech.call('stock',issue,201)
        self.tech.call('stock',issue,400)
        self.tech.call('stock',dict(part_id=1,quantity=10),400)
        report=self.now()
        self.assertEqual(report['shop']['parts'][0]['quantity'],1)
        self.assertEqual(report['faults'][0]['parts'][0]['delta'],-2)
        self.admin.call('stock',dict(part_id=1,quantity=4),201)
        self.assertEqual(self.now()['shop']['parts'][0]['quantity'],5)

    def test_calibration_certificates_and_access(self):
        data=dict(equipment_id=1,completed='2024-03-01',due='2024-04-01',reminder=30,file=PDF)
        self.tech.call('calibration',data,201)
        self.tech.call('calibration',dict(data,due='2023-11-20'),400)
        self.tech.call('calibration',dict(data,due='2099-01-01',file=''),201)
        history=self.now()['equipment'][0]['calibrations']
        self.assertEqual([c['alert'] for c in history],[False,True])
        self.assertNotIn('payload',str(history))
        path='/api/file?id='+str(history[1]['certificate'])
        self.assertEqual(request(create_app(self.path),path)[0],401)
        code,headers,body=request(self.api,path)
        self.assertEqual(code,200)
        self.assertIn('attachment',headers['Content-Disposition'])
        self.assertTrue(body.startswith(b'%PDF-'))
        self.tech.call('document',dict(equipment_id=1,file=PDF),201)
        self.assertEqual(len(self.now()['equipment'][0]['manuals']),1)

    def test_sync_is_scoped_and_idempotent(self):
        msg=dict(FAULT,photo=PHOTO,actor=2,workspace=self.now()['workspace'],reference='00000000-0000-0000-0000-000000000001')
        self.admin.call('faults',msg,400)
        self.tech.call('faults',dict(msg,workspace='different'),400)
        self.tech.call('faults',dict(msg,photo=PDF),400)
        self.tech.call('faults',msg,201)
        self.assertTrue(self.tech.call('faults',msg,201)['duplicate'])
        progress=dict(msg,fault_id=1,kind='progress',reference='00000000-0000-0000-0000-000000000002')
        self.tech.call('repairs',progress,201)
        self.tech.call('repairs',progress,201)
        result=self.now()['faults']
        self.assertEqual(len(result),1)
        self.assertEqual(len(result[0]['photos']),2)
        self.assertEqual(len(result[0]['updates']),1)

    def test_board_and_bulk_assignment(self):
        for _ in range(2):
            self.tech.call('faults',FAULT,201)
        payload=dict(items=[dict(id=1,owner=None),dict(id=2,owner=2)],owner=2)
        self.admin.call('bulk-assign',payload,400)
        self.assertFalse(any(f['owner'] for f in self.now()['faults']))
        payload['items'][1]['owner']=None
        self.admin.call('bulk-assign',payload,201)
        self.assertTrue(all(f['owner']==2 for f in self.now()['faults']))
        self.tech.call('stage',dict(fault_id=2,stage='Resolved'),400)
        self.tech.call('stage',dict(fault_id=2,stage='Waiting for parts'),201)
        self.assertEqual(self.now()['counts']['repair'],1)
        self.assertEqual(self.now()['faults'][0]['stage'],'Waiting for parts')

    def test_risk_cost_heatmap_and_profile(self):
        self.admin.call('profile',dict(equipment_id=1,purchased='2021-01-01',paid='50000',
                        replacement='65000.01',department='Diagnostics',guide='Test notes'),201)
        self.admin.call('approval-policy',dict(solo=True),201)
        self.tech.call('faults',FAULT,201)
        self.admin.call('repairs',dict(fault_id=1,timestamp='2024-04-01T10:00',note='A',
                                       kind='restored',cost='2000'),201)
        self.tech.call('faults',dict(FAULT,timestamp='2024-04-01T11:00'),201)
        with closing(connect(self.path)) as db:
            result=dashboard(db,7,datetime(2024,4,1,13))
        d=result['equipment'][0]
        self.assertEqual(d['risk']['score'],52)
        self.assertEqual(d['profile']['replacement'],6500001)
        group=result['departments'][0]
        self.assertEqual(group['name'],'Diagnostics')
        self.assertEqual(group['weekdays'],[180,0,0,0,0,0,0])
        self.assertEqual((group['current'],group['previous']),(180,0))

    def test_read_only_and_privileged_endpoints(self):
        viewer=Client(signed_in_app(self.path,role='Viewer',solo=False))
        for route in ('parts','stock','stage','signoff','reject','document','calibration','bulk-assign','profile','approval-policy'):
            viewer.call(route,{},403)
        self.tech.call('approval-policy',dict(solo=True),403)
        self.assertTrue(self.now()['shop']['strict'])

    def test_https_host_and_label(self):
        host='192.168.1.42:8765'
        secure=Client(signed_in_app(self.path,solo=False,https_host=host))
        secure.call('dashboard',status=403)
        headers=dict(HTTP_HOST=host,HTTP_ORIGIN='https://'+host)
        self.assertEqual(secure.call('dashboard',headers=headers)['secure_url'],'https://'+host)
        secure.call('faults',FAULT,201,headers)
        secure.call('faults',FAULT,403,dict(headers,HTTP_ORIGIN='http://'+host))
