"""Production entry point behind a TLS-terminating proxy, one process per disk."""
import atexit
from contextlib import closing
import os
from pathlib import Path
import re
import sqlite3

import app
import backups
import hospitals
import jobs


def create():
    host = os.getenv('RELAY_HOST') or os.getenv('RENDER_EXTERNAL_HOSTNAME', '')
    if not re.fullmatch(r'[a-z0-9-]+(?:\.[a-z0-9-]+)+', host):
        raise RuntimeError('Configure the exact external HTTPS hostname.')
    volume = Path(os.environ.get('RELAY_DATA_DIR', '/var/data'))
    if not volume.is_absolute() or not volume.is_dir():
        raise RuntimeError('Mount the persistent data directory before starting Relay.')
    path = volume / 'clinic.sqlite3'
    app.initialize(path, demo=False)
    with closing(app.connect(path)) as db:
        for code, in db.execute('SELECT id FROM branches').fetchall():
            child = hospitals.database(path, code)
            if not child.is_file():
                raise RuntimeError('A hospital database is missing from the volume.')
            app.initialize(child, False, primary=path, branch=code)
        first = not db.execute('SELECT 1 FROM users').fetchone()
    code = os.getenv('RELAY_SETUP_CODE', '') if first else None
    if first and len(code.strip()) < 24:
        raise RuntimeError('Set a private RELAY_SETUP_CODE of at least 24 characters.')
    manager = backups.Backups(path)
    service = app.create_app(path, setup_code=code, manager=manager, https_host=host)
    stop = jobs.start(manager, app.connect)
    atexit.register(stop.set)

    def application(env, start):
        if env.get('PATH_INFO') == '/healthz' and env.get('REQUEST_METHOD') in ('GET', 'HEAD'):
            try:
                with closing(sqlite3.connect(path.as_uri()+'?mode=ro', uri=True, timeout=2)) as db:
                    db.execute('SELECT 1 FROM workspace_info LIMIT 1').fetchone()
                status = '200 OK'
            except sqlite3.Error:
                status = '503 Service Unavailable'
            start(status, [('Content-Length', '0'), ('Cache-Control', 'no-store')])
            return [b'']
        if env.get('HTTP_HOST') != host:
            start('403 Forbidden', [('Content-Length', '0')])
            return [b'']

        def reply(status, headers, exc_info=None):
            headers.extend([('Strict-Transport-Security', 'max-age=31536000'),
                            ('Referrer-Policy', 'same-origin'),
                            ('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=(self)')])
            return start(status, headers, exc_info) if exc_info else start(status, headers)

        return service(env, reply)

    application.stop = stop
    return application
