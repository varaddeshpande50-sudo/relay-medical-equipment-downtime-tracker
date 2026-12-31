"""Hospital boundaries, operations, financial projections and opt-in analytics."""
import base64
from contextlib import closing
from datetime import date, datetime, timedelta
import io
import json
from unittest.mock import patch
from zipfile import ZipFile

from app import connect, create_app, initialize
import enterprise
import hospitals
import intelligence
from support import signed_in_app
from test_workspace import Base, Client


class HospitalAccess(Base):
    def setUp(self):
        super().setUp()
        self.app=create_app(self.path,setup_code='first')
        self.root=Client(self.app)
        self.login=dict(name='Chief',email='central@example.test',password='first-test-pass')
        self.root.call('sign-in',dict(self.login,setup_code='first'))
        self.root.call('equipment',dict(name='Monitor',asset_tag='A',location='East'),201)

    def at(self,client,n=1):
        def call(env,start):
            return self.app(dict(env,PATH_INFO=f'/b{n}'+env['PATH_INFO']),start)
        child=Client(call)
        child.cookies=client.cookies
        return child

    def test_branch_isolation_and_super_admin(self):
        self.root.call('branch',dict(name='North'),201)
        self.root.call('branch',dict(name='South'),201)
        self.root.call('branch',dict(name='north'),400)
        north=self.at(self.root)
        self.assertTrue(north.call('session')['user']['central'])
        self.assertEqual(north.call('dashboard')['equipment'],[])
        north.call('equipment',dict(name='Pump',asset_tag='A',location='West'),201)
        self.assertFalse(self.at(self.root,2).call('dashboard')['equipment'])
        self.assertEqual(self.root.call('dashboard')['equipment'][0]['name'],'Monitor')
        self.assertEqual(len(self.root.call('dashboard')['hospital']['directory']),3)
        north.call('branch',dict(name='Nested'),403)
        new=dict(name='Manager',email='manager@example.test',role='Admin',password='manager-test-pass')
        north.call('team',dict(new,action='add'),201)
        outside=Client(self.app)
        staff=self.at(outside)
        staff.call('sign-in',self.login,401)
        staff.call('sign-in',new)
        self.assertNotIn('directory',staff.call('dashboard')['hospital'])
        staff.call('team',dict(action='edit',id=1,role='Admin',enabled=True,password='another-test-pass'),400)
        outside.call('dashboard',status=401)
        self.at(outside,2).call('dashboard',status=401)
        self.at(outside,999).call('dashboard',status=404)
        north.call('logout',{})
        self.root.call('dashboard',status=401)
        north.call('dashboard',status=401)
        initialize(hospitals.database(self.path,1),False)
        self.assertEqual(staff.call('dashboard')['equipment'][0]['name'],'Pump')

    def test_vendor_sees_only_released_scope_and_cannot_restore(self):
        self.root.call('faults',dict(equipment_id=1,timestamp='2024-01-01T10:00',note='private details'),201)
        def vendor(email):
            fields=dict(name='Supplier',email=email,password='vendor-test-pass',role='Vendor')
            self.root.call('team',dict(fields,action='add'),201)
            client=Client(self.app)
            self.assertEqual(client.call('sign-in',fields)['user']['role'],'Vendor')
            return client
        supplier=vendor('one@example.test')
        second=vendor('two@example.test')
        for path in ['dashboard','activity','team','maintenance.pdf','file','backups','recalls','audit']:
            supplier.call(path,status=403)
        supplier.call('repairs',{},403)
        self.root.call('work',dict(action='create',fault_id=1,vendor=2,scope='Replace casing'),201)
        self.assertFalse(supplier.call('vendor')['orders'])
        supplier.call('work',dict(action='approve',id=1),400)
        self.root.call('work',dict(action='approve',id=1),201)
        orders=supplier.call('vendor')['orders']
        self.assertEqual(orders[0]['scope'],'Replace casing')
        self.assertNotIn('private details',str(orders))
        self.assertNotIn('fault_id',orders[0])
        self.assertFalse(second.call('vendor')['orders'])
        second.call('work',dict(action='note',id=1,note='wrong'),400)
        supplier.call('work',dict(action='note',id=1,note='Scheduled'),201)
        supplier.call('work',dict(action='sign',id=1,completion='Finished'),201)
        supplier.call('work',dict(action='sign',id=1,completion='Duplicate'),400)
        self.root.call('work',dict(action='close',id=1),201)
        db=self.root.call('dashboard')
        self.assertEqual(db['equipment'][0]['open'],1)
        work=db['hospital']['orders'][0]
        self.assertEqual((work['state'],work['signed_by'],work['closed_by']),('Closed',2,1))
        self.assertEqual(work['notes'][0]['note'],'Scheduled')
        self.root.call('team',dict(action='edit',id=2,enabled=True,role='Viewer'),400)
        self.root.call('team',dict(action='edit',id=2,enabled=False,role='Vendor'),201)
        supplier.call('vendor',status=401)


class HospitalFeatures(Base):
    def setUp(self):
        super().setUp()
        self.admin=Client(signed_in_app(self.path))
        self.tech=Client(signed_in_app(self.path,role='Technician'))
        self.admin.call('equipment',dict(name='Monitor',asset_tag='A',location='West'),201)

    def fault(self,**fields):
        self.tech.call('faults',dict(equipment_id=1,note='Confidential',timestamp='2024-04-01T09:00',
                                      priority='Critical',**fields),201)

    def test_order_approval_stages(self):
        self.fault()
        self.tech.call('work',dict(action='create',fault_id=1,scope='Replace cover'),201)
        self.tech.call('work',dict(action='approve',id=1),400)
        self.admin.call('work',dict(action='approve',id=1),201)
        self.admin.call('work',dict(action='close',id=1),400)
        self.tech.call('work',dict(action='sign',id=1,completion='Cover replaced'),201)
        self.admin.call('work',dict(action='close',id=1),201)
        self.assertEqual(self.admin.call('activity')['feed'][0]['action'],'Updated work order')

    def test_levels_once_and_stop_when_restored(self):
        self.fault(owner=2)
        self.admin.call('ladder',dict(user2=1,user3=1,hours2=2,hours3=1),400)
        self.admin.call('ladder',dict(user2=1,user3=1,hours2=2,hours3=6),201)
        with closing(connect(self.path)) as db, db:
            for hour in (13,13,15,15):
                intelligence.escalate(db,datetime(2024,4,1,hour))
            self.assertEqual(list(map(tuple,db.execute('SELECT level,recipient FROM ladder_log ORDER BY level'))),
                             [(1,2),(2,1)])
        self.admin.call('repairs',dict(fault_id=1,timestamp='2024-04-01T16:00',kind='restored',note='Fixed'),201)
        with closing(connect(self.path)) as db, db:
            intelligence.escalate(db,datetime(2024,4,2,18))
            self.assertEqual(db.execute('SELECT COUNT(*) FROM ladder_log').fetchone()[0],2)

    def test_expertise_and_workload(self):
        Client(signed_in_app(self.path,role='Technician'))
        self.admin.call('skills',dict(technician=3,skills='Monitor, monitor,Panel'),201)
        self.fault()
        def suggestion():
            return self.admin.call('dashboard')['faults'][0]['suggestion']
        self.assertEqual(suggestion(),dict(id=3,matched=['monitor']))
        day=(date.today()+timedelta(days=1)).isoformat()
        self.admin.call('book',dict(technician=3,title='Round',start=day+'T09:00',end=day+'T17:00'),201)
        self.assertEqual(suggestion()['id'],2)

    def test_estimates_merge_overlaps_and_explain_deductions(self):
        d=dict(open=0,plan=None,calibrations=[])
        now=datetime(2025,5,20)
        t=lambda day:datetime(2025,5,day)
        history=[(t(1),t(3)),(t(2),t(4)),(t(8),t(9))]
        self.assertIsNone(intelligence.condition(d,history,now)['estimate'])
        history.append((t(15),t(16)))
        h=intelligence.condition(d,history,now)
        self.assertEqual((h['estimate'],h['score'],h['gaps']),('2025-05-21',70,2))
        d.update(open=1,plan=dict(days_left=-2))
        self.assertEqual(intelligence.condition(d,history,now)['score'],20)

    def test_repair_budget_financial_year(self):
        self.fault()
        self.admin.call('repairs',dict(fault_id=1,timestamp='2024-04-01T13:00',kind='progress',
                                       note='Adjusted',cost='100.05'),201)
        with closing(connect(self.path)) as db:
            b=enterprise.budgets(db,date(2024,4,1))
            self.assertEqual(b['items'][0]['spent'],10005)
            self.assertEqual(b['items'][0]['projected'],365*10005)
            self.assertEqual(enterprise.budgets(db,date(2025,4,1))['items'][0]['spent'],0)
        report=self.admin.call('dashboard')['hospital']['budget']
        payload=dict(department='West',amount='80000',year=report['year'])
        self.tech.call('budget',payload,403)
        self.admin.call('budget',payload,201)
        self.assertEqual(self.admin.call('dashboard')['hospital']['budget']['items'][0]['allocated'],8000000)

    @patch.dict('os.environ',OPENAI_API_KEY='mock-key')
    @patch('intelligence.urlopen')
    def test_ai_explicit_consent_counts_only(self,request):
        self.fault(cause='Free text never sent')
        self.admin.call('summary',dict(equipment_id=1),400)
        self.tech.call('ai-settings',dict(enabled=True),403)
        self.admin.call('ai-settings',dict(enabled=True),201)
        preview=self.tech.call('summary',dict(equipment_id=1))['preview']
        self.assertNotIn('Free text',str(preview))
        self.tech.call('summary',dict(equipment_id=1,confirm=True,preview={}),400)
        request.assert_not_called()
        request.return_value.__enter__.return_value=io.BytesIO(
            b'{"output":[{"content":[{"type":"output_text","text":"One open fault."}]}]}')
        result=self.tech.call('summary',dict(equipment_id=1,confirm=True,preview=preview))
        self.assertEqual(result['summary'],'One open fault.')
        body=json.loads(request.call_args.args[0].data)
        self.assertFalse(body['store'])
        self.assertEqual(json.loads(body['input']),preview)
        self.assertNotIn('Confidential',str(body))
        self.assertNotIn('mock-key',str(self.admin.call('dashboard')))

    def test_csv_validation_all_or_nothing(self):
        def check(csv,commit,status=201):
            return self.admin.call('import',dict(kind='equipment',commit=commit,
              file='data:;base64,'+base64.b64encode(csv.encode()).decode()),status)
        source='asset_tag,name,location\nB,Pump,East\n'
        self.assertEqual(check(source+'a,Existing,East',False)['errors'],1)
        check(source+'b,Repeat,South',True,400)
        self.assertEqual(len(self.admin.call('dashboard')['equipment']),1)
        check(source,True)
        self.assertEqual(len(self.admin.call('dashboard')['equipment']),2)

    def test_excel_parts_and_formula_rejection(self):
        def fixture(formula=''):
            stream=io.BytesIO()
            with ZipFile(stream,'w') as z:
                z.writestr('xl/workbook.xml','<b xmlns:r="rel"><sheets><sheet r:id="r1"/></sheets></b>')
                z.writestr('xl/_rels/workbook.xml.rels','<r><rel Id="r1" Target="worksheets/sheet1.xml"/></r>')
                rows=''
                for i,values in enumerate([['sku','name','quantity','minimum'],['F','Fuse','4','2']],1):
                    cells=''.join(f'<c r="{c}{i}" t="inlineStr"><is><t>{v}</t></is></c>' for c,v in zip('ABCD',values))
                    rows+=f'<row r="{i}">{cells}{formula}</row>'
                z.writestr('xl/worksheets/sheet1.xml',f'<worksheet><sheetData>{rows}</sheetData></worksheet>')
            return dict(kind='parts',commit=True,file='data:;base64,'+base64.b64encode(stream.getvalue()).decode())
        self.tech.call('import',fixture(),403)
        self.admin.call('import',fixture('<c r="D1"><f>X</f></c>'),400)
        self.admin.call('import',fixture(),201)
        self.assertEqual(self.admin.call('dashboard')['shop']['parts'][0]['quantity'],4)

    def test_pending_overdue_and_checked_receipt(self):
        self.assertFalse(self.admin.call('dashboard')['equipment'][0]['receipt'])
        receipt=dict(equipment_id=1,action='receipt',received=(date.today()-timedelta(days=9)).isoformat())
        self.tech.call('inventory',dict(receipt,received=(date.today()+timedelta(days=1)).isoformat()),400)
        self.tech.call('inventory',receipt,201)
        self.assertEqual(self.admin.call('dashboard')['equipment'][0]['receipt']['late'],2)
        verify=dict(equipment_id=1,action='verify',previous=receipt['received'],confirmed=True)
        self.tech.call('inventory',verify,400)
        self.admin.call('inventory',dict(verify,previous='2020-01-01'),400)
        self.admin.call('inventory',verify,201)
        self.admin.call('inventory',verify,400)
        self.assertEqual(self.admin.call('dashboard')['equipment'][0]['receipt']['verifier'],1)
        self.tech.call('equipment',dict(name='Pump',asset_tag='P2',location='North',
                                      received=date.today().isoformat()),201)
        self.assertEqual(self.tech.call('dashboard')['equipment'][1]['receipt']['age'],0)

    def test_review_return_keeps_signature_and_quality(self):
        self.fault()
        self.tech.call('work',dict(action='create',fault_id=1,scope='Check'),201)
        self.admin.call('work',dict(action='approve',id=1),201)
        self.tech.call('work',dict(action='sign',id=1,completion='First signature'),201)
        self.admin.call('work',dict(action='return',id=1,reason='Add reference'),201)
        self.admin.call('work',dict(action='close',id=1),400)
        self.tech.call('work',dict(action='sign',id=1,completion='Ref 201'),201)
        self.admin.call('work',dict(action='close',id=1,rating=11),400)
        self.admin.call('work',dict(action='close',id=1,rating=8),201)
        order=self.tech.call('dashboard')['hospital']['orders'][0]
        self.assertEqual(order['returns'][0]['completion'],'First signature')
        self.assertEqual(order['returns'][0]['reason'],'Add reference')
        self.assertEqual((order['rating'],order['completion']),(8,'Ref 201'))
        self.assertTrue(self.admin.call('dashboard')['equipment'][0]['open'])
