"""Device-level downtime reports and reviewed external submissions."""
import csv
from io import StringIO
from support import signed_in_app
from test_workspace import Base,Client


class DeviceIntake(Base):
    def setUp(self):
        super().setUp()
        self.admin=Client(signed_in_app(self.path))
        self.tech=Client(signed_in_app(self.path,role='Technician'))
        self.viewer=Client(signed_in_app(self.path,role='Viewer'))
        self.admin.call('equipment',dict(name='Pump & stand',asset_tag='AS 1',location='Surgery'),201)
        self.asset=self.admin.call('dashboard')['equipment'][0]
        self.payload=dict(equipment_id=1,caller='Department A',timestamp='2025-06-08T19:05',
            note='Alarm, error 500',priority='High',impact='Service delayed',estimate=90,
            required_by='2025-06-09T08:00',checks='No action')
        self.template=('https://docs.google.com/forms/d/e/example/viewform?usp=pp_url&'
                       'entry.12=RELAY_TAG&entry.13=RELAY_LABEL&entry.15=RELAY_DEVICE&entry.16=RELAY_HOSPITAL')

    def csv(self,**edits):
        item={'Timestamp':'6/8/2025','Hospital':'Primary hospital','Asset tag':'AS 1',
              'Label code':self.asset['label_code'],'Device name':'Pump & stand','Reported by':'Department A',
              'Issue details':'Alarm, error 500\nDisplay blank','Priority':'High','Service impact':'Backup in use',
              'Downtime date':'2025-06-08','Downtime time':'19:05','Needed by date':'2025-06-09',
              'Needed by time':'08:00','Estimated repair minutes':'90','Checks already tried':'None'}
        item.update(edits)
        out=StringIO()
        writer=csv.DictWriter(out,fieldnames=list(item))
        writer.writeheader()
        writer.writerow(item)
        return out.getvalue()

    def test_templates_and_scope(self):
        url=self.template
        self.tech.call('form-settings',dict(url=url),403)
        for bad in (url.replace('docs.google.com','docs.google.com.example.org'),url.replace('RELAY_TAG','tag'),
                    url.replace('viewform','edit'),url.replace('entry.13','entry.12')):
            self.admin.call('form-settings',dict(url=bad),400)
        self.admin.call('form-settings',dict(url=url),201)
        self.assertEqual(self.tech.call('dashboard')['intake']['url'],url)
        self.admin.call('branch',dict(name='North'),201)
        board=self.admin.call('dashboard',headers={'PATH_INFO':'/b1/api/dashboard'})
        self.assertEqual(board['intake']['url'],'')
        self.admin.call('form-settings',dict(url=''),201)
        self.assertEqual(self.tech.call('dashboard')['intake']['url'],'')

    def test_issue_details_and_timing(self):
        self.viewer.call('device-issue',self.payload,403)
        for bad in (dict(estimate=-1),dict(required_by='2025-06-07T11:00'),dict(timestamp='2025-02-30T21:00'),
                    dict(timestamp='2099-01-01T00:00',required_by='2099-01-02T00:00'),dict(impact='unknown')):
            self.tech.call('device-issue',dict(self.payload,**bad),400)
        self.tech.call('device-issue',self.payload,201)
        board=self.admin.call('dashboard')
        self.assertEqual(len(board['faults']),1)
        self.assertEqual(board['faults'][0]['started_at'],self.payload['timestamp'])
        self.assertEqual(board['intake']['details'][0]['required_by'],self.payload['required_by'])
        self.assertEqual(board['intake']['details'][0]['estimate'],90)

    def test_google_response_review_is_required_and_idempotent(self):
        csv_data=self.csv()
        self.tech.call('responses',dict(csv=csv_data),403)
        a=self.admin.call
        report=a('responses',dict(csv=csv_data),201)
        self.assertFalse(a('dashboard')['faults'])
        key=report['rows'][0]['key']
        a('responses',dict(csv=csv_data,key='wrong'),400)
        a('responses',dict(csv=csv_data,key=key),201)
        a('responses',dict(csv=csv_data,key=key),400)
        self.assertIn('error',a('responses',dict(csv=csv_data),201)['rows'][0])
        board=a('dashboard')
        self.assertEqual(board['counts']['unavailable'],1)
        self.assertEqual(board['field']['helpdesk'][0]['channel'],'Google Forms')
        self.assertEqual(board['faults'][0]['description'],'Alarm, error 500\nDisplay blank')

    def test_reject_foreign_invalid_and_retired_rows(self):
        for k,v in [('Hospital','North'),('Asset tag','M2'),('Device name','Other'),
                    ('Label code','abcdefabcdef'),('Downtime time','25:12'),('Needed by date','2025-06-01')]:
            r=self.admin.call('responses',dict(csv=self.csv(**{k:v})),201)
            self.assertIn('error',r['rows'][0])
        key=self.admin.call('responses',dict(csv=self.csv()),201)['rows'][0]['key']
        self.admin.call('retire',dict(equipment_id=1),201)
        self.admin.call('responses',dict(csv=self.csv(),key=key),400)
        self.assertFalse(self.admin.call('dashboard')['faults'])
