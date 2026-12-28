"""Browser smoke against a locally served production build, using synthetic data only."""
import os
from playwright.sync_api import sync_playwright

URL = os.environ.get("RUTINA_URL", "http://127.0.0.1:4178/rutina/")
CHROMIUM = os.environ.get("RUTINA_CHROMIUM")

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=CHROMIUM,headless=True)
    c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,accept_downloads=True)
    page=c.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(URL)
    page.get_by_role("button",name="Mi perfil").wait_for(timeout=8000)
    page.get_by_role("button",name="Empezar entrenamiento" if page.get_by_role("button",name="Empezar entrenamiento",exact=False).count() else "Continuar entrenamiento",exact=False).first.click(); page.get_by_role("tab").first.click()
    page.get_by_label("Repeticiones que hiciste").fill("8"); page.get_by_role("button",name="Registrar serie").click()
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="1"
    assert page.get_by_text("Descanso",exact=True).is_visible()
    if os.environ.get("RUTINA_SCREENSHOT"):
        page.screenshot(path=os.environ["RUTINA_SCREENSHOT"])
    page.get_by_role("button",name="Pareja",exact=True).click()
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    page.get_by_role("button",name="Empezar entrenamiento" if page.get_by_role("button",name="Empezar entrenamiento",exact=False).count() else "Continuar entrenamiento",exact=False).first.click(); page.get_by_role("tab").first.click()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="0"
    page.get_by_label("Repeticiones que hiciste").fill("10"); page.get_by_role("button",name="Registrar serie").click()
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="1"
    page.get_by_role("button",name="Mi perfil").click()
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    page.get_by_role("button",name="Empezar entrenamiento" if page.get_by_role("button",name="Empezar entrenamiento",exact=False).count() else "Continuar entrenamiento",exact=False).first.click(); page.get_by_role("tab").first.click()
    page.get_by_text("Series registradas (1)").click()
    assert page.get_by_text("8 reps",exact=False).first.is_visible()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="1"
    page.reload()
    page.get_by_role("button",name="Mi perfil").wait_for(timeout=8000)
    page.get_by_role("button",name="Empezar entrenamiento" if page.get_by_role("button",name="Empezar entrenamiento",exact=False).count() else "Continuar entrenamiento",exact=False).first.click(); page.get_by_role("tab").first.click()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="1"
    page.get_by_role("button",name="DATOS").click()
    page.locator("input[type=file]").set_input_files({"name":"bad.json","mimeType":"application/json","buffer":b'{"hello":1}'})
    page.get_by_text("Ese archivo no es un export de Rutina.").wait_for()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="1"
    page.get_by_role("button",name="Cerrar datos",exact=True).click()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    c.set_offline(True)
    page.reload()
    page.get_by_role("button",name="Mi perfil").wait_for(timeout=8000)
    page.get_by_role("button",name="Empezar entrenamiento" if page.get_by_role("button",name="Empezar entrenamiento",exact=False).count() else "Continuar entrenamiento",exact=False).first.click(); page.get_by_role("tab").first.click()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="1"
    assert not errors,errors
    print("PASS: mobile series, rest, separate profiles, reload, invalid import, offline reload, no page errors")
    c.close()

    # A first visit already has a complete offline shell, and other apps' caches survive.
    c=b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page=c.new_page()
    page.add_init_script("window.otherCache = caches.open('other-app-test')")
    page.goto(URL)
    page.get_by_role("button", name="Mi perfil").wait_for()
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    assert page.evaluate("caches.has('other-app-test')")
    c.set_offline(True)
    page.reload()
    page.get_by_role("button", name="Mi perfil").wait_for()
    c.set_offline(False)
    page.get_by_role("button",name="Empezar entrenamiento" if page.get_by_role("button",name="Empezar entrenamiento",exact=False).count() else "Continuar entrenamiento",exact=False).first.click(); page.get_by_role("tab").first.click()
    page.clock.install()
    page.get_by_label("Repeticiones que hiciste").fill("8"); page.get_by_role("button",name="Registrar serie").click()
    page.clock.fast_forward(151_000)
    page.get_by_text("¡Listo para otra serie!", exact=True).wait_for()
    assert page.get_by_role("button", name="CERRAR", exact=True).is_visible()
    print("PASS: first-visit offline, other caches preserved, elapsed-time rest completion")
    c.close()

    # A rejected write exposes the warning and allows retry instead of silently losing series.
    c=b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    page=c.new_page()
    page.add_init_script("""window.originalPut=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(...args) {
        if(window.failWrite) throw Error('simulated write failure');
        return window.originalPut.apply(this,args);
      };""")
    page.goto(URL)
    page.get_by_role("button", name="Mi perfil").wait_for()
    page.get_by_role("button",name="Empezar entrenamiento" if page.get_by_role("button",name="Empezar entrenamiento",exact=False).count() else "Continuar entrenamiento",exact=False).first.click(); page.get_by_role("tab").first.click()
    page.evaluate("window.failWrite = true")
    page.get_by_label("Repeticiones que hiciste").fill("8"); page.get_by_role("button",name="Registrar serie").click()
    page.get_by_role("alert").wait_for()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow") == "1"
    page.evaluate("window.failWrite = false")
    page.get_by_role("button", name="Reintentar guardado").click()
    page.get_by_text("✓ Guardado local", exact=True).wait_for()
    page.reload()
    page.get_by_role("button", name="Mi perfil").wait_for()
    page.get_by_role("button",name="Empezar entrenamiento" if page.get_by_role("button",name="Empezar entrenamiento",exact=False).count() else "Continuar entrenamiento",exact=False).first.click(); page.get_by_role("tab").first.click()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow") == "1"
    print("PASS: failed write shown, retry persists data across reload")
    c.close()
    b.close()
