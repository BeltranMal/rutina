import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-ignore: JavaScript sin tipos, corre directo en el servidor.
import { openDb } from "../server/index.mjs";
// @ts-ignore
import { keep, request } from "../server/revision.mjs";
import { advise, alternatives, ceiling, markPain } from "../src/coach.ts";
import { blankProfile, recordBodyWeight } from "../src/coach-profile.ts";
import { indexHistory } from "../src/history.ts";
import { DEFAULT_SETTINGS, estimateMinutes, generatePlan } from "../src/planner.ts";
import { slotKey } from "../src/program.ts";
import { MAX_CHANGES, allowedSets, readReview, reviewAdvice, reviewPrompt, worthReview, type Review } from "../src/review.ts";
import { currentPlan, sanitize, savePlan, type State } from "../src/state.ts";

const NOW = Date.UTC(2026, 11, 28, 12), DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString();
// Dos series por ejercicio y mucho tiempo: hay lugar para sumar.
const plan = generatePlan({ ...DEFAULT_SETTINGS, experience: "trained", weekdays: [1, 3, 5], minutes: 75 }, {}, "uno", iso(NOW - 40 * DAY));
for (const d of plan.days) for (const r of d.rows) r.sets = 2;
const blank = savePlan(sanitize({}), plan), first = plan.days[0].rows[0], second = plan.days[0].rows[1];
const log: State["log"] = {};
for (let w = 0; w < 3; w++) plan.days.forEach((d, i) => { for (const r of d.rows) log[slotKey(w + 1, r.id)] = { reps: [10, 9], kg: [47.5, 47.5], rir: [2, 0], at: iso(NOW - (7 * (2 - w) + 2 * (2 - i) + 1) * DAY) }; });
const state: State = { ...blank, week: 3, log };
const answer = (cambios: unknown[], extra = {}) => JSON.stringify({ mensaje: "Buena semana.", cambios, estudios: [], ...extra });
const series = (fila: string, n: number) => ({ tipo: "series", fila, series: n, porque: "Terminaste con margen." });
const swap = (de: string, a: string) => ({ tipo: "ejercicio", de, a, porque: "Tres semanas igual." });
const read = (s: State, text: string) => readReview(s, text, [{ id: "1", title: "Un estudio", year: "2026" }], NOW);
const other = alternatives(state, second.catalogId)[0].id;

test("acepta una serie más y un ejercicio de la lista; aceptarlos crea una sola versión", () => {
  const r = read(state, "Acá va:\n```json\n" + answer([series(first.id, 3), swap(second.catalogId, other)], { estudios: ["1", "99"] }) + "\n```")!;
  assert.equal(r.cambios.length, 2);
  assert.deepEqual(r.estudios.map((s) => s.id), ["1"]);
  const a = reviewAdvice(state, r, NOW)!, next = a.options[0].apply(state, NOW, "dos"), rows = currentPlan(next)!.days[0].rows;
  assert.deepEqual([rows[0].sets, rows[1].catalogId, rows.length], [3, other, plan.days[0].rows.length]);
  assert.equal(Object.keys(next.plans).length, 2);
  assert.equal(new Set(currentPlan(next)!.days.flatMap((d) => d.rows.map((x) => x.id))).size, plan.days.flatMap((d) => d.rows).length);
  assert.equal(reviewAdvice(sanitize(next), r, NOW), null, "no vuelve");
  const only = currentPlan(a.options[2].apply(state, NOW, "dos"))!.days[0].rows;
  assert.deepEqual([only[0].sets, only[1].catalogId], [2, other]);
});

test("descarta lo que sale de los límites", () => {
  const bad = [series(first.id, 4), series(first.id, 1), series(first.id, 2), series("no-existe", 3), { ...series(first.id, 3), porque: "" }, swap(first.catalogId, "inventado"), swap("inventado", other), swap(first.catalogId, first.catalogId), { tipo: "peso", fila: first.id, kg: 200, porque: "x" }, null, "x"];
  for (const b of bad) assert.deepEqual(read(state, answer([b]))!.cambios, [], JSON.stringify(b));
  const all = plan.days.flatMap((d) => d.rows).map((r) => series(r.id, 3));
  assert.equal(read(state, answer(all))!.cambios.length, MAX_CHANGES);
  for (const junk of ["", "no sé", "{roto", "{}", answer([], { mensaje: 3 })]) assert.equal(read(state, junk), null);
});

test("no suma series con molestia, sin tiempo ni sobre el tope", () => {
  assert.deepEqual(allowedSets(state, plan, first, NOW), [3]);
  assert.deepEqual(allowedSets(markPain(state, first.catalogId, NOW - DAY), plan, first, NOW), []);
  const short = { ...plan, settings: { ...plan.settings, minutes: Math.floor(estimateMinutes(plan.days[0])) } } as typeof plan;
  assert.deepEqual(allowedSets(state, short, first, NOW), []);
  const full = { ...plan, days: plan.days.map((d) => ({ ...d, rows: d.rows.map((r) => ({ ...r, sets: r.id === first.id ? 3 : 8 })) })), settings: { ...plan.settings, minutes: 999 } } as unknown as typeof plan;
  assert.deepEqual(allowedSets(state, full, full.days[0].rows[0], NOW), [2]);
  // Un músculo que solo ayuda también cuenta: tríceps en el tope no deja sumar press.
  const rows = [{ ...first, id: "a", catalogId: "press-pecho-maquina", sets: 2 }, { ...first, id: "b", catalogId: "triceps-polea", sets: 0 }];
  const arms = (n: number) => ({ ...plan, days: [{ ...plan.days[0], rows: [rows[0], { ...rows[1], sets: n }] }], settings: { ...plan.settings, minutes: 999 } }) as unknown as typeof plan;
  const top = ceiling(plan, "Tríceps");
  assert.deepEqual([allowedSets(state, arms(top - 2), rows[0], NOW), allowedSets(state, arms(top - 1), rows[0], NOW)], [[3], []]);
});

test("se vuelve a controlar al aceptar y caduca", () => {
  const r = read(state, answer([series(first.id, 3)]))!, a = reviewAdvice(state, r, NOW)!;
  const hurt = markPain(state, first.catalogId, NOW);
  assert.equal(currentPlan(a.options[0].apply(hurt, NOW, "dos"))!.id, "uno", "con una molestia nueva no se aplica");
  assert.equal(reviewAdvice(hurt, r, NOW)!.items!.length, 0);
  assert.equal(reviewAdvice(state, r, NOW + 11 * DAY), null);
  assert.equal(reviewAdvice(state, { ...r, plan: "otro" }, NOW), null);
  assert.equal(advise(state, NOW, indexHistory(state), a)?.key, "ia");
  assert.notEqual(advise(markPain(state, first.catalogId, NOW - 2 * DAY), NOW, undefined, a)?.key, "ia", "la molestia va primero");
});

test("el pedido no lleva datos personales", () => {
  const own = "propio-chest-press-de-maria";
  const p = structuredClone(plan); p.days[0].rows[0] = { ...first, catalogId: own, name: "Press de María" };
  const profile = { ...recordBodyWeight(blankProfile(), 71.3, "2026-12-20"), name: "Zutano" };
  const s: State = { ...state, plans: { uno: p }, coachProfile: profile };
  const text = reviewPrompt(s, [], NOW);
  for (const secret of ["Zutano", "71.3", "María", "maria", String(p.settings.gym), "2026-12-2"]) assert.ok(!text.includes(secret), secret);
  assert.ok(text.includes("Ejercicio propio") && text.includes("47.5"));
});

test("en el servidor: solo el perfil principal, una por semana, y una respuesta mala no pisa la anterior", async () => {
  const db = openDb(":memory:"), none = async () => [];
  const put = (profile: string) => db.prepare("INSERT INTO state (profile, rev, version, saved_at, json) VALUES (?, 1, 2, ?, ?)").run(profile, iso(NOW), JSON.stringify(state));
  put("pareja");
  assert.equal(await request(db, NOW, none), null);
  put("personal");
  assert.ok((await request(db, NOW, none))!.includes("seriesPermitidas"));
  assert.equal(keep(db, "cuota agotada", NOW), false);
  assert.equal(keep(db, answer([series(first.id, 3)]), NOW), true);
  assert.equal(keep(db, "roto", NOW), false);
  assert.equal((JSON.parse(db.prepare("SELECT json FROM review").get().json) as Review).cambios.length, 1);
  assert.equal(await request(db, NOW + 3 * DAY, none), null);
  assert.ok(await request(db, NOW + 7 * DAY, none));
  assert.equal(worthReview(state, NOW + 20 * DAY), false, "sin entrenar no hay revisión");
  assert.equal(worthReview(blank, NOW), false);
});
