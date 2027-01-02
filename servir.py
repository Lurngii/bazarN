# Servidor local de servir.bat: el de Python, pero sin que el navegador guarde copias viejas de los archivos.
import socket
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    # Las páginas de la app (/mapas, /hadas) no son archivos: todas las sirve index.html.
    def translate_path(self, path):
        page = path.split("?")[0].split("#")[0][1:]
        if page and "." not in page and "/" not in page:
            path = "/index.html"
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        if self.path.split("?")[0] in ("/", "/index.html"):
            self.send_header("Clear-Site-Data", '"cache"')  # borra las que ya hubiera; no toca los ajustes
        super().end_headers()


if __name__ == "__main__":
    # Windows deja que dos servidores compartan el puerto, y contestaría el que ya estaba abierto, quizá de una versión vieja.
    with socket.socket() as probe:
        if probe.connect_ex(("127.0.0.1", 8081)) == 0:
            print(" Ya hay otra ventana de servir.bat (o Mecapoluto.exe) abierta. Cierrala y vuelve a probar.")
            input(" Pulsa Intro para salir.")
            sys.exit(1)
    server = ThreadingHTTPServer(("127.0.0.1", 8081), Handler)
    webbrowser.open("http://localhost:8081/")
    server.serve_forever()
