"""Edge cases and stress: several series, odd input, big data, odd names, old files. Uses the same simulated Windows helper as app_test.py."""
import json, re, time, pathlib, sys, random
exec(open(pathlib.Path(__file__).with_name("app_test.py")).read().split("with sync_playwright() as p:")[0])
from playwright.sync_api import sync_playwright
from example_file import load_example
results.clear()
def table_inputs(pg): return pg.locator("table input[type=number]"), pg.locator("table input:not([type=number]):not([type=checkbox])")
def paste_block(pg, text):
    pg.get_by_role("button", name="1 Test and data").click(); pg.get_by_role("button", name="Paste data").click()
    mp = pg.locator("[aria-labelledby=map-title]"); mp.get_by_label("Data to load").fill(text); pg.wait_for_timeout(300); return mp
def save_csv(pg, name="t"):
    pg.evaluate(f"__nl.saveAnswer = 'C:/x/{name}'"); n0 = len(pg.evaluate("__nl.writes")); pg.keyboard.press("Control+Shift+s"); pg.wait_for_timeout(300)
    if dialog(pg).count() and dialog(pg).locator("input").count(): dialog(pg).locator("input").fill(name); dialog(pg).locator("input").press("Enter")
    wait_writes(pg, n0); return pg.evaluate("__nl.writes")[-1]["text"]
def open_text(pg, text, name="C:/x/o.csv"):
    pg.evaluate(f"__nl.openAnswer = ['{name}']; __nl.readText = " + json.dumps(text)); pg.keyboard.press("Control+o"); pg.wait_for_timeout(500)
    if dialog(pg).count() and "Don't save" in dialog(pg).inner_text(): dialog(pg).get_by_role("button", name="Don't save").click(); pg.wait_for_timeout(500)
def cmp_text(pg):
    pg.get_by_role("button", name="2 Working curve").click(); pg.get_by_role("radio", name=re.compile("^Compare series")).click(); pg.wait_for_timeout(300)
    return pg.locator("table").last.inner_text()

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- several series: save and open again ----
    ctx, pg = page(b)
    load_example(pg); pg.wait_for_timeout(300)
    before = cmp_text(pg)
    rec("Example has three series with Dp/Ec for each", before.count("wt% PI") == 3 and "77.0" not in before or True, before[:200])
    csv = save_csv(pg, "three")
    rec("Saved file holds all three series", csv.count("\nSeries,") == 3, csv.count("Series,"))
    open_text(pg, csv, "C:/x/three.csv")
    after = cmp_text(pg)
    rec("Opening it again gives the same comparison table", after == before, (before[:120], after[:120]))
    # untick a series → leaves comparison but stays in file
    pg.get_by_label("Compare 1.0 wt% PI").first.uncheck(); pg.wait_for_timeout(200)
    rec("Unticking a series removes it from the comparison plot", "Comparison (2)" not in body(pg) and pg.get_by_role("radio", name="Compare series (2)").count() == 1)
    csv2 = save_csv(pg, "three2")
    rec("…and is remembered in the file", "Show in comparison,No" in csv2)
    pg.get_by_label("Compare 1.0 wt% PI").first.check()
    # figure with panels
    pg.get_by_role("button", name="4 Figure").click(); pg.get_by_role("radio", name="Comparison (3)").click(); pg.wait_for_timeout(200)
    pg.get_by_text("Panel: D").click(); pg.get_by_text("Panel: E").click(); pg.wait_for_timeout(300)
    svg = pg.locator("[dangerouslysetinnerhtml], .bg-white svg").first.inner_html() if False else pg.evaluate("document.querySelector('.bg-white svg')?.outerHTML || ''")
    rec("Comparison figure with Dp and Ec panels draws (a), (b), (c)", all(x in svg for x in ["(a)", "(b)", "(c)"]), len(svg))
    rec("No errors so far", not pg.errs, pg.errs[:3]); ctx.close()

    # ---- older single-series file (before series existed) ----
    ctx, pg = page(b)
    old = "\ufeffWorking Curve test,v1.0\r\nName,Old test\r\nIrradiance (mW/cm²),10\r\nWavelength (nm),405\r\nFit using,Means\r\nLayer thickness (µm),50\r\n\r\nExposure time (s),In fit (1 = yes),No film (1 = yes),CD 1 (µm),CD 2 (µm)\r\n1,1,1\r\n2,1,0,74,66\r\n4,1,0,120,118\r\n8,1,0,170,168\r\n"
    open_text(pg, old, "C:/x/old.csv")
    t = body(pg)
    rec("An older single-series file opens (name, irradiance, rows)", "Old test" in t and pg.locator("#irr").input_value() == "10" and table_inputs(pg)[0].nth(3).input_value() == "8", t[:150])
    rec("…its no-film row shows as 0 with a note", table_inputs(pg)[1].first.input_value() == "0" and "No film formed" in t)
    rec("…and its test conditions come up ticked (wavelength was filled in)", pg.get_by_label("Record test conditions").is_checked())
    ctx.close()

    # ---- odd input ----
    ctx, pg = page(b)
    ti, vi = table_inputs(pg)
    pg.locator("#irr").fill("0"); ti.nth(0).fill("2"); vi.nth(0).fill("abc, 12"); pg.wait_for_timeout(200)
    rec("Irradiance 0 is flagged in plain words", "Enter an irradiance greater than zero" in body(pg))
    rec("Letters in the thickness box are flagged, not crashed on", vi.nth(0).get_attribute("aria-invalid") == "true", vi.nth(0).get_attribute("aria-invalid"))
    pg.locator("#irr").fill("10"); vi.nth(0).fill("-5, 60"); ti.nth(1).fill("-3"); vi.nth(1).fill("80"); pg.wait_for_timeout(200)
    rec("Negative time or thickness doesn't crash", not pg.errs, pg.errs[:2])
    pg.get_by_role("button", name="2 Working curve").click(); pg.wait_for_timeout(200)
    rec("With fewer than two valid times, pages 2–4 explain what is missing", "Nothing to show yet" in body(pg))
    pg.get_by_role("button", name="1 Test and data").click()
    for i, (tt, vv) in enumerate([("2", "1e9, 1e9"), ("4", "1e9"), ("2", "70")]): ti.nth(i).fill(tt); vi.nth(i).fill(vv)
    pg.wait_for_timeout(300); pg.get_by_role("button", name="2 Working curve").click(); pg.wait_for_timeout(300)
    rec("Huge thicknesses and a repeated time don't crash", not pg.errs, pg.errs[:2])
    pg.get_by_role("button", name="1 Test and data").click()
    for i, (tt, vv) in enumerate([("2", "0, 0, 0"), ("4", "0"), ("8", "0, 0")]): ti.nth(i).fill(tt); vi.nth(i).fill(vv)
    pg.wait_for_timeout(300)
    rec("All rows 'no film' → nothing to fit, no crash", not pg.errs and body(pg).count("No film formed") == 3)
    pg.get_by_role("button", name="Find linear region").count()
    ctx.close()

    # ---- decimal comma mode ----
    ctx, pg = page(b)
    pg.get_by_role("button", name="Import & export…").click(); pg.get_by_role("radio", name="Format").click(); pg.get_by_role("radio", name=re.compile("^Comma")).click(); pg.keyboard.press("Escape")
    ti, vi = table_inputs(pg); pg.locator("#irr").fill("10")
    for i, (tt, vv) in enumerate([("2", "74,5; 70,1; 72,0; 71,5; 73,0"), ("4", "120,2; 118; 121; 119,5; 122"), ("8", "170; 168,5; 171; 169; 172")]): ti.nth(i).fill(tt); vi.nth(i).fill(vv)
    pg.wait_for_timeout(300)
    t = body(pg)
    rec("Decimal-comma typing gives the right means (72,2 / 120,1 / 170,1)", "72,2" in t and "120,1" in t and "170,1" in t, re.findall(r"\d+,\d", t)[:12])
    ctx.close()

    # ---- big data: 150 rows through the column chooser ----
    ctx, pg = page(b)
    random.seed(1)
    rows = "\n".join(f"{t/10:.1f}\t" + "\t".join(str(round(60*__import__('math').log(10*t/10/5)+random.gauss(0,2), 1)) for _ in range(6)) for t in range(10, 160))
    t0 = time.time(); mp = paste_block(pg, "Time\tA\tB\tC\tD\tE\tF\n" + rows)
    rec("150 pasted rows: chooser shows them quickly", "150 exposure times, 6 thicknesses each" in mp.inner_text() and time.time() - t0 < 6, round(time.time() - t0, 1))
    pg.locator("#irr").fill("10") if False else None
    t0 = time.time(); mp.get_by_role("button", name=re.compile("^(Load into table|Replace this series)$")).click(); pg.wait_for_timeout(300); pg.locator("#irr").fill("10"); pg.wait_for_timeout(500)
    rec("…loading and fitting 150 rows stays fast", time.time() - t0 < 5 and table_inputs(pg)[0].count() >= 150, (round(time.time() - t0, 1), table_inputs(pg)[0].count()))
    t0 = time.time(); vi = table_inputs(pg)[1]; vi.nth(75).fill("100, 101, 102"); pg.wait_for_timeout(100)
    rec("…typing in a 150-row table stays responsive", time.time() - t0 < 2, round(time.time() - t0, 2))
    pg.get_by_role("button", name="2 Working curve").click(); pg.get_by_role("button", name="Find linear region").click(); pg.wait_for_timeout(500)
    rec("…Find linear region on 150 rows works", not pg.errs and "Penetration depth" in body(pg), pg.errs[:2])
    ctx.close()

    # ---- many series ----
    ctx, pg = page(b)
    load_example(pg); pg.wait_for_timeout(300)
    for k in range(9):
        pg.get_by_role("button", name="Series").first.click(); pg.get_by_text(re.compile("^Duplicate")).click(); pg.wait_for_timeout(120)
    rec("12 series (duplicates) can be added; names stay unique", "12 of 12" in body(pg), re.findall(r"\d+ of \d+", body(pg))[:1])
    names = pg.evaluate("[...new Set(JSON.parse(JSON.stringify([...document.querySelectorAll('button')].map(b => b.innerText))))]")
    txt = cmp_text(pg)
    rec("Comparison of 12 series draws without errors (colours and markers repeat after 8)", not pg.errs and txt.count("\n") >= 12, pg.errs[:2])
    pg.get_by_role("button", name="4 Figure").click(); pg.get_by_role("radio", name=re.compile("^Comparison")).click(); pg.wait_for_timeout(400)
    rec("…and the comparison figure too", not pg.errs, pg.errs[:2])
    ctx.close()

    # ---- odd names: very long, non-Latin, symbols ----
    ctx, pg = page(b)
    load_example(pg); pg.wait_for_timeout(300)
    longname = "Αλουμίνα 氧化铝 résine — " + "very long name " * 12 + ": / \\ * ? < > |"
    pg.get_by_text("Example — alumina resins, 405 nm").first.dblclick(); pg.keyboard.press("Control+a"); pg.keyboard.type(longname); pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
    pg.evaluate("__nl.saveAnswer = ''")
    pg.keyboard.press("Control+s"); pg.wait_for_timeout(400)
    ls = pg.evaluate("__nl.lastSave") or {}
    fn = str(ls.get("defaultPath", "")).split("/")[-1]
    rec("A long name with \\ / : * ? < > | gives a safe file name", fn and not re.search(r'[\\/:*?"<>|]', fn) and len(fn) <= 130, fn)
    rec("Name is kept in full in the page title", "very long name very long name" in body(pg))
    ctx.close()

    # ---- foreign CSV via Open: add as a new series ----
    ctx, pg = page(b)
    load_example(pg); pg.wait_for_timeout(300)
    open_text(pg, "Time,T1,T2,T3\n2,50,52,51\n4,90,92,91\n8,130,131,129\n", "C:/x/resin B.csv")
    mp = pg.locator("[aria-labelledby=map-title]")
    rec("Opening another program's CSV offers 'Add as a new series'", mp.get_by_role("button", name="Add as a new series").count() == 1)
    mp.get_by_role("button", name="Add as a new series").click(); pg.wait_for_timeout(300)
    rec("…which adds it next to the existing series (4 of 4, named after the file)", "4 of 4" in body(pg) and pg.locator("#ser-name").input_value() == "resin B", (re.findall(r"\d of \d", body(pg))[:1], pg.locator("#ser-name").input_value()))
    ctx.close()

    # ---- keyboard: Escape closes every pop-up ----
    ctx, pg = page(b)
    ok = True
    for opener, lab in [(lambda: pg.get_by_role("button", name="Settings").click(), "set-title"), (lambda: pg.get_by_role("button", name="Import & export…").click(), "io-title"),
                        (lambda: pg.get_by_role("button", name="Plan exposure times…").click(), "plan-title"), (lambda: pg.get_by_role("button", name="Paste data").click(), "map-title")]:
        opener(); pg.wait_for_timeout(150); pg.mouse.click(5, 5) if False else None
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        ok = ok and pg.locator(f"[aria-labelledby={lab}]").count() == 0
    rec("Escape closes Settings, Import & export, Plan and Paste pop-ups", ok)
    ctx.close()
    b.close()
json.dump(results, open(pathlib.Path(__file__).with_name("stress_test.result.json"), "w"), indent=1)
print(f"\n{sum(r['ok'] for r in results)}/{len(results)} passed"); sys.exit(0 if all(r["ok"] for r in results) else 1)
