// Proa del Plata · service worker: guarda el juego en el celular para jugar sin internet.
// Cambiar VERSION cada vez que se publica, para que los celulares bajen lo nuevo.
const VERSION = 'pdp-2026-12-05a';
// Las librerías de afuera (three.js, etc.) van en un cajón aparte que NO se borra al actualizar.
// Cambiar LIBS solo si se cambia la versión de alguna librería.
const LIBS = 'pdp-librerias-1';
const CORE = [
  './', './index.html', './manifest.webmanifest',
  './js/app.js', './js/reglas.js', './js/ia.js', './js/escena.js', './js/barcos.js', './js/sonido.js', './js/red.js', './js/vigias.js', './js/campana.js', './texturas/agua-normales.jpg', './modelos/barcos.glb', './arte/portada.webp', './arte/logo.webp', './texturas/madera-casco.webp', './texturas/madera-cubierta.webp', './texturas/lona-vela.webp', './texturas/toon-madera.webp', './texturas/toon-cubierta.webp', './texturas/toon-vela.webp',
  './vigias/bermudez-alarma.webp', './vigias/bermudez-averiado.webp', './vigias/bermudez-burla.webp', './vigias/bermudez-catalejo.webp', './vigias/bermudez-festejo.webp', './vigias/bermudez-hundido.webp', './vigias/bermudez-neutro.webp', './vigias/bermudez-victoria.webp', './vigias/chirola-alarma.webp', './vigias/chirola-averiado.webp', './vigias/chirola-burla.webp', './vigias/chirola-catalejo.webp', './vigias/chirola-festejo.webp', './vigias/chirola-hundido.webp', './vigias/chirola-neutro.webp', './vigias/chirola-victoria.webp',
  './iconos/icon-192.png', './iconos/icon-512.png', './iconos/icon-maskable-512.png',
];
// Se guardan al instalar, así el juego abre sin internet aunque sea la primera vez.
const LIB_FILES = [
  "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
  "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/lines/LineMaterial.js",
  "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/lines/LineSegments2.js",
  "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/lines/LineSegmentsGeometry.js",
  "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js",
  "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/objects/Sky.js",
  "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/objects/Water.js",
  "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js",
  "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js",
  "https://fonts.googleapis.com/css2?family=Dela+Gothic+One&family=M+PLUS+Rounded+1c:wght@500;800&display=swap",
];
const CDN = [ "https://cdn.jsdelivr.net/", "https://fonts.googleapis.com/", "https://fonts.gstatic.com/" ];
// Si internet tarda más que esto, se abre lo guardado (señal floja = como sin señal).
const ESPERA = 3000;
// Cuándo fue la última vez que internet tardó: por un minuto, el código sale directo de lo guardado.
let flojaDesde = 0;

const conTiempo = (p, ms) => new Promise((ok, mal) => {
  const t = setTimeout(() => mal(new Error('lento')), ms);
  p.then(r => { clearTimeout(t); ok(r); }, err => { clearTimeout(t); mal(err); });
});

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE))
    .then(() => caches.open(LIBS)).then(c => Promise.all(LIB_FILES.map(u =>
      c.match(u).then(hit => hit || c.add(new Request(u, { mode: 'cors' }))
        // si no hay internet, se rescata la copia que había en la versión anterior
        .catch(() => caches.match(u).then(old => old && c.put(u, old))).catch(() => {}))
    )))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== LIBS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  if (req.headers.has('range')) return; // los pedazos de video van directo
  const url = new URL(req.url);
  // La página y el código: primero internet (para recibir actualizaciones), pero si tarda, lo guardado.
  if (req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('.js'))) {
    const key = req.mode === 'navigate' ? './index.html' : req;
    const red = fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(key, copy)); } return r; });
    e.waitUntil(red.catch(() => {}));
    const guardado = () => caches.match(key, { ignoreSearch: true }).then(hit => hit || red);
    if (req.mode !== 'navigate' && Date.now() - flojaDesde < 60000) { e.respondWith(guardado()); return; }
    e.respondWith(conTiempo(red, ESPERA).catch(() => { flojaDesde = Date.now(); return guardado(); }));
    return;
  }
  // Archivos propios: primero lo guardado.
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return r;
    })));
    return;
  }
  // Librerías y tipografías: lo guardado al instante (en el cajón que no se borra) y se actualiza por detrás.
  if (CDN.some(p => req.url.startsWith(p))) {
    e.respondWith(caches.open(LIBS).then(c => c.match(req).then(hit => {
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit || Response.error());
      return hit || net;
    })));
  }
  // Todo lo demás (el servidor de conexión online) va directo a internet.
});
