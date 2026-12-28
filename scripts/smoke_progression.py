"""Progressive overload from real UI records, no fake recommendation state."""
import os
from playwright.sync_api import sync_playwright
URL=os.environ.get("RUTINA_URL","http://127.0.0.1:4178/rutina/")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("RUTINA_CHROMIUM"),headless=True)
    c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page=c.new_page(); errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(URL)
    page.get_by_role("button",name="Empezar entrenamiento").click()
    page.get_by_label("Peso en kg").fill("100")
    page.get_by_label("Peso en kg").press("Tab")
    def log_session(n):
        for i in range(2):
            assert page.get_by_label("Repeticiones que hiciste").input_value()==str(n)
            page.get_by_role("button",name="Registrar serie").click()
            if i==0: page.get_by_role("button",name="SALTAR").click()
            page.get_by_role("button",name="Podía 2–3 más").click()
        page.get_by_text("✓ Guardado local",exact=True).wait_for()
    def week(n):
        page.get_by_text("Semana "+str(n-1),exact=True).click()
        page.get_by_role("button",name="Semana siguiente").click()
        page.get_by_text("Semana "+str(n),exact=True).wait_for()
    log_session(10)
    week(2)
    page.get_by_text("Una repetición más",exact=True).wait_for()
    log_session(11)
    week(3);log_session(12)
    week(4)
    page.get_by_text("Listo para probar un poco más de peso",exact=True).wait_for()
    page.get_by_role("button",name="Probar 110 kg").click()
    page.get_by_text("Adaptá la nueva carga",exact=True).wait_for()
    page.wait_for_function("document.querySelector('input#actual-reps').value === '8'")
    assert page.get_by_label("Peso en kg").input_value()=="110"
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    page.reload()
    page.get_by_role("button",name="Continuar entrenamiento").click()
    assert page.get_by_label("Repeticiones que hiciste").input_value()=="8"
    assert page.get_by_label("Peso en kg").input_value()=="110"
    assert not errors,errors
    print("PASS: 10→11→12→110kg/8, advice persisted across reload")
    b.close()
