"""Serve the PhotoSort UI over loopback."""
from argparse import ArgumentParser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit


ASSETS = Path(__file__).with_name("static")
ROUTES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/style.css": ("style.css", "text/css; charset=utf-8"),
    "/app.mjs": ("app.mjs", "text/javascript; charset=utf-8"),
    "/engine.mjs": ("engine.mjs", "text/javascript; charset=utf-8"),
    "/worker.mjs": ("worker.mjs", "text/javascript; charset=utf-8"),
    "/samples.mjs": ("samples.mjs", "text/javascript; charset=utf-8"),
}
CSP = (
    "default-src 'self'; img-src 'self' blob:; "
    "worker-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; "
    "frame-ancestors 'none'; object-src 'none'"
)


class PhotoHandler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def do_GET(self):
        route = ROUTES.get(urlsplit(self.path).path)
        if route is None:
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        filename, media_type = route
        data = (ASSETS / filename).read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", media_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)


def serve(port):
    with ThreadingHTTPServer(("127.0.0.1", port), PhotoHandler) as server:
        print(f"PhotoSort is ready at http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = ArgumentParser(description="Review duplicate and similar photos on this device.")
    commands = parser.add_subparsers(dest="command", required=True)
    start = commands.add_parser("serve", help="Start the loopback dashboard")
    start.add_argument("--port", type=int, default=8153)
    args = parser.parse_args()
    if not 0 <= args.port <= 65535:
        parser.error("The port must be from 0 to 65535.")
    serve(args.port)


if __name__ == "__main__":
    main()
