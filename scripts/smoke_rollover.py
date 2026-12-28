"""Exercise the normal Home button after completing all three days."""
import os
from playwright.sync_api import sync_playwright
URL=os.environ.get("RUTINA_URL","http://127.0.0.1:4178/rutina/")
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get("RUTINA_CHROMIUM"),headless=True)
    c=b.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
    page=c.new_page();errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(URL)
    page.get_by_role("button",name="Empezar entrenamiento").click()
    for day in range(3):
        if day:page.get_by_role("tab",name="Día "+str(day+1),exact=True).click()
        for exercise in range(7):
            page.get_by_label("Peso en kg").fill("50");page.get_by_label("Peso en kg").press("Tab")
            for s in range(2):
                page.get_by_role("button",name="Registrar serie").click()
                if s==0:page.get_by_role("button",name="SALTAR").click()
                page.get_by_role("button",name="Muy justa" if day==0 and exercise==1 else "Podía 2–3 más").click()
            if exercise<6:page.get_by_role("button",name="Siguiente ejercicio").click()
        page.get_by_role("heading",name="¡Terminaste!").wait_for()
    page.get_by_text("✓ Guardado local",exact=True).wait_for()
    page.get_by_role("button",name="Inicio de Rutina").click()
    page.get_by_role("button",name="Empezar nueva semana").wait_for()
    assert "11 repeticiones" in page.locator(".exercise-list .exercise-row").nth(0).inner_text()
    assert "10 repeticiones" in page.locator(".exercise-list .exercise-row").nth(1).inner_text()
    page.get_by_role("button",name="Pareja",exact=True).click()
    assert "10 repeticiones" in page.locator(".exercise-list .exercise-row").nth(0).inner_text()
    page.get_by_role("button",name="Mi perfil",exact=True).click()
    assert "11 repeticiones" in page.locator(".exercise-list .exercise-row").nth(0).inner_text()
    page.get_by_role("button",name="Empezar nueva semana").click()
    page.get_by_text("Semana 2",exact=True).wait_for()
    assert page.get_by_label("Repeticiones que hiciste").input_value()=="11"
    page.get_by_role("button",name="Ver todos los ejercicios",exact=False).count() # list is a details summary
    page.get_by_text("Ver todos los ejercicios (7)").click()
    page.locator(".session-list").get_by_role("button",name="Press de pecho en máquina",exact=False).click()
    page.get_by_text("Hoy no subas el peso",exact=True).wait_for()
    assert page.get_by_label("Repeticiones que hiciste").input_value()=="10"
    assert not errors,errors
    print("PASS: 3 full days; Home and week 2 agree; fatigue and profile isolation")
    b.close()
