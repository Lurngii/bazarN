// Service worker: guarda la interfaz para que la app se instale y abra rápido.
// Las consultas al bazar (nosbazar.com) van siempre por la red.
const CACHE = "bazar-nostale-v92";
const SHELL = ["./", "index.html", "styles.css", "app.js", "bazar.js", "avisos.js", "actualizar.js", "optimizar.js", "ruleta.js", "hadas.js", "paginas.js", "puntos.js", "golpe.js", "captura.js", "ventana.js", "compartir.js", "dano.js", "beneficio.js", "horarios.js", "ficha.js", "monstruos.js", "monstruo.js", "efectos.js", "mapas.js", "ts.js", "raids.js", "planos.js", "experiencia.js", "bonosxp.js", "reparto.js", "iconos.js", "cambios.js", "manifest.webmanifest", "icons/logo.png", "icons/icon-192.png", "icons/icon-512.png", "datos/objetos.json", "datos/iconos.png", "datos/perfeccion.png", "datos/razas.png", "datos/cristales.png", "datos/dano.json", "datos/fichas.json", "datos/monstruos.json", "datos/efectos.json", "datos/efectos.png", "datos/mapas.json", "datos/ts.json", "datos/raids.json", "datos/drops-mapa.json", "datos/planos.json", "datos/palancas.png", "datos/nosapki.json", "datos/optimizacion.json", "datos/cambios.txt", "exe/Version.cs"];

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
  // Las páginas (/mapas, /hadas) no son archivos: todas son index.html.
  const page = req.mode === "navigate";
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (page && !res.ok) return caches.match("index.html").then((hit) => hit || res);
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(page ? "index.html" : req, copy)); }
        return res;
      })
      .catch(() => caches.match(page ? "index.html" : req).then((hit) => hit || Response.error())),
  );
});