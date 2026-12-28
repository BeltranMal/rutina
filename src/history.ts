// Lecturas derivadas del registro: historial por ejercicio, qué toca hoy,
// constancia y volumen semanal. Puro, sin DOM.
import { PROGRAM, slotKey, type Exercise } from "./program.ts";
import { catalogIdOf, catalogById, getMachine, MUSCLE_GROUPS, planDays, planExercises, setCredit, type GymId, type Plan } from "./planner.ts";
import { currentPlan, savePlan, type SetEntry, type State } from "./state.ts";
import { lower, strength, target, workOf, type Session, type Target } from "./progression.ts";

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

/* ---- Marcas del entrenador ---- */

export const LIGHT_DAYS = 7;
/** ¿Esa fecha cae en una semana liviana? El minuto cubre el reloj de la pantalla, que va atrasado. Esas sesiones no cuentan para progresar. */
export function isLight(state: State, at: number): boolean {
  return Object.entries(state.coach).some(([k, v]) => k.startsWith("liviana:") && at >= Date.parse(v) - 60_000 && at < Date.parse(v) + LIGHT_DAYS * DAY);
}
export const skipped = (state: State, slot: string) => Object.hasOwn(state.coach, "salteo:" + slot);
export const painAt = (state: State, catalogId: string): number | null => {
  const at = state.coach["dolor:" + catalogId];
  return at ? Date.parse(at) : null;
};
/** Las sesiones que sirven para decidir, la más nueva primero. */
export const usable = (state: State, records: Record_[]) => records.filter((r) => !r.at || !isLight(state, Date.parse(r.at)));

/* ---- Sesiones ---- */

/** Ejercicios de un día, con los reemplazos hechos solo para esa sesión. */
export function sessionExercises(state: State, week: number, day: string, now = Date.now()): Exercise[] {
  return planExercises(currentPlan(state), day).map((ex) => {
    const slot = slotKey(week, ex.id);
    const swap = state.swaps[slot];
    const other = swap ? catalogById(swap) : undefined;
    // En semana liviana, la mitad de las series; nunca menos de las ya hechas.
    const sets = isLight(state, now) ? Math.min(ex.sets, Math.max(Math.ceil(ex.sets / 2), state.log[slot]?.reps.reduce((n, r, i) => (r > 0 ? i + 1 : n), 0) ?? 0)) : ex.sets;
    const range = !!other?.timed === !!ex.timed ? { repMin: ex.repMin, repMax: ex.repMax } : other?.timed ? { repMin: 20, repMax: 45 } : { repMin: 8, repMax: 15 };
    return other ? { ...other, id: ex.id, catalogId: other.id, day: ex.day, sets, ...range, rest: ex.rest, start: 0 } : { ...ex, sets };
  });
}

const setsDone = (entry: SetEntry | undefined) => entry?.reps.filter((r) => r > 0).length ?? 0;

export type DayStatus = "pending" | "active" | "closed";
export function dayStatus(state: State, week: number, day: string, now: number): { status: DayStatus; date: string | null; done: number; total: number } {
  const plan = currentPlan(state);
  const list = sessionExercises(state, week, day, now);
  const entries = list.map((ex) => state.log[slotKey(week, ex.id)]);
  const done = entries.reduce((sum, e) => sum + setsDone(e), 0);
  const total = list.reduce((sum, ex, i) => sum + (skipped(state, slotKey(week, ex.id)) ? setsDone(entries[i]) : ex.sets), 0);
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
  return decide(state, ex, usable(state, previousSessions(index, catalogIdOf(ex), gym, slotKey(week, ex.id))), now);
}
/** Lo que tocaría la próxima vez, contando la sesión recién hecha. */
export function upcoming(state: State, index: HistoryIndex, ex: Exercise, week: number, now: number): Target | null {
  const slot = slotKey(week, ex.id), entry = state.log[slot];
  if (!entry || isLight(state, now)) return null;
  const gym = currentPlan(state)?.settings.gym ?? null;
  return decide(state, ex, [{ entry, at: entry.at ?? null }, ...usable(state, previousSessions(index, catalogIdOf(ex), gym, slot))], now);
}
function decide(state: State, ex: Exercise, sessions: Session[], now: number): Target {
  const step = stepFor(state, ex);
  const t = target(ex, sessions, now, step);
  if (t.kg === null || !sessions.length) return t;
  const last = t.kg - t.delta;
  const pain = painAt(state, catalogIdOf(ex));
  if (pain !== null && pain >= Date.parse(sessions[0].at ?? "") - 6 * 3_600_000 && now - pain < 60 * DAY) {
    const kg = Math.min(t.kg, lower(last, step, 0.2, ex.body));
    return { kind: "care", kg, reps: ex.repMin, delta: kg - last, short: "Con cuidado", why: "La última vez te molestó. Arrancá liviano y con un recorrido cómodo. Si vuelve a doler, cambialo." };
  }
  if (isLight(state, now)) return { kind: "light", kg: last, reps: ex.repMin, delta: 0, short: "Semana liviana", why: "Mitad de series y sin llegar cerca del límite. La semana que viene retomás donde estabas." };
  return t;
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

/* ---- Progreso por ejercicio ---- */

export type Best = { at: string | null; kg: number; reps: number; max: number };
export function bestSets(ex: Exercise, records: Record_[]): Best[] {
  return [...records].reverse().map((r) => {
    const top = workOf(r.entry).reduce((a, b) => (strength(ex, b.kg, b.reps) > strength(ex, a.kg, a.reps) ? b : a));
    return { at: r.at, kg: top.kg, reps: top.reps, max: strength(ex, top.kg, top.reps) };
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

/** Guarda una versión nueva de la rutina activa sin perder lo ya entrenado esta semana. */
export function adoptPlan(state: State, plan: Plan, now: number): State {
  const next = savePlan(state, plan);
  return next === state ? state : { ...next, closed: { ...next.closed, ...carryClosed(state, plan, now) } };
}
