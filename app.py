"""Loopback-only demo server and single-file exporter. Standard library only."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import secrets
import threading
import webbrowser

from tracing import capture

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
SLOTS = threading.BoundedSemaphore(3)


def page(live=False):
    def read(name):
        return (WEB / name).read_text(encoding="utf-8")
    return (read("index.html").replace("/*STYLE*/", read("style.css"))
            .replace("/*ENGINE*/", read("engine.js"))
            .replace("/*DATA*/", "const LIVE=" + json.dumps(live) + ", D=" + read("bundle.json")
                     + ", STUDY=" + read("study.json") + ";")
            .replace("/*APP*/", read("ui.js")))


class Handler(BaseHTTPRequestHandler):
    def respond(self, data, kind="application/json", status=200):
        body = data.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", kind + "; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/":
            self.respond(page(True), "text/html")
        elif self.path == "/health":
            self.respond('{"status":"ok"}')
        else:
            self.send_error(404)

    def do_POST(self):
        if self.path != "/api/run":
            return self.send_error(404)
        host = f"127.0.0.1:{self.server.server_port}"
        if self.headers.get("Host") != host or self.headers.get("Origin", "http://"+host) != "http://"+host:
            return self.send_error(403)
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 1024 or self.headers.get_content_type() != "application/json":
                raise ValueError
            args = json.loads(self.rfile.read(size))
            label, delay, rate = (args[k] for k in ("label", "delay", "rate"))
            if type(label) is not int or not 0 <= label <= 5:
                raise ValueError
            if not 0.1 <= delay <= 15 or not 0 <= rate <= 1:
                raise ValueError
        except (ValueError, KeyError, TypeError, RecursionError):
            return self.respond('{"error":"Invalid experiment settings"}', status=400)
        if not SLOTS.acquire(blocking=False):
            return self.respond('{"error":"Busy, please retry"}', status=429)
        try:
            seed = secrets.randbelow(10**8)
            self.respond(json.dumps(dict(seed=seed, split="live", label=label, delay=delay,
                                         rate=rate, **capture(seed, label, delay, rate))))
        finally:
            SLOTS.release()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--export", action="store_true")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    if args.export:
        (ROOT / "TracePilot.html").write_text(page(), encoding="utf-8")
    else:
        with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
            url = f"http://127.0.0.1:{server.server_port}/"
            print(f"TracePilot running at {url}  |  Ctrl+C to quit", flush=True)
            if not args.no_browser:
                webbrowser.open(url)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
