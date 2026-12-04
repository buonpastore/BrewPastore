// Service worker di Pastorizia: riceve le notifiche anche ad app chiusa e, toccandole, apre la pagina giusta.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: "Pastorizia", body: event.data ? event.data.text() : "" }; }
  event.waitUntil(self.registration.showNotification(d.title || "Pastorizia", {
    body: d.body || "",
    icon: "icon-192.png",
    badge: "favicon-64.png",
    data: { url: d.url || "" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL("./" + (event.notification.data?.url ? "#" + event.notification.data.url : ""), self.registration.scope).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (c.url.startsWith(self.registration.scope)) { await c.focus(); if ("navigate" in c) await c.navigate(target); return; }
    }
    await self.clients.openWindow(target);
  })());
});
