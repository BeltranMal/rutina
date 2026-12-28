"""Máquinas confirmadas, foto local, salto real, edición y rutina propia."""
import base64
from _app import URL, app, expect

PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAP8AAAAASUVORK5CYII=")
with app() as a:
    page = a.page
    page.goto(URL)
    a.onboard()
    a.tab("Ajustes")
    a.button("Máquinas de tu gimnasio", exact=False).click()
    card = lambda name: page.get_by_role("article").filter(has=page.get_by_role("heading", name=name, exact=True))
    names = ["Prensa de piernas", "Press de pecho en máquina", "Remo en máquina con pecho apoyado", "Curl femoral sentado", "Press de hombros en máquina"]
    for name in names:
        card(name).get_by_role("button", name="Está", exact=True).click()
    card(names[0]).get_by_text("Foto y modelo").click()
    card(names[0]).locator("input[type=file]").set_input_files({"name": "m.png", "mimeType": "image/png", "buffer": PNG})
    card(names[0]).get_by_role("img").wait_for()
    a.saved()
    a.tab("Rutina")
    a.button("Armar otra").click()
    a.button("Seguir").click(); a.button("Seguir").click()
    page.get_by_role("checkbox", name="Usar solo máquinas", exact=False).check()
    a.button("Armar mi rutina").click()
    a.button("Me sirve, empezar").click()
    expect(page.locator(".board li")).to_have_count(5)
    assert page.locator(".board img").first.get_attribute("src").startswith("data:image"), "usa tu foto"

    page.locator(".dock button").click()
    a.button("Técnica").click()
    page.get_by_label("Salto de peso de esta máquina").select_option("5")
    a.button("Cerrar").click()
    a.weight(40)
    a.button("Subir a 45 kg").click()
    assert page.get_by_label("Peso en kg").input_value() == "45"
    a.log()
    a.button("Corregir").click()
    page.go_back()

    a.tab("Rutina")
    a.button("Crear desde cero", exact=False).click()
    a.button("Guardar rutina").click()
    page.get_by_role("alert").get_by_text("al menos un ejercicio").wait_for()
    for i in range(3):
        page.get_by_role("button", name="Agregar ejercicio").nth(i).click()
        page.get_by_role("dialog").get_by_role("button", name="Remo en máquina", exact=False).click()
    a.button("Más: Series").click(); a.button("Más: Series").click()
    a.button("Guardar rutina").click()
    page.get_by_role("heading", name="Mi rutina", exact=True).wait_for()
    assert "4 × " in page.locator(".board").nth(2).inner_text()
    a.button("Usar", exact=False).first.wait_for()
    assert page.get_by_text("Ganar músculo, 3 días").count() == 2
    print("PASS: inventario, foto, solo confirmadas, salto propio, rutina desde cero y rutinas guardadas")
