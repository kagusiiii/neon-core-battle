// ビルド時に scripts/inline.mjs がファイル一覧と版番号を書き込む
const VERSION = '__VERSION__', FILES = __FILES__;
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('neon-battle-') && n !== VERSION).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (new URL(e.request.url).pathname.includes('/ws/')) return;
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // 画面本体は新しい版を優先し、つながらなければ保存済みを使う
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).catch(() => caches.match('./', { ignoreVary: true }))); return; }
  e.respondWith(caches.match(e.request, { ignoreVary: true }).then(r => r || fetch(e.request)));
});
