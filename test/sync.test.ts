import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
// @ts-ignore: JavaScript sin tipos, corre directo en el servidor.
import { createApp, openDb } from "../server/index.mjs";
import { blankProfile, recordBodyWeight } from "../src/coach-profile.ts";
import { BLANK, merge, same } from "../src/merge.ts";
import { DEFAULT_SETTINGS, generatePlan } from "../src/planner.ts";
import { slotKey } from "../src/program.ts";
import { sanitize, savePlan, type State } from "../src/state.ts";

const plan = generatePlan(DEFAULT_SETTINGS, {}, "uno", "2026-12-01T10:00:00Z");
const row = (d: number, r: number) => plan.days[d].rows[r].id;
const start = savePlan(BLANK, plan);
const set = (s: State, slot: string, reps: number, at: string): State => sanitize({ ...s, log: { ...s.log, [slot]: { reps: [reps, 0], kg: [40, 40], rir: [2, null], at } } });
const A = slotKey(1, row(0, 0)), B = slotKey(1, row(0, 1));

test("un teléfono nuevo recibe todo y no pisa nada", () => {
  const server = set(start, A, 10, "2026-12-02T10:00:00Z");
  assert.ok(same(merge(BLANK, BLANK, server), server));
});

test("dos dispositivos suman lo que cada uno registró", () => {
  const out = merge(start, set(start, A, 10, "2026-12-02T10:00:00Z"), set(start, B, 8, "2026-12-02T10:05:00Z"));
  assert.deepEqual([out.log[A].reps[0], out.log[B].reps[0]], [10, 8]);
});

test("en la misma serie gana la más nueva, y mezclar otra vez no cambia nada", () => {
  const older = set(start, A, 10, "2026-12-02T10:00:00Z"), newer = set(start, A, 12, "2026-12-02T11:00:00Z");
  assert.equal(merge(start, older, newer).log[A].reps[0], 12);
  const out = merge(start, newer, older);
  assert.equal(out.log[A].reps[0], 12);
  assert.ok(same(merge(out, out, out), out));
});

test("borrar se propaga, salvo que el otro lado la haya modificado", () => {
  const base = set(start, A, 10, "2026-12-02T10:00:00Z");
  assert.equal(merge(base, start, base).log[A], undefined);
  assert.equal(merge(base, start, set(base, A, 11, "2026-12-02T12:00:00Z")).log[A].reps[0], 11);
});

test("la semana acompaña a la rutina activa y el perfil se mezcla por campo", () => {
  const second = savePlan({ ...start, week: 6 }, generatePlan(DEFAULT_SETTINGS, {}, "dos", "2026-12-20T10:00:00Z"));
  const out = merge(start, second, { ...start, week: 7 });
  assert.deepEqual([out.activePlan, out.week], ["dos", 1]);
  const me = { ...start, coachProfile: blankProfile() };
  const mine = { ...me, coachProfile: { ...me.coachProfile, name: "Prueba" } };
  const theirs = { ...me, coachProfile: recordBodyWeight(me.coachProfile, 70, "2026-12-20") };
  const both = merge(me, mine, theirs).coachProfile!;
  assert.deepEqual([both.name, both.bodyWeights.length], ["Prueba", 1]);
});

async function serve(run: (base: string, db: any) => Promise<void>) {
  const dist = mkdtempSync(join(tmpdir(), "rutina-"));
  writeFileSync(join(dist, "index.html"), "<h1>Rutina</h1>");
  const db = openDb(":memory:");
  const server = createApp({ db, dist, origins: ["https://permitido.example"] });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/rutina/`, db); } finally { server.closeAllConnections(); server.close(); db.close(); }
}
const put = (url: string, body: unknown, headers: Record<string, string> = {}) => fetch(url, { method: "PUT", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

test("el servidor guarda, rechaza revisiones viejas y separa personas", () => serve(async (base, db) => {
  const url = base + "api/estado/personal";
  assert.equal((await (await fetch(url)).json()).state, null);
  const state = set(start, A, 10, "2026-12-02T10:00:00Z");
  assert.equal((await (await put(url, { rev: 0, version: 1, state })).json()).rev, 1);
  const late = await put(url, { rev: 0, version: 1, state: start });
  assert.equal(late.status, 409);
  assert.ok(same(sanitize((await late.json()).state), state));
  assert.equal((await (await fetch(base + "api/estado/pareja")).json()).state, null);
  assert.deepEqual({ ...db.prepare("SELECT serie, reps, kg, rir FROM series").get() }, { serie: 1, reps: 10, kg: 40, rir: 2 });
  assert.equal(db.prepare("SELECT count(*) AS n FROM daily").get().n, 1);
}));

test("una app vieja no pisa datos de una nueva", () => serve(async (base) => {
  const url = base + "api/estado/personal";
  await put(url, { rev: 0, version: 2, state: start });
  assert.equal((await put(url, { rev: 1, version: 1, state: start })).status, 409);
}));

test("rechaza basura, otros sitios y rutas fuera de la app", () => serve(async (base) => {
  const url = base + "api/estado/personal";
  assert.equal((await put(url, { rev: 0, version: 1, state: { log: [] } })).status, 400);
  assert.equal((await put(url, {}, { "content-type": "text/plain" })).status, 415);
  assert.equal((await fetch(base + "api/estado/otro")).status, 404);
  assert.equal((await fetch(url, { headers: { origin: "https://malo.example" } })).headers.get("access-control-allow-origin"), null);
  assert.equal((await fetch(url, { headers: { origin: "https://permitido.example" } })).headers.get("access-control-allow-origin"), "https://permitido.example");
  assert.equal((await fetch(base + "..%2f..%2fetc%2fpasswd")).status, 404);
  assert.equal(await (await fetch(base)).text(), "<h1>Rutina</h1>");
}));
