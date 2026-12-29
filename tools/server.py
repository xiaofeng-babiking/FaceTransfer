"""Serve FaceTransfer on the loopback interface without uploading images."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".js": "text/javascript",
                      ".wasm": "application/wasm"}

    def send_head(self):
        # Serve only application files, keeping Git metadata and local outputs private.
        resource = Path(self.translate_path(self.path)).resolve()
        if resource not in (ROOT, ROOT / 'index.html') and not (
            resource.is_file() and (
                (resource.parent == ROOT / 'src' and resource.suffix in {'.js', '.css', '.svg'})
                or resource.parent == ROOT / 'vendor'
            )
        ):
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; worker-src 'self' blob:; base-uri 'none'; object-src 'none'; frame-ancestors 'none'")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv)>1 else 5182
    serve = partial(Handler, directory=str(ROOT))
    with ThreadingHTTPServer(('127.0.0.1', port), serve) as server:
        print(f'FaceTransfer  http://127.0.0.1:{port}/', flush=True)
        server.serve_forever()
