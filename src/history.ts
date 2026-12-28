// Lecturas derivadas del registro: historial por ejercicio, qué toca hoy,
// constancia y volumen semanal. Puro, sin DOM.
import { PROGRAM, slotKey, type Exercise } from "./program.ts";
import { catalogIdOf, catalogById, clonePlan, estimateMinutes, getMachine, groupFor, planDays, planExercises, type GymId, type Plan } from "./planner.ts";
import { currentPlan, type SetEntry, type State } from "./state.ts";
import { estimatedMax, target, workOf, type Session, type Target } from "./progression.ts";

const DAY = 86_400_000;
export const localDay = (d: Date | number | string) => new Date(d).toLocaleDateString("sv-SE");
export const planKey = (plan: Plan | null) => plan?.id ?? "legacy";
export const closedKey = (plan: Plan | null, week: number, day: string) => `${planKey(plan)}/w${week}/${day}`;

/** Lunes de la semana de `d`, a medianoche local. */
export function monday(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
}
export const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/* ---- Historial por ejercicio ---- */

export type Record_ = Session & { slot: string; order: number; gym: GymId | null };
export type HistoryIndex = Map<string, Record_[]>;

/**
 * Indexa por ejercicio del catálogo y no por fila del plan: así editar la rutina,
 * o hacer el mismo ejercicio en otro día, no arranca la progresión de cero.
 */
export function indexHistory(state: State): HistoryIndex {
  type Origin = { catalogId: string; gym: GymId | null; base: number; day: number };
  const rows = new Map<string, Origin>();
  const legacyDays = PROGRAM.days.map((d) => d.id);
  for (const ex of PROGRAM.exercises) rows.set(ex.id, { catalogId: ex.id, gym: null, base: 0, day: legacyDays.indexOf(ex.day) });
  for (const plan of Object.values(state.plans)) {
    const base = Date.parse(plan.createdAt) || 0;
    plan.days.forEach((d, day) => d.rows.forEach((r) => rows.set(r.id, { catalogId: r.catalogId, gym: plan.settings.gym, base, day })));
  }
  const out: HistoryIndex = new Map();
  for (const [slot, entry] of Object.entries(state.log)) {
    const [prefix, id] = slot.split(":");
    const row = rows.get(id);
    if (!row || !workOf(entry).length) continue;
    const at = entry.at ?? null;
    // Los registros viejos no tienen fecha: se ordenan por semana y día del plan.
    const order = at ? Date.parse(at) : row.base + ((Number(prefix.slice(1)) - 1) * 7 + row.day) * DAY;
    const catalogId = state.swaps[slot] ?? row.catalogId;
    const list = out.get(catalogId) ?? [];
    list.push({ slot, entry, at, order, gym: row.gym });
    out.set(catalogId, list);
  }
  for (const list of out.values()) list.sort((a, b) => b.order - a.order);
  return out;
}

/** Sesiones previas a `slot`. El peso de otra sede no es comparable: es otra máquina. */
export function previousSessions(index: HistoryIndex, catalogId: string, gym: GymId | null, slot: string): Record_[] {
  const list = (index.get(catalogId) ?? []).filter((r) => gym === null || r.gym === null || r.gym === gym);
  const current = list.find((r) => r.slot === slot);
  return list.filter((r) => r.slot !== slot && (!current || r.order < current.order));
}

/* ---- Sesiones ---- */

/** Ejercicios de un día, con los reemplazos hechos solo para esa sesión. */
export function sessionExercises(state: State, week: number, day: string): Exercise[] {
  return planExercises(currentPlan(state), day).map((ex) => {
    const swap = state.swaps[slotKey(week, ex.id)];
    const other = swap ? catalogById(swap) : undefined;
    return other
      ? { ...other, id: ex.id, catalogId: other.id, day: ex.day, sets: ex.sets, repMin: ex.repMin, repMax: ex.repMax, rest: ex.rest, start: 0 }
      : ex;
  });
}

const setsDone = (entry: SetEntry | undefined) => entry?.reps.filter((r) => r > 0).length ?? 0;

export type DayStatus = "pending" | "active" | "closed";
export function dayStatus(state: State, week: number, day: string, now: number): { status: DayStatus; date: string | null; done: number; total: number } {
  const plan = currentPlan(state);
  const list = planExercises(plan, day);
  const entries = list.map((ex) => state.log[slotKey(week, ex.id)]);
  const done = entries.reduce((sum, e) => sum + setsDone(e), 0);
  const total = list.reduce((sum, ex) => sum + ex.sets, 0);
  const dates = entries.flatMap((e) => (e?.at ? [e.at] : [])).sort();
  const closed = state.closed[closedKey(plan, week, day)];
  const date = closed ?? dates.at(-1) ?? null;
  // Una sesión que quedó por la mitad otro día no bloquea la siguiente.
  const stale = done > 0 && date !== null && localDay(date) < localDay(now);
  const status = closed || (total > 0 && done >= total) || stale ? "closed" : done > 0 ? "active" : "pending";
  return { status, date: date && localDay(date), done, total };
}

export type Today = {
  mode: "active" | "done" | "train" | "rest";
  week: number;
  day: string;
  /** Próxima fecha de entrenamiento, hoy incluido si todavía no entrenaste. */
  nextDate: string;
};

export function weekdaysOf(plan: Plan | null): number[] {
  return plan ? plan.settings.weekdays ?? defaultWeekdays(plan.days.length) : [3, 4, 6];
}
export function defaultWeekdays(days: number): number[] {
  return days <= 1 ? [1] : days === 2 ? [1, 4] : days === 3 ? [1, 3, 5] : days === 4 ? [1, 2, 4, 5] : [1, 2, 3, 4, 5, 6, 0].slice(0, days);
}

export function today(state: State, now: number): Today {
  const plan = currentPlan(state);
  const days = planDays(plan);
  const date = localDay(now);
  const statuses = days.map((d) => ({ id: d.id, ...dayStatus(state, state.week, d.id, now) }));
  const open = statuses.find((d) => d.status === "active") ?? statuses.find((d) => d.status === "pending");
  const week = open ? state.week : Math.min(520, state.week + 1);
  const day = open?.id ?? days[0].id;
  const weekdays = weekdaysOf(plan);
  const nextFrom = (offset: number) => {
    for (let i = offset; i < offset + 7; i++) {
      const d = addDays(new Date(now), i);
      if (weekdays.includes(d.getDay())) return localDay(d);
    }
    return date;
  };
  if (open?.status === "active") return { mode: "active", week, day, nextDate: date };
  if (trainedDates(state).has(date)) return { mode: "done", week, day, nextDate: nextFrom(1) };
  const nextDate = nextFrom(0);
  return { mode: nextDate === date ? "train" : "rest", week, day, nextDate };
}

export function targetFor(state: State, index: HistoryIndex, ex: Exercise, week: number, now: number): Target {
  const gym = currentPlan(state)?.settings.gym ?? null;
  return target(ex, previousSessions(index, catalogIdOf(ex), gym, slotKey(week, ex.id)), now, stepFor(state, ex));
}
export function stepFor(state: State, ex: Exercise): number {
  const plan = currentPlan(state);
  return (plan && getMachine(state.inventory, plan.settings.gym, catalogIdOf(ex))?.step) || ex.inc;
}

/* ---- Constancia ---- */

export function trainedDates(state: State): Set<string> {
  return new Set(Object.values(state.log).flatMap((e) => (e.at && workOf(e).length ? [localDay(e.at)] : [])));
}

/* ---- Volumen semanal por músculo ---- */

export const MUSCLE_GROUPS: [string, string[]][] = [
  ["Pecho", ["pecho"]],
  ["Espalda", ["dorsal", "espalda-media", "espalda-baja"]],
  ["Hombros", ["hombro-frontal", "hombro-lateral", "hombro-posterior"]],
  ["Bíceps", ["biceps"]],
  ["Tríceps", ["triceps"]],
  ["Cuádriceps", ["cuadriceps"]],
  ["Isquios", ["isquios"]],
  ["Glúteos", ["gluteo"]],
  ["Gemelos", ["gemelo"]],
  ["Abdomen", ["core"]]
];
/** Serie directa cuenta 1; si el músculo solo ayuda, media (Pelland 2026). */
export function setCredit(ex: Exercise, muscles: string[]): number {
  return muscles.some((m) => ex.primary.includes(m)) ? 1 : muscles.some((m) => ex.secondary.includes(m)) ? 0.5 : 0;
}
export function weeklyVolume(state: State, now: number): { name: string; done: number; planned: number }[] {
  const plan = currentPlan(state);
  const planned = planDays(plan).flatMap((d) => planExercises(plan, d.id));
  const from = monday(new Date(now)).getTime();
  const done: { ex: Exercise; sets: number }[] = [];
  for (const [catalogId, records] of indexHistory(state)) {
    const ex = catalogById(catalogId);
    if (!ex) continue;
    for (const r of records) if (r.at && Date.parse(r.at) >= from) done.push({ ex, sets: setsDone(r.entry) });
  }
  return MUSCLE_GROUPS.map(([name, muscles]) => ({
    name,
    done: done.reduce((sum, d) => sum + d.sets * setCredit(d.ex, muscles), 0),
    planned: planned.reduce((sum, ex) => sum + ex.sets * setCredit(ex, muscles), 0)
  }));
}

/**
 * Con cuatro semanas de constancia, la palanca que queda es el volumen: una serie
 * más en los ejercicios principales, solo donde entra en el tiempo elegido.
 */
export function volumeUpgrade(state: State, now: number, id: string): Plan | null {
  const plan = currentPlan(state);
  if (!plan) return null;
  const ids = new Set(plan.days.flatMap((d) => d.rows.map((r) => r.id)));
  const dates = new Set<string>();
  let first = Infinity;
  for (const [slot, entry] of Object.entries(state.log)) {
    if (!entry.at || !ids.has(slot.split(":")[1])) continue;
    const at = Date.parse(entry.at);
    first = Math.min(first, at);
    if (now - at <= 28 * DAY) dates.add(localDay(at));
  }
  if (now - first < 27 * DAY || dates.size < plan.days.length * 4 * 0.75) return null;
  const next = clonePlan(plan, id, new Date(now).toISOString());
  let added = 0;
  for (const day of next.days) for (const row of day.rows) {
    if (row.sets !== 2 || !["quad", "ham", "chest", "back", "shoulder"].includes(groupFor(row.catalogId))) continue;
    row.sets = 3;
    if (estimateMinutes(day) > plan.settings.minutes) row.sets = 2;
    else added++;
  }
  return added ? next : null;
}

/* ---- Progreso por ejercicio ---- */

export type Best = { at: string | null; kg: number; reps: number; max: number };
export function bestSets(records: Record_[]): Best[] {
  return [...records].reverse().map((r) => {
    const top = workOf(r.entry).reduce((a, b) => (estimatedMax(b.kg, b.reps) > estimatedMax(a.kg, a.reps) ? b : a));
    return { at: r.at, kg: top.kg, reps: top.reps, max: estimatedMax(top.kg, top.reps) };
  });
}

/** Al editar la rutina a mitad de semana, lo ya entrenado sigue contando. */
export function carryClosed(state: State, plan: Plan, now: number): Record<string, string> {
  const old = currentPlan(state);
  if (!old) return {};
  const out: Record<string, string> = {};
  // El editor conserva el id del día original aunque lo mueva; al guardar se renumeran.
  plan.days.forEach((day, i) => {
    const d = old.days.find((x) => x.id === day.id);
    if (!d) return;
    const s = dayStatus(state, state.week, d.id, now);
    if (s.status === "closed") out[closedKey(plan, 1, "dia-" + (i + 1))] = state.closed[closedKey(old, state.week, d.id)] ?? new Date(now).toISOString();
  });
  return Object.keys(out).length === plan.days.length ? {} : out;
}
