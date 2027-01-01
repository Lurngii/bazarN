// Service worker: guarda la interfaz para que la app se instale y abra rápido.
// Las consultas al bazar (nosbazar.com) van siempre por la red.
const CACHE = "bazar-nostale-v74";
const SHELL = ["./", "index.html", "styles.css", "app.js", "bazar.js", "avisos.js", "actualizar.js", "optimizar.js", "ruleta.js", "hadas.js", "paginas.js", "puntos.js", "golpe.js", "captura.js", "ventana.js", "compartir.js", "dano.js", "beneficio.js", "horarios.js", "ficha.js", "iconos.js", "cambios.js", "manifest.webmanifest", "icons/logo.png", "icons/icon-192.png", "icons/icon-512.png", "datos/objetos.json", "datos/iconos.png", "datos/perfeccion.png", "datos/dano.json", "datos/fichas.json", "datos/nosapki.json", "datos/optimizacion.json", "datos/cambios.txt", "exe/Version.cs"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Al pulsar una notificación se vuelve a la app.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window" }).then((list) => (list[0] ? list[0].focus() : self.clients.openWindow("./"))));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Solo la interfaz propia: primero la red (última versión) y, sin conexión, la copia guardada.
  if (url.origin !== self.location.origin || url.pathname.endsWith("/actualizacion")) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("index.html"))),
  );
});