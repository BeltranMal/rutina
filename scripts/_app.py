"""Ayudas comunes de los recorridos. Datos ficticios, siempre contra un build local."""
import os
from contextlib import contextmanager
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get("RUTINA_URL", "http://localhost:4178/rutina/")
PHONE = {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True}


class App:
    def __init__(self, page):
        self.page = page
        self.errors = []
        page.set_default_timeout(8000)
        page.on("pageerror", lambda e: self.errors.append(str(e)))

    def button(self, name, exact=True):
        return self.page.get_by_role("button", name=name, exact=exact)

    def tab(self, name):
        self.page.get_by_role("link", name=name, exact=True).click()

    def saved(self):
        self.page.get_by_role("status").get_by_text("Guardado", exact=True).wait_for(state="attached")

    def onboard(self, minutes=None):
        self.button("Armar mi rutina").click()
        self.button("Seguir").click()
        if minutes:
            self.button(f"{minutes} min").click()
        self.button("Seguir").click()
        self.button("Armar mi rutina").click()
        self.button("Me sirve, empezar").click()
        self.button("Empezar entrenamiento").wait_for()

    def weight(self, kg):
        box = self.page.get_by_label("Peso en kg")
        box.fill(str(kg))
        box.press("Enter")
        box.blur()

    def log(self, effort="1 a 3", kg=None):
        if kg is not None:
            self.weight(kg)
        self.button(effort, exact=False).click()

    def sets_done(self):
        return self.page.get_by_role("progressbar").get_attribute("aria-valuenow")

    def no_overflow(self):
        assert self.page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "desborde horizontal"


@contextmanager
def app(**options):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get("RUTINA_CHROMIUM"))
        context = browser.new_context(**{**PHONE, **options})
        a = App(context.new_page())
        a.context = context
        yield a
        assert not a.errors, a.errors
        browser.close()
