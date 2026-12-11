"""Builds the single-file upload for CrazyGames (its uploader rejects archives).

Inlines every local <link rel="stylesheet"> and <script src> of <game>/index.html.
External scripts (the CrazyGames SDK) stay as they are.

Usage (from WebOyunlar/):  python _ortak/build_single.py BagajUstasi
Output: <game>_upload/index.html
"""
import os
import re
import sys


def build(game):
    root = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), game)
    html = open(os.path.join(root, "index.html"), encoding="utf-8").read()

    def css(m):
        return "<style>\n" + open(os.path.join(root, m.group(1)), encoding="utf-8").read() + "\n</style>"

    def js(m):
        src = m.group(1)
        if src.startswith(("http:", "https:", "//")):
            return m.group(0)
        code = open(os.path.join(root, src), encoding="utf-8").read()
        if "</script" in code:
            raise SystemExit(f"{src} contains </script")
        return "<script>\n" + code + "\n</script>"

    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, html)
    html = re.sub(r'<script src="([^"]+)"></script>', js, html)
    out_dir = root + "_upload"
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, "index.html")
    open(out, "w", encoding="utf-8", newline="\n").write(html)
    print(out, len(html.encode("utf-8")), "bytes")


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "CamurAvcisi")
