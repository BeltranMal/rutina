"""New user's guided flow: one action, two visual reference poses, exact target."""
import os
from playwright.sync_api import sync_playwright
URL=os.environ.get("RUTINA_URL","http://127.0.0.1:4178/rutina/")
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("RUTINA_CHROMIUM"),headless=True)
    context=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page=context.new_page(); errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(URL)
    page.get_by_role("heading",name="Vamos a entrenar.").wait_for()
    page.screenshot(path=os.environ.get("HOME_SCREEN","/tmp/rutina-home.png"))
    assert page.get_by_role("button",name="Empezar entrenamiento").count()==1
    page.get_by_role("button",name="Empezar entrenamiento").click()
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    page.locator(".movement-pair img").first.wait_for()
    page.wait_for_function("Array.from(document.querySelectorAll('.movement-pair img')).every(i=>i.complete&&i.naturalWidth>0)")
    assert page.locator(".movement-pair img").count()==2
    assert page.get_by_label("Repeticiones que hiciste").input_value()=="10"
    assert page.get_by_role("button",name="6",exact=True).count()==0
    page.screenshot(path=os.environ.get("TRAIN_SCREEN","/tmp/rutina-training.png"))
    page.get_by_label("Peso en kg").fill("20");page.get_by_label("Peso en kg").press("Tab")
    page.get_by_role("button",name="Registrar serie").click()
    page.get_by_text("Descanso",exact=True).wait_for()
    page.get_by_role("button",name="SALTAR").click()
    page.get_by_label("Repeticiones que hiciste").fill("9")
    page.get_by_role("button",name="Registrar serie").click()
    page.get_by_text("¡Ejercicio completado!",exact=True).wait_for()
    page.get_by_text("Series registradas (2)").click()
    assert page.get_by_text("10 reps · 20 kg").is_visible()
    assert page.get_by_text("9 reps · 20 kg").is_visible()
    page.get_by_role("button",name="Siguiente ejercicio").click()
    page.get_by_role("heading",name="Press de pecho en máquina").wait_for()
    assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    page.reload()
    page.get_by_role("button",name="Continuar entrenamiento").click()
    page.get_by_role("heading",name="Press de pecho en máquina").wait_for()
    assert page.get_by_role("progressbar").get_attribute("aria-valuenow")=="2"
    assert not errors,errors
    print("PASS: guided new session, photos loaded, fixed target, actual reps, rest, next exercise and resume")
    browser.close()
