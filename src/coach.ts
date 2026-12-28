// El entrenador: mira el registro y dice una sola cosa por vez. Puro.
// Nunca cambia nada solo: cada consejo trae opciones y la persona elige.
import { adoptPlan, indexHistory, isLight, localDay, painAt, previousSessions, targetFor, trainedDates, usable, type HistoryIndex, type Record_ } from "./history.ts";
import {
  BIG, MUSCLE_GROUPS, allPlanExercises, available, catalogById, catalogIdOf, clonePlan, estimateMinutes, focusMuscles, generatePlan, groupFor, isIsolation, plannedVolume, rowFor, setCredit, weeklyTarget,
  type Plan, type Row
} from "./planner.ts";
import { slotKey, type Exercise } from "./program.ts";
import { EFFORT, read, strength, workOf } from "./progression.ts";
import { currentPlan, type State } from "./state.ts";

const DAY = 86_400_000;
const iso = (now: number) => new Date(now).toISOString();
/** `id` es el de la versión nueva de la rutina, si el cambio crea una. */
export type Apply = (state: State, now: number, id: string) => State;
export type Advice = {
  key: string;
  title: string;
  text: string;
  items?: { name: string; note: string; why?: string }[];
  links?: { label: string; url: string }[];
  foot?: string;
  options: { label: string; apply: Apply }[];
};

const mark = (state: State, key: string, now: number): State => ({ ...state, coach: { ...state.coach, [key]: iso(now) } });
const quiet = (state: State, key: string, days: number, now: number) => {
  const at = state.coach["no:" + key];
  return at !== undefined && now - Date.parse(at) < days * DAY;
};
const later = (label: string, key: string): Advice["options"][number] => ({ label, apply: (s, now) => mark(s, "no:" + key, now) });
const list = (names: string[]) => (names.length > 1 ? names.slice(0, -1).join(", ") + " y " + names.at(-1) : names[0]);

/* ---- Cambios a la rutina ---- */

export function edit(state: State, now: number, id: string, change: (plan: Plan) => void): State {
  const plan = currentPlan(state);
  if (!plan) return state;
  const next = clonePlan(plan, id, iso(now));
  change(next);
  return adoptPlan(state, next, now);
}
export const swapRow = (r: Row, to: string, plan: Plan): Row => {
  const same = isIsolation(r.catalogId) === isIsolation(to) && !catalogById(to)?.timed && !catalogById(r.catalogId)?.timed;
  return { ...(same ? { ...r, catalogId: to } : { ...rowFor(to, r.id, plan.settings), sets: r.sets }), name: undefined };
};
export const replaceExercise = (from: string, to: string): Apply => (state, now, id) =>
  edit(state, now, id, (plan) => { for (const d of plan.days) d.rows = d.rows.map((r) => (r.catalogId === from ? swapRow(r, to, plan) : r)); });

/** Piden técnica o fuerza previa: de una máquina no se pasa a estos por consejo de la app. */
const DEMANDING = new Set(["sentadilla-barra", "press-banca", "peso-muerto-rumano", "dominadas"]);
/** Otras formas de trabajar lo mismo, la más parecida primero: mismo músculo, que no estén ya ese día y parecidas de difíciles. */
export function alternatives(state: State, from: string, avoid: string[] = []): Exercise[] {
  const plan = currentPlan(state), ex = catalogById(from);
  if (!plan || !ex) return [];
  const near = new Set(plan.days.filter((d) => d.rows.some((r) => r.catalogId === from)).flatMap((d) => d.rows.map((r) => r.catalogId)));
  const week = new Set(allPlanExercises(plan).map(catalogIdOf));
  const options = available(plan.settings, state.inventory).filter((id) => {
    const other = catalogById(id)!;
    return !near.has(id) && !avoid.includes(id) && groupFor(id) === groupFor(from) && other.primary.includes(ex.primary[0]) && (ex.free || !DEMANDING.has(id)) && painAt(state, id) === null;
  });
  const score = (id: string) => {
    const other = catalogById(id)!;
    return (isIsolation(id) === isIsolation(from) ? 16 : 0) + (!!other.free === !!ex.free ? 8 : 0) + 2 * ex.primary.filter((m) => other.primary.includes(m)).length + (week.has(id) ? 0 : 1);
  };
  return options.sort((a, b) => score(b) - score(a)).map((id) => catalogById(id)!);
}
export const alternative = (state: State, from: string, avoid: string[] = []): Exercise | null => alternatives(state, from, avoid)[0] ?? null;

/** Una serie más donde trabaje directo ese músculo, si entra en el tiempo. */
function roomFor(state: State, plan: Plan, muscles: string[], now: number): Row | null {
  const rows = plan.days.flatMap((d) => d.rows.filter((r) => {
    const pain = painAt(state, r.catalogId);
    return r.sets < 4 && muscles.some((m) => catalogById(r.catalogId)!.primary.includes(m)) && (pain === null || now - pain > 21 * DAY)
      && estimateMinutes({ ...d, rows: d.rows.map((x) => (x === r ? { ...x, sets: x.sets + 1 } : x)) }) <= plan.settings.minutes;
  }));
  return rows.sort((a, b) => a.sets - b.sets)[0] ?? null;
}
export const ceiling = (plan: Plan, name: string) => weeklyTarget(plan.settings)[name] + 4;
export const addSet = (rowIds: string[]): Apply => (state, now, id) => {
  const plan = currentPlan(state);
  const spots = plan?.days.flatMap((d, i) => d.rows.flatMap((r, j) => (rowIds.includes(r.id) ? [[i, j]] : []))) ?? [];
  return edit(state, now, id, (next) => { for (const [i, j] of spots) next.days[i].rows[j].sets++; });
};

/* ---- Lecturas ---- */

const historyOf = (state: State, index: HistoryIndex, catalogId: string): Record_[] =>
  usable(state, previousSessions(index, catalogId, currentPlan(state)?.settings.gym ?? null, "")).filter((r) => r.at !== null);
const planIds = (plan: Plan) => [...new Set(plan.days.flatMap((d) => d.rows.map((r) => r.catalogId)))];

/** Dos sesiones seguidas con bastante menos que hace poco, al mismo peso. */
export function dropped(records: Record_[], now: number): boolean {
  const [a, b, ...older] = records.slice(0, 5).map((r) => ({ ...read(r), at: Date.parse(r.at!) }));
  if (!b || now - a.at > 10 * DAY || a.at - b.at > 10 * DAY || a.kg !== b.kg || a.rir === null || a.rir > EFFORT.right || b.rir === null || b.rir > EFFORT.right) return false;
  const best = Math.max(0, ...older.filter((r) => r.kg === a.kg).map((r) => r.reps));
  const enough = best - Math.max(2, Math.ceil(best * 0.15));
  return best > 0 && a.reps <= enough && b.reps <= enough;
}

/** Ya bajó una vez, volvió al mismo peso y se trabó de nuevo. */
export function plateaued(records: Record_[]): boolean {
  const kgs = records.slice(0, 24).map((r) => read(r).kg);
  const down = kgs.findIndex((kg) => kg < kgs[0]);
  return down > 0 && kgs.slice(down).some((kg) => kg >= kgs[0]);
}

function trend(ex: Exercise, records: Record_[], now: number): "up" | "flat" | null {
  const best = (from: number, to: number) => Math.max(0, ...records.filter((r) => { const age = now - Date.parse(r.at!); return age >= from * DAY && age < to * DAY; }).flatMap((r) => workOf(r.entry).map((w) => strength(ex, w.kg, w.reps))));
  const recent = best(0, 28), before = best(28, 63);
  return !recent || !before ? null : recent > before * 1.01 ? "up" : "flat";
}

/** Sesiones de la rutina actual hechas casi enteras en las últimas cuatro semanas. */
export function steady(state: State, plan: Plan, now: number): boolean {
  const day = new Map(plan.days.flatMap((d) => d.rows.map((r) => [r.id, d] as const)));
  const sessions = new Map<string, { sets: number; total: number; at: number }>();
  let first = Infinity;
  for (const [slot, entry] of Object.entries(state.log)) {
    const [week, row] = slot.split(":");
    const d = day.get(row);
    if (!d || !entry.at) continue;
    const at = Date.parse(entry.at), key = week + d.id;
    first = Math.min(first, at);
    const s = sessions.get(key) ?? { sets: 0, total: d.rows.reduce((n, r) => n + r.sets, 0), at };
    sessions.set(key, { ...s, sets: s.sets + workOf(entry).length, at: Math.max(s.at, at) });
  }
  const full = [...sessions.values()].filter((s) => now - s.at <= 28 * DAY && s.sets >= s.total * 0.75).length;
  return now - first >= 27 * DAY && full >= plan.days.length * 4 * 0.75;
}

/* ---- Consejos, del más urgente al menos ---- */

function pain(state: State, plan: Plan, now: number): Advice | null {
  for (const id of planIds(plan)) {
    const at = painAt(state, id), key = "dolor:" + id;
    if (at === null || now - at > 21 * DAY || quiet(state, key, 7, now)) continue;
    const ex = catalogById(id)!, other = alternative(state, id);
    return {
      key, title: `¿Cómo sigue lo de ${ex.name.toLowerCase()}?`,
      text: "Marcaste que te molestó. Mientras tanto, si lo hacés, te lo propongo más liviano. Si el dolor sigue fuera del gimnasio o empeora, consultá a un profesional.",
      options: [
        ...(other ? [{ label: `Cambiarlo por ${other.name.toLowerCase()}`, apply: ((s, n, pid) => mark(replaceExercise(id, other.id)(s, n, pid), "no:" + key, n)) as Apply }] : []),
        { label: "Ya no me molesta", apply: (s) => { const coach = { ...s.coach }; delete coach[key]; return { ...s, coach }; } },
        later("Sigo con cuidado", key)
      ]
    };
  }
  return null;
}

function lightWeek(state: State, index: HistoryIndex, plan: Plan, now: number): Advice | null {
  const recent = Object.entries(state.coach).some(([k, v]) => k.startsWith("liviana:") && now - Date.parse(v) < 28 * DAY);
  if (recent || quiet(state, "liviana", 14, now)) return null;
  const down = planIds(plan).filter((id) => dropped(historyOf(state, index, id), now)).map((id) => catalogById(id)!);
  if (down.length < 2) return null;
  return {
    key: "liviana", title: "Venís rindiendo menos",
    text: `En las últimas dos sesiones te salieron bastantes menos repeticiones en ${list(down.slice(0, 3).map((e) => e.name.toLowerCase()))}. Puede ser cansancio, poco sueño o estrés. Podés probar una semana con la mitad de las series y ver si volvés mejor: no está demostrado que ayude, pero en una semana tampoco se pierde músculo.`,
    options: [{ label: "Hacer una semana liviana", apply: (s, n) => mark(s, "liviana:" + localDay(n), n) }, later("Estoy bien, sigo igual", "liviana")]
  };
}

function rebuilt(state: State, plan: Plan, now: number): Advice | null {
  if (plan.mode !== "generated" || quiet(state, "propuesta", 60, now)) return null;
  const fresh = generatePlan(plan.settings, state.inventory, "propuesta", iso(now));
  const shape = (p: Plan) => JSON.stringify(p.days.map((d) => d.rows.map((r) => [r.catalogId, r.sets, r.repMin, r.repMax, r.rest])));
  if (shape(fresh) === shape(plan) || fresh.days.some((d) => !d.rows.length)) return null;
  const old = new Map(plannedVolume(plan).map((v) => [v.name, v.sets]));
  const show = (n: number) => String(n).replace(".", ",");
  return {
    key: "propuesta", title: "Cambiaron las reglas: hay otra versión de tu rutina",
    text: "Reparte las series de la semana según lo que necesita cada músculo. Tus pesos y tu historial siguen igual.",
    items: plannedVolume(fresh).filter((v) => v.sets !== old.get(v.name)).map((v) => ({ name: v.name, note: `${show(old.get(v.name)!)} → ${show(v.sets)} series` })),
    options: [
      { label: "Usar la nueva", apply: (s, n, id) => { const p = currentPlan(s); return p ? adoptPlan(s, { ...generatePlan(p.settings, s.inventory, id, iso(n)), name: p.name }, n) : s; } },
      later("Quedarme con la mía", "propuesta")
    ]
  };
}

function review(state: State, index: HistoryIndex, plan: Plan, now: number): Advice | null {
  const dates = [...trainedDates(state)].sort();
  const since = state.coach.revision ? localDay(state.coach.revision) : dates[0];
  if (!since || now - Date.parse(since + "T00:00:00") < 56 * DAY || dates.filter((d) => d >= since).length < 12) return null;
  const read = planIds(plan).map((id) => ({ ex: catalogById(id)!, trend: trend(catalogById(id)!, historyOf(state, index, id), now) }));
  const up = read.filter((r) => r.trend === "up"), flat = read.filter((r) => r.trend === "flat");
  if (!up.length && !flat.length) return null;
  const swaps: [string, Exercise][] = [];
  for (const { ex } of flat) {
    const other = swaps.length < 2 ? alternative(state, ex.id, swaps.map(([, o]) => o.id)) : null;
    if (other) swaps.push([ex.id, other]);
  }
  return {
    key: "revision", title: "Pasaron ocho semanas: revisemos",
    text: `${up.length ? `Avanzaste en ${up.length} de ${up.length + flat.length} ejercicios. Esos no los tocaría.` : "Fue un período parejo, sin marcas nuevas."}${swaps.length ? ` ${swaps.length > 1 ? "Para dos de los que no se movieron" : "Para uno que no se movió"}, probaría otra variante.` : ""}`,
    // El texto ya cuenta los que subieron; la lista es para lo que hay que decidir.
    items: [...flat].sort((a, b) => Number(swaps.some(([id]) => id === b.ex.id)) - Number(swaps.some(([id]) => id === a.ex.id))).slice(0, 5).map(({ ex }) => { const to = swaps.find(([id]) => id === ex.id)?.[1]; return { name: ex.name, note: to ? `Cambiar por ${to.name.toLowerCase()}` : "Igual que antes" }; }),
    options: [
      ...(swaps.length ? [{ label: swaps.length > 1 ? "Hacer los dos cambios" : "Hacer el cambio", apply: ((s, n, id) => mark(edit(s, n, id, (p) => { for (const d of p.days) d.rows = d.rows.map((r) => { const to = swaps.find(([from]) => from === r.catalogId)?.[1]; return to ? swapRow(r, to.id, p) : r; }); }), "revision", n)) as Apply }] : []),
      { label: swaps.length ? "Dejar todo igual" : "Seguir así", apply: (s, n) => mark(s, "revision", n) }
    ]
  };
}

function plateau(state: State, index: HistoryIndex, plan: Plan, now: number): Advice | null {
  for (const id of planIds(plan)) {
    const key = "estancado:" + id, records = historyOf(state, index, id);
    if (!records.length || quiet(state, key, 28, now) || !plateaued(records)) continue;
    const ex = allPlanExercises(plan).find((e) => catalogIdOf(e) === id)!;
    if (targetFor(state, index, { ...ex, id: "" }, 0, now).kind !== "lighter") continue;
    const other = alternative(state, id);
    const [muscle, parts] = MUSCLE_GROUPS.find(([, m]) => setCredit(ex, m) === 1)!;
    const now_ = plannedVolume(plan).find((v) => v.name === muscle)!.sets;
    const row = now_ < weeklyTarget(plan.settings)[muscle] ? roomFor(state, plan, parts, now) : null;
    if (!other && !row) continue;
    return {
      key, title: `${ex.name} se trabó de nuevo`,
      text: "Ya bajamos una vez, volviste y quedó en el mismo lugar. Podés probar otra variante o seguir un tiempo más.",
      options: [
        ...(other ? [{ label: `Probar ${other.name.toLowerCase()}`, apply: ((s, n, pid) => mark(replaceExercise(id, other.id)(s, n, pid), "no:" + key, n)) as Apply }] : []),
        ...(row ? [{ label: `Sumar una serie de ${muscle.toLowerCase()}`, apply: ((s, n, pid) => mark(addSet([row.id])(s, n, pid), "no:" + key, n)) as Apply }] : []),
        later("Seguir igual", key)
      ]
    };
  }
  return null;
}

function volume(state: State, plan: Plan, now: number): Advice | null {
  if (plan.settings.goal === "fitness" || quiet(state, "volumen", 28, now) || !steady(state, plan, now)) return null;
  const have = new Map(plannedVolume(plan).map((v) => [v.name, v.sets]));
  const focus = focusMuscles(plan.settings), targets = weeklyTarget(plan.settings);
  const order = MUSCLE_GROUPS.filter(([name]) => BIG.includes(name) || focus.includes(name)).filter(([name]) => have.get(name)! < ceiling(plan, name))
    .sort(([a], [b]) => Number(focus.includes(b)) - Number(focus.includes(a)) || have.get(a)! / targets[a] - have.get(b)! / targets[b]);
  const picks: { name: string; row: Row }[] = [];
  let trial = plan;
  for (const [name, muscles] of order) {
    if (picks.length === 2) break;
    const row = roomFor(state, trial, muscles, now);
    if (!row) continue;
    picks.push({ name, row });
    trial = { ...trial, days: trial.days.map((d) => ({ ...d, rows: d.rows.map((r) => (r.id === row.id ? { ...r, sets: r.sets + 1 } : r)) })) };
  }
  if (!picks.length) return null;
  return {
    key: "volumen", title: "Cuatro semanas seguidas. Se nota.",
    text: `Venís cumpliendo hace un mes, así que probemos una serie más por semana de ${list(picks.map((p) => p.name.toLowerCase()))}, y vemos cómo respondés antes de sumar otra.`,
    items: picks.map((p) => ({ name: catalogById(p.row.catalogId)!.name, note: `${p.row.sets} → ${p.row.sets + 1} series` })),
    options: [{ label: "Sumar", apply: addSet(picks.map((p) => p.row.id)) }, later("Por ahora no", "volumen")]
  };
}

/** `weekly` es la revisión de la semana, si el servidor tiene una. */
export function advise(state: State, now: number, index = indexHistory(state), weekly: Advice | null = null): Advice | null {
  const plan = currentPlan(state);
  if (!plan) return null;
  const hurt = pain(state, plan, now);
  if (hurt || isLight(state, now)) return hurt;
  return lightWeek(state, index, plan, now) ?? weekly ?? rebuilt(state, plan, now) ?? review(state, index, plan, now) ?? plateau(state, index, plan, now) ?? volume(state, plan, now);
}

/* ---- Durante la sesión ---- */

const FEEL: Record<string, string> = {
  pecho: "el pecho", dorsal: "la espalda, a los costados", "espalda-media": "la espalda, entre los omóplatos", "espalda-baja": "la zona lumbar", cuadriceps: "la parte de adelante del muslo", isquios: "la parte de atrás del muslo",
  gluteo: "los glúteos", "hombro-frontal": "la parte de adelante del hombro", "hombro-lateral": "el costado del hombro", "hombro-posterior": "la parte de atrás del hombro", biceps: "el bíceps", triceps: "la parte de atrás del brazo", gemelo: "las pantorrillas", core: "el abdomen"
};
/** Una sola cosa para pensar en la próxima serie; va rotando. */
export function cue(ex: Exercise, set: number): string {
  const feel = `Tendrías que sentirlo en ${FEEL[ex.primary[0]] ?? "el músculo que trabajás"}. Si no, bajá el peso y hacelo más lento.`;
  const tips = [...ex.cues, feel];
  return set === 1 ? feel : tips[(set - 2) % tips.length];
}
export const markPain = (state: State, catalogId: string, now: number): State => mark(state, "dolor:" + catalogId, now);
export const skipSlot = (state: State, week: number, rowId: string, now: number): State => mark(state, "salteo:" + slotKey(week, rowId), now);
export const unskip = (state: State, week: number, rowId: string): State => { const coach = { ...state.coach }; delete coach["salteo:" + slotKey(week, rowId)]; return { ...state, coach }; };

/** Músculos que esta sesión trabaja directo, en orden. */
export function musclesOf(exercises: Exercise[]): string[] {
  return MUSCLE_GROUPS.filter(([, m]) => exercises.some((ex) => setCredit(ex, m) === 1)).map(([name]) => name);
}
