"""El entrenador: consejos que se aceptan, molestias, descanso extra, plancha y semana liviana."""
import json, os, subprocess, sys
from pathlib import Path
from _app import URL, app

SHOTS = os.environ.get("RUTINA_SHOTS")
SEED = """
import { generatePlan, DEFAULT_SETTINGS } from "./src/planner.ts";
import { sanitize, savePlan } from "./src/state.ts";
const [mode, now] = [process.argv[1], Date.parse("2026-12-28T11:30:00Z")], day = 864e5;
const plan = generatePlan({ ...DEFAULT_SETTINGS, experience: "trained", weekdays: [1, 3, 5] }, {}, "seed", new Date(now - 70 * day).toISOString());
if (mode === "vieja") plan.days.forEach((d) => d.rows.reverse());
if (mode === "plancha") plan.days[0].rows = [{ id: "p-seed-1-1", catalogId: "plancha", sets: 2, repMin: 20, repMax: 45, rest: 90 }, { id: "p-seed-1-2", catalogId: "flexiones", sets: 2, repMin: 8, repMax: 12, rest: 90 }];
const state = savePlan(sanitize({}), plan), weeks = { volumen: 4, liviana: 4, revision: 10 }[mode] ?? 0;
for (let w = 0; w < weeks; w++) plan.days.forEach((d, i) => { for (const r of d.rows) {
  const tired = mode === "liviana" && w > 1, flat = mode === "revision" && ["prensa", "remo-maquina"].includes(r.catalogId);
  const reps = mode === "liviana" ? (tired ? 9 : 11) : mode === "revision" ? 10 : 8 + w, kg = mode === "revision" && !flat ? 40 + 2.5 * w : 50;
  state.log[`w${w + 1}:${r.id}`] = { reps: Array(r.sets).fill(reps), kg: Array(r.sets).fill(kg), rir: Array(r.sets).fill(tired ? 0 : 2), at: new Date(now - (7 * (weeks - w) - 2 * i) * day).toISOString() };
} });
console.log(JSON.stringify({ ...state, week: Math.max(1, weeks) }));
"""


def seed(mode):
    out = subprocess.run(["node", "--experimental-strip-types", "--input-type=module", "-e", SEED, mode], capture_output=True, text=True, check=True, cwd=Path(__file__).parent.parent)
    return json.loads(out.stdout)


def opened(a, mode):
    a.page.clock.install(time="2026-12-28T08:30:00")  # lunes
    a.page.goto(URL)
    a.button("Armar mi rutina").wait_for()
    a.saved()
    a.page.evaluate("""(state) => new Promise((ok, no) => { const r = indexedDB.open("rutina", 1); r.onsuccess = () => { const t = r.result.transaction("state", "readwrite"); t.objectStore("state").put(state, "current"); t.oncomplete = () => { r.result.close(); ok(); }; t.onerror = no; }; })""", seed(mode))
    a.page.reload()
    a.page.locator(".board").wait_for()


def shot(a, name):
    if SHOTS:
        a.page.screenshot(path=f"{SHOTS}/{name}.png")


def consejos():
    for mode, title, accept in [("volumen", "Cuatro semanas seguidas", "Sumar"), ("revision", "Pasaron ocho semanas", "Hacer"), ("vieja", "Tengo una versión mejor", "Usar la nueva")]:
        with app() as a:
            opened(a, mode)
            card = a.page.get_by_role("complementary", name="Consejo del entrenador")
            assert title in card.inner_text(), card.inner_text()
            a.no_overflow()
            shot(a, mode)
            a.button(accept, exact=False).first.click()
            a.saved()
            a.page.reload()
            a.page.locator(".board").wait_for()
            assert a.page.get_by_text(title, exact=False).count() == 0, "el consejo aceptado no vuelve"
    print("PASS: subir volumen, revisión y rutina nueva se aceptan una vez")


def liviana():
    with app() as a:
        opened(a, "liviana")
        shot(a, "liviana")
        a.button("Hacer una semana liviana").click()
        a.page.get_by_text("Semana liviana: mitad de series", exact=False).wait_for()
        assert "2 × 8" in a.page.locator(".board li").first.inner_text()
        a.button("Empezar entrenamiento").click()
        a.log("4 o más")
        a.button("Saltar descanso").click()
        assert "Serie 2 de 2" in a.page.locator(".set-number").inner_text(), "registrar no devuelve las series sacadas"
        a.log("4 o más")
        a.page.get_by_role("heading", name="Press de pecho en máquina").wait_for()
    print("PASS: semana liviana de punta a punta")


def sesion():
    for size in [(390, 844), (320, 568)]:
        with app(viewport={"width": size[0], "height": size[1]}) as a:
            opened(a, "nueva")
            a.button("Empezar entrenamiento").click()
            a.log("Ninguna", kg=60)
            assert a.page.get_by_role("timer").inner_text() in ("2:30", "2:29"), a.page.get_by_role("timer").inner_text()
            a.page.get_by_text("descansá 30 segundos más", exact=False).wait_for()
            assert "Tendrías que sentirlo en" in a.page.locator(".tip").inner_text()
            a.no_overflow()
            shot(a, f"descanso-{size[0]}")
            a.button("Me molesta").click()
            a.page.wait_for_timeout(500)
            shot(a, f"molesta-{size[0]}")
            a.button("Es leve", exact=False).click()
            assert a.page.get_by_label("Peso en kg").input_value() == "50"
            a.log()
            a.button("Saltar descanso").click()
            assert a.page.get_by_label("Peso en kg").input_value() == "50"
            a.log()
            a.page.get_by_role("heading", name="Press de pecho en máquina").wait_for()
            a.button("Me molesta").click()
            a.button("Hacer press inclinado en máquina").click()
            a.page.get_by_role("heading", name="Press inclinado en máquina").wait_for()
            a.button("Me molesta").click()
            a.button("Saltearlo hoy").click()
            a.page.get_by_role("heading", name="Remo en máquina con pecho apoyado").wait_for()
            a.saved()
            a.button("Terminar sesión").click()
            a.page.get_by_role("dialog").get_by_role("button", name="Terminar sesión").click()
            assert "La próxima: " in a.page.locator(".results").inner_text()
            shot(a, f"cierre-{size[0]}")
            a.button("Listo").click()
            a.page.get_by_role("heading", name="¿Cómo sigue lo de prensa", exact=False).wait_for()
            a.button("Ya no me molesta").click()
            a.saved()
    print("PASS: al límite, molestia leve, cambio, salteo y seguimiento")


def plancha():
    with app() as a:
        opened(a, "plancha")
        a.button("Empezar entrenamiento").click()
        assert a.page.get_by_label("Peso en kg").input_value() == "0"
        shot(a, "plancha")
        a.button("Bastante", exact=False).click()
        assert "Serie 2 de 2: 30 s" in a.page.locator(".rest-next").inner_text(), a.page.locator(".rest-next").inner_text()
        a.button("Saltar descanso").click()
        a.button("Un poco", exact=False).click()
        a.page.get_by_role("heading", name="Flexiones de brazos").wait_for()
        a.log(); a.button("Saltar descanso").click(); a.log()
        text = a.page.locator(".results").inner_text()
        assert "La próxima: 30 s" in text and "11 reps" in text, text
    print("PASS: plancha en segundos y flexiones con el propio peso")


# Sin argumentos corre todo; con nombres, solo esas partes (se pueden lanzar a la vez).
PARTS = {f.__name__: f for f in (consejos, liviana, sesion, plancha)}
for name in sys.argv[1:] or PARTS:
    PARTS[name]()
