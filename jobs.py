"""Background jobs for the local server. No external delivery without opt-in."""
from contextlib import closing
from datetime import datetime, timedelta
from email.message import EmailMessage
from email.headerregistry import Address
from email.errors import MessageError
import os
import smtplib
import ssl
import threading
import sqlite3

import hospitals
import intelligence
import backups
import exports4
import telemetry
from dispatch import policy, due_at


def configured():
    return all(os.getenv('RELAY_SMTP_'+key) for key in ('HOST','USER','PASSWORD','FROM'))


def send_alert(address, fault_id, deadline):
    message = EmailMessage()
    message['Subject'] = f'Relay | Critical fault #{fault_id} overdue'
    message['From'] = os.environ['RELAY_SMTP_FROM']
    message['To'] = Address(addr_spec=address)
    message.set_content(f'Critical fault #{fault_id} was due at {deadline:%Y-%m-%d %H:%M} clinic time. '
                        'Sign in to Relay and open Tasks to review the fault.')
    send_message(message,address)


def send_message(message,address):
    with smtplib.SMTP_SSL(os.environ['RELAY_SMTP_HOST'], int(os.getenv('RELAY_SMTP_PORT','465')),
                          timeout=10, context=ssl.create_default_context()) as server:
        server.login(os.environ['RELAY_SMTP_USER'], os.environ['RELAY_SMTP_PASSWORD'])
        server.send_message(message, to_addrs=[address])


def deliver(db, now, send=send_alert):
    rules = policy(db)
    if not rules['email'] or not configured():
        return
    rows = db.execute("""SELECT f.id, f.started_at, u.id AS recipient, u.email
        FROM faults f LEFT JOIN fault_owners o ON o.fault_id=f.id
        JOIN users u ON u.enabled=1 AND (u.role='Admin' OR u.id=o.user_id)
        LEFT JOIN escalations e ON e.fault_id=f.id AND e.user_id=u.id
        WHERE f.priority='Critical' AND e.sent_at IS NULL AND (e.retry_after IS NULL OR e.retry_after<=?)
        AND NOT EXISTS (SELECT 1 FROM repairs WHERE fault_id=f.id AND kind='restored')
        ORDER BY f.started_at,f.id,u.id""", (now.isoformat(),)).fetchall()
    for row in rows:
        deadline = due_at(row, rules['hours'])
        if deadline > now:
            continue
        key = (row['id'], row['recipient'])
        # Recheck access and resolution before each delivery. Do not hold a write lock during SMTP.
        if policy(db) != rules or not db.execute("""SELECT 1 FROM users u JOIN faults f ON f.id=?
                LEFT JOIN fault_owners o ON o.fault_id=f.id WHERE u.id=? AND u.enabled=1
                AND (u.role='Admin' OR o.user_id=u.id) AND f.priority='Critical' AND f.started_at=?
                AND NOT EXISTS (SELECT 1 FROM repairs WHERE fault_id=f.id AND kind='restored')""",
                (*key, row['started_at'])).fetchone():
            continue
        with db:
            claimed = db.execute("""INSERT INTO escalations(fault_id,user_id,retry_after) VALUES(?,?,?)
                ON CONFLICT(fault_id,user_id) DO UPDATE SET retry_after=excluded.retry_after
                WHERE sent_at IS NULL AND retry_after<=?""",
                (*key, (now+timedelta(minutes=15)).isoformat(), now.isoformat())).rowcount
        if not claimed:
            continue
        try:
            send(row['email'], row['id'], deadline)
        except (OSError, ValueError, smtplib.SMTPException, OverflowError, MessageError):
            continue
        with db:
            db.execute('UPDATE escalations SET sent_at=?,retry_after=NULL WHERE fault_id=? AND user_id=?',
                       (now.isoformat(), *key))


def start(manager, connect):
    stop = threading.Event()

    children={}
    primary=manager.path
    codes={primary:0}
    telemetry.start(primary,0,connect,stop)

    def run():
        while not stop.is_set():
            try:
                with closing(connect(manager.path)) as db:
                    for row in db.execute('SELECT id FROM branches'):
                        path=hospitals.database(manager.path,row[0])
                        if path.is_file() and path not in children:
                            codes[path]=row[0]
                            telemetry.start(path,row[0],connect,stop)
                            children[path]=backups.Backups(path,manager.folder.parent)
            except (sqlite3.Error,OSError,ValueError):
                print('Could not read branch directory.')
            for current in [manager,*children.values()]:
                tick(current)
            stop.wait(60)

    def tick(manager):
        try:
            with closing(connect(manager.path)) as db:
                if db.execute('SELECT 1 FROM users LIMIT 1').fetchone():
                    try:
                        manager.make(daily=True)
                    except (sqlite3.Error, OSError, ValueError):
                        manager.error = 'Daily backup failed. Check folder permissions and disk space.'
                    with db:
                        intelligence.escalate(db,datetime.now())
                        telemetry.silence(db,datetime.now())
                    exports4.deliver(db,datetime.now(),primary,codes[manager.path],connect)
                    deliver(db, datetime.now())
        except (sqlite3.Error, OSError, ValueError):
            print('Relay background job failed. Retrying in one minute.', flush=True)
    threading.Thread(target=run, name='relay-jobs', daemon=True).start()
    return stop
