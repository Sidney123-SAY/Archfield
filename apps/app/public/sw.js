// Service worker d'Archfield (portée /v1/) : affiche les notifications web et ouvre le bon écran quand on les touche.
// Il ne met rien en cache : l'application se charge toujours depuis le serveur.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const safeUrl = (u) => (typeof u === "string" && /^\/v1\/[A-Za-z0-9/_-]*$/.test(u) ? u : "/v1/");

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { /* contenu illisible : notification générique */ }
  const url = safeUrl(data.url);
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title || "Archfield", {
      body: data.body || "",
      icon: "/v1/icon-512.png",
      badge: "/v1/icon-512.png",
      tag: url,
      data: { url }
    });
    // Application ouverte : ses écrans se mettent à jour.
    for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "af:push" });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeUrl(event.notification.data?.url);
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const win = wins.find((c) => new URL(c.url).pathname.startsWith("/v1"));
    if (win) {
      await win.focus();
      win.postMessage({ type: "af:open", url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
