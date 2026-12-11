"""Local dev server for cover and video capture.

Serves <game>/ and accepts:
  POST /save/<name>.png          -> <game>/covers/<name>.png
  POST /frame/<mode>-<0000>.jpg  -> <game>/tools/frames/<mode>-<0000>.jpg

Usage (from WebOyunlar/):  python _ortak/save_server.py BagajUstasi 8126
"""
import http.server
import os
import re
import sys

GAME = sys.argv[1] if len(sys.argv) > 1 else "BagajUstasi"
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8126
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), GAME)
COVERS = os.path.join(ROOT, "covers")
FRAMES = os.path.join(ROOT, "tools", "frames")
NAME = re.compile(r"^/save/([a-z0-9_-]{1,40}\.png)$")
FRAME = re.compile(r"^/frame/([a-z]{1,10}-[0-9]{4}\.jpg)$")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass

    def _store(self, folder, name, magic):
        length = int(self.headers.get("Content-Length", 0))
        if length <= 0 or length > 20_000_000:
            return self.send_error(400)
        data = self.rfile.read(length)
        if not data.startswith(magic):
            return self.send_error(400)
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, name), "wb") as fh:
            fh.write(data)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")

    def do_POST(self):
        f = FRAME.match(self.path)
        if f:
            return self._store(FRAMES, f.group(1), b"\xff\xd8")
        m = NAME.match(self.path)
        if m:
            return self._store(COVERS, m.group(1), b"\x89PNG")
        self.send_error(400)


if __name__ == "__main__":
    print(f"serving {ROOT} on http://localhost:{PORT}", flush=True)
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
