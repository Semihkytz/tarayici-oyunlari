"""Local dev server: serves the game folder and saves PNGs POSTed to /save/<name>.png into covers/.

Run from the repo root:  python WebOyunlar/CamurAvcisi/tools/save_server.py
Then open http://localhost:8124 and load tools/cover.js (see YUKLEME.md).
"""
import http.server
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "covers")
NAME = re.compile(r"^/save/([a-z0-9_-]{1,40}\.png)$")
FRAMES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frames")
FRAME = re.compile(r"^/frame/([a-z]{1,10}-[0-9]{4}\.jpg)$")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        f = FRAME.match(self.path)
        if f and 0 < length <= 20_000_000:
            data = self.rfile.read(length)
            if not data.startswith(b"\xff\xd8"):
                self.send_error(400)
                return
            os.makedirs(FRAMES, exist_ok=True)
            with open(os.path.join(FRAMES, f.group(1)), "wb") as fh:
                fh.write(data)
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"ok")
            return
        m = NAME.match(self.path)
        if not m or length <= 0 or length > 20_000_000:
            self.send_error(400)
            return
        data = self.rfile.read(length)
        if not data.startswith(b"\x89PNG"):
            self.send_error(400)
            return
        os.makedirs(OUT, exist_ok=True)
        with open(os.path.join(OUT, m.group(1)), "wb") as f:
            f.write(data)
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")


if __name__ == "__main__":
    http.server.ThreadingHTTPServer(("127.0.0.1", 8124), Handler).serve_forever()
