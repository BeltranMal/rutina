"""La propuesta se explica y se modifica entera: ejercicio, series, orden, días y ejercicios propios."""
from _app import URL, app, expect

for size in [(390, 844), (320, 568)]:
    with app(viewport={"width": size[0], "height": size[1]}) as a:
        page = a.page
        page.on("dialog", lambda d: d.accept())
        page.goto(URL)
        a.button("Armar mi rutina").click()
        a.button("Seguir").click(); a.button("Seguir").click()
        a.button("Armar mi rutina").click()
        page.get_by_role("heading", name="Te propongo esto").wait_for()
        a.no_overflow()
        page.get_by_text("Por qué esta rutina").click()
        page.get_by_text("Cuerpo completo, 3 veces").wait_for()
        page.get_by_text("Series por semana en esta rutina").wait_for()
        a.no_overflow()

        # Tocar un ejercicio abre ese mismo, ya desplegado.
        a.button("Modificar Prensa de piernas").first.click()
        expect(page.locator("[aria-expanded=true]")).to_contain_text("Prensa de piernas")
        a.button("Cambiar ejercicio").click()
        page.get_by_label("Buscar o escribir uno nuevo").fill("sentadilla barra")
        a.button("Sentadilla con barra", exact=False).click()
        a.button("Más: Series").click()
        a.button("Más: Descanso").click()
        for _ in range(6):
            a.button("Menos: Repeticiones, máximo").click()
        head = page.locator("[aria-expanded=true]")
        expect(head).to_contain_text("Sentadilla con barra")
        expect(head).to_contain_text("3 × 6, descanso 2:15")
        a.no_overflow()
        a.button("Bajar").click()
        expect(page.locator(".edit-list").first.locator("li").nth(1)).to_contain_text("Sentadilla con barra")
        page.get_by_label("Pasar a otro día").select_option("1")
        expect(page.locator(".edit-list").nth(1).locator("li").last).to_contain_text("Sentadilla con barra")

        page.get_by_role("button", name="Agregar ejercicio").first.click()
        page.get_by_label("Buscar o escribir uno nuevo").fill("Patada en polea")
        page.get_by_label("Músculo principal").select_option("gluteos")
        a.button("Agregar ejercicio propio").click()
        expect(page.locator("[aria-expanded=true]")).to_contain_text("Patada en polea")

        a.button("Quitar día 3").click()
        expect(page.locator("article.day")).to_have_count(2)
        a.button("Agregar día").click()
        a.button("Guardar rutina").click()
        page.get_by_role("alert").get_by_text("día 3").wait_for()
        a.button("Quitar día 3").click()
        a.button("sábado").click()
        page.get_by_text("Vas 4 días y tenés 2 sesiones").wait_for()
        a.button("Guardar rutina").click()
        a.saved()
        page.reload()
        page.get_by_role("heading", name="Ganar músculo, 3 días").wait_for()
        assert "Patada en polea" in page.locator(".board").first.inner_text()
        assert "3 × 6" in page.locator(".board").nth(1).inner_text()
        assert "sábado" in page.locator(".lead").inner_text()

        # Un ejercicio propio se registra como cualquier otro.
        a.button("Entrenar").first.click()
        a.button("Ver todos los ejercicios").click()
        page.get_by_role("dialog").get_by_role("button", name="Patada en polea", exact=False).click()
        a.log(kg=12)
        page.go_back()
        a.tab("Progreso")
        page.locator(".marks").get_by_text("Patada en polea").wait_for()
        print(f"PASS: propuesta explicada y editada en {size}")
