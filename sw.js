/* Prima la rete (aggiornamenti GitHub subito visibili), cache come riserva offline. */
var CACHE = 'crocioni-v184';
var FILES = ['./', 'index.html', 'archivio.html', 'personale.html', 'pos.html', 'pos.js', 'certus.js', 'pos.css', 'sync.js', 'firebase-config.js', 'personale.js', 'pdfutil.js', 'dati.js', 'esterni.js', 'scadenze.html', 'scadenze.js', 'cantieri.html', 'pimus.html', 'pimus.js', 'pimus_modello.docx', 'cantieri.js', 'durc.html', 'durc.js', 'durcpdf.js', 'scadenziario.html', 'scadenziario.js', 'moduli.js', 'home.js', 'style.css', 'app.js', 'manifest.json', 'logo.png', 'logo_bianco.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); })); });
self.addEventListener('fetch', function (e) {
  var r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(function (res) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, cp); }); return res; }).catch(function () { return caches.match(r, { ignoreSearch: true }); }));
});
