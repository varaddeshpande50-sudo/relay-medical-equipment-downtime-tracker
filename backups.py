"""Local SQLite snapshots. Restore always writes a separate, new database."""
from contextlib import closing
from datetime import datetime
import os
import json
from pathlib import Path
import secrets
import sqlite3
import tempfile
import threading


def check(db):
    if db.execute('PRAGMA integrity_check').fetchone()[0] != 'ok' or db.execute(
            'PRAGMA foreign_key_check').fetchone():
        raise ValueError('Snapshot failed the SQLite integrity check.')
    return {t: db.execute('SELECT COUNT(*) FROM '+t).fetchone()[0]
            for t in ('equipment', 'faults', 'repairs', 'users')}


def snapshot(source, target, restore=False):
    with closing(sqlite3.connect(source.resolve().as_uri()+'?mode=ro', uri=True)) as src, \
            closing(sqlite3.connect(target)) as dest:
        src.backup(dest)
        with dest:
            if dest.execute("SELECT 1 FROM sqlite_master WHERE name='closure_codes'").fetchone():
                dest.execute('DELETE FROM closure_codes')
            dest.execute('DELETE FROM phone_passes')
            dest.execute('DELETE FROM sessions')
            if restore:
                dest.execute("DELETE FROM workspace_info WHERE key='backup_id'")
                row = dest.execute("SELECT value FROM workspace_info WHERE key='escalation'").fetchone()
                if row:
                    rules = json.loads(row[0])
                    rules['email'] = False
                    dest.execute("UPDATE workspace_info SET value=? WHERE key='escalation'", (json.dumps(rules),))
        return check(dest)


def recover(source, target):
    if not source.is_file():
        raise ValueError('Choose an existing Relay backup.')
    target.parent.mkdir(parents=True, exist_ok=True)
    # Exclusive creation ensures a recovery cannot replace an existing clinic file.
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    os.close(fd)
    try:
        return snapshot(source, target, restore=True)
    except Exception:
        target.unlink(missing_ok=True)
        raise


class Backups:
    def __init__(self, path, folder=None):
        self.path = Path(path)
        self.lock = threading.Lock()
        self.error = None
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("INSERT OR IGNORE INTO workspace_info VALUES('backup_id',?)", (secrets.token_hex(8),))
            identity = db.execute("SELECT value FROM workspace_info WHERE key='backup_id'").fetchone()[0]
        if len(identity) != 16 or any(c not in '0123456789abcdef' for c in identity):
            raise ValueError('Invalid backup identifier.')
        root = folder or os.getenv('RELAY_BACKUP_DIR') or self.path.parent / 'backups'
        self.folder = Path(root).expanduser().resolve() / identity

    def make(self, now=None, daily=False):
        stamp = (now or datetime.now()).strftime('%Y-%m-%d_%H%M%S')
        with self.lock:
            kind = 'daily' if daily else 'manual'
            if daily and any(self.folder.glob('daily-'+stamp[:10]+'_*.sqlite3')):
                self.error = None
                return None
            self.folder.mkdir(mode=0o700, parents=True, exist_ok=True)
            name = f'{kind}-{stamp}_{secrets.token_hex(4)}.sqlite3'
            fd, temporary = tempfile.mkstemp(dir=self.folder, prefix='.snapshot-')
            os.close(fd)
            temp = Path(temporary)
            try:
                snapshot(self.path, temp)
                temp.replace(self.folder / name)
            finally:
                temp.unlink(missing_ok=True)
            self.error = None
            return name

    def preview(self, name=None):
        files = sorted((p for p in self.folder.glob('*.sqlite3') if p.is_file() and not p.is_symlink()
                        and p.name.startswith(('daily-', 'manual-'))), key=lambda p: p.stat().st_mtime, reverse=True)
        names = [p.name for p in files]
        if name is not None and name not in names:
            raise ValueError('Choose a listed backup.')
        result = dict(folder=str(self.folder), files=names, error=self.error)
        if files:
            selected = self.folder / name if name else files[0]
            try:
                with closing(sqlite3.connect(selected.as_uri()+'?mode=ro', uri=True)) as db:
                    result.update(selected=selected.name, counts=check(db), size=selected.stat().st_size)
            except (ValueError, sqlite3.Error):
                result.update(selected=selected.name, invalid=True)
        return result
