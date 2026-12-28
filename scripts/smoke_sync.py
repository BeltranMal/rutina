"""Dos teléfonos contra un servidor real: alta, mezcla sin señal, servidor caído y borrado del teléfono."""
import os, sqlite3, subprocess, tempfile, time, urllib.request
from pathlib import Path
from _app import App, PHONE, expect, sync_playwright

root = Path(__file__).parent.parent
PORT = 4197
URL = f"http://localhost:{PORT}/rutina/"
db = Path(tempfile.mkdtemp()) / "rutina.db"

def serve():
    p = subprocess.Popen(["node", str(root / "server/index.mjs")], env={**os.environ, "PORT": str(PORT), "HOST": "localhost", "RUTINA_DB": str(db)}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        try: urllib.request.urlopen(URL + "api/salud"); return p
        except OSError: time.sleep(.1)
    raise SystemExit("el servidor no arrancó")

def series():
    with sqlite3.connect(db) as c:
        return c.execute("SELECT count(*) FROM series").fetchone()[0]

def until(check, what):
    for _ in range(80):
        if check(): return
        time.sleep(.1)
    raise AssertionError(what)

server = serve()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("RUTINA_CHROMIUM"))
        def phone():
            context = browser.new_context(**PHONE)
            a = App(context.new_page()); a.context = context
            a.page.goto(URL)
            return a
        def sync(a):
            a.page.evaluate("dispatchEvent(new Event('online'))")

        one = phone()
        one.onboard()
        one.button("Empezar entrenamiento").click()
        one.log(kg=40)
        until(lambda: db.exists() and series() == 1, "la serie llega a SQLite")

        two = phone()
        two.button("Continuar entrenamiento").wait_for()  # sin configurar nada
        assert "Llevás 1 de" in two.page.locator(".lead").inner_text()

        # Los dos sin señal, cada uno registra algo distinto.
        one.context.set_offline(True); two.context.set_offline(True)
        one.button("Saltar descanso").click(); one.log(kg=42.5)
        two.tab("Progreso"); two.page.get_by_label("Peso corporal en kg").fill("71"); two.button("Registrar").click(); two.saved()
        one.saved()
        assert series() == 1
        one.context.set_offline(False); sync(one)
        until(lambda: series() == 2, "sube al volver la señal")
        two.context.set_offline(False); sync(two)
        two.tab("Hoy")
        expect(two.page.locator(".lead")).to_contain_text("Llevás 2 de")
        one.page.wait_for_timeout(300); sync(one)
        one.page.go_back(); one.tab("Progreso")
        expect(one.page.locator(".body-weight")).to_contain_text("71")

        # Servidor caído: avisa, no bloquea y se recupera solo.
        server.terminate(); server.wait()
        two.tab("Ajustes"); two.button("Sincronizar ahora").click()
        two.page.get_by_text("Tu servidor no responde").wait_for()
        two.page.get_by_label("Nombre", exact=True).fill("Prueba"); two.page.get_by_label("Nombre", exact=True).blur(); two.saved()
        server = serve()
        two.button("Sincronizar ahora").click()
        two.page.get_by_text("En tu servidor").wait_for()
        two.no_overflow()

        three = phone()
        expect(three.page.locator("h1")).not_to_have_text("¡Hola!")
        three.tab("Ajustes")
        expect(three.page.get_by_label("Nombre", exact=True)).to_have_value("Prueba")
        three.button("Pareja").click(); three.tab("Hoy")
        three.button("Armar mi rutina").wait_for()
        for a in (one, two, three): assert not a.errors, a.errors
        browser.close()
    print("PASS: dos teléfonos, mezcla sin señal, servidor caído, teléfono nuevo y personas separadas")
finally:
    server.terminate()
