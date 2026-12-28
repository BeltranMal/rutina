import assert from "node:assert/strict";
import { test } from "node:test";
import { carryClosed, closedKey, weeklyVolume } from "../src/history.ts";
import { CATALOG, DEFAULT_SETTINGS, catalogById, clonePlan, generatePlan, groupFor, normalizePlan, planExercises, type Settings } from "../src/planner.ts";
import { sanitize, savePlan } from "../src/state.ts";
import { BLANK } from "../src/merge.ts";
import { reasons } from "../src/why.ts";

const at = "2026-12-01T10:00:00Z";

test("todos los ejercicios tienen grupo propio y los libres no se proponen solos", () => {
  for (const ex of CATALOG.filter((e) => groupFor(e.id) === "core")) assert.deepEqual(ex.primary, ["core"], ex.id);
  for (const days of [2, 3, 4]) for (const minutes of [30, 45, 60, 75]) {
    const plan = generatePlan({ ...DEFAULT_SETTINGS, days, minutes }, {}, "x", at);
    assert.ok(plan.days.every((d) => d.rows.every((r) => !catalogById(r.catalogId)!.free)));
  }
});

test("un ejercicio propio conserva nombre y músculo al guardar y recargar", () => {
  const base = generatePlan(DEFAULT_SETTINGS, {}, "a", at);
  base.days[0].rows = [{ id: "p-a-1", catalogId: "propio-gluteos-abc123", name: "  Patada en polea ", sets: 3, repMin: 10, repMax: 12, rest: 60 }];
  const state = sanitize(JSON.parse(JSON.stringify(savePlan(BLANK, base))));
  const ex = planExercises(state.plans.a, "dia-1")[0];
  assert.deepEqual([ex.name, groupFor(ex.catalogId!), ex.start], ["Patada en polea", "glute", 0]);
  assert.ok(weeklyVolume(state, Date.parse(at)).find((v) => v.name === "Glúteos")!.planned >= 3);
  base.days[0].rows[0].catalogId = "propio-inventado-1";
  assert.equal(normalizePlan(base)!.days[0].rows.length, 0);
});

test("quitar o mover un día no marca como hecho otro distinto", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  const old = generatePlan(DEFAULT_SETTINGS, {}, "a", at);
  const state = { ...savePlan(BLANK, old), closed: { [closedKey(old, 1, "dia-1")]: "2026-12-02T12:00:00Z" } };
  const without = clonePlan(old, "b", at); without.days.shift();
  assert.deepEqual(carryClosed(state, without, now), {});
  const moved = clonePlan(old, "c", at); moved.days.reverse();
  assert.deepEqual(Object.keys(carryClosed(state, moved, now)), ["c/w1/dia-3"]);
});

test("la explicación coincide con lo que genera la rutina", () => {
  for (const goal of ["muscle", "strength", "recomp", "fitness"] as const) for (const experience of ["starting", "trained"] as const) for (const minutes of [30, 60]) for (const days of [2, 4]) {
    const settings: Settings = { ...DEFAULT_SETTINGS, goal, experience, minutes, days };
    const plan = generatePlan(settings, {}, "x", at);
    const text = reasons(plan).map((r) => r.title).join(" | ");
    const first = plan.days[0].rows[0];
    assert.ok(text.includes(first.sets === 2 ? "Dos series" : "Tres series"), text);
    assert.ok(text.includes(`${first.repMin} a ${first.repMax} repeticiones`), text);
  }
});
