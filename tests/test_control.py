"""Enterprise 2.0 workflows through authenticated WSGI requests."""
from contextlib import closing
from datetime import date, datetime
from unittest.mock import patch

from app import connect, initialize
import regional_review
from support import signed_in_app
from test_regional import PROOF
from test_workspace import Base,Client
from app import create_app


class Control(Base):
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
        self.site=dict(district='Jaipur',block='Amber',latitude=26.97,longitude=75.85)

    def officer(self,level,n=1):
        details=dict(email=f'{level}{n}@example.org',password='approval-only-test',name=level,level=level,hospital=n)
        self.admin.call('officer',details,201)
        c=Client(create_app(self.path))
        self.assertEqual(c.call('sign-in',details)['user']['role'],'Officer')
        return c

    def branch(self,n):
        def at(env,start):
            return self.admin.app(dict(env,PATH_INFO=f'/b{n}'+env['PATH_INFO']),start)
        return Client(at)

    def test_upgrade_queues_previous_signoff_once(self):
        a=self.admin.call
        a('site',self.site,201)
        a('ticket',self.ticket,201)
        self.tech.call('signoff',dict(fault_id=1,work=True,checks=True,records=True,summary='Passed'),201)
        with closing(connect(self.path)) as db,db:
            db.execute('DELETE FROM review_board')
        for _ in range(2):
            initialize(self.path,False)
        case,=a('oversight')['cases']
        self.assertEqual((case['stage'],case['summary']),('Hospital','Passed'))

    def test_manual_reviews_and_escalation(self):
        a=self.admin.call
        a('site',self.site,201)
        a('review-clock',dict(Hospital=1,Block=2,District=3,State=4),201)
        a('ticket',self.ticket,201)
        a('repairs',self.fix,400)
        signed=dict(fault_id=1,work=True,checks=True,records=True,summary='Repair passed')
        self.tech.call('signoff',signed,201)
        fix=dict(self.fix,review_ids={'1':1},timestamp=datetime.now().isoformat(timespec='minutes'))
        a('repairs',fix,400)
        with closing(connect(self.path)) as db,db:
            db.execute("UPDATE review_board SET entered=datetime('now','localtime','-4 hours')")
        case=a('oversight')['cases'][0]
        self.assertTrue(case['overdue'])
        self.assertEqual(case['attention'],'District')
        self.assertEqual(case['stage'],'Hospital')
        staff=[self.admin]+[self.officer(level,0) for level in ['Block','District','State']]
        for client,level in zip(staff,regional_review.LEVELS):
            payload=dict(id=case['id'],stage=level,decision='Approve',reason='Checked')
            self.tech.call('regional-review',payload,400)
            client.call('regional-review',payload,201)
            client.call('regional-review',payload,400)
        self.assertFalse(a('dashboard')['faults'][0]['closed'])
        a('repairs',fix,201)
        self.assertEqual(len(a('oversight')['cases'][0]['history']),5)

    def test_disposal_and_district_boundaries(self):
        a=self.admin.call
        a('site',self.site,201)
        a('branch',dict(name='Elsewhere'),201)
        self.branch(1).call('site',dict(self.site,district='Kota'),201)
        district=self.officer('District',0)
        other=self.officer('District',1)
        rec=dict(equipment_id=1,stage='Proposed',note='Technician record')
        a('lifecycle',rec,400)
        self.tech.call('lifecycle',rec,201)
        a('lifecycle',dict(rec,stage='Committee approval',file=PROOF),201)
        auction=dict(rec,stage='Auction',cost='1')
        a('lifecycle',auction,400)
        self.assertEqual(other.call('oversight')['cases'],[])
        vote=dict(id=1,stage='District',decision='Approve',reason='Approved by district')
        other.call('regional-review',vote,400)
        district.call('regional-review',vote,201)
        a('lifecycle',auction,201)
        a('lifecycle',dict(rec,stage='Disposed'),400)
        a('lifecycle',dict(rec,stage='Disposed',file=PROOF),201)
        self.assertEqual(len(a('dashboard')['retired']),1)

    def test_loan_dispatch_custody_and_return(self):
        a=self.admin.call
        a('branch',dict(name='Satellite'),201)
        b=self.branch(1).call
        code=a('dashboard')['equipment'][0]['label_code']
        b('loan',dict(action='Request',lender=0,due=self.today,request='Monitor'),201)
        self.tech.call('loan',dict(action='Approve',id=1,equipment_id=1),403)
        a('loan',dict(action='Approve',id=1,equipment_id=1),201)
        a('loan',dict(action='Dispatch',id=1,code='bad'),400)
        a('loan',dict(action='Dispatch',id=1,code=code),201)
        a('loan',dict(action='Receive',id=1,code=code),400)
        a('retire',dict(equipment_id=1),400)
        self.assertTrue(b('dashboard')['quality']['loans'][0]['reminder'])
        self.assertNotIn('label',b('dashboard')['quality']['loans'][0])
        for action in ['Receive','Send back']:
            b('loan',dict(action=action,id=1,code=code),201)
        a('loan',dict(action='Confirm return',id=1,code=code),201)
        self.assertIsNone(a('dashboard')['equipment'][0]['loan'])
        self.assertFalse(b('dashboard')['quality']['loans'][0]['reminder'])

    def test_audit_freezes_discrepancies(self):
        a=self.admin.call
        year=date.today().year
        a('stocktake',dict(year=year,action='Start'),201)
        code=a('dashboard')['equipment'][0]['label_code']
        scan=dict(action='Scan',code=code,location='West',year=year)
        a('stocktake',scan,201)
        a('stocktake',scan,400)
        a('stocktake',dict(year=year,action='Close',missing=1,report='Mismatch'),400)
        a('stocktake',dict(year=year,action='Close',missing=0,report='Mismatch'),201)
        initialize(self.path,False)
        item=a('dashboard')['quality']['items'][0]
        self.assertEqual((item['expected'],item['actual']),('East','West'))
        a('stocktake',scan,400)

    def test_mandatory_service_proof_is_atomic(self):
        a=self.tech.call
        a('maintenance',dict(action='save',equipment_id=1,due_on=self.today,remind_days=0,verified=True),201)
        service=dict(action='complete',equipment_id=1,completed_on=self.today,plan_id=1)
        a('maintenance',service,400)
        service.update(checklist=a('dashboard')['quality']['checks'])
        a('maintenance',dict(service,proof='bad'),400)
        self.assertFalse(a('dashboard')['equipment'][0]['services'])
        a('maintenance',dict(service,proof=PROOF),201)
        self.assertTrue(a('dashboard')['equipment'][0]['services'][0]['proof'])

    def test_repeat_diagnosis_and_rating(self):
        a=self.admin.call
        a('ticket',self.ticket,201)
        rating=dict(id=1,department='ICU',rating=10,note='Responsive')
        a('feedback',rating,400)
        a('repairs',self.fix,201)
        a('feedback',dict(rating,rating=11),400)
        a('feedback',rating,201)
        a('feedback',rating,400)
        a('ticket',dict(self.ticket,timestamp='2025-04-15T08:00'),201)
        self.assertEqual(a('dashboard')['quality']['investigations'][0]['prior'],1)
        self.tech.call('investigate',dict(id=2,note='Cable replaced'),201)
        a('investigate',dict(id=2,note='Overwrite'),400)

    @patch('intelligence.summarize',return_value='Estimate')
    def test_local_costs_and_cloud_consent(self,cloud):
        a=self.admin.call
        data=dict(analysis='replacement',equipment_id=1,price='5000',quote='700')
        preview=a('summary',data)['preview']
        self.assertEqual(preview['forecast_percent'],14)
        a('summary',dict(data,confirm=True,preview=preview),400)
        cloud.assert_not_called()
        with patch('intelligence.ai_enabled',return_value=True):
            a('summary',dict(data,quote='800',confirm=True,preview=preview),400)
            a('summary',dict(data,confirm=True,preview=preview))
        cloud.assert_called_once_with(preview)
        self.assertNotIn('equipment_id',preview)

    def test_weighted_rank_and_ties(self):
        def score(met,total):
            return dict(met=met,total=total)
        sites=[dict(district=name,score=score(m,t),prior=score(0,0)) for name,m,t in
               [('Jaipur',1,1),('Jaipur',0,9),('Kota',1,10),('Baran',0,0)]]
        rows=regional_review.district_ranks(sites,'2025-01')
        self.assertEqual([r['rank'] for r in rows],[1,1,None])
        self.assertEqual(rows[0]['rate'],10)
