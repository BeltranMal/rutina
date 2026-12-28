"""Revisión semanal de punta a punta: la tarea programada con un Copilot simulado, y aceptar el cambio en el teléfono."""
import json, os, sqlite3, subprocess, tempfile, time, urllib.request
from pathlib import Path
from _app import App, PHONE, sync_playwright

root = Path(__file__).parent.parent
tmp = Path(tempfile.mkdtemp())
db, bin_ = tmp / "rutina.db", tmp / "bin"
PORT = 4196
URL = f"http://localhost:{PORT}/rutina/"
SEED = """
import { openDb } from "./server/index.mjs";
import { generatePlan, DEFAULT_SETTINGS } from "./src/planner.ts";
import { sanitize, savePlan } from "./src/state.ts";
const now = Date.now(), day = 864e5, at = (t) => new Date(t).toISOString();
const plan = generatePlan({ ...DEFAULT_SETTINGS, experience: "trained", weekdays: [1, 3, 5], minutes: 60 }, {}, "seed", at(now - 30 * day));
const state = { ...savePlan(sanitize({}), plan), week: 3 };
for (let w = 0; w < 2; w++) plan.days.forEach((d, i) => { for (const r of d.rows) state.log[`w${w + 1}:${r.id}`] = { reps: Array(r.sets).fill(9), kg: Array(r.sets).fill(40), rir: Array(r.sets).fill(2), at: at(now - (7 * (2 - w) - 2 * i) * day) }; });
openDb(process.env.RUTINA_DB).prepare("INSERT INTO state (profile, rev, version, saved_at, json) VALUES ('personal', 1, 2, ?, ?)").run(at(now), JSON.stringify(state));
"""
# Contesta un cambio válido (una serie menos) y uno que hay que descartar.
COPILOT = """#!/usr/bin/env node
const prompt = process.argv[process.argv.indexOf("-p") + 1];
if (process.env.SIN_CUOTA) { console.error("You have exceeded your monthly quota"); process.exit(1); }
const data = JSON.parse(prompt.split("\\n").find((l) => l.startsWith('{"objetivo"')));
const row = data.rutina.flatMap((d) => d.filas).find((r) => r.series === 3);
console.log("```json\\n" + JSON.stringify({ mensaje: "Mantuviste el peso en todo y entrenaste los tres días.", cambios: [
  { tipo: "series", fila: row.fila, series: 9, porque: "Fuera de los límites." },
  { tipo: "series", fila: row.fila, series: 2, porque: "Es donde menos avanzaste." }], estudios: [] }) + "\\n```");
"""
env = {**os.environ, "RUTINA_DB": str(db), "PATH": f"{bin_}:{os.environ['PATH']}", "RUTINA_COPILOT": str(bin_ / "copilot")}
bin_.mkdir()
for name, body in {"copilot": COPILOT, "timeout": '#!/bin/sh\nshift\nexec "$@"\n', "docker": f'#!/bin/sh\nshift\n[ "$1" = -i ] && shift\nshift\ncd "{root}" && exec "$@"\n'}.items():
    (bin_ / name).write_text(body)
    (bin_ / name).chmod(0o755)

def job(**extra):
    return subprocess.run([str(root / "ops/rutina-revision")], env={**env, **extra}, capture_output=True, text=True)

def saved():
    with sqlite3.connect(db) as c:
        return [json.loads(j) for (j,) in c.execute("SELECT json FROM review")]

subprocess.run(["node", "--input-type=module", "-e", SEED], check=True, cwd=root, env=env)
assert job(SIN_CUOTA="1").returncode != 0 and saved() == [], "sin cuota falla y no guarda nada"
out = job()
assert out.returncode == 0, out.stderr
assert [len(r["cambios"]) for r in saved()] == [1], saved()
assert "Nada para revisar" in job().stdout, "una por semana"

server = subprocess.Popen(["node", "server/index.mjs"], cwd=root, env={**env, "PORT": str(PORT), "HOST": "localhost"}, stdout=subprocess.DEVNULL)
try:
    for _ in range(50):
        try: urllib.request.urlopen(URL + "api/salud"); break
        except OSError: time.sleep(.1)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("RUTINA_CHROMIUM"))
        a = App(browser.new_context(**PHONE).new_page())
        a.page.goto(URL)
        card = a.page.get_by_role("complementary", name="Consejo del entrenador")
        card.get_by_text("Tu semana, revisada").wait_for()
        assert "3 → 2 series" in card.inner_text() and "Copilot" in card.inner_text(), card.inner_text()
        a.no_overflow()
        if os.environ.get("RUTINA_SHOTS"): a.page.screenshot(path=os.environ["RUTINA_SHOTS"] + "/ia.png")
        a.button("Hacer el cambio").click()
        card.wait_for(state="detached")
        a.saved()
        a.page.reload()
        a.page.locator(".board").wait_for()
        a.page.wait_for_timeout(800)
        assert a.page.get_by_text("Tu semana, revisada").count() == 0, "no vuelve"
        a.tab("Rutina")
        a.page.get_by_text("Por qué esta rutina").first.wait_for()
        assert not a.errors, a.errors
        browser.close()
    print("PASS: la tarea pide, controla y guarda; el cambio se acepta una vez")
finally:
    server.terminate()
