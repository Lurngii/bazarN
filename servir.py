# Servidor local de servir.bat: el de Python, pero sin que el navegador guarde copias viejas de los archivos.
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        if self.path.split("?")[0] in ("/", "/index.html"):
            self.send_header("Clear-Site-Data", '"cache"')  # borra las que ya hubiera; no toca los ajustes
        super().end_headers()


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8081), Handler).serve_forever()
