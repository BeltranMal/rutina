from _app import app, URL

with app() as a:
    p=a.page
    p.goto(URL)
    a.onboard()
    a.button("Solo guía").click()
    a.button("Siguiente").click()
    p.locator('.stage3d[data-status="ready"]').wait_for()
    start, end = p.locator(".stage3d-controls button").nth(1), p.locator(".stage3d-controls button").nth(2)
    start.click()
    first = p.locator(".stage3d canvas").screenshot()
    end.click()
    assert end.get_attribute("aria-pressed") == "true"
    last = p.locator(".stage3d canvas").screenshot()
    assert first != last, "el modelo no se mueve"
    box = p.locator(".stage3d canvas").bounding_box()
    p.mouse.move(box["x"] + 200, box["y"] + 150)
    p.mouse.down()
    p.mouse.move(box["x"] + 80, box["y"] + 150, steps=4)
    p.mouse.up()
    assert p.locator(".stage3d canvas").screenshot() != last, "el modelo no gira"
    a.button("Cerrar").click()
    a.button("Empezar entrenamiento").wait_for()
    a.button("Ya entrené").click()
    p.get_by_label("Kilos 1").fill("40")
    p.get_by_label("Marca 1").fill("11")
    p.get_by_label("Quedaban 1").select_option("2")
    a.button("Guardar y seguir").click()
    a.button("Anterior").click()
    assert p.get_by_label("Marca 1").input_value()=="11"
    assert p.get_by_label("Quedaban 1").input_value()=="2"
    a.button("Cerrar").click()
    a.button("Continuar entrenamiento").wait_for()
    a.no_overflow()
