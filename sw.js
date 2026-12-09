/* dot sports service worker — kept deliberately simple.
   It caches nothing. When a new version of this file arrives, it clears any old caches
   and reloads open copies of the app with a fresh address, so updates always show. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.clients.claim();
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    const u = new URL(c.url); u.searchParams.set('r', Date.now());
    try { await c.navigate(u.href); } catch (err) {}
  }
})()));
// no fetch handler: every request goes straight to the network
