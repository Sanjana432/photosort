from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
import threading
import unittest

from photosort.__main__ import PhotoHandler


class AssetServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), PhotoHandler)
        cls.thread = threading.Thread(
            target=cls.server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True
        )
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def response(self, method, path):
        connection = HTTPConnection("127.0.0.1", self.server.server_port, timeout=3)
        try:
            connection.request(method, path)
            response = connection.getresponse()
            return response.status, response.headers, response.read()
        finally:
            connection.close()

    def test_serves_page_and_module_worker_with_restrictive_headers(self):
        status, headers, page = self.response("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn(b"Scan sample photos", page)
        self.assertIn("connect-src 'none'", headers["Content-Security-Policy"])
        status, headers, body = self.response("GET", "/worker.mjs")
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "text/javascript; charset=utf-8")
        self.assertIn(b"createImageBitmap", body)

    def test_serves_only_assets_and_has_no_upload_endpoint(self):
        self.assertEqual(self.response("GET", "/../README.md")[0], 404)
        self.assertEqual(self.response("POST", "/upload")[0], 501)
