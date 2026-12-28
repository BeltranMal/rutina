"""Primer uso: preguntas, exclusiones, datos personales y dos personas separadas."""
from _app import URL, app, expect

with app() as a:
    page = a.page
    page.goto(URL)
    a.button("Armar mi rutina").click()
    a.button("Ganar músculo", exact=False).click()
    a.button("Seguir").click()
    for day in ["miércoles", "viernes"]:
        a.button(day).click()
    a.button("Seguir").click()
    page.get_by_role("alert").wait_for()  # un solo día no alcanza
    a.button("jueves").click()
    a.button("30 min").click()
    a.button("Seguir").click()
    page.get_by_label("Tu nombre (opcional)").fill("Prueba")
    page.get_by_label("Peso corporal en kg (opcional)").fill("70,5")
    page.get_by_label("Edad (opcional)").fill("17")
    a.button("Armar mi rutina").click()
    page.get_by_role("alert").get_by_text("Ingresá una edad",exact=False).wait_for()
    page.get_by_label("Edad (opcional)").fill("23")
    page.get_by_label("Altura en cm (opcional)").fill("175")
    page.get_by_label("Gimnasio").select_option("sportclub-belgrano-r")
    page.get_by_text("Ejercicios que querés evitar").click()
    page.get_by_role("checkbox", name="Prensa de piernas", exact=True).check()
    a.button("Armar mi rutina").click()
    a.button("Me sirve, empezar").click()
    page.locator(".today .board").wait_for()
    assert "Prensa de piernas" not in page.locator(".today .board").inner_text()
    assert " kg" not in page.locator(".today .board").inner_text(), "no se inventan pesos"
    a.tab("Rutina")
    expect(page.locator("article.day")).to_have_count(2)
    assert "lunes y jueves" in page.locator(".lead").inner_text()
    assert "SportClub Belgrano R" in page.locator(".lead").inner_text()
    a.tab("Progreso")
    expect(page.locator(".body-weight")).to_contain_text("70,5")
    page.get_by_label("Peso corporal en kg").fill("71")
    a.button("Registrar").click()
    a.saved()
    page.reload()
    expect(page.locator(".body-weight")).to_contain_text("71")
    a.tab("Ajustes")
    assert page.get_by_label("Edad",exact=True).input_value()=="23"
    assert page.get_by_label("Altura en cm").input_value()=="175"
    page.get_by_label("Altura en cm").fill("175"); page.get_by_label("Altura en cm").blur()
    page.get_by_label("Altura en cm").fill("1,75"); page.get_by_label("Altura en cm").blur()
    page.get_by_role("alert").get_by_text("centímetros").wait_for()
    a.saved()
    page.reload()
    assert page.get_by_label("Altura en cm").input_value() == "175"
    a.button("Máquinas de tu gimnasio",exact=False).click()
    assert page.get_by_label("Gimnasio").input_value()=="sportclub-belgrano-r"
    page.reload()
    assert page.get_by_label("Gimnasio").input_value()=="sportclub-belgrano-r"
    a.tab("Ajustes")
    a.button("Pareja").click()
    a.tab("Hoy")
    a.button("Armar mi rutina").wait_for()
    a.tab("Ajustes") if page.get_by_role("link", name="Ajustes").count() else page.goto(URL + "#ajustes")
    a.button("Yo").click()
    page.goto(URL + "#rutina")
    page.get_by_role("heading", name="Ganar músculo, 2 días").wait_for()
    print("PASS: preguntas, mínimo de días, exclusión, peso corporal persistido, personas separadas")
