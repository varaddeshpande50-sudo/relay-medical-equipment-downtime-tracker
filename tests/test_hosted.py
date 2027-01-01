"""Exercise the hosted WSGI entry point on a disposable volume."""
from pathlib import Path
import secrets
import tempfile
import unittest
from unittest.mock import patch

import hosted
from test_workspace import Client


class HostedRelay(unittest.TestCase):
    host = 'relay.example.test'

    def start(self):
        service = hosted.create()
        self.addCleanup(service.stop.set)
        return service

    def test_setup_persistence_and_host_checks(self):
        code = secrets.token_urlsafe(32)
        with tempfile.TemporaryDirectory() as home, patch.dict('os.environ', {
            'RELAY_HOST': self.host, 'RELAY_DATA_DIR': home, 'RELAY_SETUP_CODE': code
        }, clear=True):
            with patch('hosted.jobs.start') as jobs:
                server = self.start()
                jobs.assert_called_once()
                results = []
                server(dict(PATH_INFO='/healthz', REQUEST_METHOD='GET'), lambda s,h:results.append(s))
                self.assertEqual(results, ['200 OK'])
                creds = dict(email='admin@example.test',password=secrets.token_urlsafe(24),name='Owner')
                options = dict(HTTP_HOST=self.host, HTTP_ORIGIN='https://'+self.host)
                c = Client(server)
                c.call('dashboard', status=401, headers=options)
                c.call('sign-in', creds, 403, dict(options, HTTP_ORIGIN='https://wrong.example.test'))
                c.call('sign-in', creds, 400, options)
                c.call('sign-in', dict(creds, setup_code=code), 200, options)
                self.assertTrue(c.cookies['relay']['secure'])
                self.assertTrue(c.cookies['relay']['httponly'])
                self.assertEqual(c.call('dashboard', headers=options)['equipment'], [])
                c.call('equipment',dict(asset_tag='H1',name='Test unit',location='ICU'),201,options)
                c.call('branch',dict(name='Second hospital'),201,options)
                self.assertTrue((Path(home)/'clinic.sqlite3').is_file())
                c = Client(self.start())
                c.call('sign-in', creds, 200, options)
                self.assertEqual(c.call('dashboard', headers=options)['equipment'][0]['asset_tag'], 'H1')
                self.assertFalse(c.call('session',headers=options)['setup'])

    def test_no_open_registration(self):
        with tempfile.TemporaryDirectory() as home, patch.dict('os.environ', {
            'RELAY_HOST': self.host, 'RELAY_DATA_DIR': home
        },clear=True):
            with self.assertRaisesRegex(RuntimeError, 'RELAY_SETUP_CODE'):
                hosted.create()
