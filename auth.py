"""Local accounts, Google Identity Services verification and desktop sessions."""
from collections import deque
from contextlib import closing
from hashlib import pbkdf2_hmac, sha256
from http.cookies import SimpleCookie, CookieError
import json
import os
import re
import secrets
import sqlite3
import time

ADMIN_ONLY = {'/api/channel','/api/plan-visit','/api/standby-check','/api/laboratory','/api/lab-run','/api/credential','/api/publication','/api/mail-plan','/api/seal','/api/building','/api/depot','/api/capital','/api/reward','/api/anomaly','/api/network','/api/review-clock','/api/loan','/api/ruling','/api/stocktake','/api/form-settings','/api/responses','/api/site','/api/officer','/api/invoice','/api/custody','/api/supply','/api/closure-code','/api/district','/api/contract','/api/shipment','/api/assessment','/api/evidence','/api/departments','/api/branch','/api/budget','/api/skills','/api/ladder','/api/import','/api/ai-settings','/api/order','/api/receive','/api/lead','/api/room','/api/parts','/api/reject','/api/approval-policy','/api/escalation', '/api/backups', '/api/team', '/api/audit', '/api/schedule', '/api/holidays', '/api/retire',
              '/api/settings', '/api/notices/delete'}
ROLES = ('Admin', 'Technician', 'Viewer')
SESSION_SECONDS = 8 * 3600


def digest(value):
    return sha256(value.encode()).hexdigest()


def password_hash(password, salt=None):
    if not isinstance(password, str) or not 12 <= len(password) <= 256:
        raise ValueError('Choose a password of 12 to 256 characters.')
    salt = salt or secrets.token_hex(16)
    derived = pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), 600000)
    return salt + ':' + derived.hex()


def email_address(value):
    if not isinstance(value, str) or not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', value.strip()) or len(value)>254:
        raise ValueError('Enter a valid email address.')
    return value.strip().lower()


def add_user(db, data, first=False):
    name, role = data.get('name'), 'Admin' if first else data.get('role')
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80 or role not in ROLES:
        raise ValueError('Enter a name and select a role.')
    email = email_address(data.get('email'))
    password = password_hash(data['password']) if data.get('password') else None
    if not password and not os.getenv('RELAY_GOOGLE_CLIENT_ID'):
        raise ValueError('A password is required when Google sign-in is off.')
    try:
        return db.execute('INSERT INTO users(email,name,role,password) VALUES(?,?,?,?)',
                          (email, name.strip(), role, password)).lastrowid
    except sqlite3.IntegrityError:
        raise ValueError('This email is already registered.') from None


def edit_user(db, data, actor):
    if data.get('action') == 'add':
        if data.get('role')=='Vendor':
            vendor=add_user(db,dict(data,role='Viewer'))
            db.execute('INSERT INTO vendors VALUES(?)',(vendor,))
            return vendor
        return add_user(db, data)
    target, role, enabled = data.get('id'), data.get('role'), data.get('enabled')
    if type(target) is int:
        if db.execute('SELECT 1 FROM officers WHERE account=?',(target,)).fetchone():
            if role!='Officer' or not db.execute('SELECT 1 FROM supervisor WHERE account=?',(actor,)).fetchone():
                raise ValueError('Only the Super Admin can manage regional officer access.')
            role='Viewer'
        if db.execute('SELECT 1 FROM supervisor WHERE account=?',(target,)).fetchone():
            raise ValueError('The Super Admin account is protected.')
        if db.execute('SELECT 1 FROM vendors WHERE account=?',(target,)).fetchone():
            if role!='Vendor':
                raise ValueError('Vendor access cannot become staff access.')
            role='Viewer'
    if (data.get('action')!='edit' or type(target) is not int or role not in ROLES
            or type(enabled) is not bool or target==actor):
        raise ValueError('Choose another account and a valid role.')
    if not db.execute('UPDATE users SET role=?, enabled=? WHERE id=?', (role,enabled,target)).rowcount:
        raise ValueError('Unknown account.')
    if data.get('password'):
        db.execute('UPDATE users SET password=? WHERE id=?', (password_hash(data['password']),target))
    if not enabled or role != 'Technician':
        db.execute('''DELETE FROM fault_owners WHERE user_id=? AND NOT EXISTS
                    (SELECT 1 FROM repairs WHERE fault_id=fault_owners.fault_id AND kind='restored')''', (target,))
    db.execute('DELETE FROM sessions WHERE user_id=?', (target,))
    return target


def audit(db, actor, action, target=''):
    db.execute('INSERT INTO audit(actor,action,target) VALUES(?,?,?)', (actor,action,str(target)[:500]))


def google_identity(credential, client, nonce):
    if not client or not nonce or not isinstance(credential, str):
        raise ValueError('Start Google sign-in again.')
    try:
        from google.oauth2.id_token import verify_oauth2_token
        from google.auth.transport.requests import Request
    except ImportError:
        raise ValueError('Install requirements.txt to use Google sign-in.') from None
    try:
        claims = verify_oauth2_token(credential, Request(), client)
    except Exception:
        raise ValueError('Google verification failed. Refresh and try again.') from None
    email = email_address(claims.get('email'))
    if (claims.get('nonce') != nonce or claims.get('email_verified') is not True
            or not claims.get('sub') or not (email.endswith('@gmail.com') or claims.get('hd'))):
        raise ValueError('Use a verified Gmail or Google Workspace account.')
    return email, claims['sub'], claims.get('name') or email.split('@')[0]


def public_user(user):
    return {k:user[k] for k in ('id','name','email','role')}


def session_user(db, token_hash):
    return db.execute('''SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id
                         WHERE s.token_hash=? AND s.expires>? AND u.enabled=1''',
                      (token_hash, time.time())).fetchone()


def phone_pass(db, token_hash, label):
    if not isinstance(label, str) or not db.execute('SELECT 1 FROM equipment_labels WHERE code=?',(label,)).fetchone():
        raise ValueError('Unknown label.')
    pin = f'{secrets.randbelow(100000000):08d}'
    db.execute('INSERT OR REPLACE INTO phone_passes VALUES(?,?,?,?)',
               (label,token_hash,digest(pin),int(time.time())+300))
    return pin


def redeem(db, label, pin):
    db.execute('BEGIN IMMEDIATE')
    row = db.execute('SELECT * FROM phone_passes WHERE label=? AND expires>?',(label,time.time())).fetchone()
    if row and secrets.compare_digest(digest(pin),row['pin_hash']):
        user = session_user(db,row['token_hash'])
        if user:
            db.execute('DELETE FROM phone_passes WHERE label=?',(label,))
            audit(db,user['id'],'Opened phone history',label)
            return True
    return False


def read_json(env):
    if env.get('CONTENT_TYPE','').split(';')[0] != 'application/json':
        raise ValueError('Use application/json.')
    length = int(env.get('CONTENT_LENGTH') or 0)
    limit = 5700000 if env.get('PATH_INFO') in ('/api/origin','/api/standby-check','/api/laboratory','/api/credential','/api/course','/api/round','/api/maintenance','/api/faults','/api/repairs','/api/calibration','/api/document','/api/responses','/api/invoice','/api/lifecycle','/api/import') else 131072
    if not 0 < length <= limit:
        raise ValueError('Request is empty or too large.')
    data = json.loads(env['wsgi.input'].read(length))
    if not isinstance(data,dict):
        raise ValueError('Send a JSON object.')
    return data


def protect(app, path, connect, setup_code, https_host=None):
    client = os.getenv('RELAY_GOOGLE_CLIENT_ID','').strip()
    challenges = {}
    failures = deque()
    dummy = password_hash(secrets.token_hex(16))

    def middleware(env, start):
        route, method = env.get('PATH_INFO',''), env.get('REQUEST_METHOD')
        host = env.get('HTTP_HOST','')
        headers = [('Cache-Control','no-store'), ('X-Content-Type-Options','nosniff'),
                   ('X-Frame-Options','DENY')]
        def reply(status, **result):
            body = json.dumps(result).encode()
            start(status, headers + [('Content-Type','application/json'),('Content-Length',str(len(body)))])
            return [body]
        def cookie(key, value, ttl):
            flags = '; Secure' if env.get('wsgi.url_scheme')=='https' else ''
            headers.append(('Set-Cookie', f'{key}={value}; Path=/; HttpOnly; SameSite=Strict; Max-Age={ttl}{flags}'))
        if https_host:
            if host != https_host:
                return reply('403 Forbidden', error='Open the configured HTTPS address.')
            env['wsgi.url_scheme']='https'
        elif host and not re.fullmatch(r'(localhost|127\.0\.0\.1)(:\d+)?',host.lower()):
            return reply('403 Forbidden',error='Use localhost or 127.0.0.1.')
        if route in ('/api/ivrs','/api/telemetry') and method=='POST':
            gateway=route[5:].upper()
            secret=os.getenv(f"RELAY_{gateway}_TOKEN_{env.get('relay.branch',0)}",'')
            token=env.get('HTTP_AUTHORIZATION','')
            if len(secret)<32 or not secrets.compare_digest(token.encode(),('Bearer '+secret).encode()):
                return reply('403 Forbidden',error=gateway+' gateway unavailable.')
            return app(env,start)
        if method=='POST' and (env.get('HTTP_X_RELAY')!='1' or
                (env.get('HTTP_ORIGIN') and env['HTTP_ORIGIN']!=env.get('wsgi.url_scheme','http')+'://'+host)):
            return reply('403 Forbidden',error='Reopen Relay and retry.')
        if not route.startswith('/api/'):
            def static_start(status, response):
                start(status,response+headers[1:])
            return app(env, static_start)
        now = int(time.time())
        cookies = SimpleCookie()
        try:
            cookies.load(env.get('HTTP_COOKIE',''))
        except CookieError:
            return reply('400 Bad Request',error='Invalid session cookie.')
        token = digest(cookies['relay'].value if 'relay' in cookies else '')
        try:
            with closing(connect(path)) as db, db:
                user = session_user(db,token)
                primary=env.get('relay.primary')
                central=False
                proxy=db.execute("SELECT 1 FROM workspace_info WHERE key='branch_proxy'").fetchone()
                if primary and proxy:
                    with closing(connect(primary)) as root:
                        principal=session_user(root,token)
                        central=bool(principal and principal['role']=='Admin' and root.execute(
                            'SELECT 1 FROM supervisor WHERE account=?',(principal['id'],)).fetchone())
                    if central:
                        user=db.execute('SELECT * FROM users WHERE id=1').fetchone()
                elif user and not proxy:
                    central=bool(user['role']=='Admin' and db.execute(
                        'SELECT 1 FROM supervisor WHERE account=?',(user['id'],)).fetchone())
                vendor=bool(user and db.execute('SELECT 1 FROM vendors WHERE account=?',(user['id'],)).fetchone())
                regional=bool(user and db.execute('SELECT 1 FROM officers WHERE account=?',(user['id'],)).fetchone())
                public=public_user(user) if user else None
                if public:
                    public['central']=central
                    if regional:
                        public['role']='Officer'
                    if vendor:
                        public['role']='Vendor'
                if route=='/api/session' and method=='GET':
                    nonce = None
                    if not user and client:
                        for key in list(challenges):
                            if challenges[key][1] <= now:
                                del challenges[key]
                        if len(challenges)>=256:
                            challenges.pop(next(iter(challenges)))
                        key,nonce = secrets.token_urlsafe(24),secrets.token_urlsafe(24)
                        challenges[key]=(nonce,now+600)
                        cookie('relay_login',key,600)
                    return reply('200 OK',user=public,hospital=env.get('relay.name','Primary hospital'),
                                 setup=not db.execute('SELECT 1 FROM users').fetchone(),
                                 client=client, nonce=nonce)
                if route=='/api/sign-in' and method=='POST':
                    while failures and now-failures[0]>=60:
                        failures.popleft()
                    if len(failures)>=10:
                        return reply('429 Too Many Requests',error='Try again in one minute.')
                    data = read_json(env)
                    failures.append(now)
                    sub = None
                    if 'credential' in data:
                        key = cookies['relay_login'].value if 'relay_login' in cookies else ''
                        nonce, expiry = challenges.pop(key,(None,0))
                        email,sub,name = google_identity(data['credential'],client,nonce if expiry>now else None)
                        data.update(email=email,name=name,password=None)
                    else:
                        email = email_address(data.get('email'))
                    db.execute('BEGIN IMMEDIATE')
                    first = not db.execute('SELECT 1 FROM users').fetchone()
                    if first:
                        code = data.get('setup_code','')
                        if not setup_code or not isinstance(code,str) or not secrets.compare_digest(code.encode(),setup_code.encode()):
                            raise ValueError('Enter the setup code from the Relay terminal.')
                        if not sub and not data.get('password'):
                            raise ValueError('Choose a password.')
                        actor = add_user(db,data,first=True)
                        audit(db,actor,'Created first administrator',email)
                    row = db.execute('SELECT * FROM users WHERE email=? AND enabled=1',(email,)).fetchone()
                    if row and proxy and row['id']==1:
                        row=None
                    if sub:
                        if row and row['google_sub'] is None:
                            try:
                                db.execute('UPDATE users SET google_sub=? WHERE id=?',(sub,row['id']))
                            except sqlite3.IntegrityError:
                                raise ValueError('Google identity already linked.') from None
                        valid = row and row['google_sub'] in (None,sub)
                    else:
                        saved = row['password'] if row and row['password'] else dummy
                        candidate = password_hash(data.get('password'),saved.split(':')[0])
                        valid = secrets.compare_digest(saved,candidate) and row and row['password']
                    if not valid:
                        return reply('401 Unauthorized',error='Sign-in failed. Check your details or contact the admin.')
                    failures.pop()
                    raw = secrets.token_urlsafe(32)
                    db.execute('DELETE FROM sessions WHERE expires<=? OR token_hash=?',(now,token))
                    db.execute('INSERT INTO sessions VALUES(?,?,?)',(digest(raw),row['id'],now+SESSION_SECONDS))
                    audit(db,row['id'],'Signed in','Google' if sub else 'Password')
                    cookie('relay',raw,SESSION_SECONDS)
                    db.commit()
                    result=public_user(row)
                    if db.execute('SELECT 1 FROM vendors WHERE account=?',(row['id'],)).fetchone():
                        result['role']='Vendor'
                    if db.execute('SELECT 1 FROM officers WHERE account=?',(row['id'],)).fetchone():
                        result['role']='Officer'
                    return reply('200 OK',user=result)
                if not user:
                    return reply('401 Unauthorized',error='Sign in to Relay.')
                if route=='/api/logout' and method=='POST':
                    if primary and central:
                        with closing(connect(primary)) as root, root:
                            root.execute('DELETE FROM sessions WHERE token_hash=?',(token,))
                            audit(root,principal['id'],'Signed out')
                    db.execute('DELETE FROM sessions WHERE token_hash=?',(token,))
                    audit(db,user['id'],'Signed out')
                    cookie('relay','',0)
                    db.commit()
                    return reply('200 OK',saved=True)
                if regional and (primary or route not in ('/api/oversight','/api/voucher','/api/decision','/api/regional-review')):
                    return reply('403 Forbidden',error='Use the regional approval portal.')
                if vendor and route not in ('/api/vendor','/api/work','/api/appeal'):
                    return reply('403 Forbidden',error='Vendor access is restricted to assigned work orders.')
                if route=='/api/branch' and (primary or not central):
                    return reply('403 Forbidden',error='Use the primary Super Admin workspace.')
                if (route in ADMIN_ONLY and user['role']!='Admin') or (
                        method=='POST' and user['role']=='Viewer' and not vendor and not regional and route not in ('/api/mobile-pass','/api/alert','/api/ask')):
                    return reply('403 Forbidden',error='Your role cannot perform this action.')
                env['relay.user'] = public
                env['relay.session'] = token
                if route=='/api/team' and method=='GET':
                    return reply('200 OK',users=[dict(r) for r in db.execute(
                        """SELECT id,email,name,CASE WHEN id IN (SELECT account FROM vendors) THEN 'Vendor'
                        WHEN id IN (SELECT account FROM officers) THEN 'Officer' ELSE role END AS role,
                        enabled, google_sub IS NOT NULL AS linked, id IN (SELECT account FROM supervisor) AS protected
                        FROM users ORDER BY name""")])
                if route=='/api/audit' and method=='GET':
                    return reply('200 OK',entries=[dict(r) for r in db.execute(
                        'SELECT a.*,u.name,u.email FROM audit a JOIN users u ON u.id=a.actor ORDER BY a.id DESC LIMIT 300')])
        except (ValueError,UnicodeError) as exc:
            return reply('400 Bad Request',error=str(exc))
        except sqlite3.OperationalError:
            return reply('503 Service Unavailable',error='Database unavailable. Try again.')
        return app(env,start)
    return middleware
