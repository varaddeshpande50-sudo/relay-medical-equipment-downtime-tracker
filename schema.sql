PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS workspace_info (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS equipment (
    id INTEGER PRIMARY KEY,
    asset_tag TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    location TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS faults (
    id INTEGER PRIMARY KEY,
    equipment_id INTEGER NOT NULL REFERENCES equipment(id),
    started_at TEXT NOT NULL,
    description TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS repairs (
    id INTEGER PRIMARY KEY,
    fault_id INTEGER NOT NULL REFERENCES faults(id),
    occurred_at TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('progress', 'restored')),
    note TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_restoration
    ON repairs(fault_id) WHERE kind = 'restored';
CREATE INDEX IF NOT EXISTS repairs_by_fault ON repairs(fault_id, occurred_at);

CREATE TABLE IF NOT EXISTS time_corrections (
    id INTEGER PRIMARY KEY,
    fault_id INTEGER NOT NULL REFERENCES faults(id),
    repair_id INTEGER REFERENCES repairs(id),
    old_time TEXT NOT NULL,
    new_time TEXT NOT NULL,
    reason TEXT NOT NULL,
    changed_at TEXT NOT NULL
);

-- Recall notices the clinic records itself (CDSCO alerts, manufacturer field safety notices, ...).
CREATE TABLE IF NOT EXISTS recall_notices (
    id INTEGER PRIMARY KEY,
    source TEXT NOT NULL,
    reference TEXT NOT NULL DEFAULT '',
    manufacturer TEXT NOT NULL,
    product TEXT NOT NULL,
    models TEXT NOT NULL DEFAULT '',
    lots TEXT NOT NULL DEFAULT '',
    classification TEXT NOT NULL CHECK(classification IN ('Class I', 'Class II', 'Class III')),
    issued_on TEXT NOT NULL,
    action TEXT NOT NULL DEFAULT '',
    url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);

-- A staff decision on whether one recall (FDA:<number> or NOTICE:<id>) affects one device.
CREATE TABLE IF NOT EXISTS recall_reviews (
    id INTEGER PRIMARY KEY,
    source_key TEXT NOT NULL,
    equipment_id INTEGER NOT NULL REFERENCES equipment(id),
    decision TEXT NOT NULL CHECK(decision IN ('affected', 'not_affected')),
    note TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    fault_id INTEGER REFERENCES faults(id),
    reviewed_at TEXT NOT NULL,
    UNIQUE(source_key, equipment_id)
);

-- A label stays with one asset, even if a different database reuses its numeric ID.
CREATE TABLE IF NOT EXISTS equipment_labels (
    equipment_id INTEGER PRIMARY KEY REFERENCES equipment(id) ON DELETE CASCADE,
    code TEXT NOT NULL UNIQUE DEFAULT (lower(hex(randomblob(6))))
);
CREATE TRIGGER IF NOT EXISTS assign_equipment_label AFTER INSERT ON equipment
BEGIN
    INSERT INTO equipment_labels(equipment_id) VALUES(NEW.id);
END;
INSERT INTO equipment_labels(equipment_id)
    SELECT id FROM equipment WHERE id NOT IN (SELECT equipment_id FROM equipment_labels);

-- Replace a plan on edit so a stale form cannot complete its replacement.
CREATE TABLE IF NOT EXISTS service_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    equipment_id INTEGER NOT NULL UNIQUE REFERENCES equipment(id),
    due_on TEXT NOT NULL,
    repeat_days INTEGER CHECK(repeat_days BETWEEN 1 AND 3650),
    remind_days INTEGER NOT NULL CHECK(remind_days BETWEEN 0 AND 365)
);
CREATE TABLE IF NOT EXISTS service_history (
    id INTEGER PRIMARY KEY,
    equipment_id INTEGER NOT NULL REFERENCES equipment(id),
    due_on TEXT NOT NULL,
    completed_on TEXT NOT NULL,
    note TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS holidays (
    day TEXT PRIMARY KEY, name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS recall_faults (
    source_key TEXT NOT NULL, equipment_id INTEGER NOT NULL REFERENCES equipment(id),
    fault_id INTEGER NOT NULL REFERENCES faults(id),
    PRIMARY KEY(source_key,equipment_id)
);
INSERT OR IGNORE INTO recall_faults SELECT source_key,equipment_id,fault_id FROM recall_reviews
    WHERE fault_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('Admin','Technician','Viewer')),
    enabled INTEGER NOT NULL DEFAULT 1,
    password TEXT,
    google_sub TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS phone_passes (
    label TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
    pin_hash TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit (
    id INTEGER PRIMARY KEY,
    actor INTEGER NOT NULL REFERENCES users(id),
    action TEXT NOT NULL, target TEXT NOT NULL,
    stamp TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

-- The original weekly_shifts setting remains the baseline before the first change.
CREATE TABLE IF NOT EXISTS clinic_hours (
    effective_on TEXT PRIMARY KEY,
    week TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fault_owners (
    fault_id INTEGER PRIMARY KEY REFERENCES faults(id),
    user_id INTEGER NOT NULL REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS coverage (
    equipment_id INTEGER PRIMARY KEY REFERENCES equipment(id),
    vendor TEXT NOT NULL,
    contact TEXT NOT NULL,
    contract TEXT NOT NULL,
    warranty_end TEXT,
    contract_end TEXT
);
CREATE TABLE IF NOT EXISTS repair_costs (
    repair_id INTEGER PRIMARY KEY REFERENCES repairs(id),
    paise INTEGER NOT NULL CHECK(paise >= 0)
);
CREATE TABLE IF NOT EXISTS escalations (
    fault_id INTEGER NOT NULL REFERENCES faults(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    sent_at TEXT,
    retry_after TEXT,
    PRIMARY KEY(fault_id,user_id)
);

CREATE TABLE IF NOT EXISTS stores (
    id INTEGER PRIMARY KEY, sku TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity>=0), minimum INTEGER NOT NULL CHECK(minimum>=0)
);
CREATE TABLE IF NOT EXISTS movements (
    id INTEGER PRIMARY KEY, part_id INTEGER NOT NULL REFERENCES stores(id),
    fault_id INTEGER REFERENCES faults(id), delta INTEGER NOT NULL, actor INTEGER NOT NULL REFERENCES users(id),
    stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY, equipment_id INTEGER NOT NULL REFERENCES equipment(id),
    fault_id INTEGER REFERENCES faults(id), category TEXT NOT NULL, mime TEXT NOT NULL,
    payload BLOB NOT NULL, author INTEGER NOT NULL REFERENCES users(id),
    stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS calibrations (
    id INTEGER PRIMARY KEY, equipment_id INTEGER NOT NULL REFERENCES equipment(id),
    completed TEXT, due TEXT NOT NULL, reminder INTEGER NOT NULL,
    certificate INTEGER REFERENCES documents(id), note TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS asset_profiles (
    equipment_id INTEGER PRIMARY KEY REFERENCES equipment(id), department TEXT NOT NULL,
    purchased TEXT, paid INTEGER, replacement INTEGER, guide TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS work_stages (
    fault_id INTEGER PRIMARY KEY REFERENCES faults(id), stage TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS signoffs (
    id INTEGER PRIMARY KEY, fault_id INTEGER NOT NULL REFERENCES faults(id),
    technician INTEGER NOT NULL REFERENCES users(id), summary TEXT NOT NULL,
    submitted TEXT NOT NULL DEFAULT(datetime('now','localtime')),
    decision TEXT, reviewer INTEGER REFERENCES users(id), reason TEXT, reviewed TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS pending_review ON signoffs(fault_id) WHERE decision IS NULL;
CREATE TABLE IF NOT EXISTS offline_submissions (
    actor INTEGER NOT NULL REFERENCES users(id), reference TEXT NOT NULL,
    PRIMARY KEY (actor,reference)
);
-- Shift continuity, scheduling and asset custody
CREATE TABLE IF NOT EXISTS handovers (
    id INTEGER PRIMARY KEY, fault_id INTEGER NOT NULL REFERENCES faults,
    sender INTEGER NOT NULL REFERENCES users, recipient INTEGER NOT NULL REFERENCES users,
    blocker TEXT NOT NULL, next_step TEXT NOT NULL, acknowledged TEXT,
    stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY, recipient INTEGER NOT NULL REFERENCES users,
    message TEXT NOT NULL, page TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, wake TEXT,
    stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS alerts_by_user ON alerts(recipient,id);
CREATE TABLE IF NOT EXISTS calendar_slots (
    id INTEGER PRIMARY KEY, equipment_id INTEGER REFERENCES equipment,
    technician INTEGER REFERENCES users, creator INTEGER NOT NULL REFERENCES users,
    fault_id INTEGER REFERENCES faults, start TEXT NOT NULL, end TEXT NOT NULL,
    title TEXT NOT NULL, cancelled_by INTEGER REFERENCES users, CHECK(start<end)
);
CREATE INDEX IF NOT EXISTS slots_by_device ON calendar_slots(equipment_id,start,end);
CREATE INDEX IF NOT EXISTS slots_by_staff ON calendar_slots(technician,start,end);
CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY, floor TEXT NOT NULL COLLATE NOCASE, name TEXT UNIQUE NOT NULL COLLATE NOCASE,
    x INTEGER NOT NULL,y INTEGER NOT NULL, UNIQUE(floor,x,y)
);
CREATE TABLE IF NOT EXISTS transfers (
    id INTEGER PRIMARY KEY, equipment_id INTEGER NOT NULL REFERENCES equipment, kind TEXT NOT NULL,
    origin TEXT NOT NULL, destination TEXT NOT NULL, custodian TEXT NOT NULL,
    actor INTEGER NOT NULL REFERENCES users, stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS causes (
    fault_id INTEGER PRIMARY KEY REFERENCES faults, cause TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lead_times (
    part_id INTEGER PRIMARY KEY REFERENCES stores, days INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS holds (
    part_id INTEGER NOT NULL REFERENCES stores, fault_id INTEGER NOT NULL REFERENCES faults,
    quantity INTEGER NOT NULL CHECK(quantity>0), PRIMARY KEY(part_id,fault_id)
);
CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY, part_id INTEGER NOT NULL REFERENCES stores,
    fault_id INTEGER REFERENCES faults, quantity INTEGER NOT NULL, creator INTEGER NOT NULL REFERENCES users,
    state TEXT NOT NULL DEFAULT 'Requested', selected INTEGER, eta TEXT,
    approver INTEGER REFERENCES users, received TEXT,
    stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY, purchase_id INTEGER NOT NULL REFERENCES purchases,
    supplier TEXT NOT NULL, paise INTEGER NOT NULL, lead INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS release_on_restore AFTER INSERT ON repairs WHEN NEW.kind='restored'
BEGIN
  DELETE FROM holds WHERE fault_id=NEW.fault_id;
END;

-- Hospital directory and branch-local permissions
CREATE TABLE IF NOT EXISTS branches (
    id INTEGER PRIMARY KEY CHECK(id BETWEEN 1 AND 9999),
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
);
CREATE TABLE IF NOT EXISTS supervisor (
    id INTEGER PRIMARY KEY CHECK(id=1), account INTEGER UNIQUE REFERENCES users
);
INSERT OR IGNORE INTO supervisor SELECT 1,id FROM users WHERE enabled AND role='Admin' ORDER BY id LIMIT 1;
CREATE TRIGGER IF NOT EXISTS first_supervisor AFTER INSERT ON users WHEN NEW.role='Admin'
BEGIN
    INSERT OR IGNORE INTO supervisor VALUES(1,NEW.id);
END;
CREATE TABLE IF NOT EXISTS vendors (account INTEGER PRIMARY KEY REFERENCES users);
CREATE TABLE IF NOT EXISTS expertise (account INTEGER PRIMARY KEY REFERENCES users, skills TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS work_orders (
    id INTEGER PRIMARY KEY, fault_id INTEGER NOT NULL REFERENCES faults, scope TEXT NOT NULL,
    vendor INTEGER REFERENCES vendors, creator INTEGER NOT NULL REFERENCES users,
    created TEXT NOT NULL DEFAULT(datetime('now','localtime')), state TEXT NOT NULL DEFAULT 'Draft',
    approved_by INTEGER REFERENCES users, approved_at TEXT, signed_by INTEGER REFERENCES users,
    signed_at TEXT, completion TEXT, closed_by INTEGER REFERENCES users, closed_at TEXT
);
CREATE TABLE IF NOT EXISTS work_notes (
    id INTEGER PRIMARY KEY, work_id INTEGER NOT NULL REFERENCES work_orders,
    actor INTEGER NOT NULL REFERENCES users, note TEXT NOT NULL, stamp TEXT DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS budgets (
    department TEXT COLLATE NOCASE NOT NULL, year INTEGER NOT NULL, paise INTEGER NOT NULL,
    PRIMARY KEY(department,year)
);
CREATE TABLE IF NOT EXISTS ladder (
    level INTEGER PRIMARY KEY, hours INTEGER NOT NULL, recipient INTEGER REFERENCES users
);
CREATE TABLE IF NOT EXISTS ladder_log (
    fault_id INTEGER REFERENCES faults, level INTEGER, recipient INTEGER REFERENCES users,
    stamp TEXT DEFAULT(datetime('now','localtime')), PRIMARY KEY(fault_id,level,recipient)
);

-- Receipt dates are explicit. Older records have no assumed receipt date.
CREATE TABLE IF NOT EXISTS inventory_checks (
    equipment_id INTEGER PRIMARY KEY REFERENCES equipment,
    received TEXT NOT NULL, recorded_by INTEGER NOT NULL REFERENCES users,
    verified TEXT, verifier INTEGER REFERENCES users,
    CHECK((verified IS NULL AND verifier IS NULL) OR
          (verified IS NOT NULL AND verifier IS NOT NULL AND date(verified)>=received))
);
CREATE TABLE IF NOT EXISTS work_returns (
    id INTEGER PRIMARY KEY, work_id INTEGER NOT NULL REFERENCES work_orders,
    signer INTEGER NOT NULL REFERENCES users, signed_at TEXT NOT NULL, completion TEXT NOT NULL,
    reviewer INTEGER NOT NULL REFERENCES users, reason TEXT NOT NULL,
    returned_at TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS work_ratings (
    work_id INTEGER PRIMARY KEY REFERENCES work_orders,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 10)
);

-- Hospital-local commissioning, inspections and contract history.
CREATE TABLE IF NOT EXISTS asset_events (
    id INTEGER PRIMARY KEY, equipment_id INTEGER NOT NULL REFERENCES equipment,
    stage TEXT NOT NULL, note TEXT NOT NULL, actor INTEGER NOT NULL REFERENCES users,
    document INTEGER REFERENCES documents, stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE INDEX IF NOT EXISTS event_history ON asset_events(equipment_id,id);
CREATE TABLE IF NOT EXISTS forecasts (
    id INTEGER PRIMARY KEY, department TEXT NOT NULL, kind TEXT NOT NULL, volume INTEGER NOT NULL,
    capacity INTEGER NOT NULL, growth INTEGER NOT NULL, actor INTEGER REFERENCES users,
    stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
-- Only the primary database acts as the transfer register.
CREATE TABLE IF NOT EXISTS consignments (
    id INTEGER PRIMARY KEY, origin INTEGER NOT NULL, destination INTEGER NOT NULL,
    device INTEGER NOT NULL, snapshot TEXT NOT NULL, state TEXT NOT NULL,
    received INTEGER, reference TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_shipment ON consignments(origin,device)
    WHERE state IN ('Requested','Dispatched');
CREATE TABLE IF NOT EXISTS contracts (
    id INTEGER PRIMARY KEY, vendor INTEGER REFERENCES vendors(account),
    title TEXT NOT NULL, ack INTEGER NOT NULL, attend INTEGER NOT NULL, resolve INTEGER NOT NULL,
    rate INTEGER NOT NULL, cap INTEGER NOT NULL, actor INTEGER NOT NULL REFERENCES users,
    created TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS clocks (
    work_id INTEGER PRIMARY KEY REFERENCES work_orders, contract_id INTEGER NOT NULL REFERENCES contracts,
    acknowledged TEXT, attended TEXT
);
CREATE TABLE IF NOT EXISTS assessments (
    work_id INTEGER PRIMARY KEY REFERENCES clocks, decision TEXT NOT NULL, amount INTEGER NOT NULL,
    reason TEXT NOT NULL, reviewer INTEGER NOT NULL REFERENCES users,
    stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);

-- Field service and purchasing, local to each facility
CREATE TABLE IF NOT EXISTS closure_codes (
    actor INTEGER PRIMARY KEY REFERENCES users, request TEXT NOT NULL, signature TEXT NOT NULL,
    sent INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS helpdesk (
    id INTEGER PRIMARY KEY, fault_id INTEGER UNIQUE NOT NULL REFERENCES faults,
    channel TEXT NOT NULL, caller TEXT NOT NULL, operator INTEGER NOT NULL REFERENCES users,
    stamp TEXT DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS custody (
    id INTEGER PRIMARY KEY, fault_id INTEGER NOT NULL REFERENCES faults,
    equipment_id INTEGER NOT NULL REFERENCES equipment, kind TEXT NOT NULL,
    vendor TEXT NOT NULL, reference TEXT NOT NULL, due TEXT NOT NULL, actor INTEGER REFERENCES users,
    stamp TEXT NOT NULL DEFAULT(datetime('now','localtime')), returned TEXT, receiver INTEGER REFERENCES users,
    receipt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS active_custody ON custody(equipment_id,kind) WHERE returned IS NULL;
CREATE TABLE IF NOT EXISTS utilisation (
    id INTEGER PRIMARY KEY, equipment_id INTEGER REFERENCES equipment, day TEXT NOT NULL,
    minutes INTEGER NOT NULL, capacity INTEGER NOT NULL, cases INTEGER NOT NULL,
    note TEXT NOT NULL, actor INTEGER REFERENCES users, UNIQUE(equipment_id,day)
);
CREATE TABLE IF NOT EXISTS supplies (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, supplier TEXT NOT NULL,
    cost INTEGER NOT NULL, qty INTEGER NOT NULL, due TEXT NOT NULL, reference TEXT UNIQUE COLLATE NOCASE,
    stage TEXT NOT NULL DEFAULT 'Draft', creator INTEGER REFERENCES users,
    stamp TEXT NOT NULL DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS deliveries (
    equipment_id INTEGER PRIMARY KEY REFERENCES equipment, supply INTEGER NOT NULL REFERENCES supplies,
    actor INTEGER REFERENCES users, stamp TEXT DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS renewals (
    id INTEGER PRIMARY KEY, equipment_id INTEGER REFERENCES equipment, previous TEXT NOT NULL,
    contract TEXT NOT NULL, kind TEXT NOT NULL, until_day TEXT NOT NULL, cost INTEGER NOT NULL,
    requested INTEGER REFERENCES users, decision TEXT, reviewer INTEGER REFERENCES users,
    stamp TEXT DEFAULT(datetime('now','localtime'))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_renewal ON renewals(equipment_id) WHERE decision IS NULL;

-- Shared government register lives in the primary database.
CREATE TABLE IF NOT EXISTS facilities (
    hospital INTEGER PRIMARY KEY, district TEXT NOT NULL, block TEXT NOT NULL,
    latitude REAL NOT NULL, longitude REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS officers (
    account INTEGER PRIMARY KEY REFERENCES users, level TEXT NOT NULL, district TEXT NOT NULL, block TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY, hospital INTEGER NOT NULL, district TEXT NOT NULL, block TEXT NOT NULL,
    supplier TEXT NOT NULL COLLATE NOCASE, reference TEXT NOT NULL COLLATE NOCASE,
    source TEXT NOT NULL, amount INTEGER NOT NULL, stage TEXT NOT NULL, submitted TEXT NOT NULL,
    stamp TEXT DEFAULT(datetime('now','localtime')), evidence BLOB NOT NULL, payment TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS billed_once ON invoices(hospital,source) WHERE stage!='Rejected';
CREATE UNIQUE INDEX IF NOT EXISTS unique_invoice ON invoices(hospital,supplier,reference) WHERE stage!='Rejected';
CREATE TABLE IF NOT EXISTS clearances (
    id INTEGER PRIMARY KEY, invoice INTEGER REFERENCES invoices, level TEXT NOT NULL,
    action TEXT NOT NULL, actor TEXT NOT NULL, reason TEXT NOT NULL,
    stamp TEXT DEFAULT(datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS issue_details (
    ticket INTEGER PRIMARY KEY REFERENCES helpdesk, impact TEXT NOT NULL,
    required_by TEXT NOT NULL, estimate INTEGER, checks TEXT NOT NULL,
    response_key TEXT UNIQUE, submitted TEXT
);

-- Enterprise 2.0. Only the primary database owns regional reviews and loans.
CREATE TABLE IF NOT EXISTS review_board (
    id INTEGER PRIMARY KEY, hospital INTEGER NOT NULL, district TEXT NOT NULL, block TEXT NOT NULL,
    kind TEXT NOT NULL, source INTEGER NOT NULL, equipment INTEGER NOT NULL, title TEXT NOT NULL,
    summary TEXT NOT NULL, stage TEXT NOT NULL, limits TEXT NOT NULL, entered TEXT NOT NULL,
    history TEXT NOT NULL, UNIQUE(hospital,kind,source)
);
CREATE TABLE IF NOT EXISTS loans (
    id INTEGER PRIMARY KEY, lender INTEGER NOT NULL, borrower INTEGER NOT NULL, request TEXT NOT NULL,
    due TEXT NOT NULL, stage TEXT NOT NULL, equipment INTEGER, label TEXT, asset TEXT, history TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lent_assets (
    equipment INTEGER PRIMARY KEY REFERENCES equipment(id), loan INTEGER UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS repair_feedback (
    fault INTEGER PRIMARY KEY REFERENCES faults(id), department TEXT NOT NULL, rating INTEGER NOT NULL,
    note TEXT NOT NULL, actor INTEGER REFERENCES users(id), stamp TEXT DEFAULT(datetime('now','localtime'))
);
CREATE TABLE IF NOT EXISTS investigations (
    fault INTEGER PRIMARY KEY REFERENCES faults(id), prior INTEGER NOT NULL, actor INTEGER REFERENCES users(id),
    findings TEXT, stamp TEXT
);
CREATE TRIGGER IF NOT EXISTS repeat_failure AFTER INSERT ON faults
BEGIN
    INSERT INTO investigations(fault, prior)
    SELECT NEW.id, f.id FROM faults f JOIN repairs r ON r.fault_id=f.id
    WHERE f.equipment_id=NEW.equipment_id AND f.id<>NEW.id AND r.kind='restored'
    AND julianday(NEW.started_at)-julianday(r.occurred_at) BETWEEN 0 AND 30
    ORDER BY r.occurred_at DESC LIMIT 1;
END;
CREATE TABLE IF NOT EXISTS penalty_appeals (
    work INTEGER PRIMARY KEY REFERENCES assessments(work_id), claim TEXT NOT NULL,
    submitted TEXT DEFAULT(datetime('now','localtime')), decision TEXT, reason TEXT, reviewer INTEGER, decided TEXT
);
CREATE TABLE IF NOT EXISTS audit_rounds (
    year INTEGER PRIMARY KEY, started TEXT DEFAULT(datetime('now','localtime')), closed TEXT, report TEXT
);
CREATE TABLE IF NOT EXISTS audit_items (
    year INTEGER REFERENCES audit_rounds(year), equipment INTEGER REFERENCES equipment(id),
    expected TEXT NOT NULL, actual TEXT, verifier INTEGER REFERENCES users(id), checked TEXT, PRIMARY KEY(year,equipment)
);
CREATE TABLE IF NOT EXISTS service_evidence (
    service INTEGER PRIMARY KEY REFERENCES service_history(id), document INTEGER NOT NULL REFERENCES documents(id),
    checklist TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS checked_plans (
    equipment INTEGER PRIMARY KEY REFERENCES equipment(id)
);

-- Enterprise 3.0. Each hospital owns its own human decisions and training records.
CREATE TABLE IF NOT EXISTS safety_flags (
 fault INTEGER PRIMARY KEY REFERENCES faults, reporter INTEGER REFERENCES users,
 inspection TEXT, technician INTEGER REFERENCES users, inspected TEXT,
 decision TEXT, admin INTEGER REFERENCES users, cleared TEXT
);
CREATE TABLE IF NOT EXISTS training (
 id INTEGER PRIMARY KEY, device INTEGER REFERENCES equipment, course TEXT, attendees TEXT,
 trainer INTEGER REFERENCES users, held TEXT, renewal TEXT, document INTEGER REFERENCES documents
);
CREATE TABLE IF NOT EXISTS inspections (
 id INTEGER PRIMARY KEY, device INTEGER REFERENCES equipment, due TEXT, period TEXT,
 lead INTEGER REFERENCES users, findings TEXT, document INTEGER REFERENCES documents, inspected TEXT,
 remedy TEXT, fixed TEXT, action_by INTEGER REFERENCES users, verified TEXT, reviewer INTEGER REFERENCES users,
 ruling TEXT, UNIQUE(device,period)
);
CREATE TABLE IF NOT EXISTS attestations (
 code TEXT PRIMARY KEY, kind TEXT, source INTEGER, approver INTEGER REFERENCES users,
 issued TEXT DEFAULT(datetime('now','localtime')), digest TEXT, revoked TEXT, reason TEXT,
 UNIQUE(kind,source)
);
CREATE TABLE IF NOT EXISTS calls (
 external TEXT PRIMARY KEY, ticket INTEGER UNIQUE REFERENCES helpdesk, callback TEXT,
 completed TEXT, outcome TEXT, operator INTEGER REFERENCES users
);
CREATE TABLE IF NOT EXISTS buildings (
 floor TEXT PRIMARY KEY COLLATE NOCASE, building TEXT, level INTEGER
);
CREATE TABLE IF NOT EXISTS capital (
 device INTEGER PRIMARY KEY REFERENCES equipment, year INTEGER, cost INTEGER, rationale TEXT,
 actor INTEGER REFERENCES users, approved_by INTEGER REFERENCES users, decision TEXT, reviewed TEXT
);
CREATE TABLE IF NOT EXISTS incentive_reviews (
 id INTEGER PRIMARY KEY, vendor INTEGER REFERENCES vendors, quarter TEXT, snapshot TEXT,
 creator INTEGER REFERENCES users, reviewer INTEGER REFERENCES users, decision TEXT, note TEXT,
 stamp TEXT DEFAULT(datetime('now','localtime')), reviewed TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS one_award ON incentive_reviews(vendor,quarter)
 WHERE decision IS NULL OR decision='Approve';
CREATE TABLE IF NOT EXISTS anomaly_reviews (
 fingerprint TEXT PRIMARY KEY, reviewer INTEGER REFERENCES users, verdict TEXT, reason TEXT,
 stamp TEXT DEFAULT(datetime('now','localtime'))
);
-- Only used in the primary book.
CREATE TABLE IF NOT EXISTS depots (
 id INTEGER PRIMARY KEY, zone TEXT COLLATE NOCASE, sku TEXT COLLATE NOCASE,
 name TEXT, balance INTEGER CHECK(balance>=0), minimum INTEGER, UNIQUE(zone,sku)
);
CREATE TABLE IF NOT EXISTS depot_log (
 id INTEGER PRIMARY KEY, depot INTEGER REFERENCES depots, qty INTEGER, destination INTEGER,
 reference TEXT, actor TEXT, sent TEXT DEFAULT(datetime('now','localtime')), received TEXT, receiver TEXT
);

CREATE TABLE IF NOT EXISTS classes (
 id INTEGER PRIMARY KEY, device INTEGER REFERENCES equipment, course TEXT, planned TEXT,
 lead INTEGER REFERENCES users, creator INTEGER REFERENCES users, completed INTEGER UNIQUE REFERENCES training
);
CREATE UNIQUE INDEX IF NOT EXISTS staff_schedule ON classes(lead,planned) WHERE completed IS NULL;

-- Enterprise 4.0. Sensors never write a fault without a staff decision.
CREATE TABLE IF NOT EXISTS sensors(
 id INTEGER PRIMARY KEY, device INTEGER REFERENCES equipment, channel TEXT UNIQUE, metric TEXT,
 low REAL, high REAL, silence INTEGER, enabled INTEGER DEFAULT 1, created TEXT DEFAULT(datetime('now','localtime')),
 seq INTEGER DEFAULT -1, value REAL, seen TEXT, state TEXT DEFAULT 'Waiting', origin TEXT);
CREATE TABLE IF NOT EXISTS detections(
 id INTEGER PRIMARY KEY, sensor INTEGER REFERENCES sensors, reason TEXT, detected TEXT,
 decision TEXT, actor INTEGER REFERENCES users, decided TEXT, note TEXT, fault INTEGER REFERENCES faults);
CREATE UNIQUE INDEX IF NOT EXISTS active_detection ON detections(sensor) WHERE decision IS NULL;
CREATE TABLE IF NOT EXISTS readings(
 id INTEGER PRIMARY KEY, sensor INTEGER REFERENCES sensors, value REAL, stamp TEXT);
CREATE INDEX IF NOT EXISTS recent_sensor ON readings(sensor,id);
CREATE TABLE IF NOT EXISTS coverage_checks(
 custody INTEGER PRIMARY KEY REFERENCES custody, confirmed TEXT, actor INTEGER REFERENCES users, note TEXT, proof INTEGER REFERENCES documents);
CREATE TABLE IF NOT EXISTS service_gaps(
 id INTEGER PRIMARY KEY, fault INTEGER REFERENCES faults, department TEXT, start TEXT,
 stop TEXT, impact TEXT, recovery TEXT, actor INTEGER REFERENCES users, closer INTEGER REFERENCES users);
CREATE TABLE IF NOT EXISTS asset_rates(
 contract INTEGER PRIMARY KEY REFERENCES contracts, threshold INTEGER, standard INTEGER, premium INTEGER, deduction INTEGER);
CREATE TABLE IF NOT EXISTS asset_quotes(
 work INTEGER PRIMARY KEY REFERENCES work_orders, basis INTEGER, daily INTEGER, deduction INTEGER);
CREATE TABLE IF NOT EXISTS part_origins(
 movement INTEGER PRIMARY KEY REFERENCES movements, maker TEXT, batch TEXT, serial TEXT, reference TEXT,
 proof INTEGER REFERENCES documents, inspector INTEGER REFERENCES users);
CREATE TABLE IF NOT EXISTS labs(
 id INTEGER PRIMARY KEY, name TEXT, accreditation TEXT UNIQUE, expires TEXT, instrument TEXT, valid_until TEXT, proof INTEGER REFERENCES documents);
CREATE TABLE IF NOT EXISTS lab_runs(
 calibration INTEGER PRIMARY KEY REFERENCES calibrations, lab INTEGER REFERENCES labs);
CREATE TABLE IF NOT EXISTS credentials(
 id INTEGER PRIMARY KEY, vendor INTEGER REFERENCES vendors, category TEXT, reference TEXT, expires TEXT,
 proof INTEGER REFERENCES documents, creator INTEGER REFERENCES users, reviewer INTEGER REFERENCES users, verdict TEXT, reason TEXT);
CREATE TABLE IF NOT EXISTS field_checks(
 inspection INTEGER PRIMARY KEY REFERENCES inspections, latitude REAL, longitude REAL, accuracy REAL,
 recorded TEXT DEFAULT(datetime('now','localtime')), acknowledgement TEXT, photo INTEGER REFERENCES documents);
CREATE TABLE IF NOT EXISTS dispatch_plans(
 id INTEGER PRIMARY KEY, owner INTEGER REFERENCES users, recipient INTEGER REFERENCES users, area TEXT,
 cadence TEXT, clock TEXT, enabled INTEGER DEFAULT 1, next_run TEXT, last_run TEXT, error TEXT, claim TEXT);
CREATE TABLE IF NOT EXISTS report_history(
 id INTEGER PRIMARY KEY, plan INTEGER REFERENCES dispatch_plans, stamp TEXT, status TEXT, period TEXT);
