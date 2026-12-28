// Doble progresión autorregulada. Sin DOM ni estado: recibe las sesiones previas
// de un ejercicio (la más nueva primero) y devuelve qué hacer hoy y por qué.
// Fuentes y qué parte es criterio propio: docs/progresion.md
import type { Exercise } from "./program.ts";
import type { SetEntry } from "./state.ts";

/** Lo que se registra al terminar una serie, en repeticiones en reserva. */
export const EFFORT = { easy: 4, right: 2, limit: 0 } as const;

export type Session = { entry: SetEntry; at: string | null };
export type TargetKind = "first" | "load" | "reps" | "repeat" | "lighter" | "return" | "care" | "light";
export type Target = {
  kind: TargetKind;
  /** null: todavía no hay un peso conocido para este ejercicio. */
  kg: number | null;
  reps: number;
  /** Diferencia de peso contra la última vez. */
  delta: number;
  short: string;
  why: string;
  /** Mínimo aceptado hoy, cuando el salto de la máquina no deja llegar al del rango. */
  floor?: number;
};

const DAY = 86_400_000;
const half = (n: number) => Math.round(n * 2) / 2;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const kgText = (n: number) => String(half(n)).replace(".", ",") + "\u00a0kg";

/** Epley. Sirve para comparar series entre sí, no como un máximo a intentar. */
export const estimatedMax = (kg: number, reps: number) => kg * (1 + reps / 30);

/** Repeticiones esperables con otro peso, dejando 2 en reserva. */
export function repsAt(kg: number, reps: number, rir: number, nextKg: number): number {
  if (kg <= 0 || nextKg <= 0) return reps;
  return Math.floor(30 * (estimatedMax(kg, reps + Math.min(rir, EFFORT.easy)) / nextKg - 1) - 2 + 1e-9);
}

/**
 * Un número para comparar sesiones del mismo ejercicio. Con el propio cuerpo se
 * supone una carga fija: solo importa que más peso o más repeticiones sumen.
 */
export const strength = (ex: Exercise, kg: number, reps: number) => (ex.timed ? reps * (1 + kg / 60) : estimatedMax(ex.body ? kg + 60 : kg, reps));

/** Baja al menos un salto de la máquina, sin llegar a cero salvo con el propio cuerpo. */
export function lower(kg: number, step: number, fraction: number, body = false): number {
  const jumps = Math.max(1, Math.round((kg * fraction) / step));
  const next = half(kg - jumps * step);
  return next > 0 ? next : body ? 0 : kg;
}

/** Con esto alcanza para empezar en un peso al que la máquina salta de golpe. */
const JUMP_FLOOR = 4;

type Work = { reps: number; kg: number; rir: number | null };
export function workOf(entry: SetEntry): Work[] {
  return entry.reps.flatMap((reps, i) => (reps > 0 ? [{ reps, kg: entry.kg[i], rir: entry.rir?.[i] ?? null }] : []));
}

/** Resumen de una sesión en su peso final, que es el que quedó ajustado. */
export function read(session: Session) {
  const work = workOf(session.entry);
  const kg = work[work.length - 1].kg;
  const at = work.filter((w) => w.kg === kg);
  const known = at.flatMap((w) => (w.rir === null ? [] : [w.rir]));
  return {
    kg,
    sets: at.length,
    uniform: at.length === work.length,
    complete: work.length >= session.entry.reps.length,
    reps: Math.min(...at.map((w) => w.reps)),
    final: at[at.length - 1].reps,
    total: at.reduce((sum, w) => sum + w.reps, 0),
    rir: known.length === at.length ? Math.min(...known) : null
  };
}

export function target(ex: Exercise, sessions: Session[], now: number, step = ex.inc): Target {
  const middle = Math.round((ex.repMin + ex.repMax) / 2);
  const done = sessions.filter((s) => workOf(s.entry).length > 0);
  if (!done.length && ex.body) {
    return { kind: "first", kg: 0, reps: ex.timed ? ex.repMin : middle, delta: 0, short: "Primera vez", why: `Con tu propio peso. ${ex.timed ? "Cortá cuando pierdas la postura" : "Hacé las que te salgan bien"} y marcá cuánto te costó.` };
  }
  if (!done.length) {
    return {
      kind: "first", kg: null, reps: middle, delta: 0, short: "Primera vez",
      why: "Empezá con un peso que te parezca liviano. Con lo que marques en cada serie, la app lo ajusta para la siguiente."
    };
  }

  const last = read(done[0]);
  const give = (kind: TargetKind, kg: number, reps: number, short: string, why: string): Target =>
    ({ kind, kg, reps, delta: half(kg - last.kg), short, why });
  const same = clamp(last.reps, ex.repMin, Math.max(ex.repMax, last.reps));

  const expect = (kg: number) => (ex.body ? last.reps - 2 : repsAt(last.kg, last.reps, last.rir ?? 0, kg));

  const away = done[0].at ? Math.floor((now - Date.parse(done[0].at)) / DAY) : 0;
  if (away >= 21 && last.kg > 0 && !ex.timed) {
    const kg = lower(last.kg, step, away >= 56 ? 0.2 : 0.1, ex.body);
    const weeks = `Pasaron ${Math.floor(away / 7)} semanas desde la última vez.`;
    return kg < last.kg
      ? give("return", kg, middle, "Vuelta tranquila", `${weeks} Arrancá un poco más liviano: lo perdido se recupera rápido.`)
      : give("return", kg, ex.repMin, "Vuelta tranquila", `${weeks} Es el peso más bajo de la máquina: hacé menos repeticiones y sumá de a poco.`);
  }

  if (ex.timed || (ex.body && last.kg <= 0)) return ownWeight(ex, last, away, step, give);
  if (last.kg <= 0) {
    return { ...give("first", 0, same, "Falta el peso", "La última vez no quedó anotado el peso. Anotalo hoy para poder progresar."), kg: null, delta: 0 };
  }
  if (!last.complete) {
    return give("repeat", last.kg, Math.min(same, ex.repMax), "Completá las series", "La última vez quedaron series sin hacer. Repetí el peso y completalas antes de subir.");
  }
  // El peso anterior distinto dice si venimos de un salto grande o de uno que no salió.
  const other = done.slice(1).map(read).find((r) => r.kg !== last.kg) ?? null;
  const jumped = other !== null && other.kg > 0 && other.kg < last.kg && other.reps >= ex.repMax && repsAt(other.kg, other.reps, EFFORT.right, last.kg) < ex.repMin;
  const failed = other !== null && other.kg > last.kg && other.reps < ex.repMin;
  const recent = done.slice(0, 3).map(read);
  const stuck = recent.length === 3 && last.rir !== null && last.rir < EFFORT.right &&
    recent.every((r) => r.kg === last.kg && r.sets === last.sets && r.complete && r.uniform && r.rir !== null && r.rir <= EFFORT.right) &&
    recent[0].total <= recent[1].total && recent[1].total <= recent[2].total;

  if (jumped && last.reps < ex.repMin) {
    const floor = Math.min(JUMP_FLOOR, ex.repMin);
    if (last.reps < floor || stuck) return give("lighter", other.kg, Math.min(other.reps, ex.repMax + 8), `Volvés a ${kgText(other.kg)}`, `El salto a ${kgText(last.kg)} todavía es mucho. Sumá alguna repetición más y lo probamos de nuevo.`);
    const more = last.rir !== null && last.rir >= 1;
    return { ...give(more ? "reps" : "repeat", last.kg, last.reps + (more ? 1 : 0), more ? "Una repetición más" : "Mismo peso", `Ya movés ${kgText(last.kg)}. Ahora sumá de a una hasta llegar a ${ex.repMin}.`), floor };
  }
  if (last.reps < ex.repMin) {
    const previous = done[1] ? read(done[1]) : null;
    const twice = previous !== null && previous.kg === last.kg && previous.reps < ex.repMin;
    if (twice || last.reps <= ex.repMin - 3) {
      const kg = lower(last.kg, step, 0.1, ex.body);
      if (kg < last.kg) return give("lighter", kg, middle, `Bajás ${kgText(last.kg - kg)}`, `Con ${kgText(last.kg)} no llegaste a ${ex.repMin} repeticiones. Con menos peso las completás bien y volvés a subir.`);
    }
    return give("repeat", last.kg, ex.repMin, "Mismo peso", `Te faltó poco para ${ex.repMin} repeticiones. Probá de nuevo con el mismo peso.`);
  }
  if (last.rir === null) {
    return give("repeat", last.kg, same, "Mismo peso", "De la última vez no sabemos cuánto te costó. Marcalo hoy al terminar cada serie y definimos si subís.");
  }

  // Tres sesiones completas y exigentes, sin mejorar en ninguna.
  if (stuck) {
    const kg = lower(last.kg, step, 0.1, ex.body);
    if (kg < last.kg) return give("lighter", kg, ex.repMax, `Bajás ${kgText(last.kg - kg)}`, `Llevás tres sesiones iguales con ${kgText(last.kg)}. Bajá un poco, sumá repeticiones y volvé a intentarlo.`);
  }

  if (last.rir < 1) {
    return give("repeat", last.kg, same, "Mismo peso", "La última vez llegaste al límite. Repetí hasta que te sobre alguna repetición.");
  }

  const next = half(last.kg + step);
  const expected = expect(next);
  const ready = last.uniform && (last.reps >= ex.repMax || last.rir >= EFFORT.easy);
  if (ready && expected >= ex.repMin && next <= 1000) {
    const trials = done.slice(1).filter(s=>s.at && now-Date.parse(s.at)<=56*DAY)
      .map(read).filter(r=>r.complete && r.uniform && r.sets===ex.sets && r.kg===next).slice(0,2);
    if (last.reps < ex.repMax + 2 && trials.length===2 && trials.every(r=>r.reps<ex.repMin))
      return give("reps",last.kg,last.reps+1,"Consolidá el peso",`En tus dos últimos intentos con ${kgText(next)} hiciste como mínimo ${trials[0].reps} y ${trials[1].reps} repeticiones. Sumá una con el peso actual antes de volver a probar.`);
    const reps = Math.min(expected, ex.repMax);
    return give("load", next, reps, `Subís ${kgText(step)}`,
      last.reps >= ex.repMax
        ? `Hiciste ${last.reps} repeticiones en todas las series con margen. Con más peso, es normal volver a ${reps}.`
        : `Los ${kgText(last.kg)} te sobraron. Probá con ${kgText(next)}.`);
  }
  // La estimación pierde precisión con muchas repeticiones: antes que trabarse, probar.
  const tryAt = failed || step > last.kg / 2 ? ex.repMax + 8 : ex.repMax + 4;
  const easy = last.rir >= EFFORT.easy;
  if (last.uniform && next <= 1000 && (last.reps >= tryAt ? easy || step <= last.kg / 2 : easy && !failed && last.reps >= ex.repMax)) {
    const floor = Math.min(JUMP_FLOOR, ex.repMin);
    return { ...give("load", next, Math.max(floor, Math.min(expected, ex.repMax)), `Probá ${kgText(next)}`, `Con ${kgText(last.kg)} ya hacés ${last.reps}. El salto es grande: con ${floor} repeticiones bien hechas alcanza. Si no salen, volvé a ${kgText(last.kg)}.`), floor };
  }
  if (last.reps >= ex.repMax) {
    if (!last.uniform) return give("repeat", last.kg, ex.repMax, "Mismo peso", `La última vez cambiaste de peso en el medio. Hacé todas las series con ${kgText(last.kg)} y después subís.`);
    if (last.reps >= ex.repMax + 8) {
      return give("repeat", last.kg, last.reps, "Mismo peso", `El próximo salto (${kgText(step)}) es grande para este peso. Si tu máquina tiene uno más chico, usalo.`);
    }
    return give("reps", last.kg, last.reps + 1, "Una repetición más", `Pasar a ${kgText(next)} todavía es mucho salto. Sumá repeticiones hasta que te quede cómodo.`);
  }
  return give("reps", last.kg, last.reps + 1, "Una repetición más", `La última vez hiciste ${last.reps} con margen. Mismo peso, una más.`);
}

/** Con el propio cuerpo o por tiempo no hay placas: primero repeticiones o segundos. */
function ownWeight(ex: Exercise, last: ReturnType<typeof read>, away: number, step: number, give: (kind: TargetKind, kg: number, reps: number, short: string, why: string) => Target): Target {
  const more = ex.timed ? 5 : 1, unit = ex.timed ? "segundos" : "repeticiones";
  if (away >= 21) return give("return", last.kg, Math.max(1, Math.round(last.reps * 0.8)), "Vuelta tranquila", `Pasaron ${Math.floor(away / 7)} semanas desde la última vez. Hacé un poco menos y sumá de a poco.`);
  if (!last.complete) return give("repeat", last.kg, last.reps, "Completá las series", "La última vez quedaron series sin hacer.");
  if (last.rir === null) return give("repeat", last.kg, last.reps, "Repetí la marca", "Marcá cuánto te costó cada serie y definimos si subís.");
  if (last.rir < 1) return give("repeat", last.kg, last.reps, "Repetí la marca", `La última vez llegaste al límite con ${last.reps} ${unit}. Buscá que te salgan más cómodas.`);
  if (last.reps < ex.repMax && last.final > last.reps) return give("repeat", last.kg, Math.min(last.final, ex.repMax), "Emparejá las series", `Cerraste con ${last.final} ${unit} y te quedaba margen. Hoy buscá lo mismo en todas.`);
  if (last.reps < ex.repMax) return give("reps", last.kg, last.reps + more, ex.timed ? "Cinco segundos más" : "Una repetición más", `La última vez hiciste ${last.reps} ${unit} con margen.`);
  if (ex.timed) return give("repeat", last.kg, last.reps, "Ya la dominás", "Aguantar más tiempo ya suma poco. Agregá peso o cambiala por un ejercicio con carga.");
  const kg = half(last.kg + step);
  return give("load", kg, Math.max(ex.repMin, last.reps - 3), `Sumás ${kgText(step)}`, `Ya hacés ${last.reps} con tu peso. Agregá un disco o una mochila. Si no tenés, dejá 0 kg y sumá una repetición.`);
}

/** Descanso antes de la próxima serie: un poco más si la anterior fue al límite. */
export const restAfter = (ex: Exercise, rir: number) => (rir === 0 ? Math.max(ex.rest, Math.min(180, ex.rest + 30)) : ex.rest);

export type NextSet = { kg: number | null; reps: number; note: string | null };

/** Ajuste dentro de la sesión: la próxima serie sale de cómo fue la anterior. */
export function nextSet(ex: Exercise, plan: Target, entry: SetEntry, step = ex.inc): NextSet {
  const last = workOf(entry).at(-1);
  const floor = plan.floor ?? ex.repMin;
  if (!last) return { kg: plan.kg, reps: plan.reps, note: null };
  const limit = last.rir === 0;
  const breathe = limit && restAfter(ex, 0) > ex.rest ? `Llegaste al límite: descansá ${restAfter(ex, 0) - ex.rest} segundos más.` : null;
  if (ex.timed || (ex.body && last.kg <= 0)) {
    const easy = last.rir !== null && last.rir >= EFFORT.easy && plan.kind !== "light";
    return { kg: last.kg, reps: easy ? last.reps + (ex.timed ? 10 : 2) : limit ? last.reps : Math.max(1, plan.kind === "first" ? last.reps : plan.reps), note: easy ? "Te sobró: hacé un poco más." : breathe };
  }
  if (last.kg <= 0) return { kg: null, reps: plan.reps, note: null };
  if (last.reps < floor && last.rir !== null && last.rir <= 1) {
    const kg = lower(last.kg, step, last.reps <= floor / 2 ? 0.2 : 0.1, ex.body);
    if (kg < last.kg) return { kg, reps: ex.repMin, note: `Bajá a ${kgText(kg)} para completar la serie.` };
  }
  // En semana liviana o con una molestia, que sobre es la idea.
  if (plan.kind !== "light" && plan.kind !== "care" && last.rir !== null && last.rir >= EFFORT.easy && last.reps >= Math.min(plan.reps, floor)) {
    // Buscando el peso inicial los saltos son más grandes; después, de a uno.
    const jumps = plan.kind === "first" ? Math.max(1, Math.round((last.kg * 0.15) / step)) : 1;
    for (let n = jumps; n >= 1; n--) {
      const kg = half(last.kg + n * step);
      const expected = ex.body ? last.reps - 2 : repsAt(last.kg, last.reps, last.rir, kg);
      if (expected >= floor) return { kg, reps: Math.min(expected, ex.repMax), note: `Te sobró: subí a ${kgText(kg)}.` };
    }
    return { kg: last.kg, reps: Math.min(last.reps + 2, ex.repMax + 8), note: `El salto a ${kgText(last.kg + step)} es grande: hacé dos más con este peso.` };
  }
  const reps = plan.kind === "first" ? last.reps : limit ? Math.min(plan.reps, last.reps) : plan.reps;
  return { kg: last.kg, reps: clamp(reps, floor, ex.repMax + 8), note: breathe };
}

/** Dos series de aproximación para el primer ejercicio del día. */
export function warmup(kg: number | null, step: number): { kg: number; reps: number }[] {
  if (kg === null || kg < step * 3) return [];
  const round = (f: number) => half(Math.max(step, Math.floor((kg * f) / step) * step));
  const sets = [{ kg: round(0.5), reps: 8 }, { kg: round(0.75), reps: 4 }];
  return sets[0].kg === sets[1].kg ? sets.slice(0, 1) : sets;
}
