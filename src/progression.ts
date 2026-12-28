// Doble progresión autorregulada. Sin DOM ni estado: recibe las sesiones previas
// de un ejercicio (la más nueva primero) y devuelve qué hacer hoy y por qué.
// Fuentes y qué parte es criterio propio: docs/progresion.md
import type { Exercise } from "./program.ts";
import type { SetEntry } from "./state.ts";

/** Lo que se registra al terminar una serie, en repeticiones en reserva. */
export const EFFORT = { easy: 4, right: 2, limit: 0 } as const;

export type Session = { entry: SetEntry; at: string | null };
export type TargetKind = "first" | "load" | "reps" | "repeat" | "lighter" | "return";
export type Target = {
  kind: TargetKind;
  /** null: todavía no hay un peso conocido para este ejercicio. */
  kg: number | null;
  reps: number;
  /** Diferencia de peso contra la última vez. */
  delta: number;
  short: string;
  why: string;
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

/** Baja al menos un salto de la máquina, sin llegar a cero. */
export function lower(kg: number, step: number, fraction: number): number {
  const jumps = Math.max(1, Math.round((kg * fraction) / step));
  const next = half(kg - jumps * step);
  return next > 0 ? next : kg;
}

type Work = { reps: number; kg: number; rir: number | null };
export function workOf(entry: SetEntry): Work[] {
  return entry.reps.flatMap((reps, i) => (reps > 0 ? [{ reps, kg: entry.kg[i], rir: entry.rir?.[i] ?? null }] : []));
}

/** Resumen de una sesión en su peso final, que es el que quedó ajustado. */
function read(session: Session) {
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
    total: at.reduce((sum, w) => sum + w.reps, 0),
    rir: known.length === at.length ? Math.min(...known) : null
  };
}

export function target(ex: Exercise, sessions: Session[], now: number, step = ex.inc): Target {
  const middle = Math.round((ex.repMin + ex.repMax) / 2);
  const done = sessions.filter((s) => workOf(s.entry).length > 0);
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

  const away = done[0].at ? Math.floor((now - Date.parse(done[0].at)) / DAY) : 0;
  if (away >= 21 && last.kg > 0) {
    const kg = lower(last.kg, step, away >= 56 ? 0.2 : 0.1);
    const weeks = `Pasaron ${Math.floor(away / 7)} semanas desde la última vez.`;
    return kg < last.kg
      ? give("return", kg, middle, "Vuelta tranquila", `${weeks} Arrancá un poco más liviano: lo perdido se recupera rápido.`)
      : give("return", kg, ex.repMin, "Vuelta tranquila", `${weeks} Es el peso más bajo de la máquina: hacé menos repeticiones y sumá de a poco.`);
  }

  if (last.kg <= 0) {
    return { ...give("first", 0, same, "Falta el peso", "La última vez no quedó anotado el peso. Anotalo hoy para poder progresar."), kg: null, delta: 0 };
  }
  if (!last.complete) {
    return give("repeat", last.kg, Math.min(same, ex.repMax), "Completá las series", "La última vez quedaron series sin hacer. Repetí el peso y completalas antes de subir.");
  }
  if (last.reps < ex.repMin) {
    const previous = done[1] ? read(done[1]) : null;
    const twice = previous !== null && previous.kg === last.kg && previous.reps < ex.repMin;
    if (twice || last.reps <= ex.repMin - 3) {
      const kg = lower(last.kg, step, 0.1);
      if (kg < last.kg) return give("lighter", kg, middle, `Bajás ${kgText(last.kg - kg)}`, `Con ${kgText(last.kg)} no llegaste a ${ex.repMin} repeticiones. Con menos peso las completás bien y volvés a subir.`);
    }
    return give("repeat", last.kg, ex.repMin, "Mismo peso", `Te faltó poco para ${ex.repMin} repeticiones. Probá de nuevo con el mismo peso.`);
  }
  if (last.rir === null) {
    return give("repeat", last.kg, same, "Mismo peso", "De la última vez no sabemos cuánto te costó. Marcalo hoy al terminar cada serie y definimos si subís.");
  }

  // Tres sesiones completas con el mismo peso y sin una repetición más.
  const recent = done.slice(0, 3).map(read);
  const stuck = recent.length === 3 && last.rir < EFFORT.right &&
    recent.every((r) => r.kg === last.kg && r.complete) && recent[0].total <= recent[2].total;
  if (stuck) {
    const kg = lower(last.kg, step, 0.1);
    if (kg < last.kg) return give("lighter", kg, ex.repMax, `Bajás ${kgText(last.kg - kg)}`, `Llevás tres sesiones iguales con ${kgText(last.kg)}. Bajá un poco, sumá repeticiones y volvé a intentarlo.`);
  }

  if (last.rir < 1) {
    return give("repeat", last.kg, same, "Mismo peso", "La última vez llegaste al límite. Repetí hasta que te sobre alguna repetición.");
  }

  const next = half(last.kg + step);
  const expected = repsAt(last.kg, last.reps, last.rir, next);
  const ready = last.uniform && (last.reps >= ex.repMax || last.rir >= EFFORT.easy);
  if (ready && expected >= ex.repMin && next <= 1000) {
    const reps = Math.min(expected, ex.repMax);
    return give("load", next, reps, `Subís ${kgText(step)}`,
      last.reps >= ex.repMax
        ? `Hiciste ${last.reps} repeticiones en todas las series con margen. Con más peso, es normal volver a ${reps}.`
        : `Los ${kgText(last.kg)} te sobraron. Probá con ${kgText(next)}.`);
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

export type NextSet = { kg: number | null; reps: number; note: string | null };

/** Ajuste dentro de la sesión: la próxima serie sale de cómo fue la anterior. */
export function nextSet(ex: Exercise, plan: Target, entry: SetEntry, step = ex.inc): NextSet {
  const last = workOf(entry).at(-1);
  if (!last) return { kg: plan.kg, reps: plan.reps, note: null };
  if (last.kg <= 0) return { kg: null, reps: plan.reps, note: null };
  if (last.reps < ex.repMin && last.rir !== null && last.rir <= 1) {
    const kg = lower(last.kg, step, last.reps <= ex.repMin / 2 ? 0.2 : 0.1);
    if (kg < last.kg) return { kg, reps: ex.repMin, note: `Bajá a ${kgText(kg)} para completar la serie.` };
  }
  if (last.rir !== null && last.rir >= EFFORT.easy && last.reps >= Math.min(plan.reps, ex.repMin)) {
    // Buscando el peso inicial los saltos son más grandes; después, de a uno.
    const jumps = plan.kind === "first" ? Math.max(1, Math.round((last.kg * 0.15) / step)) : 1;
    for (let n = jumps; n >= 1; n--) {
      const kg = half(last.kg + n * step);
      const expected = repsAt(last.kg, last.reps, last.rir, kg);
      if (expected >= ex.repMin) return { kg, reps: Math.min(expected, ex.repMax), note: `Te sobró: subí a ${kgText(kg)}.` };
    }
    return { kg: last.kg, reps: Math.min(last.reps + 2, ex.repMax + 8), note: `El salto a ${kgText(last.kg + step)} es grande: hacé dos más con este peso.` };
  }
  return { kg: last.kg, reps: clamp(plan.kind === "first" ? last.reps : plan.reps, ex.repMin, ex.repMax + 8), note: null };
}

/** Dos series de aproximación para el primer ejercicio del día. */
export function warmup(kg: number | null, step: number): { kg: number; reps: number }[] {
  if (kg === null || kg < step * 3) return [];
  const round = (f: number) => half(Math.max(step, Math.floor((kg * f) / step) * step));
  const sets = [{ kg: round(0.5), reps: 8 }, { kg: round(0.75), reps: 4 }];
  return sets[0].kg === sets[1].kg ? sets.slice(0, 1) : sets;
}
