// Shows notifications while the page is closed or the phone is locked. It stores and caches nothing.
const isSafari = /Safari/.test(navigator.userAgent) && !/Chrom|Android/.test(navigator.userAgent);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

const pages = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true });

self.addEventListener('push', (event) => {
  if (!event.data) return;
  const { title, body, url, tag } = event.data.json();
  event.waitUntil(
    pages().then((open) => {
      // The page itself already makes a sound. Safari takes the permission away if nothing is shown.
      if (!isSafari && open.some((page) => page.visibilityState === 'visible')) return undefined;
      return self.registration.showNotification(title, {
        body,
        tag,
        renotify: true,
        icon: '/icon-192.png',
        badge: '/badge-96.png',
        vibrate: [300, 150, 300, 150, 300],
        requireInteraction: tag === 'offer',
        data: { url },
      });
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { url } = event.notification.data;
  event.waitUntil(
    pages().then(async (open) => {
      if (open.length === 0) return self.clients.openWindow(url);
      const page = await open[0].focus();
      page.postMessage({ open: url });
      return undefined;
    }),
  );
});
