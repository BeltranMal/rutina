import assert from "node:assert/strict";
import { test } from "node:test";
import { exerciseById } from "../src/program.ts";
import { lower, nextSet, repsAt, target, warmup, type Session } from "../src/progression.ts";

const ex = { ...exerciseById("prensa")!, sets: 2, repMin: 8, repMax: 12, inc: 5, start: 0 };
const NOW = Date.parse("2026-12-28T12:00:00Z");
const ago = (days: number) => new Date(NOW - days * 86_400_000).toISOString();
const s = (reps: number[], kg: number | number[], rir: number | null | (number | null)[] = 2, days = 3): Session => ({
  at: ago(days),
  entry: { reps, kg: Array.isArray(kg) ? kg : reps.map(() => kg), rir: Array.isArray(rir) ? rir : reps.map(() => rir) }
});
const go = (...sessions: Session[]) => target(ex, sessions, NOW);

test("primera sesión: objetivo claro y ningún peso inventado", () => {
  const t = go();
  assert.equal(t.kind, "first"); assert.equal(t.kg, null); assert.equal(t.reps, 10);
});

test("con margen suma una repetición; al tope en todas, sube un salto", () => {
  assert.deepEqual([go(s([10, 10], 100)).kg, go(s([10, 10], 100)).reps], [100, 11]);
  const up = go(s([12, 12], 100));
  assert.equal(up.kind, "load"); assert.equal(up.kg, 105); assert.equal(up.delta, 5);
  assert.ok(up.reps >= ex.repMin && up.reps < ex.repMax);
});

test("una sola serie en el tope no alcanza para subir", () => {
  assert.equal(go(s([12, 10], 100)).kind, "reps");
  assert.equal(go(s([12, 10], 100)).reps, 11);
});

test("si sobró mucho sube sin esperar al tope del rango", () => {
  assert.equal(go(s([10, 10], 100, 4)).kind, "load");
});

test("al límite, sin dato de esfuerzo o incompleta: nunca sube", () => {
  for (const last of [s([12, 12], 100, 0), s([12, 12], 100, [2, 0]), s([12, 12], 100, null), s([12, 12], 100, [2, null]), s([12, 0], 100, [2, null]), s([12, 12], [100, 105])]) {
    assert.notEqual(go(last).kind, "load", JSON.stringify(last));
    assert.ok((go(last).kg ?? 0) <= 105);
  }
});

test("si el salto es grande para el peso, suma repeticiones antes de saltar", () => {
  const big = { ...ex, inc: 10 };
  assert.equal(target(big, [s([12, 12], 30)], NOW).reps, 13);
  assert.equal(target(big, [s([12, 12], 30)], NOW).kg, 30);
  // Con un salto real más chico, el mismo registro ya alcanza.
  assert.equal(target(big, [s([12, 12], 30)], NOW, 2.5).kg, 32.5);
  // Y hay un techo: no pide repeticiones sin fin.
  assert.equal(target(big, [s([20, 20], 10)], NOW).reps, 20);
});

test("no llegar al mínimo: primero repite, la segunda vez baja", () => {
  assert.equal(go(s([7, 7], 100, 0)).kg, 100);
  assert.equal(go(s([7, 7], 100, 0), s([7, 6], 100, 0, 6)).kg, 90);
  assert.equal(go(s([4, 4], 100, 0)).kg, 90);
});

test("tres sesiones iguales y exigentes: baja 10 % y retoma", () => {
  const t = go(s([9, 9], 100, 1), s([9, 9], 100, 1, 6), s([9, 9], 100, 1, 9));
  assert.equal(t.kind, "lighter"); assert.equal(t.kg, 90);
  assert.equal(go(s([10, 10], 100, 1), s([9, 9], 100, 1, 6), s([8, 8], 100, 1, 9)).kind, "reps");
});

test("después de una pausa larga vuelve más liviano, según cuánto pasó", () => {
  assert.equal(go(s([12, 12], 100, 2, 20)).kind, "load");
  assert.equal(go(s([12, 12], 100, 2, 21)).kg, 90);
  assert.equal(go(s([12, 12], 100, 2, 60)).kg, 80);
});

test("un registro viejo sin fecha no se toma como pausa", () => {
  const old = { ...s([12, 12], 100), at: null };
  assert.equal(go(old).kind, "load");
});

test("peso cero registrado en versiones viejas pide el peso, no progresa desde cero", () => {
  const t = go(s([12, 12], 0));
  assert.equal(t.kg, null);
});

test("sumar series al plan no hace ver como incompleta la sesión anterior", () => {
  assert.equal(target({ ...ex, sets: 3 }, [s([10, 10], 100)], NOW).kind, "reps");
});

test("bajar nunca llega a cero ni deja el mismo peso habiendo lugar", () => {
  assert.equal(lower(100, 5, 0.1), 90);
  assert.equal(lower(20, 5, 0.1), 15);
  assert.equal(lower(5, 5, 0.2), 5);
});

test("repeticiones esperadas bajan cuando sube el peso", () => {
  assert.equal(repsAt(100, 10, 2, 100), 10);
  assert.ok(repsAt(100, 10, 2, 110) < 10);
});

test("dentro de la sesión: sube si sobra, baja si no llega, mantiene si va justo", () => {
  const first = go();
  const after = (reps: number, rir: number) => nextSet(ex, first, { reps: [reps, 0], kg: [50, 50], rir: [rir, null] });
  assert.equal(after(10, 4).kg, 55);
  assert.equal(after(5, 0).kg, 45);
  assert.deepEqual([after(10, 2).kg, after(10, 2).note], [50, null]);
  const jump = nextSet({ ...ex, inc: 20 }, first, { reps: [10, 0], kg: [50, 50], rir: [4, null] });
  assert.deepEqual([jump.kg, jump.reps], [50, 12]);
});

test("entrada en calor solo cuando hay lugar para bajar", () => {
  assert.deepEqual(warmup(null, 5), []);
  assert.deepEqual(warmup(10, 5), []);
  assert.deepEqual(warmup(100, 5), [{ kg: 50, reps: 8 }, { kg: 75, reps: 4 }]);
});

test("si cambiaste de peso en el medio, pide completar con ese peso y no culpa al salto", () => {
  const t = go(s([12, 12], [95, 100]));
  assert.deepEqual([t.kind, t.kg, t.reps], ["repeat", 100, 12]);
  assert.doesNotMatch(t.why, /salto/);
});

test("vuelta de una pausa con el peso mínimo no promete bajar", () => {
  const t = go(s([12, 12], 5, 2, 30));
  assert.deepEqual([t.kg, t.reps], [5, 8]);
  assert.doesNotMatch(t.why, /liviano/);
});
