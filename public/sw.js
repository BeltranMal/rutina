// Cachear el HTML y sus assets versionados juntos para que la primera visita
// ya funcione offline. No borrar cachés de las otras apps de GitHub Pages.
const CACHE = "rutina-v12";
const ROOT = new URL(self.registration.scope).pathname;
// Un Vary: Origin no puede dejar afuera un asset ya guardado.
const MATCH = { ignoreVary: true };
const SHELL = [ROOT + "manifest.webmanifest", ROOT + "favicon.svg", ROOT + "icon-180.png", ROOT + "fonts/archivo.woff2", ROOT + "model/body.bin", ROOT + "model/relief.webp", ROOT + "model/muscles.png", ...['ref/crunch-maquina-0.webp', 'ref/crunch-maquina-1.webp', 'ref/curl-predicador-0.webp', 'ref/curl-predicador-1.webp', 'ref/face-pull-0.webp', 'ref/face-pull-1.webp', 'ref/femoral-sentado-0.webp', 'ref/femoral-sentado-1.webp', 'ref/gemelos-0.webp', 'ref/gemelos-1.webp', 'ref/hack-squat-0.webp', 'ref/hack-squat-1.webp', 'ref/isquios-0.webp', 'ref/isquios-1.webp', 'ref/jalon-0.webp', 'ref/jalon-1.webp', 'ref/laterales-maquina-0.webp', 'ref/laterales-maquina-1.webp', 'ref/martillo-polea-0.webp', 'ref/martillo-polea-1.webp', 'ref/pec-deck-0.webp', 'ref/pec-deck-1.webp', 'ref/prensa-0.webp', 'ref/prensa-1.webp', 'ref/press-hombro-maquina-0.webp', 'ref/press-hombro-maquina-1.webp', 'ref/press-pecho-maquina-0.webp', 'ref/press-pecho-maquina-1.webp', 'ref/pullover-0.webp', 'ref/pullover-1.webp', 'ref/remo-maquina-0.webp', 'ref/remo-maquina-1.webp', 'ref/remo-polea-0.webp', 'ref/remo-polea-1.webp', 'ref/triceps-polea-0.webp', 'ref/triceps-polea-1.webp'].map(path => ROOT + path)];

// Espera solo lo que la app necesita para abrir. Lo que el HTML pide con prefetch (el 3D)
// sigue bajando en `stored`; el HTML nuevo se guarda recién cuando está todo.
async function cachePage(cache, response) {
  if (!response.ok) throw new Error("HTML no disponible");
  const html = await response.clone().text();
  // Vite emite scripts y hojas de estilo con nombre hasheado en assets/.
  const later = new Set([...html.matchAll(/<link[^>]*rel=["']prefetch["'][^>]*>/g)].map(([tag]) => new URL(tag.match(/href=["']([^"']+)["']/)[1], self.registration.scope).href));
  const assets = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
    .map((match) => new URL(match[1], self.registration.scope))
    .filter((url) => url.origin === self.location.origin && url.pathname.startsWith(ROOT + "assets/"))
    .map((url) => url.href);
  if (!assets.some((url) => url.endsWith(".js"))) throw new Error("HTML sin aplicación");
  const missing = (await Promise.all(assets.map(async (url) => (await cache.match(url, MATCH)) ? null : url))).filter(Boolean);
  await cache.addAll(missing.filter((url) => !later.has(url)));
  const page = response.clone();
  const stored = cache.addAll(missing.filter((url) => later.has(url))).then(() => cache.put(ROOT, page));
  return { response, stored };
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    await (await cachePage(cache, await fetch(ROOT, { cache: "reload" }))).stored;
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
  if (url.origin !== self.location.origin || !url.pathname.startsWith(ROOT) || url.pathname.startsWith(ROOT + "api/")) return;

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const { response, stored } = await cachePage(cache, await fetch(req));
        event.waitUntil(stored.catch(() => {}));
        return response;
      }
      catch { return (await cache.match(ROOT, MATCH)) ?? Response.error(); }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, MATCH);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) await cache.put(req, res.clone()).catch(() => {});
    return res;
  })());
});
