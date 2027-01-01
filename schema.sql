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

-- Someone confirms that a device exists and its record is right.
CREATE TABLE IF NOT EXISTS record_checks (
    equipment_id INTEGER PRIMARY KEY REFERENCES equipment(id),
    added_on TEXT, verified_on TEXT, verified_by INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS idle_devices (
    equipment_id INTEGER PRIMARY KEY REFERENCES equipment(id), reason TEXT NOT NULL, since TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fault_waits (
    fault_id INTEGER PRIMARY KEY REFERENCES faults(id), reason TEXT NOT NULL
);
