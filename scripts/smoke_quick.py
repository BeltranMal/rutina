from _app import app, URL

with app() as a:
    p=a.page
    p.goto(URL)
    a.onboard()
    a.button("Solo guía").click()
    a.button("Siguiente").click()
    a.button("Inicio").click()
    p.locator("canvas").screenshot(path="/tmp/press-start.png")
    a.button("Extensión").click()
    p.locator("canvas").screenshot(path="/tmp/press-end.png")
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
