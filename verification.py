"""Short-lived, session and repair specific closure challenges."""
import hashlib
import hmac
import json
import os
import re
import secrets
import time
from email.message import EmailMessage
from email.headerregistry import Address
from urllib.request import Request, build_opener, HTTPRedirectHandler

import jobs
from workshop import number, open_fault

# Restarting Relay invalidates outstanding challenges. No plaintext code is persisted.
_KEY=secrets.token_bytes(32)


def required():
    return os.getenv('RELAY_CLOSURE_OTP')=='1'


def binding(db,ids,session):
    if not isinstance(ids,list) or not 1<=len(ids)<=500:
        raise ValueError('Select open repairs.')
    refs=[]
    for fid in sorted(number(i) for i in ids):
        open_fault(db,fid,pending=True)
        row=db.execute("""SELECT MAX(id) FROM signoffs WHERE fault_id=? AND decision IS NULL""",(fid,)).fetchone()
        update=db.execute('SELECT MAX(id) FROM repairs WHERE fault_id=?',(fid,)).fetchone()
        refs.append((fid,row[0],update[0]))
    return hashlib.sha256((session+json.dumps(refs)).encode()).hexdigest()


def signature(request,code):
    return hmac.digest(_KEY,(request+code).encode(),'sha256').hex()


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None


def deliver(address,code,ids):
    msg=EmailMessage()
    msg['From']=os.environ['RELAY_SMTP_FROM']
    msg['To']=Address(addr_spec=address)
    msg['Subject']='Relay | Confirm repair closure'
    msg.set_content(f'Your Relay verification code is {code}. Valid for five minutes. Reports: '+
                    ', '.join(str(i) for i in ids)+'. Do not share this code.')
    jobs.send_message(msg,address)
    endpoint=os.getenv('RELAY_SMS_URL','')
    if not endpoint:
        return False
    try:
        phone=json.loads(os.getenv('RELAY_SMS_NUMBERS','{}')).get(address)
        token=os.environ['RELAY_SMS_TOKEN']
        if not endpoint.startswith('https://') or not token or not re.fullmatch(r'\+[1-9][0-9]{7,14}',phone or ''):
            return False
        payload=json.dumps(dict(to=phone,message=f'Relay code {code}. Expires in five minutes.')).encode()
        req=Request(endpoint,payload,{'Authorization':'Bearer '+token,'Content-Type':'application/json'})
        with build_opener(NoRedirect()).open(req,timeout=5) as response:
            return 200<=response.status<300
    except (OSError,ValueError,KeyError,TypeError,AttributeError):
        return False


def issue(db,user,ids,session):
    if not required() or not jobs.configured():
        raise ValueError('Configure SMTP before sending closure codes.')
    uid=user['id']
    request=binding(db,ids,session)
    now=int(time.time())
    if db.execute('SELECT 1 FROM closure_codes WHERE actor=? AND sent>?',(uid,now-60)).fetchone():
        raise ValueError('Wait one minute before requesting another code.')
    code=f'{secrets.randbelow(1000000):06d}'
    db.execute('INSERT OR REPLACE INTO closure_codes VALUES(?,?,?,?,0)',(uid,request,signature(request,code),now))
    try:
        return deliver(user['email'],code,ids)
    except (OSError,ValueError,KeyError,jobs.MessageError):
        raise ValueError('Could not deliver email. Check SMTP configuration.') from None


def verify(db,user,ids,session,value):
    uid=user['id']
    challenge=db.execute('SELECT * FROM closure_codes WHERE actor=?',(uid,)).fetchone()
    if user['role']!='Admin' or not challenge or challenge['sent']<=time.time()-300 or challenge['attempts']>=5:
        raise ValueError('Request a fresh closure code.')
    request=binding(db,ids,session)
    if challenge['request']!=request:
        raise ValueError('The selection or session changed. Request a new code.')
    if not isinstance(value,str) or not hmac.compare_digest(challenge['signature'],signature(request,value)):
        # This runs before any business writes. Only the failed attempt should commit.
        db.execute('UPDATE closure_codes SET attempts=attempts+1 WHERE actor=?',(uid,))
        db.commit()
        raise ValueError('Incorrect closure code.')
    db.execute('DELETE FROM closure_codes WHERE actor=?',(uid,))
