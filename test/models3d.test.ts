import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { test } from "node:test";
import { solve } from "../src/body-pose.ts";
import { MUSCLES } from "../src/body-rest.ts";
import { CATALOG, registerCustom } from "../src/planner.ts";
import { MODELS_3D } from "../src/exercises3d.ts";

test("cada ejercicio del catálogo tiene su modelo 3D y los propios no", () => {
  assert.deepEqual(Object.keys(MODELS_3D).sort(), CATALOG.map((ex) => ex.id).sort());
  const custom = registerCustom("propio-pecho-mi-press", "Mi press");
  assert.ok(custom);
  assert.equal(Object.hasOwn(MODELS_3D, custom.id), false);
});

test("todo músculo del catálogo está pintado en el cuerpo", () => {
  const known = new Set<string>(MUSCLES);
  for (const ex of CATALOG) for (const m of [...ex.primary, ...ex.secondary]) assert.ok(known.has(m), `${ex.id}: ${m}`);
});

// Muñecas que cargan el peso con la palma abierta o sostienen la barra por detrás.
const WRIST: Record<string, number> = { flexiones: 95, "sentadilla-copa": 70 };

test("las articulaciones se mantienen en el rango humano en todo el recorrido", () => {
  for (const [id, def] of Object.entries(MODELS_3D)) for (let i = 0; i <= 20; i++) {
    const s = solve(def.pose(i / 20));
    for (const side of ["R", "L"] as const) {
      const c = s.check[side], where = `${id} ${side} t=${i / 20}`;
      assert.ok(c.reach < 1, `${where}: la mano no llega al agarre (${c.reach.toFixed(1)} cm)`);
      assert.ok(c.legReach < 1, `${where}: el pie no llega a su apoyo (${c.legReach.toFixed(1)} cm)`);
      assert.ok(c.elbow < 150, `${where}: codo a ${c.elbow.toFixed()}°`);
      assert.ok(c.knee < 145, `${where}: rodilla a ${c.knee.toFixed()}°`);
      assert.ok(c.kneeVsFoot < 20, `${where}: la rodilla no apunta como el pie (${c.kneeVsFoot.toFixed()}°)`);
      assert.ok(c.ankle > -80 && c.ankle < 45, `${where}: tobillo a ${c.ankle.toFixed()}°`);
      assert.ok(c.wrist < (WRIST[id] ?? 60), `${where}: muñeca a ${c.wrist.toFixed()}°`);
      assert.ok(Math.abs(c.twist) < 115, `${where}: antebrazo girado ${c.twist.toFixed()}°`);
      // las piernas no se cruzan: cada pie queda de su lado de la pelvis
      const out = s.at[`hip.${side}`].clone().sub(s.to.pelvis), foot = s.at[`ankle.${side}`].clone().sub(s.to.pelvis);
      assert.ok(foot.dot(out) > 0, `${where}: piernas cruzadas`);
    }
    for (const [joint, p] of Object.entries(s.to)) assert.ok(p.y > 0.3, `${id} t=${i / 20}: ${joint} atraviesa el piso (${p.y.toFixed(1)})`);
  }
});

test("el movimiento es continuo: nada salta entre cuadros", () => {
  for (const [id, def] of Object.entries(MODELS_3D)) {
    let prev = solve(def.pose(0));
    for (let i = 1; i <= 60; i++) {
      const next = solve(def.pose(i / 60));
      for (const j of Object.keys(next.rot)) assert.ok(prev.rot[j].angleTo(next.rot[j]) < 0.2, `${id}: ${j} salta en t=${(i / 60).toFixed(2)}`);
      prev = next;
    }
  }
});

test("el modelo pesa lo que una foto", () => {
  const size = ["body.bin", "relief.webp", "muscles.png"].reduce((n, f) => n + statSync(new URL(`../public/model/${f}`, import.meta.url)).size, 0);
  assert.ok(size < 1_000_000, `${size} bytes`);
});
