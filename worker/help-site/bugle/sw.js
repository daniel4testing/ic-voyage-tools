// Shows a notification when there's a new Barnacle Bugle, and opens it when it's tapped. It keeps nothing.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* a browser's own test */ }
  const url = /^\/bugle\/[\w/]+$/.test(n.url || "") ? n.url : "/bugle/papers";
  e.waitUntil(self.registration.showNotification(n.title || "The Barnacle Bugle", { body: n.body || "There's a new paper.", tag: n.tag || "bugle", icon: "/phone/icon-192.png", data: url }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data || "/bugle/papers"));
});
