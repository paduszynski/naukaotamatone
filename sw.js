// Service worker. Every version is one cache (CACHE) holding all the app's files, so a page always
// runs one consistent version: files come from the cache first. When a new version is deployed,
// the browser installs it in the background (all files at once); the page then switches to it at
// the next screen change, so nobody is interrupted mid-song.
const CACHE = 'otamatone-1.5.1';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/env.js', './js/store.js', './js/audio.js', './js/mic.js', './js/pitch.js', './js/voice.js', './js/music.js',
  './js/songs.js', './js/library.js', './js/ui.js', './js/install.js', './js/nav.js', './js/stem.js', './js/lane.js',
  './js/views/home.js', './js/views/tuner.js', './js/views/mapa.js', './js/views/songs.js', './js/views/song.js',
  './js/views/editor.js', './js/views/guide.js', './js/views/settings.js', './js/views/micpanel.js', './js/views/echo.js', './js/views/play.js',
  './fonts/bricolage-latin.woff2', './fonts/bricolage-latin-ext.woff2', './fonts/figtree-latin.woff2', './fonts/figtree-latin-ext.woff2',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('otamatone-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./index.html') : null);
    if (hit) return hit;
    // not part of this version (should not happen): fetch it, and keep good answers
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') c.put(req, res.clone());
    return res;
  }));
});
