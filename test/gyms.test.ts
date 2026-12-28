import assert from "node:assert/strict";
import { test } from "node:test";
import { GYM_ZONES, RETIRED_GYMS, gymById, searchGyms } from "../src/gyms.ts";
import { DEFAULT_SETTINGS, machineKey, normalizeInventory, normalizeSettings } from "../src/planner.ts";

const gyms = GYM_ZONES.flatMap((z) => z.gyms);

test("solo se ofrecen sedes SportClub, sin ids repetidos y con ids válidos como clave", () => {
  assert.equal(new Set(gyms.map((g) => g.id)).size, gyms.length);
  for (const g of gyms) {
    assert.match(g.id, /^sportclub-[a-z0-9-]+$/);
    assert.ok(g.name.startsWith("SportClub ") && g.area && g.url.startsWith("https://www.sportclub.com.ar/sedes/"));
  }
  assert.ok(gyms.some((g) => g.id === DEFAULT_SETTINGS.gym));
});

test("un plan y las máquinas de una sede que ya no se ofrece se conservan", () => {
  for (const { id, name } of RETIRED_GYMS) {
    assert.equal(normalizeSettings({ ...DEFAULT_SETTINGS, gym: id }).gym, id);
    assert.equal(gymById(id).name, name);
    const key = machineKey(id, "prensa");
    assert.deepEqual(normalizeInventory({ [key]: { status: "confirmed" } }), { [key]: { status: "confirmed" } });
  }
});

test("una sede o una máquina desconocida se descarta", () => {
  assert.equal(normalizeSettings({ ...DEFAULT_SETTINGS, gym: "inventado" }).gym, DEFAULT_SETTINGS.gym);
  const machine = { status: "confirmed" };
  assert.deepEqual(normalizeInventory({ "inventado/prensa": machine, "otro/nada": machine, "otro/prensa/x": machine, "__proto__/prensa": machine }), {});
});

test("el buscador encuentra por nombre, barrio o zona, sin importar tildes ni mayúsculas", () => {
  const ids = (q: string) => searchGyms(q).map((g) => g.id);
  assert.ok(ids("NUNEZ").includes("sportclub-libertador"), "por barrio");
  assert.deepEqual(ids("nunez"), ids("Núñez"));
  assert.equal(ids("belgrano r")[0], "sportclub-belgrano-r");
  assert.ok(ids("sportclub palermo").includes("sportclub-soler"));
  assert.ok(ids("tucu").includes("sportclub-tucuman"));
  assert.deepEqual(ids("zzz"), []);
  assert.deepEqual(ids("  "), []);
});
