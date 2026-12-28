"""Una sesión de punta a punta: sin scroll, registrar, descansar, corregir, cambiar, retomar, terminar."""
from _app import URL, app

for size in [(390, 844), (375, 667), (320, 640)]:
    with app(viewport={"width": size[0], "height": size[1]}) as a:
        page = a.page
        page.clock.install(time="2026-12-28T08:30:00")  # lunes
        page.goto(URL)
        a.onboard()
        a.no_overflow()
        a.button("Empezar entrenamiento").click()
        page.wait_for_function("[...document.querySelectorAll('.positions img')].every(i => i.complete && i.naturalWidth > 0)")
        # Lo necesario para registrar entra en pantalla sin desplazarse.
        if size[1] >= 844:
            box = a.button("4 o más", exact=False).bounding_box()
            assert box["y"] + box["height"] <= size[1], box
        a.log()
        page.get_by_role("alert").wait_for()  # sin peso no registra
        assert a.sets_done() == "0"
        a.no_overflow()
        a.weight("52,5")
        a.log("4 o más")
        page.get_by_text("es grande: hacé dos más", exact=False).wait_for()
        a.button("Corregir").click()
        assert a.sets_done() == "0"
        a.log(kg=50)
        page.get_by_role("timer").wait_for()
        a.no_overflow()
        page.clock.run_for(121_000)
        a.button("Hacer la serie").click()
        assert page.get_by_label("Peso en kg").input_value() == "50"
        a.log()
        page.get_by_role("heading", name="Press de pecho en máquina").wait_for()
        a.button("Cambiar ejercicio").click()
        a.button("Aperturas en máquina (pec deck)").click()
        page.get_by_role("heading", name="Aperturas en máquina (pec deck)").wait_for()
        a.log(kg=20)
        a.saved()
        page.reload()  # en el medio del gimnasio, vuelve a la sesión
        page.get_by_role("heading", name="Aperturas en máquina (pec deck)").wait_for()
        assert a.sets_done() == "3"
        page.go_back()
        a.button("Continuar entrenamiento").click()
        a.button("Dejar para después").click()
        page.get_by_role("heading", name="Remo en máquina con pecho apoyado").wait_for()
        a.button("Terminar sesión").click()
        page.get_by_role("dialog").get_by_role("button", name="Terminar sesión").click()
        page.get_by_role("heading", name="Sesión terminada").wait_for()
        assert "Volvés el miércoles" in page.locator(".lead").inner_text()
        a.button("Listo").click()
        page.get_by_role("heading", name="Listo por hoy").wait_for()
        assert "cuerpo completo 2" in page.locator(".lead").inner_text()
        for tab in ["Rutina", "Progreso", "Ajustes"]:
            a.tab(tab)
            a.no_overflow()
        print("PASS: sesión completa en", size)

with app() as a:  # recargar en la última serie igual muestra el cierre
    page = a.page
    page.goto(URL)
    a.onboard(minutes=30)
    page.locator(".dock button").click()
    total = int(page.get_by_role("progressbar").get_attribute("aria-valuemax"))
    for n in range(total):
        if n == total - 1:
            a.saved()
            page.reload()
        a.log(kg=30)
        if n % 2 == 0 and n < total - 1:
            a.button("Saltar descanso").click()
    page.locator(".finished").wait_for()
    assert page.locator(".results li").count() == total // 2
    a.saved()
    page.reload()
    page.get_by_role("heading", name="Listo por hoy").wait_for()

    # Reabrir una sesión cerrada, deshacer y volver a quedar en curso.
    a.tab("Rutina")
    a.button("Revisar").click()
    a.button("Corregir algo de esta sesión").click()
    a.button("Deshacer serie 1").click()
    # Registrar un hueco del medio: "Corregir" deshace esa, no la última.
    page.get_by_label("Peso en kg").tap()
    page.keyboard.type("41")
    page.get_by_label("Repeticiones", exact=True).tap()
    page.keyboard.type("7")
    page.evaluate("[...document.querySelectorAll('.effort button')][1].click()")  # sin quitar el foco
    page.locator(".finished").wait_for()
    assert "41 kg × 7" in page.locator(".results").inner_text()
    a.button("Corregir algo de esta sesión").click()
    a.button("Deshacer serie 1").click()
    a.button("Salir de la sesión").click()
    page.get_by_role("heading", name="Seguí donde quedaste").wait_for()
    a.tab("Rutina")
    assert a.button("Modificar").is_disabled()
    a.tab("Hoy")
    a.button("Continuar entrenamiento").click()
    a.button("Salir de la sesión").click()
    page.go_back()  # atrás no vuelve a rebotar en la sesión
    page.wait_for_timeout(200)
    assert not page.url.endswith("#sesion"), page.url
    print("PASS: recargar antes de la última serie y después del cierre")
