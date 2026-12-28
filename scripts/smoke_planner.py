"""Smoke of the planner on the production build with synthetic local data."""
import os, base64
from playwright.sync_api import sync_playwright

URL=os.environ.get("RUTINA_URL","http://127.0.0.1:4178/rutina/")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("RUTINA_CHROMIUM"),headless=True)
    c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page=c.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(URL)
    page.get_by_role("heading",name="Vamos a entrenar.").wait_for()
    page.get_by_role("button",name="Mi plan",exact=True).click()
    assert page.get_by_role("heading",name="Tu rutina propuesta").is_visible()
    assert page.get_by_text("Borrador: todavía hay máquinas sin verificar en tu sede.").is_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    if os.environ.get("RUTINA_SCREENSHOT"):page.screenshot(path=os.environ["RUTINA_SCREENSHOT"])
    page.get_by_role("button",name="Máquinas",exact=True).click()
    page.get_by_role("heading",name="Máquinas de tu gimnasio").wait_for()
    for name in ["Prensa de piernas","Press de pecho en máquina","Remo en máquina con pecho apoyado","Curl femoral sentado","Press de hombros en máquina","Gemelos en máquina de pie"]:
        article=page.get_by_role("article").filter(has=page.get_by_role("heading",name=name,exact=True))
        article.get_by_role("button",name="Está en mi gym").click()
        page.get_by_text("✓ Guardado local",exact=True).wait_for()
    # Register an actual local photo via the intended upload path, using a synthetic PNG.
    article=page.get_by_role("article").filter(has=page.get_by_role("heading",name="Prensa de piernas",exact=True))
    article.get_by_text("Foto y modelo",exact=True).click()
    png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAP8AAAAASUVORK5CYII=")
    article.locator("input[type=file]").set_input_files({"name":"maquina.png","mimeType":"image/png","buffer":png})
    article.get_by_role("img",name="Foto local de Prensa de piernas").wait_for(timeout=5000)
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    page.get_by_role("button",name="Mi plan",exact=True).click()
    page.get_by_text("Personalizar rutina",exact=True).click()
    page.get_by_label("Equipamiento").select_option("confirmed")
    page.get_by_role("button",name="Generar mi rutina").click()
    assert not page.get_by_text("Borrador: todavía hay máquinas sin verificar en tu sede.").is_visible()
    page.get_by_role("button",name="Usar esta rutina",exact=True).click()
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    page.get_by_role("progressbar").wait_for()
    page.get_by_label("Peso en kg").fill("20");page.get_by_label("Peso en kg").press("Tab")
    page.get_by_label("Repeticiones que hiciste").fill("8"); page.get_by_role("button",name="Registrar serie").click()
    page.get_by_text("Series registradas (1)").click()
    page.get_by_label("Repeticiones en reserva serie 1").select_option("2")
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="1"
    assert page.get_by_text("8 reps",exact=False).first.is_visible()
    page.get_by_role("button",name="Mi plan",exact=True).click()
    page.get_by_role("button",name="Editar copia").click()
    page.get_by_role("button",name="Usar esta rutina",exact=True).click()
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="0"
    page.get_by_role("button",name="Mi plan",exact=True).click()
    page.get_by_role("button",name="Entrenar",exact=True).first.click()
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="1"
    page.get_by_text("Series registradas (1)").click()
    assert page.get_by_label("Repeticiones en reserva serie 1").input_value()=="2"
    page.reload();page.get_by_role("button",name="Continuar entrenamiento",exact=False).first.click()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="1"
    page.get_by_text("Series registradas (1)").click()
    assert page.get_by_label("Repeticiones en reserva serie 1").input_value()=="2"
    # Create a manual routine and retain the existing one; no empty day may be saved.
    page.get_by_role("button",name="Mi plan",exact=True).click()
    page.get_by_role("button",name="Crear desde cero").click()
    page.get_by_role("button",name="Usar esta rutina",exact=True).click()
    page.get_by_role("alert").get_by_text("Agregá al menos un ejercicio por día.",exact=True).wait_for()
    for button in page.get_by_role("button",name="Agregar ejercicio",exact=False).all(): button.click()
    page.get_by_role("button",name="Usar esta rutina",exact=True).click()
    page.get_by_role("progressbar").wait_for()
    assert page.get_by_role("progressbar").get_attribute("aria-valuemax")=="2"
    assert not errors,errors
    print("PASS: initial plan, inventory/photo, confirmed-only generator, RIR/weight, archived history, manual builder")
    b.close()
