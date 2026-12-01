//foxconn+ jason 2026/11/30 PWA service worker: the app works offline
// The app shell is cached so the home-screen app opens without a network.
// Every request is network-first (an update shows up on the first launch
// when online); the cache only serves when offline. The ledger data is NOT here: it is
// in IndexedDB (device-db.js). deploy-site.sh replaces 20261201122356 per deploy.
const CACHE = 'rent-phone-20261201122356';
const SHELL = ['./', 'index.html', 'github-db.js', 'device-db.js', 'meter-ocr.js', 'xlsx.full.min.js',
  'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('rent-phone-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // network-first for everything, so an update never mixes a new index.html with old
  // scripts from the cache; the cache only serves when offline
  const key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
    return r;
  }).catch(() => caches.match(key).then(hit => hit || caches.match(req))));
});
//foxconn- jason 2026/11/30
