/* A new build should take the open page with it, including a home-screen icon.
   The first install does not reload: that page already loaded this build.
   Navigation is scheduled after activate finishes. Waiting for it inside
   activate never completes, because the next page load waits for activate. */
let pocketlogUpdate = false;

self.addEventListener('install', () => {
  pocketlogUpdate = !!self.registration.active;
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
  if (!pocketlogUpdate) return;
  setTimeout(() => {
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (!client.url || typeof client.navigate !== 'function') continue;
        client.navigate(client.url).catch(() => {});
      }
    });
  }, 0);
});
