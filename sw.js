/* dot sports no longer uses a service worker.
   This copy exists only to retire any older one on phones that still have it:
   it clears old caches and removes itself. It never reloads pages. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
})()));
