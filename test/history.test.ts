import assert from "node:assert/strict";
import { test } from "node:test";
import { carryClosed, closedKey, dayStatus, indexHistory, previousSessions, targetFor, today, volumeUpgrade, weeklyVolume, sessionExercises } from "../src/history.ts";
import { DEFAULT_SETTINGS, clonePlan, generatePlan, type Plan } from "../src/planner.ts";
import { slotKey } from "../src/program.ts";
import { fromBackup, sanitize, savePlan, toBackup, type State } from "../src/state.ts";

// Lunes 28/12/2026, mediodía local.
const NOW = new Date(2026, 11, 28, 12).getTime();
const DAY = 86_400_000;
const plan = generatePlan({ ...DEFAULT_SETTINGS, weekdays: [1, 3, 5] }, {}, "uno", new Date(NOW - 40 * DAY).toISOString());
const base = savePlan(sanitize({}), plan);
const train = (state: State, week: number, day: number, at: number, p: Plan = plan, kg = 50): State => {
  const log = { ...state.log };
  for (const r of p.days[day].rows) log[slotKey(week, r.id)] = { reps: Array(r.sets).fill(10), kg: Array(r.sets).fill(kg), rir: Array(r.sets).fill(2), at: new Date(at).toISOString() };
  return { ...state, week, log };
};

test("qué toca: entrenar, seguir, listo o descansar", () => {
  assert.equal(today(base, NOW).mode, "train");
  assert.deepEqual([today(base, NOW + DAY).mode, today(base, NOW + DAY).nextDate], ["rest", "2026-12-30"]);
  const done = train(base, 1, 0, NOW);
  assert.deepEqual([today(done, NOW).mode, today(done, NOW).day, today(done, NOW).nextDate], ["done", "dia-2", "2026-12-30"]);
  const partial = { ...base, log: { [slotKey(1, plan.days[0].rows[0].id)]: { reps: [10, 0], kg: [50, 50], at: new Date(NOW).toISOString() } } };
  assert.equal(today(partial, NOW).mode, "active");
});

test("una sesión que quedó a medias otro día no bloquea la siguiente", () => {
  const partial = { ...base, log: { [slotKey(1, plan.days[0].rows[0].id)]: { reps: [10, 0], kg: [50, 50], at: new Date(NOW - 2 * DAY).toISOString() } } };
  assert.equal(dayStatus(partial, 1, "dia-1", NOW).status, "closed");
  assert.equal(today(partial, NOW).day, "dia-2");
});

test("al completar la semana sigue la próxima sin perder el orden", () => {
  let s = base;
  for (let d = 0; d < 3; d++) s = train(s, 1, d, NOW - (7 - 2 * d) * DAY);
  assert.deepEqual([today(s, NOW).week, today(s, NOW).day], [2, "dia-1"]);
});

test("el mismo ejercicio progresa aunque cambie de día, de fila o de rutina", () => {
  const s = train(base, 1, 0, NOW - 3 * DAY);
  const copy = clonePlan(plan, "dos", new Date(NOW).toISOString());
  const edited = savePlan(s, copy);
  const ex = sessionExercises(edited, 1, "dia-1")[0];
  const t = targetFor(edited, indexHistory(edited), ex, 1, NOW);
  assert.deepEqual([t.kind, t.kg, t.reps], ["reps", 50, 11]);
});

test("el peso de otra sede no se usa: es otra máquina", () => {
  const s = train(base, 1, 0, NOW - 3 * DAY);
  const other = generatePlan({ ...DEFAULT_SETTINGS, gym: "smartfit-imprenta" }, {}, "tres", new Date(NOW).toISOString());
  const moved = savePlan(s, other);
  assert.equal(targetFor(moved, indexHistory(moved), sessionExercises(moved, 1, "dia-1")[0], 1, NOW).kind, "first");
});

test("la sesión en curso no cuenta como su propia historia, ni las posteriores", () => {
  let s = train(base, 1, 0, NOW - 7 * DAY);
  s = train(s, 2, 0, NOW);
  const id = plan.days[0].rows[0].id;
  const index = indexHistory(s);
  assert.deepEqual(previousSessions(index, plan.days[0].rows[0].catalogId, "sportclub-cabildo", slotKey(2, id)).map((r) => r.slot), [slotKey(1, id)]);
  assert.equal(previousSessions(index, plan.days[0].rows[0].catalogId, "sportclub-cabildo", slotKey(1, id)).length, 0);
});

test("historial viejo sin fechas se ordena por semana", () => {
  const id = plan.days[0].rows[0].id;
  const s = { ...base, log: { [slotKey(2, id)]: { reps: [9, 9], kg: [60, 60] }, [slotKey(1, id)]: { reps: [10, 10], kg: [50, 50] } } };
  assert.deepEqual(indexHistory(s).get(plan.days[0].rows[0].catalogId)!.map((r) => r.entry.kg[0]), [60, 50]);
});

test("un reemplazo por hoy guarda la marca en el ejercicio que se hizo y sobrevive al backup", () => {
  const row = plan.days[0].rows[0];
  const slot = slotKey(1, row.id);
  let s: State = { ...base, swaps: { [slot]: "hack-squat" } };
  assert.equal(sessionExercises(s, 1, "dia-1")[0].catalogId, "hack-squat");
  assert.equal(sessionExercises(s, 2, "dia-1")[0].catalogId, row.catalogId);
  s = { ...train(s, 1, 0, NOW), closed: { [closedKey(plan, 1, "dia-1")]: new Date(NOW).toISOString() } };
  const back = fromBackup(JSON.stringify(toBackup(s, new Date(NOW).toISOString())));
  assert.deepEqual([back.swaps, back.closed, back.log], [s.swaps, s.closed, s.log]);
  assert.equal(indexHistory(back).has(row.catalogId), false);
  assert.equal(indexHistory(back).get("hack-squat")!.length, 1);
});

test("sanitize descarta reemplazos y cierres inválidos", () => {
  const s = sanitize({ ...base, swaps: { [slotKey(1, plan.days[0].rows[0].id)]: "inventado", x: "prensa" }, closed: { "uno/w1/dia-1": "nunca", basura: new Date(NOW).toISOString() } });
  assert.deepEqual([s.swaps, s.closed], [{}, {}]);
});

test("editar la rutina a mitad de semana no repite el día ya hecho", () => {
  const s = train(base, 1, 0, NOW - 2 * DAY);
  const copy = clonePlan(plan, "dos", new Date(NOW).toISOString());
  const edited = { ...savePlan(s, copy), closed: carryClosed(s, copy, NOW) };
  assert.equal(today(edited, NOW).day, "dia-2");
});

test("volumen semanal: directa vale 1, indirecta media, y solo esta semana", () => {
  const press = { ...base, log: {} as State["log"] };
  const row = plan.days[0].rows.find((r) => r.catalogId === "press-pecho-maquina")!;
  press.log[slotKey(1, row.id)] = { reps: [10, 10], kg: [30, 30], at: new Date(NOW).toISOString() };
  press.log[slotKey(2, row.id)] = { reps: [10, 10], kg: [30, 30], at: new Date(NOW - 7 * DAY).toISOString() };
  const v = Object.fromEntries(weeklyVolume(press, NOW).map((x) => [x.name, x.done]));
  assert.equal(v.Pecho, 2); assert.equal(v["Tríceps"], 1); assert.equal(v["Cuádriceps"], 0);
});

test("propone más volumen solo con un mes de constancia y sin pasarse del tiempo", () => {
  let s = base;
  assert.equal(volumeUpgrade(s, NOW, "mas"), null);
  for (let w = 0; w < 4; w++) for (let d = 0; d < 3; d++) s = train(s, w + 1, d, NOW - (28 - 7 * w - 2 * d) * DAY);
  const up = volumeUpgrade(s, NOW, "mas")!;
  assert.ok(up.days[0].rows.some((r) => r.sets === 3));
  assert.equal(volumeUpgrade(s, NOW + 60 * DAY, "mas"), null);
});
