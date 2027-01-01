"""Set a new password for an administrator. Run it on the computer that holds the database.

Your records are not changed. A database backup is made first.
"""
from contextlib import closing
from getpass import getpass
from pathlib import Path
import sys

import auth
import backups
from app import ROOT, connect


def reset(path, user_id, password):
    hashed = auth.password_hash(password)
    with closing(connect(path)) as db, db:
        if not db.execute("UPDATE users SET password=? WHERE id=? AND role='Admin' AND enabled=1", (hashed, user_id)).rowcount:
            raise ValueError('Choose an active administrator.')
        db.execute('DELETE FROM sessions WHERE user_id=?', (user_id,))
        auth.audit(db, user_id, 'Reset own password on this computer')


def main(path):
    if not path.is_file():
        return f'No database found at {path}. Start Relay once first.'
    with closing(connect(path)) as db:
        admins = db.execute("SELECT id,name,email FROM users WHERE role='Admin' AND enabled=1 ORDER BY id").fetchall()
    if not admins:
        return 'No administrator exists yet. Start Relay and create one with the setup code in its window.'
    print('Administrators in this copy of Relay:\n')
    for number, row in enumerate(admins, 1):
        print(f'  {number}. {row["name"]}  |  sign in with: {row["email"]}')
    choice = '1' if len(admins) == 1 else input('\nWhich one is yours? Type the number: ').strip()
    if not choice.isdigit() or not 1 <= int(choice) <= len(admins):
        return 'Nothing changed. Run this again and type a number from the list.'
    user = admins[int(choice) - 1]
    print(f'\nNew password for {user["email"]} (at least 12 characters).')
    print('Nothing appears while you type. That is normal.\n')
    first = getpass('New password: ')
    if first != getpass('Type it again: '):
        return 'The two passwords do not match. Nothing changed. Run this again.'
    try:
        auth.password_hash(first)
        backups.Backups(path).make()
        reset(path, user['id'], first)
    except ValueError as exc:
        return f'{exc} Nothing changed. Run this again.'
    return f'Done. Sign in with {user["email"]} and your new password.'


if __name__ == '__main__':
    print('\n' + main(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'data' / 'clinic.sqlite3'))
