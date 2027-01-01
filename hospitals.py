"""One database, session namespace, recall cache and backup destination per hospital."""
from contextlib import closing, nullcontext
import re
import threading

import auth
import backups
from workshop import text


def primary_reader(db, primary, branch, connect):
    # Opening another reader of the same DB while a writer waits to commit
    # would block both requests. Reuse the primary snapshot when already local.
    return closing(connect(primary)) if branch else nullcontext(db)


def database(primary, code):
    return primary.parent / (primary.name + '.branches') / f'b{code}.sqlite3'


def branch_owner(db):
    row=db.execute('SELECT account FROM supervisor WHERE id=1').fetchone()
    return row[0] if row else None


def directory(db):
    return [dict(id=0,name='Primary hospital')]+[dict(row) for row in db.execute('SELECT * FROM branches ORDER BY name')]


def register(db, user, data, primary, initialize, connect):
    if user['id']!=branch_owner(db) or user['role']!='Admin' or not user.get('central'):
        raise ValueError('Only the central Super Admin can create a branch.')
    name=text(data.get('name'),64)
    if any(r['name'].casefold()==name.casefold() for r in directory(db)):
        raise ValueError('Hospital name already in use.')
    code=db.execute('SELECT COALESCE(MAX(id),0)+1 FROM branches').fetchone()[0]
    while code<=9999 and database(primary,code).exists():
        code+=1
    if code>9999:
        raise ValueError('No more branch numbers available.')
    path=database(primary,code)
    path.parent.mkdir(parents=True,exist_ok=True)
    path.touch(mode=0o600,exist_ok=False)
    initialize(path,False)
    with closing(connect(path)) as branch, branch:
        # This identity may only be assumed via an active central session.
        branch.execute("INSERT INTO users(id,email,name,role) VALUES(1,?,?,'Admin')",
                       (user['email'],user['name']))
        branch.execute("INSERT INTO workspace_info VALUES('branch_proxy','1')")
        auth.audit(branch,1,'Opened hospital',name)
    db.execute('INSERT INTO branches VALUES(?,?)',(code,name))
    data['id']=code


def mount(root, primary, connect, initialize, factory, manager):
    apps={}
    lock=threading.Lock()

    def route(env,start):
        match=re.fullmatch(r'/b([1-9][0-9]{0,3})(/.*)',env.get('PATH_INFO',''))
        if not match:
            return root(env,start)
        code=int(match[1])
        path=database(primary,code)
        with closing(connect(primary)) as db:
            row=db.execute('SELECT name FROM branches WHERE id=?',(code,)).fetchone()
        if not row or not path.is_file():
            start('404 Not Found',[('Content-Type','application/json')])
            return [b'{"error":"Hospital unavailable."}']
        with lock:
            if code not in apps:
                initialize(path,False,primary=primary,branch=code)
                apps[code]=factory(path,backups.Backups(path,manager.folder.parent))
        request=dict(env,PATH_INFO=match[2])
        request.update({'relay.branch':code,'relay.name':row[0],'relay.primary':primary})
        return apps[code](request,start)
    return route
