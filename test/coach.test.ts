import assert from "node:assert/strict";
import { test } from "node:test";
import { advise, alternative, cue, dropped, markPain, plateaued, replaceExercise, type Advice } from "../src/coach.ts";
import { adoptPlan, dayStatus, indexHistory, isLight, sessionExercises, targetFor, today, upcoming, type Record_ } from "../src/history.ts";
import { BLANK, merge } from "../src/merge.ts";
import { CATALOG, DEFAULT_SETTINGS, FOCUS, allPlanExercises, catalogById, estimateMinutes, generatePlan, plannedVolume, weeklyTarget, type Focus, type Plan, type Settings } from "../src/planner.ts";
import { slotKey } from "../src/program.ts";
import { currentPlan, fromBackup, sanitize, savePlan, toBackup, type State } from "../src/state.ts";

const NOW = new Date(2026, 11, 28, 12).getTime();
const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString();
const settings: Settings = { ...DEFAULT_SETTINGS, experience: "trained", weekdays: [1, 3, 5] };
const plan = generatePlan(settings, {}, "uno", iso(NOW - 80 * DAY));
const base = savePlan(sanitize({}), plan);
type How = (row: { catalogId: string; sets: number }, week: number) => { kg: number; reps: number; rir: number };
/** Semanas completas de entrenamiento que terminan hoy. */
function train(weeks: number, how: How, p: Plan = plan, from: State = base): State {
  const log: State["log"] = { ...from.log };
  for (let w = 0; w < weeks; w++) p.days.forEach((d, i) => {
    const at = iso(NOW - (7 * (weeks - 1 - w) + 2 * (p.days.length - 1 - i) + 1) * DAY);
    for (const r of d.rows) { const x = how(r, w); log[slotKey(w + 1, r.id)] = { reps: Array(r.sets).fill(x.reps), kg: Array(r.sets).fill(x.kg), rir: Array(r.sets).fill(x.rir), at }; }
  });
  return { ...from, week: weeks, log };
}
const take = (s: State, a: Advice, label: RegExp | number): State => (typeof label === "number" ? a.options[label] : a.options.find((o) => label.test(o.label))!).apply(s, NOW, "nueva");
const sets = (p: Plan) => Object.fromEntries(plannedVolume(p).map((v) => [v.name, v.sets]));

test("la rutina reparte la semana: grandes cerca del objetivo, abdomen con tope, y entra en el tiempo", () => {
  for (const goal of ["muscle", "strength", "recomp", "fitness"] as const) for (const experience of ["starting", "trained"] as const) for (const days of [2, 3, 4]) for (const minutes of [30, 45, 60, 75]) {
    const s = { ...DEFAULT_SETTINGS, goal, experience, days, minutes }, p = generatePlan(s, {}, "x", iso(NOW)), v = sets(p), t = weeklyTarget(s);
    const label = `${goal} ${experience} ${days} ${minutes} ${JSON.stringify(v)}`;
    assert.ok(p.days.every((d) => d.rows.length >= 4 && estimateMinutes(d) <= minutes), label);
    assert.ok(p.days.every((d) => new Set(d.rows.map((r) => r.catalogId)).size === d.rows.length), label);
    for (const m of ["Pecho", "Espalda", "Cuádriceps", "Isquios"]) assert.ok(v[m] >= (minutes >= 60 && days > 2 ? t[m] * 0.85 : 4), label + m);
    for (const m of ["Abdomen", "Gemelos"]) assert.ok(v[m] <= t[m] + 2 && v[m] <= v.Pecho + 1, label + m);
  }
});

test("más días nunca le sacan trabajo al pecho ni a la espalda", () => {
  for (const experience of ["starting", "trained"] as const) for (const minutes of [45, 60, 75]) {
    const [three, four] = [3, 4].map((days) => sets(generatePlan({ ...DEFAULT_SETTINGS, experience, days, minutes }, {}, "x", iso(NOW))));
    for (const m of ["Pecho", "Espalda"]) assert.ok(four[m] >= three[m], `${experience} ${minutes} ${m}`);
  }
});

test("la zona elegida recibe más series y sobrevive al backup", () => {
  for (const focus of Object.keys(FOCUS) as Focus[]) {
    const normal = sets(plan), more = sets(generatePlan({ ...settings, focus }, {}, "x", iso(NOW)));
    const sum = (v: Record<string, number>) => FOCUS[focus][1].reduce((n, m) => n + v[m], 0);
    assert.ok(sum(more) > sum(normal), `${focus} ${sum(normal)} ${sum(more)}`);
  }
  const s = savePlan(BLANK, generatePlan({ ...settings, focus: "gluteos" }, {}, "x", iso(NOW)));
  assert.equal(currentPlan(fromBackup(JSON.stringify(toBackup(s, iso(NOW)))))!.settings.focus, "gluteos");
  assert.equal(sanitize({ ...s, plans: { x: { ...s.plans.x, settings: { ...settings, focus: "inventado" as Focus } } } }).plans.x.settings.focus, undefined);
});

test("para fuerza, solo los ejercicios de varias articulaciones van a 4 a 6", () => {
  const p = generatePlan({ ...settings, goal: "strength" }, {}, "x", iso(NOW));
  for (const r of p.days.flatMap((d) => d.rows)) assert.equal(r.repMax === 6, catalogById(r.catalogId)!.secondary.length > 0 && !["femoral-sentado", "face-pull"].includes(r.catalogId) && !["curl-predicador", "martillo-polea"].includes(r.catalogId) || r.catalogId === "prensa", r.catalogId);
});

test("sin nada que decir, no dice nada", () => {
  assert.equal(advise(base, NOW), null);
  assert.equal(advise(train(2, () => ({ kg: 50, reps: 10, rir: 2 })), NOW), null);
});

test("con cuatro semanas constantes suma una serie en dos músculos como máximo", () => {
  const s = train(4, (_, w) => ({ kg: 50, reps: 8 + w, rir: 2 }));
  assert.equal(advise(s, NOW), null, "todavía no se cumplen las cuatro semanas");
  const a = advise(s, NOW + 2 * DAY)!;
  assert.equal(a.key, "volumen");
  const next = take(s, a, /Sumar/), before = plan.days.flatMap((d) => d.rows), after = currentPlan(next)!.days.flatMap((d) => d.rows);
  const extra = after.reduce((n, r) => n + r.sets, 0) - before.reduce((n, r) => n + r.sets, 0);
  assert.ok(extra >= 1 && extra <= 2, String(extra));
  assert.ok(currentPlan(next)!.days.every((d) => estimateMinutes(d) <= settings.minutes));
  assert.equal(advise(next, NOW), null, "no encadena otra suba");
  assert.equal(advise(take(s, a, /no/), NOW + DAY), null);
});

test("a medias no cuenta como constancia", () => {
  const s = train(4, (_, w) => ({ kg: 50, reps: 8 + w, rir: 2 }));
  for (const e of Object.values(s.log)) e.reps = e.reps.map((r, i) => (i === 0 ? r : 0));
  assert.notEqual(advise(s, NOW + 2 * DAY)?.key, "volumen");
});

const rec = (kg: number, reps: number, rir: number, days: number): Record_ => ({ slot: "", order: 0, gym: null, at: iso(NOW - days * DAY), entry: { kg: [kg, kg], reps: [reps, reps], rir: [rir, rir], at: iso(NOW - days * DAY) } });
test("una repetición menos es ruido; dos sesiones con dos menos, no", () => {
  assert.equal(dropped([rec(50, 9, 0, 1), rec(50, 9, 0, 4), rec(50, 10, 2, 8)], NOW), false);
  assert.equal(dropped([rec(50, 8, 0, 1), rec(50, 10, 0, 4), rec(50, 10, 2, 8)], NOW), false);
  assert.equal(dropped([rec(50, 8, 0, 1), rec(50, 8, 0, 4), rec(50, 10, 2, 8)], NOW), true);
  assert.equal(dropped([rec(55, 8, 0, 1), rec(55, 8, 0, 4), rec(50, 10, 2, 8)], NOW), false, "subir de peso no es rendir menos");
});

test("semana liviana: mitad de series, mismo peso, y después retoma donde estaba", () => {
  const s = train(4, (_, w) => ({ kg: 50, reps: w < 2 ? 11 : 9, rir: w < 2 ? 2 : 0 }));
  const a = advise(s, NOW)!;
  assert.equal(a.key, "liviana");
  const light = take(s, a, 0);
  const t = today(light, NOW), list = sessionExercises(light, t.week, t.day, NOW);
  assert.ok(isLight(light, NOW) && list.every((ex) => ex.sets === 2));
  const goal = targetFor(light, indexHistory(light), list[0], t.week, NOW);
  assert.deepEqual([goal.kind, goal.kg, goal.reps], ["light", 50, 8]);
  // Registra la sesión liviana: queda cerrada con la mitad y no ensucia la progresión.
  const log = { ...light.log };
  for (const ex of list) log[slotKey(t.week, ex.id)] = { reps: [8, 8, 0], kg: [50, 50, 50], rir: [4, 4, null], at: iso(NOW) };
  const done = { ...light, week: t.week, log };
  assert.equal(dayStatus(done, t.week, t.day, NOW).status, "closed");
  const later = NOW + 9 * DAY, ex = sessionExercises(done, t.week + 1, t.day, later)[0];
  assert.equal(ex.sets, 3);
  assert.notEqual(targetFor(done, indexHistory(done), ex, t.week + 1, later).short, "Completá las series");
  assert.notEqual(advise(done, later)?.key, "liviana");
});

test("si se traba de nuevo después de bajar, ofrece otro ejercicio", () => {
  assert.equal(plateaued([rec(50, 9, 0, 1), rec(45, 12, 2, 4), rec(50, 9, 0, 8)]), true);
  assert.equal(plateaued([rec(50, 9, 0, 1), rec(45, 12, 2, 4), rec(40, 12, 2, 8)]), false, "venía subiendo");
  const weeks = [50, 50, 45, 50, 50, 50];
  const s = train(6, (r, w) => (r.catalogId === "curl-predicador" ? { kg: weeks[w], reps: w === 2 ? 12 : 9, rir: w === 2 ? 2 : 0 } : { kg: 40, reps: 8 + w, rir: 2 }));
  s.coach = { "no:volumen": iso(NOW) };
  const a = advise(s, NOW)!;
  assert.equal(a.key, "estancado:curl-predicador");
  const next = take(s, a, /Probar/);
  assert.ok(!allPlanExercises(currentPlan(next)!).some((e) => e.catalogId === "curl-predicador"));
  assert.equal(advise(next, NOW)?.key === a.key, false);
});

test("a las ocho semanas revisa: conserva lo que subió y cambia dos cosas como máximo", () => {
  const s = train(10, (r, w) => (["remo-maquina", "prensa", "pec-deck"].includes(r.catalogId) ? { kg: 50, reps: 10, rir: 2 } : { kg: 40 + 2.5 * w, reps: 10, rir: 2 }));
  const a = advise(s, NOW)!;
  assert.equal(a.key, "revision");
  const next = take(s, a, 0), was = plan.days.flatMap((d) => d.rows.map((r) => r.catalogId)), is = currentPlan(next)!.days.flatMap((d) => d.rows.map((r) => r.catalogId));
  const gone = new Set(was.filter((x) => !is.includes(x)));
  assert.ok(gone.size >= 1 && gone.size <= 2 && [...gone].every((x) => ["remo-maquina", "prensa", "pec-deck"].includes(x)), [...gone].join());
  assert.notEqual(advise(next, NOW)?.key, "revision");
  assert.notEqual(advise(take(s, a, /igual/), NOW)?.key, "revision");
});

test("una molestia baja la carga, pregunta y puede cambiar el ejercicio", () => {
  const s = markPain(train(1, () => ({ kg: 50, reps: 10, rir: 2 })), "prensa", NOW - 0.5 * DAY);
  const ex = sessionExercises(s, 2, "dia-1", NOW).find((e) => e.catalogId === "prensa")!;
  const t = targetFor(s, indexHistory(s), ex, 2, NOW);
  assert.equal(t.kind, "care"); assert.ok(t.kg! < 50);
  const a = advise(s, NOW)!;
  assert.equal(a.key, "dolor:prensa");
  assert.ok(!allPlanExercises(currentPlan(take(s, a, /Cambiarlo/))!).some((e) => e.catalogId === "prensa"));
  assert.equal(advise(take(s, a, /Ya no/), NOW), null);
  assert.equal(advise(take(s, a, /cuidado/), NOW), null);
});

test("la alternativa trabaja lo mismo y no repite lo que ya está ese día", () => {
  for (const id of new Set(allPlanExercises(plan).map((e) => e.catalogId!))) {
    const other = alternative(base, id);
    if (!other) continue;
    assert.ok(other.primary.includes(catalogById(id)!.primary[0]));
    assert.ok(!["sentadilla-barra", "press-banca", "peso-muerto-rumano", "dominadas"].includes(other.id), `${id} → ${other.id}`);
    for (const d of currentPlan(replaceExercise(id, other.id)(base, NOW, "n"))!.days) assert.equal(new Set(d.rows.map((r) => r.catalogId)).size, d.rows.length);
  }
});

test("una rutina de una versión anterior recibe la propuesta nueva, y puede rechazarla", () => {
  const old: Plan = { ...plan, days: plan.days.map((d) => ({ ...d, rows: [...d.rows].reverse() })) };
  const s = savePlan(sanitize({}), old), a = advise(s, NOW)!;
  assert.equal(a.key, "propuesta");
  assert.equal(advise(take(s, a, 0), NOW), null);
  assert.equal(advise(take(s, a, 1), NOW + 30 * DAY), null);
  assert.equal(advise(savePlan(sanitize({}), { ...old, mode: "manual" }), NOW), null, "lo que editaste no se toca");
});

test("al terminar adelanta la próxima, y cada ejercicio tiene indicaciones", () => {
  const s = train(1, () => ({ kg: 50, reps: 10, rir: 2 }));
  const ex = sessionExercises(s, 1, "dia-1", NOW)[0];
  assert.equal(upcoming(s, indexHistory(s), ex, 1, NOW)!.reps, 11);
  for (const e of CATALOG) for (let i = 1; i < 6; i++) assert.ok(cue(e, i) && !cue(e, i).includes("el músculo que"), e.id);
});

test("las marcas del entrenador se sincronizan y se validan", () => {
  const a = markPain(base, "prensa", NOW), b = markPain(base, "jalon", NOW - DAY);
  assert.deepEqual(Object.keys(merge(base, a, b).coach).sort(), ["dolor:jalon", "dolor:prensa"]);
  assert.deepEqual(sanitize({ ...base, coach: { "dolor:prensa": "ayer", "<x>": iso(NOW) } }).coach, {});
  assert.equal(adoptPlan(base, plan, NOW), base);
});
