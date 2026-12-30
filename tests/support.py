"""Seed a named, authenticated test session in an isolated temporary database."""
from contextlib import closing
import secrets
import time
from auth import digest
from app import connect, create_app


def signed_in_app(path, *args, role='Admin', solo=True, **kwargs):
    token = secrets.token_urlsafe()
    with closing(connect(path)) as db, db:
        # Older workflow tests exercise direct admin repairs in explicit solo mode.
        if solo:
            db.execute("INSERT OR REPLACE INTO workspace_info VALUES('solo_admin','yes')")
        actor = db.execute('INSERT INTO users(name,email,role) VALUES(?,?,?)',
                           ('Test user',secrets.token_hex(8)+'@example.test',role)).lastrowid
        db.execute('INSERT INTO sessions VALUES(?,?,?)',(digest(token),actor,int(time.time())+3600))
    app = create_app(path,*args,**kwargs)

    def request(env, start):
        return app(dict(env,HTTP_COOKIE='relay='+token,HTTP_X_RELAY='1'),start)
    request.token = token
    return request
