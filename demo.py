"""Fictional records for the first run, positioned relative to today's date."""
from datetime import datetime, time, timedelta


def seed(db, now):
    # Manufacturer and model let the Recalls page check each device. The suction unit is left
    # blank on purpose so the page can show how to complete missing details.
    devices = [
        ('IMG-001', 'Ultrasound system', 'Imaging', 'Siemens', 'ACUSON Juniper'),
        ('STR-002', 'Steam sterilizer', 'Sterilization', 'Getinge', 'GSS67H'),
        ('MON-003', 'Patient monitor', 'Observation', 'Philips', 'IntelliVue MX450'),
        ('ECG-004', 'ECG machine', 'Cardiology', 'BPL', 'Cardiart 9108'),
        ('INF-005', 'Infusion pump', 'Treatment', 'B. Braun', 'Infusomat Space'),
        ('CEN-006', 'Centrifuge', 'Laboratory', 'Remi', 'R-8C'),
        ('OXI-007', 'Pulse oximeter', 'Triage', 'Masimo', 'Rad-97'),
        ('SUC-008', 'Suction unit', 'Treatment', '', ''),
    ]
    db.executemany('INSERT INTO equipment(asset_tag,name,location,manufacturer,model) VALUES(?,?,?,?,?)', devices)
    day = now.date()
    weekdays = []
    while len(weekdays) < 8:
        day -= timedelta(days=1)
        if day.weekday() < 5:
            weekdays.append(day)

    def stamp(index, hour):
        return datetime.combine(weekdays[index], time(hour)).isoformat(timespec='minutes')

    # The second ultrasound report overlaps the first.
    examples = [
        (1, 5, 10, 'Image intermittently freezes', 3, 12, 'Replaced signal board'),
        (1, 4, 9, 'Probe connection intermittent', 4, 14, 'Repaired connector'),
        (2, 1, 13, 'Cycle pressure unstable', None, None, None),
        (3, 2, 10, 'Display flickers at startup', 2, 16, 'Installed display cable'),
        (4, 1, 9, 'Lead signal dropout', 1, 13, 'Replaced lead set'),
        (5, 0, 15, 'Keypad intermittently unresponsive', None, None, None),
        (6, 3, 10, 'Rotor latch sticking', 3, 13, 'Adjusted latch'),
    ]
    for device, day_no, hour, detail, end_day, end_hour, note in examples:
        fault = db.execute('INSERT INTO faults(equipment_id,started_at,description) VALUES(?,?,?)',
                           (device, stamp(day_no, hour), detail)).lastrowid
        if end_day is not None:
            db.execute('INSERT INTO repairs(fault_id,occurred_at,kind,note) VALUES(?,?,?,?)',
                       (fault, stamp(end_day, end_hour), 'restored', note))
        elif device == 2:
            db.execute('INSERT INTO repairs(fault_id,occurred_at,kind,note) VALUES(?,?,?,?)',
                       (fault, stamp(0, 10), 'progress', 'Replacement valve ordered'))

    # Fictional examples only. Existing workspaces receive no invented service dates.
    db.executemany('''INSERT INTO service_plans(equipment_id,due_on,repeat_days,remind_days)
                      VALUES(?,?,?,7)''',
                   [(device, (now.date() + timedelta(days=offset)).isoformat(), interval)
                    for device, offset, interval in [(1, -2, 90), (4, 3, 60), (7, 24, None)]])
