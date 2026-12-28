"""Datos: sin señal, guardado fallido, copias, historial de versiones anteriores."""
import json
from _app import URL, app

with app() as a:
    page = a.page
    page.add_init_script("caches.open('other-app-test')")
    page.goto(URL)
    a.button("Armar mi rutina").wait_for()
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    a.context.set_offline(True)
    page.reload()
    a.onboard()
    a.button("Empezar entrenamiento").click()
    page.wait_for_function("document.querySelector('.positions img')?.naturalWidth > 0")
    assert page.evaluate("document.fonts.check('800 20px Archivo')")
    a.log(kg=30)
    a.saved()
    page.reload()
    assert a.sets_done() == "1"
    assert page.evaluate("caches.has('other-app-test')")
    print("PASS: primera visita sin señal, fotos y letra incluidas, caché ajena intacta")

with app() as a:
    page = a.page
    page.add_init_script("""const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) { if (window.failWrite) throw Error('falla simulada'); return put.apply(this, args); };""")
    page.goto(URL)
    a.onboard()
    a.button("Empezar entrenamiento").click()
    page.evaluate("window.failWrite = true")
    a.log(kg=30)
    page.get_by_role("alert").wait_for()
    page.evaluate("window.failWrite = false")
    a.button("Reintentar guardado").click()
    a.saved()
    page.reload()
    assert a.sets_done() == "1"
    print("PASS: guardado fallido avisado y recuperado")

with app(accept_downloads=True) as a:
    page = a.page
    page.on("dialog", lambda d: d.accept())
    page.goto(URL + "#ajustes")
    page.locator("input[type=file]").set_input_files({"name": "x.json", "mimeType": "application/json", "buffer": b'{"hello":1}'})
    page.get_by_text("Ese archivo no es una copia de Rutina.").wait_for()
    # Copia real de una versión sin planes ni fechas.
    old = {"app": "rutina", "version": 2, "exportedAt": "2026-08-10T00:00:00Z", "state": {"week": 2, "weights": {"hack-squat": 45}, "log": {
        "w1:hack-squat": {"reps": [10, 10, 10], "kg": [40, 40, 40]}, "w2:hack-squat": {"reps": [10, 10, 10], "kg": [45, 45, 45], "rir": [2, 2, 2]}}}}
    page.locator("input[type=file]").set_input_files({"name": "x.json", "mimeType": "application/json", "buffer": json.dumps(old).encode()})
    a.saved()
    a.tab("Rutina")
    page.get_by_role("heading", name="Rutina anterior").wait_for()
    a.tab("Progreso")
    marks = page.locator(".marks").inner_text()
    assert "45 kg × 10" in marks and "40 kg × 10" in marks, marks
    a.tab("Rutina")
    a.button("Armar una nueva").click()
    a.button("Seguir").click(); a.button("Seguir").click(); a.button("Armar mi rutina").click(); a.button("Me sirve, empezar").click()
    a.tab("Rutina")
    a.button("Rutina anterior", exact=False).wait_for()
    a.tab("Ajustes")
    with page.expect_download() as download:
        a.button("Guardar copia").click()
    data = json.load(open(download.value.path()))
    assert data["state"]["log"]["w1:hack-squat"]["kg"] == [40, 40, 40]
    print("PASS: archivo ajeno rechazado, historial viejo visible, copia completa")
