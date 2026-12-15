"""Every screen x light/dark x window sizes x text sizes: no sideways scrolling, nothing cut off,
dialogs fit in the window, plus an accessibility scan (axe-core). Screenshots go to tests/shots/."""
import json, pathlib, sys, re
from playwright.sync_api import sync_playwright
from example_file import load_example
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent
DESK = (ROOT / "desktop/resources/index.html").as_uri()
AXE = (HERE / "node_modules/axe-core/axe.min.js").read_text()
SHOTS = HERE / "shots"; SHOTS.mkdir(exist_ok=True)
results = []
def rec(name, ok, detail=""): results.append({"name": name, "ok": bool(ok), "detail": str(detail)[:300]}); print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  -> " + str(detail)[:300]))
STEPS = ["1 Test and data", "2 Working curve", "3 Printing exposure", "4 Figure", "Help"]
OVER = """() => { const out = []; const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) out.push('page scrolls sideways by ' + (document.documentElement.scrollWidth - W) + 'px');
  for (const el of document.querySelectorAll('button, label, h1, h2, h3, [role=status], input')) {
    const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
    let a = el, boxed = false; while ((a = a.parentElement)) if (getComputedStyle(a).overflowX === 'auto' || getComputedStyle(a).overflowX === 'scroll') { boxed = true; break; }
    if (r.right > W + 1 && !boxed) out.push('off-screen: ' + (el.innerText || el.getAttribute('aria-label') || el.tagName).slice(0, 40));
    if (el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== 'visible') out.push('cut-off button: ' + el.innerText.slice(0, 40));
  } return out.slice(0, 6) }"""
with sync_playwright() as p:
    b = p.chromium.launch()
    for (w, h) in [(1000, 640), (1400, 900), (1920, 1080)]:
        for theme in ["Light", "Dark"]:
            for ts in (["small", "normal", "large", "xlarge"] if (w, h) != (1920, 1080) else ["normal"]):
                pg = b.new_page(viewport={"width": w, "height": h}); errs = []
                pg.on("pageerror", lambda e: errs.append(str(e)))
                pg.goto(DESK); pg.wait_for_timeout(300)
                pg.get_by_role("button", name="Settings").click(); st = pg.locator("[aria-labelledby=set-title]")
                st.get_by_role("radio", name=theme, exact=True).click(); st.get_by_role("radio", name={"small": "Small", "normal": "Normal", "large": "Large", "xlarge": "Extra large"}[ts], exact=True).click(); pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
                load_example(pg); pg.wait_for_timeout(400)
                bad = {}
                pg.evaluate("document.documentElement.dataset.cbTest = ''")
                for s in STEPS:
                    pg.get_by_role("button", name=s).first.click(); pg.wait_for_timeout(350)
                    o = pg.evaluate(OVER)
                    if o: bad[s] = o
                    if ts in ("normal", "xlarge") and (w, h) != (1920, 1080) or (w, h) == (1920, 1080):
                        pg.screenshot(path=str(SHOTS / f"{w}x{h}-{theme}-{ts}-{s.replace(' ', '_')}.png"), full_page=True)
                rec(f"{w}x{h} {theme} text {ts}: all screens fit, nothing cut off", not bad and not errs, bad or errs)
                if ts == "normal":
                    pg.evaluate(AXE)
                    viol = pg.evaluate("""async () => { const out = []; for (const s of %s) { [...document.querySelectorAll('button')].find(b => b.innerText.trim() === s || b.innerText.trim().replace(/\s+/g, ' ') === s)?.click(); await new Promise(r => setTimeout(r, 300));
                        const r = await axe.run(document, {runOnly: ['wcag2a', 'wcag2aa']}); for (const v of r.violations) out.push(s + ': ' + v.id + ' (' + v.nodes.length + ') ' + v.nodes[0].target.join(' ')); } return out }""" % json.dumps(STEPS))
                    if w == 1400:
                        pg.get_by_role("button", name="Settings").click(); pg.get_by_text("Colour-blind friendly colours").click(); pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
                        v2 = pg.evaluate("async () => (await axe.run(document, {runOnly: ['wcag2aa']})).violations.map(v => v.id + ' ' + v.nodes[0].target.join(' '))")
                        rec(f"{w}x{h} {theme}: colour-blind colours also pass the contrast scan", not v2, v2[:4])
                        pg.get_by_role("button", name="Settings").click(); pg.get_by_text("Colour-blind friendly colours").click(); pg.keyboard.press("Escape")
                    rec(f"{w}x{h} {theme}: accessibility scan (WCAG 2 AA) clean on all screens", not viol, viol[:6])
                # the column chooser fits the window and passes the accessibility scan
                if ts in ("normal", "xlarge"):
                    pg.get_by_role("button", name="1 Test and data").click(); pg.get_by_role("button", name="Paste data").click(); pg.wait_for_timeout(200)
                    mp = pg.locator("[aria-labelledby=map-title]")
                    mp.get_by_label("Data to load").fill("Time\tIrradiance\tEnergy Dose\tlnE\tCD1\tCD2\tCD3\tCuring Depth\tSigma\n2\t17.643\t35.286\t3.56349\t89\t89\t91\t89.67\t1.15\n4\t17.643\t70.572\t4.25663\t109\t108\t112\t109.67\t2.08"); pg.wait_for_timeout(300)
                    bx = mp.bounding_box(); btn = mp.get_by_role("button", name=re.compile("^(Load into table|Replace this series)$")).bounding_box()
                    rec(f"{w}x{h} {theme} text {ts}: column chooser fits, Load button visible", bx["y"] >= 0 and bx["y"] + bx["height"] <= h and btn["y"] + btn["height"] <= h and pg.evaluate(OVER) == [], (bx, btn))
                    pg.screenshot(path=str(SHOTS / f"chooser-{w}x{h}-{theme}-{ts}.png"))
                    if ts == "normal":
                        v3 = pg.evaluate("async () => (await axe.run(document.querySelector('[aria-labelledby=map-title]'), {runOnly: ['wcag2a', 'wcag2aa']})).violations.map(v => v.id + ' ' + v.nodes[0].target.join(' '))")
                        rec(f"{w}x{h} {theme}: column chooser accessibility scan clean", not v3, v3[:4])
                    mp.get_by_role("button", name="Cancel").click(); pg.wait_for_timeout(200)
                # the unsaved-changes dialog fits the smallest window
                if (w, h) == (1000, 640) and ts == "xlarge":
                    pg.get_by_role("button", name="1 Test and data").click(); pg.get_by_label("Irradiance", exact=False).first.fill("11"); pg.keyboard.press("Control+n"); pg.wait_for_timeout(300)
                    tb = pg.evaluate("[...document.querySelectorAll('.overflow-x-auto')].map(e => e.scrollWidth - e.clientWidth)")
                    print(f"  note: at {ts} text in the smallest window the data table scrolls sideways inside its box by {max(tb or [0])} px (page itself does not)")
                    bx = pg.locator("[role=dialog]").bounding_box()
                    rec(f"Smallest window, largest text, {theme}: dialog fits on screen", bx and bx["y"] >= 0 and bx["y"] + bx["height"] <= h, bx)
                    pg.screenshot(path=str(SHOTS / f"dialog-{theme}.png"))
                pg.close()
    b.close()
json.dump(results, open(HERE / "ui_deep.result.json", "w"), indent=1)
print(f"\n{sum(r['ok'] for r in results)}/{len(results)} passed"); sys.exit(0 if all(r["ok"] for r in results) else 1)
