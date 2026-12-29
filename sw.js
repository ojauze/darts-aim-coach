// Offline support: cache the app shell, then serve cache-first and refresh in the background.
const CACHE = 'aim-coach-v19';
const SHELL = ['./', 'index.html', 'engine.js', 'js/util.js', 'js/board.js', 'js/entry.js', 'js/store.js', 'js/router.js', 'js/aim-ui.js', 'js/x01.js', 'js/formats.js', 'js/checkout.js', 'js/bot-levels.js', 'js/bot.js', 'js/skill-checkout.js', 'js/advice.js', 'bench.html', 'js/stats.js', 'js/coach.js', 'js/stats-ui.js', 'js/drills.js', 'js/train-stats.js', 'js/train-ui.js', 'js/awake.js', 'js/cricket.js', 'js/voice.js', 'js/voice-ui.js', 'js/cricket-ui.js', 'js/play-ui.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
