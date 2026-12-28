"""El 3D va aparte: la app abre aunque no llegue, y una vez bajado funciona sin señal."""
from _app import URL, app

with app(service_workers="block") as a:
    a.page.route("**/assets/stage3d-view-*.js", lambda r: r.abort())
    a.page.goto(URL)
    a.onboard()
    a.button("Solo guía").click()
    a.page.get_by_text("No se pudo cargar el modelo 3D.").wait_for()
    a.page.locator(".positions img").first.wait_for()
    a.no_overflow()

with app() as a:
    a.page.goto(URL)
    a.onboard()
    a.page.wait_for_function("navigator.serviceWorker.controller !== null")
    a.context.set_offline(True)
    a.page.reload()
    a.button("Solo guía").click()
    a.page.locator('.stage3d[data-status="ready"]').wait_for()
print("PASS: abre sin el 3D, y sin señal lo muestra")
