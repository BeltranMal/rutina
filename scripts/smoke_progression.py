"""Cinco semanas reales de calendario: repeticiones, salto de peso, pausa, y la progresión sobrevive a editar la rutina."""
from _app import URL, app

with app() as a:
    page = a.page
    page.clock.install(time="2026-11-02T08:30:00")  # lunes
    page.goto(URL)
    a.onboard()

    def first_row():
        return page.locator(".board li").first.inner_text()

    def session(kg=None):
        """Hace solo el primer ejercicio y cierra."""
        page.locator(".dock button").click()
        a.log(kg=kg)
        a.button("Saltar descanso").click()
        a.log()
        a.button("Terminar sesión").click()
        page.get_by_role("dialog").get_by_role("button", name="Terminar sesión").click()
        done = page.locator(".finished").inner_text()
        a.button("Listo").click()
        a.saved()
        return done

    def go(date):
        page.clock.set_system_time(date + "T08:30:00")
        page.reload()
        page.locator(".board").wait_for()

    # La prensa abre los días 1 y 3; la hack, el 2. Comparten progresión entre días.
    session(100)
    go("2026-11-04"); assert "Sentadilla hack" in first_row(); session(40)
    go("2026-11-06"); assert "Una repetición más" in first_row() and "2 × 11" in first_row(), first_row()
    assert page.locator(".board li").first.bounding_box()["height"] < 100, "fila deformada"
    assert "+1 repetición" in session()
    go("2026-11-09"); assert "2 × 12" in first_row(), first_row(); session()
    go("2026-11-11"); session()
    go("2026-11-13"); assert "Subís 10" in first_row() and "110" in first_row(), first_row()
    assert "+10 kg" in session()

    # Editar la rutina no borra lo que levantás.
    a.tab("Rutina"); a.button("Modificar").click(); a.button("Guardar rutina").click(); a.saved(); a.tab("Hoy")
    go("2026-11-16")
    assert "110" in first_row(), first_row()
    page.reload(); assert "110" in first_row()

    # Cuatro semanas sin ir: vuelve más liviano y no perdió el lugar.
    go("2026-12-14"); assert "Vuelta tranquila" in first_row() and "100" in first_row(), first_row()
    go("2026-12-15"); page.get_by_role("heading", name="Hoy descansás").wait_for()
    a.tab("Progreso")
    assert "de fuerza" in page.locator(".marks").inner_text()
    print("PASS: 10→11→12→110 kg entre días, editar conserva pesos, pausa baja la carga")
