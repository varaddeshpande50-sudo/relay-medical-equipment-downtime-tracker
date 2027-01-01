"""Windows local browser launcher; the original Relay source is unchanged."""
import functools
import runpy
from socketserver import ThreadingMixIn
from wsgiref import simple_server

class BrowserServer(ThreadingMixIn, simple_server.WSGIServer):
    daemon_threads = True
    def get_request(self):
        connection, address = super().get_request()
        connection.settimeout(30)
        return connection, address

simple_server.make_server = functools.partial(simple_server.make_server, server_class=BrowserServer)
runpy.run_module('app', run_name='__main__')
