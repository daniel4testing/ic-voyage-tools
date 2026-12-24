// Shows a notification when one arrives, and opens the page when it's tapped. It keeps nothing.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* a browser's own test */ }
  e.waitUntil(self.registration.showNotification(n.title || "Barnacle", { body: n.body || "Your shoppes need you.", tag: n.tag || "barnacle", renotify: true, icon: "/phone/icon-192.png" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((all) => (all[0] ? all[0].focus() : self.clients.openWindow("/phone"))));
});
