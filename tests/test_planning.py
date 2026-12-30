"""Integration checks using isolated SQLite sessions for each role."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import date, datetime, timedelta

from app import connect, dashboard, initialize
from support import signed_in_app
from test_workspace import Base, Client


class PlanningTests(Base):
    def setUp(self):
        super().setUp()
        self.admin=Client(signed_in_app(self.path))
        self.tech=Client(signed_in_app(self.path,role='Technician'))
        self.reader=Client(signed_in_app(self.path,role='Viewer'))
        self.admin.call('equipment',dict(name='Monitor',asset_tag='A',location='West'),201)
        self.tomorrow=(date.today()+timedelta(days=1)).isoformat()

    def fault(self,stamp='2024-04-01T09:00',**fields):
        self.tech.call('faults',dict(equipment_id=1,timestamp=stamp,note='Screen blank',**fields),201)

    def restore(self,fid,stamp='2024-04-01T12:00'):
        self.admin.call('repairs',dict(fault_id=fid,kind='restored',timestamp=stamp,note='Done'),201)

    def test_handover_atomic_and_acknowledgement_personal(self):
        self.fault()
        hand=dict(fault_id=1,recipient=2,blocker='Fuse',next_step='Fit new fuse')
        self.admin.call('handover',dict(hand,next_step=' '),400)
        self.admin.call('handover',hand,201)
        self.admin.call('handover',hand,400)
        board=self.tech.call('dashboard')
        self.assertEqual(board['faults'][0]['owner'],2)
        self.assertEqual(board['plan']['handovers'][0]['blocker'],'Fuse')
        self.assertEqual(len(board['plan']['alerts']),1)
        self.assertFalse(self.admin.call('dashboard')['plan']['alerts'])
        self.admin.call('ack',dict(id=1),400)
        self.tech.call('ack',dict(id=1),201)
        self.tech.call('ack',dict(id=1),400)
        self.assertTrue(self.admin.call('dashboard')['plan']['handovers'][0]['acknowledged'])

    def test_personal_mentions_snooze_and_read(self):
        self.tech.call('mention',dict(recipient=3,message='Check service dates'),201)
        self.tech.call('alert',dict(id=1,action='read'),400)
        self.reader.call('alert',dict(id=1,action='snooze'),201)
        board=self.reader.call('dashboard')
        self.assertGreater(board['plan']['alerts'][0]['wake'],board['as_of'])
        self.reader.call('alert',dict(id=1,action='read'),201)
        alert=self.reader.call('dashboard')['plan']['alerts'][0]
        self.assertTrue(alert['seen'])
        self.assertIsNone(alert['wake'])
        self.reader.call('alert',dict(id=1,action='unread'),201)
        self.assertFalse(self.reader.call('dashboard')['plan']['alerts'][0]['seen'])

    def test_role_limits(self):
        for route in ('lead','room','order','receive'):
            self.tech.call(route,{},403)
        for route in ('book','cancel-slot','mention','handover','ack','transfer','reserve',
                      'cause','purchase','quote','lead','room','order','receive'):
            self.reader.call(route,{},403)

    def test_asset_and_staff_conflicts_and_adjacent_slots(self):
        self.fault()
        t=self.tomorrow
        slot=dict(title='Check connections',start=t+'T10:00',end=t+'T11:00')
        self.admin.call('book',dict(slot,fault_id=1,technician=2),201)
        self.tech.call('book',dict(slot,technician=2),400)
        self.tech.call('book',dict(slot,equipment_id=1,start=t+'T10:59'),400)
        self.tech.call('book',dict(slot,equipment_id=1,start=t+'T11:00',end=t+'T11:30'),201)
        self.tech.call('cancel-slot',dict(id=1),201)
        self.tech.call('book',dict(slot,equipment_id=1),201)
        self.assertEqual(len(self.admin.call('dashboard')['plan']['slots']),2)

    def test_concurrent_device_booking_and_retirement(self):
        slot=dict(title='Round',equipment_id=1,start=self.tomorrow+'T10:00',end=self.tomorrow+'T11:00')

        def reserve(client):
            try:
                client.call('book',slot,201)
            except AssertionError:
                if client.status!=400:
                    raise
            return client.status
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(reserve,(self.tech,self.admin))),[201,400])
        self.admin.call('retire',dict(equipment_id=1),400)
        self.admin.call('cancel-slot',dict(id=1),201)
        self.admin.call('retire',dict(equipment_id=1),201)
        self.tech.call('book',slot,400)

    def test_mapping_and_custody(self):
        cell=dict(floor='Ground',name='West',x=2,y=1)
        self.admin.call('room',cell,201)
        self.admin.call('room',dict(cell,name='East'),400)
        self.admin.call('room',dict(cell,name='East',x=3),201)
        self.admin.call('room',dict(cell,floor='Unmapped'),400)
        snapshot=self.admin.call('dashboard')
        self.assertEqual(len(snapshot['plan']['rooms']),2)
        move=dict(kind='Checkout',equipment_id=1,code=snapshot['equipment'][0]['label_code'],
                  origin='West',destination='East',custodian='Shift lead')
        self.tech.call('transfer',dict(move,code='wrong'),400)
        self.tech.call('transfer',move,201)
        self.tech.call('transfer',move,400)
        edit=dict(equipment_id=1,name='Monitor',asset_tag='A',location='North')
        self.admin.call('equipment/edit',edit,400)
        self.admin.call('retire',dict(equipment_id=1),400)
        self.tech.call('transfer',dict(move,kind='Return',previous=1,origin='East'),201)
        self.assertEqual(self.admin.call('dashboard')['equipment'][0]['location'],'West')
        self.tech.call('transfer',dict(move,kind='Transfer',previous=2),201)
        self.admin.call('equipment/edit',edit,201)
        device=self.admin.call('dashboard')['equipment'][0]
        self.assertEqual(device['location'],'North')
        self.assertEqual([x['kind'] for x in device['transfers']],['Transfer','Transfer','Return','Checkout'])

    def test_cause_overlap_and_repeat_only_after_restoration(self):
        self.fault(cause='Power')
        self.fault('2024-04-01T10:00',cause='power')
        self.restore(1)
        self.restore(2,'2024-04-01T13:00')
        self.fault('2024-04-02T10:00')
        self.admin.call('cause',dict(fault_id=3,cause='Power'),201)
        self.restore(3,'2024-04-02T11:00')
        with closing(connect(self.path)) as db:
            report=dashboard(db,30,datetime(2024,4,3,13))
        row=report['plan']['causes'][0]
        self.assertEqual((row['reports'],row['repeats'],row['minutes']),(3,1,300))
        self.assertEqual([f['id'] for f in report['faults'] if f['repeat']],[3])

    def test_hold_protection_issue_release_and_forecast(self):
        self.fault()
        self.fault()
        self.admin.call('parts',dict(name='Fuse',sku='F',quantity=5,minimum=3),201)
        held=dict(part_id=1,fault_id=1,quantity=4)
        self.tech.call('reserve',held,201)
        self.tech.call('reserve',dict(held,quantity=6),400)
        self.tech.call('stock',dict(held,fault_id=2,quantity=2),400)
        self.tech.call('stock',dict(held,quantity=3),201)
        self.admin.call('lead',dict(part_id=1,days=60),201)
        p=self.admin.call('dashboard')['shop']['parts'][0]
        self.assertEqual((p['quantity'],p['reserved'],p['free'],p['used'],p['forecast'],p['reorder']),(2,1,1,3,2,4))
        self.restore(1)
        self.assertFalse(self.admin.call('dashboard')['plan']['holds'])

    def test_purchase_quote_scope_and_single_receipt(self):
        self.fault()
        self.admin.call('parts',dict(name='Fuse',sku='F',quantity=1,minimum=5),201)
        for qty in (3,9):
            self.tech.call('purchase',dict(part_id=1,fault_id=1,quantity=qty),201)
        self.tech.call('quote',dict(id=1,supplier='Vendor A',amount='10.25',lead=4),201)
        self.tech.call('quote',dict(id=1,supplier='Vendor B',amount='9.00',lead=8),201)
        order=dict(id=1,quote_id=2,decision='approve',eta=self.tomorrow)
        self.admin.call('order',dict(order,id=2),400)
        self.admin.call('order',dict(id=2,decision='reject'),201)
        self.admin.call('receive',dict(id=2),400)
        self.admin.call('order',order,201)
        self.admin.call('order',order,400)
        board=self.tech.call('dashboard')
        self.assertEqual(board['plan']['purchases'][1]['quotes'][0]['paise'],900)
        p=board['shop']['parts'][0]
        self.assertEqual((p['incoming'],p['reorder'],p['lead']),(3,1,8))
        self.admin.call('receive',dict(id=1),201)
        self.admin.call('receive',dict(id=1),400)
        p=self.admin.call('dashboard')['shop']['parts'][0]
        self.assertEqual((p['quantity'],p['incoming']),(4,0))

    def test_legacy_region_requires_india_selection(self):
        with closing(connect(self.path)) as db, db:
            db.execute("INSERT OR REPLACE INTO workspace_info VALUES('country','US')")
        initialize(self.path,False)
        self.assertIsNone(self.admin.call('dashboard')['country'])
        self.admin.call('settings',dict(country='US'),400)
        self.admin.call('settings',dict(country='IN'),201)
        self.assertEqual(self.admin.call('dashboard')['country'],'IN')
        self.assertEqual(self.admin.call('dashboard')['equipment'][0]['asset_tag'],'A')
