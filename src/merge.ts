// Mezcla de tres vías: qué cambió este dispositivo y qué cambió otro desde la
// última vez que coincidieron. Puro.
import { EMPTY, sanitize, type SetEntry, type State } from "./state.ts";
import type { CoachProfile } from "./coach-profile.ts";

export const BLANK: State = sanitize(EMPTY);

/** Sin importar el orden de las claves, que cambia al pasar por JSON o por la mezcla. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const keys = Object.keys(x).filter((k) => x[k] !== undefined);
  return keys.length === Object.keys(y).filter((k) => y[k] !== undefined).length && keys.every((k) => Object.hasOwn(y, k) && same(x[k], y[k]));
}

function pick<T>(base: T, mine: T, theirs: T, conflict: (mine: T, theirs: T) => T = (m) => m): T {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  return conflict(mine, theirs);
}

function records<T>(base: Record<string, T>, mine: Record<string, T>, theirs: Record<string, T>, conflict?: (m: T, t: T) => T): Record<string, T> {
  const out: Record<string, T> = {};
  const get = (r: Record<string, T>, k: string) => (Object.hasOwn(r, k) ? r[k] : undefined);
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    // Si uno borró y el otro modificó, gana la modificación: no se pierden series.
    const value = pick(get(base, key), get(mine, key), get(theirs, key), (m, t) => (m === undefined ? t : t === undefined ? m : conflict ? conflict(m, t) : m));
    if (value !== undefined) out[key] = value;
  }
  return out;
}

const newest = (m: SetEntry, t: SetEntry) => ((t.at ?? "") > (m.at ?? "") ? t : m);

function person(base: CoachProfile | null, mine: CoachProfile | null, theirs: CoachProfile | null): CoachProfile | null {
  if (!mine || !theirs) return pick(base, mine, theirs, (m, t) => m ?? t);
  const weights = (p: CoachProfile | null) => Object.fromEntries((p?.bodyWeights ?? []).map((w) => [w.date, w.kg]));
  const field = <K extends keyof CoachProfile>(k: K) => pick<CoachProfile[K] | undefined>(base?.[k], mine[k], theirs[k]) as CoachProfile[K];
  return {
    name: field("name"), age: field("age"), height: field("height"), settings: field("settings"), configuredAt: field("configuredAt"),
    bodyWeights: Object.entries(records(weights(base), weights(mine), weights(theirs))).sort(([a], [b]) => a.localeCompare(b)).map(([date, kg]) => ({ date, kg }))
  };
}

/** Ante un choque real gana este dispositivo, salvo en las series, donde gana la más nueva. */
export function merge(base: State, mine: State, theirs: State): State {
  // La semana solo tiene sentido junto con la rutina a la que pertenece.
  const at = (s: State) => ({ activePlan: s.activePlan, week: s.week });
  const place = pick(at(base), at(mine), at(theirs), (m, t) => (m.activePlan === t.activePlan ? { ...m, week: Math.max(m.week, t.week) } : m));
  return sanitize({
    ...place,
    log: records(base.log, mine.log, theirs.log, newest),
    weights: records(base.weights, mine.weights, theirs.weights),
    plans: records(base.plans, mine.plans, theirs.plans),
    planWeeks: records(base.planWeeks, mine.planWeeks, theirs.planWeeks, Math.max),
    inventory: records(base.inventory, mine.inventory, theirs.inventory),
    swaps: records(base.swaps, mine.swaps, theirs.swaps),
    closed: records(base.closed, mine.closed, theirs.closed),
    coach: records(base.coach, mine.coach, theirs.coach, (m, t) => (t > m ? t : m)),
    coachProfile: person(base.coachProfile, mine.coachProfile, theirs.coachProfile),
    lastExport: pick(base.lastExport, mine.lastExport, theirs.lastExport, (m, t) => ((t ?? "") > (m ?? "") ? t : m))
  });
}
