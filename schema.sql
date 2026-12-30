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
