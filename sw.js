// Guarda la app en el móvil para que abra sin internet.
// Al cambiar archivos, sube el número de VERSION para que los móviles descarguen lo nuevo.
const VERSION = "ha-v24";
// El audio de las sesiones no va en esta lista: se guarda la primera vez que se prepara cada sesión.
const ARCHIVOS = [
  "./", "index.html", "css/estilos.css", "manifest.webmanifest",
  "js/config.js", "js/datos.js", "js/almacen.js", "js/tema.js", "js/pantallas.js", "js/plan.js", "js/fondo.js", "js/reproductor.js", "js/pareja.js", "js/animacion.js", "js/sesion.js", "js/app.js",
  "audio/modos.json", "audio/programas.json", "audio/silencio.mp3", "audio/voces/espana_chica/indice.json",
  "iconos/icono.svg", "iconos/icono-192.png", "iconos/icono-512.png", "fuentes/newsreader-latin.woff2",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;   // el tiempo (Open-Meteo) va siempre por red
  // "Probar voces" y los índices de cada voz cambian a menudo (las voces 4 y 5 se van completando):
  // primero la red (y se guarda); sin conexión, lo guardado. Cada audio lleva ?v=… y cambia de nombre si cambia.
  if (url.pathname.includes("/audio/probar_voces/") || url.pathname.endsWith("/indice.json")) {
    e.respondWith(fetch(e.request).then((resp) => {
      if (resp.ok) { const copia = resp.clone(); caches.open(VERSION).then((c) => c.put(e.request, copia)); }
      return resp;
    }).catch(() => caches.match(e.request)));
    return;
  }
  // Primero lo guardado; si no está, de la red (y se guarda para la próxima vez).
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((resp) => {
    if (resp.ok) { const copia = resp.clone(); caches.open(VERSION).then((c) => c.put(e.request, copia)); }
    return resp;
  })));
});
