"""Turn on Continue with Google: shows the steps, installs the package and saves the client ID."""
import importlib.util
from pathlib import Path
import re
import subprocess
import sys
import webbrowser

from auth import CLIENT_ID

SAVED = Path(__file__).resolve().parent / 'data' / 'google-client-id.txt'
PAGE = 'https://console.cloud.google.com/auth/clients'
STEPS = f'''
SET UP "CONTINUE WITH GOOGLE"
=============================
Google's page opens in your browser. Sign in there, then:

 1. Create a project if Google asks. Name it Relay.
 2. If Google asks for app details, enter the name Relay and your email,
    and choose EXTERNAL as the audience.
 3. Open CLIENTS, click CREATE CLIENT and choose WEB APPLICATION.
 4. Under AUTHORIZED JAVASCRIPT ORIGINS add both of these lines:
        http://localhost
        http://localhost:8765
    Leave the redirect URIs empty. Click CREATE.
 5. Open AUDIENCE. Under TEST USERS add your own Gmail address and the
    Gmail address of everyone who will use Google to sign in.
 6. Go back to CLIENTS and copy the CLIENT ID. It ends with
    .apps.googleusercontent.com

Page: {PAGE}
'''


def problem(value):
    if value.startswith('GOCSPX'):
        return 'That is the client SECRET. Relay does not need it. Copy the client ID instead.'
    if not re.fullmatch(CLIENT_ID, value):
        return 'That does not look like a client ID. It ends with .apps.googleusercontent.com'
    return ''


def install():
    if importlib.util.find_spec('google') and importlib.util.find_spec('google.auth') and importlib.util.find_spec('requests'):
        return True
    print('\nInstalling the Google sign-in package. This can take a minute.\n')
    return subprocess.run([sys.executable, '-m', 'pip', 'install', 'google-auth[requests]>=2.30,<3']).returncode == 0


def main():
    print(STEPS)
    if SAVED.is_file():
        print('A client ID is already saved. Paste a new one to replace it, or press Enter to keep it.\n')
    webbrowser.open(PAGE)
    while True:
        value = input('Paste the client ID here and press Enter: ').strip().strip('"\'')
        if not value and SAVED.is_file():
            break
        wrong = problem(value)
        if not wrong:
            SAVED.parent.mkdir(exist_ok=True)
            SAVED.write_text(value + '\n', 'utf-8')
            break
        print('  ' + wrong + '\n')
    if not install():
        return 'The client ID is saved, but the package did not install. Check your internet and run this again.'
    return ('Done. Now double-click Start Relay, open http://localhost:8765 and choose Continue with Google.\n'
            'If Google says "origin not allowed", wait 5 minutes. New settings can take time to start working.')


if __name__ == '__main__':
    try:
        print('\n' + main())
    except (KeyboardInterrupt, EOFError):
        print('\nStopped. Run this again when you have the client ID.')
