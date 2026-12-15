"""Random clicking and typing for a few minutes: the app must never show an error or go blank."""
import random, pathlib, json, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
random.seed(11); errs = []
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1300, "height": 850})
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.add_init_script("window.prompt = () => null; window.confirm = () => false; window.alert = () => {}")
    pg.goto((ROOT / "desktop/resources/index.html").as_uri()); pg.wait_for_timeout(300)
    words = ["", "0", "-5", "abc", "1,5", "1e9", "12, 13, 14", "NaN", "  7 ", "0.0001", "99999", "3;4;5", "2\t3\t4"]
    for i in range(1500):
        try:
            if random.random() < 0.55:
                els = pg.locator("button:visible, [role=tab]:visible, input[type=checkbox]:visible").all()
                if els:
                    el = random.choice(els); txt = (el.inner_text() or "")
                    if "PDF" in txt or "Open" in txt or "Copy" in txt: continue
                    el.click(timeout=500)
            else:
                ins = pg.locator("input:visible:not([type=checkbox]), textarea:visible").all()
                if ins: random.choice(ins).fill(random.choice(words), timeout=500)
            if random.random() < 0.05: pg.keyboard.press("Escape")
        except Exception: pass
        if i % 300 == 0 and not pg.locator("body").inner_text().strip(): errs.append(f"blank page at step {i}"); break
    alive = "Working Curve" in pg.locator("body").inner_text()
    b.close()
ok = not errs and alive
print(json.dumps({"name": "1500 random clicks/entries: no errors, app still running", "ok": ok, "detail": "; ".join(errs[:3])}))
sys.exit(0 if ok else 1)
