// Fonctionnement hors connexion : tous les fichiers de l'app sont gardés en cache.
// Monter VERSION à chaque livraison pour que les appareils prennent la nouvelle version.
const VERSION = 'atc-caisse-1.0.3';
const FILES = [
  './', 'index.html', 'css/app.css', 'js/app.js', 'js/engine.js', 'js/store.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/mascotte.webp',
  'fonts/barlow-latin-700-normal.woff2', 'fonts/barlow-latin-800-normal.woff2', 'fonts/barlow-latin-900-normal.woff2',
];
// cache: 'no-cache' : on redemande toujours au serveur s'il y a du neuf (GitHub Pages garde sinon 10 min).
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  // L'adresse yackham.github.io est partagée avec les autres sites de Yann : on ne supprime que nos propres caches.
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('atc-caisse-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
// Réseau d'abord pour recevoir les mises à jour, cache si pas de réseau.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || c.match('index.html'))))
  );
});
