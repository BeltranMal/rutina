// Cachear el HTML y sus assets versionados juntos para que la primera visita
// ya funcione offline. No borrar cachés de las otras apps de GitHub Pages.
const CACHE = "rutina-v2";
const ROOT = new URL(self.registration.scope).pathname;
const SHELL = [ROOT + "manifest.webmanifest", ROOT + "favicon.svg", ROOT + "icon-180.png"];

async function cachePage(cache, response) {
  if (!response.ok) throw new Error("HTML no disponible");
  const html = await response.clone().text();
  // Vite emite scripts y hojas de estilo con nombre hasheado en assets/.
  const assets = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
    .map((match) => new URL(match[1], self.registration.scope))
    .filter((url) => url.origin === self.location.origin && url.pathname.startsWith(ROOT + "assets/"))
    .map((url) => url.href);
  if (!assets.some((url) => url.endsWith(".js"))) throw new Error("HTML sin aplicación");
  const missing = (await Promise.all(assets.map(async (url) => (await cache.match(url)) ? null : url))).filter(Boolean);
  if (missing.length) await cache.addAll(missing);
  await cache.put(ROOT, response.clone());
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    await cachePage(cache, await fetch(ROOT, { cache: "reload" }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => /^rutina-v\d+$/.test(k) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(ROOT)) return;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try { return await cachePage(cache, await fetch(req)); }
      catch { return (await cache.match(ROOT)) ?? Response.error(); }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) await cache.put(req, res.clone()).catch(() => {});
    return res;
  })());
});
