"""Read-only equipment telemetry. Transport and staff decisions have separate entry points."""
from contextlib import closing
from datetime import datetime,timedelta
import json
import math
import os
import re
import secrets
import socket
import sqlite3
import ssl
import threading
import time

import operations
import planning
from workshop import number,text

ROUTES={'/api/channel':'Configured monitoring channel','/api/detection':'Reviewed suspected failure'}


def finite(v):
    if type(v) not in (int,float) or not -1e12<=v<=1e12 or not math.isfinite(v):
        raise ValueError('Enter a finite sensor value between ±1 trillion.')
    return v


def configure(db,d):
    if d.get('action')=='disable':
        if not db.execute('UPDATE sensors SET enabled=0 WHERE id=? AND enabled=1',(number(d.get('id')),)).rowcount:
            raise ValueError('Choose an active channel.')
        return
    if d.get('action')=='limits':
        key=number(d.get('id'))
        s=db.execute('SELECT * FROM sensors WHERE id=? AND enabled',(key,)).fetchone()
        low,high=finite(d.get('low')),finite(d.get('high'))
        if not s or low>=high:
            raise ValueError('Choose an active channel and increasing limits.')
        minutes=number(d.get('silence'),1,10080)
        db.execute('UPDATE sensors SET low=?,high=?,silence=? WHERE id=?',(low,high,minutes,key))
        now=datetime.now()
        if datetime.fromisoformat(s['seen'] or s['created'])+timedelta(minutes=minutes)<=now:
            state='Silent'
        elif s['value'] is None:
            state='Waiting'
        else:
            state='Low' if s['value']<low else 'High' if s['value']>high else 'Normal'
        transition(db,s,state,now)
        return
    device=number(d.get('equipment_id'))
    operations.active(db,device)
    low,high=finite(d.get('low')),finite(d.get('high'))
    channel=text(d.get('channel'),60)
    if not re.fullmatch('[a-zA-Z0-9_-]+',channel) or low>=high:
        raise ValueError('Use a channel code without spaces and increasing limits.')
    try:
        d['id']=db.execute("""INSERT INTO sensors(device,channel,metric,low,high,silence)
            VALUES(?,?,?,?,?,?)""",(device,channel,text(d.get('metric'),50),low,high,
                                     number(d.get('silence'),1,10080))).lastrowid
    except sqlite3.IntegrityError:
        raise ValueError('Use a unique channel code.') from None


def transition(db,s,status,now):
    db.execute('UPDATE sensors SET state=? WHERE id=?',(status,s['id']))
    if status in ('Normal','Waiting') or s['state']==status:
        return
    inserted=db.execute('INSERT OR IGNORE INTO detections(sensor,reason,detected) VALUES(?,?,?)',
                        (s['id'],status,now.isoformat(timespec='seconds')))
    if inserted.rowcount:
        for uid, in db.execute("SELECT id FROM users WHERE enabled AND role IN ('Technician','Admin')"):
            planning.notify(db,uid,f"Suspected failure #{inserted.lastrowid} · {s['channel']} · {status}",'signals4')


def ingest(db,d,origin,now=None):
    if not isinstance(d,dict):
        raise ValueError('Send a sensor object.')
    now=now or datetime.now()
    s=db.execute("""SELECT s.* FROM sensors s JOIN equipment e ON e.id=s.device
                    WHERE s.channel=? AND enabled AND retired_at IS NULL""",(text(d.get('channel'),60),)).fetchone()
    if not s:
        raise ValueError('Channel is unavailable.')
    seq=number(d.get('seq'),0,2**53-1)
    value=finite(d.get('value'))
    if seq<=s['seq']:
        return dict(duplicate=True)
    stamp=now.isoformat(' ',timespec='seconds')
    db.execute('UPDATE sensors SET seq=?,value=?,seen=?,origin=? WHERE id=?',(seq,value,stamp,origin,s['id']))
    db.execute('INSERT INTO readings(sensor,value,stamp) VALUES(?,?,?)',(s['id'],value,stamp))
    db.execute("""DELETE FROM readings WHERE sensor=? AND id NOT IN
        (SELECT id FROM readings WHERE sensor=? ORDER BY id DESC LIMIT 60)""",(s['id'],s['id']))
    status='Low' if value<s['low'] else 'High' if value>s['high'] else 'Normal'
    transition(db,s,status,now)
    return dict(accepted=True,state=status)


def silence(db,now):
    for s in db.execute("""SELECT s.* FROM sensors s JOIN equipment e ON e.id=s.device
          WHERE enabled AND retired_at IS NULL AND state!='Silent'""").fetchall():
        if datetime.fromisoformat(s['seen'] or s['created'])+timedelta(minutes=s['silence'])<=now:
            transition(db,s,'Silent',now)


def live(db):
    rows=[dict(s,history=[]) for s in db.execute("""SELECT s.* FROM sensors s JOIN equipment e ON e.id=s.device
                      WHERE s.enabled AND e.retired_at IS NULL ORDER BY s.id""")]
    index={s['id']:s for s in rows}
    for channel,value in db.execute('SELECT sensor,value FROM readings ORDER BY id'):
        if channel in index:
            index[channel]['history'].append(value)
    events=[dict(r) for r in db.execute("""SELECT d.*,s.device,s.channel FROM detections d JOIN sensors s
         ON d.sensor=s.id ORDER BY d.decision IS NOT NULL,d.id DESC""")]
    return dict(channels=rows,events=[e for i,e in enumerate(events) if i<100 or not e['decision']])


def decide(db,d,user,record):
    key=number(d.get('id'))
    event=db.execute("""SELECT s.device FROM detections d JOIN sensors s ON d.sensor=s.id
        WHERE d.id=? AND d.decision IS NULL""",(key,)).fetchone()
    action=d.get('decision')
    if not event or action not in ('Confirm','Dismiss'):
        raise ValueError('This detection is no longer pending.')
    note=text(d.get('note'),420)
    fid=None
    if action=='Confirm':
        fault=dict(equipment_id=event[0],timestamp=d.get('timestamp'),priority='High',
                   note=f'Confirmed telemetry alert #{key} · {note}')
        record(db,'/api/faults',fault,user)
        fid=d['fault_id']=fault['fault_id']
    db.execute("""UPDATE detections SET decision=?,actor=?,decided=datetime('now','localtime'),
        note=?,fault=? WHERE id=?""",(action,user['id'],note,fid,key))


# Small MQTT 3.1.1 clean-session subscriber, QoS 0/1. Only the configured topic is accepted.
def string(s):
    data=s.encode()
    if len(data)>65535:
        raise ValueError('MQTT field too long.')
    return len(data).to_bytes(2,'big')+data


def packet(kind,body):
    n=len(body)
    prefix=bytearray([kind])
    while True:
        prefix.append(n%128+(128 if n>=128 else 0))
        n//=128
        if not n:
            return bytes(prefix)+body


def receive(stream):
    def take(n):
        chunk=stream.read(n)
        if len(chunk)!=n:
            raise ConnectionError('MQTT disconnected')
        return chunk
    header=take(1)[0]
    size=0
    for i in range(4):
        b=take(1)[0]
        size+=(b&127)<<(7*i)
        if size>65536:
            break
        if b<128:
            return header,take(size)
    raise ValueError('Invalid MQTT frame.')


def subscribe(sock,topic,consume,stop,user='',password=''):
    import select
    flags=2|(128 if user else 0)|(64 if password and user else 0)
    body=string('MQTT')+bytes([4,flags,0,60])+string('relay-'+secrets.token_hex(6))
    if user:
        body+=string(user)+(string(password) if password else b'')
    sock.sendall(packet(16,body))
    with sock.makefile('rb',buffering=0) as stream:
        # read() on a raw socket can be short, including split packet headers.
        class Exact:
            def read(self,n):
                parts=bytearray()
                while len(parts)<n:
                    piece=stream.read(n-len(parts))
                    if not piece:
                        break
                    parts.extend(piece)
                return bytes(parts)
        reader=Exact()
        if receive(reader)!=(32,bytes(2)):
            raise ConnectionError('MQTT connection rejected')
        sock.sendall(packet(130,bytes([0,1])+string(topic)+bytes([1])))
        ping=last=time.monotonic()
        while not stop.is_set():
            if time.monotonic()-ping>=25:
                sock.sendall(packet(192,b''))
                ping=time.monotonic()
            if time.monotonic()-last>85:
                raise ConnectionError('MQTT timeout')
            if not getattr(sock,'pending',lambda:0)() and not select.select([sock],[],[],1)[0]:
                continue
            head,data=receive(reader)
            last=time.monotonic()
            if head==144 and data not in (bytes([0,1,0]),bytes([0,1,1])):
                raise ConnectionError('Subscription refused')
            if head>>4!=3:
                continue
            n=int.from_bytes(data[:2],'big')+2
            qos=(head>>1)&3
            if data[:n]!=string(topic) or qos>1 or len(data)<n+2*qos:
                raise ValueError('Unexpected publication.')
            if not head&1:
                consume(data[n+2*qos:])
            if qos:
                sock.sendall(packet(64,data[n:n+2]))


def start(path,branch,connect,stop):
    host=os.getenv('RELAY_MQTT_HOST_'+str(branch))
    if not host:
        return
    def setting(key,default=''):
        return os.getenv('RELAY_MQTT_'+key+'_'+str(branch),default)
    def consume(payload):
        try:
            with closing(connect(path)) as db,db:
                db.execute('BEGIN IMMEDIATE')
                ingest(db,json.loads(payload),'MQTT')
        except (ValueError,UnicodeError,RecursionError):
            print('Ignored invalid Relay telemetry for hospital',branch,flush=True)
    def loop():
        while not stop.is_set():
            try:
                topic=setting('TOPIC',f'relay/{branch}/readings')
                if not topic or '+' in topic or '#' in topic:
                    raise ValueError('Use an exact topic.')
                ctx=ssl.create_default_context(cafile=setting('CA') or None)
                with socket.create_connection((host,int(setting('PORT','8883'))),timeout=10) as raw:
                    with ctx.wrap_socket(raw,server_hostname=host) as sock:
                        subscribe(sock,topic,consume,stop,setting('USER'),setting('PASSWORD'))
            except (OSError,sqlite3.Error,ValueError,OverflowError):
                print('Relay MQTT disconnected for hospital',branch,flush=True)
            stop.wait(10)
    threading.Thread(target=loop,name=f'relay-mqtt-{branch}',daemon=True).start()
