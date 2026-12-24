/* Visar påminnelsen och öppnar appen när den trycks. Läses in av service workern. */
self.addEventListener('push', (event) => {
  let n = {};
  try {
    n = event.data.json().notification;
  } catch {
    /* visar standardtexten nedan */
  }
  event.waitUntil(
    self.registration.showNotification(n.title || 'Dags att skriva dina tider', {
      body: n.body || 'Registrera dagens arbete innan du glömmer det.',
      lang: 'sv-SE',
      tag: 'paminnelse',
      icon: 'icons/icon-192.png',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.registration.scope));
      return open ? open.focus() : self.clients.openWindow(self.registration.scope);
    }),
  );
});
