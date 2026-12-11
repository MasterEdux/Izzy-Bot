/*
 * Service worker for new-message Web Push notifications.
 *
 * The server (WhatsApp webhook) pushes { title, body, url, tag }. We
 * show it unless the user is already looking at the app, and focus /
 * open the conversation when the notification is clicked.
 */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      // The inbox already shows the message live in a focused tab.
      if (windows.some((w) => w.focused && w.visibilityState === "visible")) return;

      await self.registration.showNotification(data.title || "Nuevo mensaje", {
        body: data.body || "",
        icon: "/icon",
        badge: "/icon",
        tag: data.tag,
        // Tag is per conversation: a newer message replaces the older
        // alert, but should still buzz the device.
        renotify: Boolean(data.tag),
        data: { url: data.url || "/inbox" },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(
    (event.notification.data && event.notification.data.url) || "/inbox",
    self.location.origin,
  ).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const w of windows) {
        if (new URL(w.url).origin === self.location.origin) {
          await w.focus();
          if ("navigate" in w) await w.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
