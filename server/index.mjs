// Sirve la app y guarda el estado de cada persona en SQLite. Sin dependencias.
// No tiene login: el acceso lo limita la red (Tailscale). No exponer a internet.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const PROFILES = new Set(["personal", "pareja"]);
const MAX_BODY = 30 * 1024 * 1024;
const DAYS_KEPT = 90;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8" };

export function openDb(path) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS state (
      profile TEXT PRIMARY KEY, rev INTEGER NOT NULL, version INTEGER NOT NULL, saved_at TEXT NOT NULL, json TEXT NOT NULL
    );
    -- Último estado de cada día, para volver atrás si algo sale mal.
    CREATE TABLE IF NOT EXISTS daily (
      profile TEXT NOT NULL, day TEXT NOT NULL, rev INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (profile, day)
    );
    -- La última revisión semanal (server/revision.mjs).
    CREATE TABLE IF NOT EXISTS review (profile TEXT PRIMARY KEY, at TEXT NOT NULL, json TEXT NOT NULL);
    -- Las series en filas, para consultarlas con SQL.
    CREATE VIEW IF NOT EXISTS series AS
      SELECT s.profile, l.key AS slot, json_extract(l.value, '$.at') AS at, r.key + 1 AS serie,
             r.value AS reps, json_extract(l.value, '$.kg[' || r.key || ']') AS kg, json_extract(l.value, '$.rir[' || r.key || ']') AS rir
      FROM state s, json_each(s.json, '$.log') l, json_each(l.value, '$.reps') r WHERE r.value > 0;
  `);
  db.prepare("INSERT OR IGNORE INTO meta VALUES ('id', ?)").run(randomUUID());
  return db;
}

export function createApp({ db, dist, base = "/rutina/", origins = [] }) {
  const id = db.prepare("SELECT value FROM meta WHERE key = 'id'").get().value;
  const read = db.prepare("SELECT rev, version, saved_at AS savedAt, json FROM state WHERE profile = ?");
  const write = db.prepare("INSERT INTO state VALUES (?, ?, ?, ?, ?) ON CONFLICT (profile) DO UPDATE SET rev = excluded.rev, version = excluded.version, saved_at = excluded.saved_at, json = excluded.json");
  const keep = db.prepare("INSERT INTO daily VALUES (?, ?, ?, ?) ON CONFLICT (profile, day) DO UPDATE SET rev = excluded.rev, json = excluded.json");
  const prune = db.prepare("DELETE FROM daily WHERE profile = ? AND day < ?");
  const review = db.prepare("SELECT json FROM review WHERE profile = ?");
  const root = resolve(dist);

  function current(profile) {
    const row = read.get(profile);
    return row ? { id, rev: row.rev, version: row.version, savedAt: row.savedAt, state: JSON.parse(row.json) } : { id, rev: 0, version: 0, savedAt: null, state: null };
  }

  /** Solo escribe si el cliente partió de la última revisión; si no, le devuelve la actual para mezclar. */
  function save(profile, { rev, version, state }) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const now = current(profile);
      if (now.rev !== rev || now.version > version) { db.exec("ROLLBACK"); return [409, now]; }
      const savedAt = new Date().toISOString(), json = JSON.stringify(state);
      write.run(profile, rev + 1, version, savedAt, json);
      keep.run(profile, savedAt.slice(0, 10), rev + 1, json);
      prune.run(profile, new Date(Date.now() - DAYS_KEPT * 86_400_000).toISOString().slice(0, 10));
      db.exec("COMMIT");
      return [200, { id, rev: rev + 1, savedAt }];
    } catch (e) { db.exec("ROLLBACK"); throw e; }
  }

  function body(req) {
    return new Promise((ok, fail) => {
      const chunks = []; let size = 0;
      req.on("data", (c) => {
        size += c.length;
        if (size > MAX_BODY) { fail(Object.assign(new Error("Demasiado grande"), { status: 413 })); req.destroy(); } else chunks.push(c);
      });
      req.on("end", () => { try { ok(JSON.parse(Buffer.concat(chunks).toString())); } catch { fail(Object.assign(new Error("JSON inválido"), { status: 400 })); } });
      req.on("error", fail);
    });
  }
  const isRecord = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const valid = (b) => isRecord(b) && Number.isInteger(b.rev) && b.rev >= 0 && Number.isInteger(b.version) && b.version > 0 && isRecord(b.state) && isRecord(b.state.log) && isRecord(b.state.plans);

  async function api(req, res, path) {
    const origin = req.headers.origin;
    const headers = { "content-type": "application/json", "cache-control": "no-store", vary: "Origin" };
    if (origin && origins.includes(origin)) headers["access-control-allow-origin"] = origin;
    const send = (status, value) => { res.writeHead(status, headers); res.end(value === undefined ? "" : JSON.stringify(value)); };
    if (req.method === "OPTIONS") {
      headers["access-control-allow-methods"] = "GET, PUT"; headers["access-control-allow-headers"] = "content-type"; headers["access-control-max-age"] = "600";
      return send(204);
    }
    if (path === "salud" && req.method === "GET") { read.get("personal"); return send(200, { ok: true }); }
    const reviewed = path.match(/^revision\/([a-z]+)$/)?.[1];
    if (reviewed && PROFILES.has(reviewed) && req.method === "GET") return send(200, JSON.parse(review.get(reviewed)?.json ?? "null"));
    const profile = path.match(/^estado\/([a-z]+)$/)?.[1];
    if (!profile || !PROFILES.has(profile)) return send(404, { error: "No existe" });
    if (req.method === "GET") return send(200, current(profile));
    if (req.method !== "PUT") return send(405, { error: "Método no permitido" });
    // Exigir JSON obliga al navegador a pedir permiso (CORS) antes de escribir desde otro sitio.
    if (!req.headers["content-type"]?.startsWith("application/json")) return send(415, { error: "Se espera JSON" });
    const data = await body(req);
    if (!valid(data)) return send(400, { error: "Estado inválido" });
    return send(...save(profile, data));
  }

  function file(req, res, path) {
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405).end(); return; }
    const target = normalize(join(root, path || "index.html"));
    let found = target.startsWith(root + "/");
    try { found = found && statSync(target).isFile(); } catch { found = false; }
    if (!found) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": TYPES[extname(target)] ?? "application/octet-stream", "cache-control": path.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache" });
    res.end(req.method === "HEAD" ? undefined : readFileSync(target));
  }

  return createServer((req, res) => {
    let path;
    try { path = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400).end(); return; }
    if (path === "/" || path + "/" === base) { res.writeHead(302, { location: base }).end(); return; }
    if (!path.startsWith(base)) { res.writeHead(404).end(); return; }
    path = path.slice(base.length);
    if (!path.startsWith("api/")) return file(req, res, path);
    api(req, res, path.slice(4)).catch((e) => {
      if (!e.status) console.error(e);
      if (!res.headersSent) res.writeHead(e.status ?? 500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: e.status ? e.message : "Error interno" }));
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const here = dirname(fileURLToPath(import.meta.url));
  const db = openDb(process.env.RUTINA_DB ?? join(here, "../data/rutina.db"));
  const port = Number(process.env.PORT ?? 4190), host = process.env.HOST ?? "127.0.0.1";
  const server = createApp({ db, dist: process.env.RUTINA_DIST ?? join(here, "../dist"), origins: (process.env.RUTINA_ORIGINS ?? "https://beltranmal.github.io").split(",") });
  server.listen(port, host, () => console.log(`Rutina en http://${host}:${port}/rutina/`));
  for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { server.close(() => { db.close(); process.exit(0); }); server.closeAllConnections(); });
}
