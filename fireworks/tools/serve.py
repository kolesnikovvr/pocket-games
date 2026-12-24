"""Local server for development: python tools/serve.py [port]. Also takes the picture for preview.png."""
import http.server, os, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a): super().__init__(*a, directory=root)
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()
    def log_message(self, *a): pass
    def do_POST(self):
        name = os.path.basename(self.path)
        data = self.rfile.read(min(int(self.headers["Content-Length"]), 8_000_000))
        if self.path != "/save/preview.png" or self.headers.get("Origin", "").split("//")[-1] != self.headers["Host"] or data[:4] != b"\x89PNG":
            return self.send_error(403)
        with open(os.path.join(root, "docs", name), "wb") as f: f.write(data)
        self.send_response(204); self.end_headers()
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8811
print(os.getpid(), flush=True)
http.server.ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
