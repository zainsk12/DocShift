"""Run python backend/local.py from the project root."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from lambda_function import LIMIT, lambda_handler

WEB = Path(__file__).resolve().parents[1] / "web"


class Handler(BaseHTTPRequestHandler):
    def send_bytes(self, status, mime, data):
        self.send_response(status)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urlsplit(self.path).path
        assets = {"/": "text/html", "/index.html": "text/html",
                  "/style.css": "text/css", "/app.bundle.js": "text/javascript",
                  "/ocr.bundle.js": "text/javascript"}
        if path not in assets:
            return self.send_error(404)
        data = (WEB / (path[1:] or "index.html")).read_bytes()
        if assets[path] == "text/html":
            data = data.replace(b'name="compare-api" content=""', b'name="compare-api" content="/compare"')
        self.send_bytes(200, assets[path], data)

    def do_POST(self):
        try:
            size = int(self.headers.get("Content-Length", "-1"))
            if size < 0:
                raise ValueError
            if size > LIMIT:
                return self.send_error(413)
            body = self.rfile.read(size).decode()
        except ValueError:
            return self.send_error(400)
        event = {"rawPath": urlsplit(self.path).path, "body": body,
                 "requestContext": {"http": {"method": "POST"}}}
        result = lambda_handler(event, None)
        self.send_bytes(result["statusCode"], "application/json", result["body"].encode())


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8765), Handler) as server:
        print("DocShift at http://127.0.0.1:8765", flush=True)
        server.serve_forever()
