"""Workflow and Windows-app tests. Runs the built Windows page (desktop/resources/index.html)
in Chromium (the engine inside WebView2) with a simulated Neutralino file helper."""
import json, re, pathlib, sys
from playwright.sync_api import sync_playwright
from example_file import load_example
ROOT = pathlib.Path(__file__).resolve().parent.parent
DESK = (ROOT / "desktop/resources/index.html").as_uri()
BR = (ROOT / "desktop/resources/js/bridge.js").read_text()
results = []
def rec(name, ok, detail=""): results.append({"name": name, "ok": bool(ok), "detail": str(detail)[:200]}); print(("PASS " if ok else "FAIL ") + name + ("" if ok else "  -> " + str(detail)[:200]))
FAKE = """
window.NL_PORT = 1; window.__nl = {writes: [], files: {}, opened: [], exited: 0, saveAnswer: 'C:/Users/T/Documents/out', openAnswer: [], readText: '', writeFail: null, readFail: null, ready: %s};
(function(){ const h = {};
 window.Neutralino = {
  init(){ if (__nl.ready) setTimeout(() => (h.ready||[]).forEach(f => f()), 30); },
  events: { on(e, f){ (h[e] = h[e] || []).push(f); }, fire(e){ (h[e]||[]).forEach(f => f()); } },
  os: { getPath: async () => 'C:/Users/T/Documents', getEnv: async () => 'C:\\\\Users\\\\T\\\\AppData\\\\Roaming',
        showSaveDialog: async (t, o) => { __nl.lastSave = o; return __nl.saveAnswer; },
        showOpenDialog: async (t, o) => { __nl.lastOpen = o; return __nl.openAnswer; }, open: async (u) => { __nl.opened.push(u); } },
  filesystem: {
    writeBinaryFile: async (p, d) => { if (__nl.writeFail) throw __nl.writeFail; __nl.writes.push({p, n: d.byteLength, text: /\\.(csv)$/i.test(p) ? new TextDecoder().decode(d) : null}); },
    readFile: async (p) => { if (p in __nl.files) return __nl.files[p]; if (p.includes('AppData')) throw {code:'NE_FS_FILRDER'}; if (__nl.readFail) throw __nl.readFail; return __nl.readText; },
    writeFile: async (p, t) => { __nl.files[p] = t; }, move: async (a, b) => { __nl.files[b] = __nl.files[a]; delete __nl.files[a]; },
    remove: async (p) => { delete __nl.files[p]; }, createDirectory: async () => {} },
  app: { exit(){ __nl.exited++; } } };
})();
"""
def page(b, ready=True, files=None, size=(1400, 900)):
    ctx = b.new_context(viewport={"width": size[0], "height": size[1]}, accept_downloads=True); ctx.set_default_timeout(6000); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    init = FAKE % ("true" if ready else "false")
    if files: init += "\n__nl.files = " + json.dumps(files) + ";"
    pg.add_init_script(init); pg.add_init_script(BR)
    pg.goto(DESK); pg.wait_for_timeout(500); pg.errs = errs; return ctx, pg
body = lambda pg: pg.locator("body").inner_text()
def wait_writes(pg, n0, ms=10000):
    try: pg.wait_for_function(f"__nl.writes.length > {n0}", timeout=ms)
    except Exception: pass
def dialog(pg): return pg.locator("[role=dialog]")
def toast(pg): return " ".join(pg.locator("[role=status]").all_inner_texts())

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx, pg = page(b)
    rec("Windows page loads with the file helper, no errors", pg.evaluate("!!window.workingCurveNative") and not pg.errs, pg.errs[:2])
    t = body(pg)
    rec("Starts blank with the 3-step guide, Open a saved test and Download example data", "Download example data" in t and "Open a saved test" in t and "Load an example" not in t, t[:200])
    rec("Example data links to the examples folder on GitHub", pg.locator("a", has_text="Download example data").get_attribute("href").endswith("/working-curve/tree/main/examples"))
    rec("Nothing is marked unsaved at start", "unsaved changes" not in body(pg))

    load_example(pg); pg.wait_for_timeout(400)
    pg.get_by_role("button", name="2 Working curve").click(); pg.wait_for_timeout(300)
    t = body(pg)
    rec("Example: all points give R² 0.9642 and Not acceptable", "0.9642" in t and "Not acceptable" in t, re.findall(r"R².{0,40}", t)[:3])
    pg.get_by_role("button", name="Find linear region").click(); pg.wait_for_timeout(400)
    t = body(pg)
    rec("Find linear region: first 6 times, Dp 77.0 µm, Ec 7.59, R² 0.9969", "77.0" in t and "7.59" in t and "0.9969" in t, re.findall(r"(?:Dp|R²|E_?c).{0,30}", t)[:5])
    pg.get_by_role("button", name="3 Printing exposure").click(); pg.wait_for_timeout(300)
    t = body(pg)
    rec("Printing exposure for 50 µm × 1.5 is 2.01 s", "2.01" in t, re.findall(r".{0,30}2\.0\d.{0,20}", t)[:3])

    pg.get_by_role("button", name="1 Test and data").click(); pg.wait_for_timeout(200)
    t = body(pg)
    rec("Page 1 has no Results column, just a one-line summary (Dp 77.0, Ec 7.59)", "Penetration depth" not in t and "See the working curve" in t and "77.0" in t and "7.59" in t)
    side = pg.locator("aside")
    rec("Sidebar has just New, Open, Save, Help and Settings", [x.strip() for x in side.locator("button, a").all_inner_texts()] == ["New\nCtrl+N", "Open…\nCtrl+O", "Save\nCtrl+S", "Help", "Settings"], side.locator("button, a").all_inner_texts())
    pg.get_by_role("button", name="3 Printing exposure").click(); pg.wait_for_timeout(200)
    rec("Printing page: ratio table and advice folded away", pg.get_by_text("Compare ratios").count() == 1 and not pg.get_by_role("table").first.is_visible() if pg.get_by_role("table").count() else True)
    pg.get_by_text("Compare ratios").click(); pg.wait_for_timeout(150)
    rec("…Compare ratios opens the table", pg.get_by_role("table").first.is_visible())
    pg.get_by_role("button", name="2 Working curve").click(); pg.wait_for_timeout(200)
    rec("Residuals hidden until 'Show residuals' is ticked", "Random scatter around zero" not in body(pg))
    pg.get_by_label("Show residuals").check(); pg.wait_for_timeout(200)
    rec("…ticking it shows the residual plot", "Random scatter around zero" in body(pg))
    pg.get_by_role("button", name="3 Printing exposure").click(); pg.wait_for_timeout(200)
    # Save (asks for a name because the example's name is kept? -> it has a name; use Save as)
    pg.evaluate("__nl.saveAnswer = 'C:/x/Alumina run 1'")
    pg.keyboard.press("Control+Shift+s"); pg.wait_for_timeout(300)
    if dialog(pg).count() and dialog(pg).locator("input").count():
        dialog(pg).locator("input").fill("Alumina run 1"); dialog(pg).locator("input").press("Enter"); pg.wait_for_timeout(500)
    w = pg.evaluate("__nl.writes")
    ok = w and w[-1]["p"] == "C:/x/Alumina run 1.csv" and w[-1]["text"] and "Working Curve test,v1.0" in w[-1]["text"]
    rec("Save writes a .csv with the Working Curve header (extension added)", ok, w[-1:] if w else "no write")
    ls = pg.evaluate("__nl.lastSave") or {}
    rec("Save dialog starts in Documents with a CSV filter", str(ls.get("defaultPath", "")).startswith("C:/Users/T/Documents/") and "csv" in ls.get("filters", [{}])[0].get("extensions", []), ls)
    saved_csv = w[-1]["text"] if w else ""
    rec("Saved test shows as unchanged after saving", "unsaved changes" not in body(pg))
    rec("Windows app: no naming pop-up, Windows' Save dialog asks for name and folder", dialog(pg).count() == 0)
    rec("…the message says where it went", "C:/x/Alumina run 1.csv" in toast(pg), toast(pg))
    n0 = len(pg.evaluate("__nl.writes")); pg.evaluate("__nl.lastSave = null; __nl.saveAnswer = 'C:/x/Alumina run 1'")
    pg.keyboard.press("Control+s"); wait_writes(pg, n0, 3000)
    ls = pg.evaluate("__nl.lastSave") or {}
    rec("Saving again opens the Save dialog at the same file (keep the name to replace it)", ls.get("defaultPath") == "C:/x/Alumina run 1.csv", ls)

    # cancel
    pg.evaluate("__nl.saveAnswer = ''"); n0 = len(pg.evaluate("__nl.writes")); pg.keyboard.press("Control+s"); pg.wait_for_timeout(1200)
    rec("Cancelling Save writes nothing and shows no error", len(pg.evaluate("__nl.writes")) == n0 and dialog(pg).count() == 0)
    # locked
    pg.evaluate("__nl.saveAnswer = 'C:/x/locked.csv'; __nl.writeFail = {code:'NE_FS_FILWRER', message:'Unable to write file: C:/x/locked.csv'}")
    pg.keyboard.press("Control+s"); pg.wait_for_timeout(1500)
    t = dialog(pg).inner_text() if dialog(pg).count() else toast(pg)
    n0 = len(pg.evaluate("__nl.writes")); pg.keyboard.press("Control+p"); pg.wait_for_timeout(500)
    rec("Ctrl+P does nothing (no browser print dialog, no report)", dialog(pg).count() == 0 or "locked" in dialog(pg).inner_text().lower() or "couldn" in dialog(pg).inner_text().lower())
    rec("A locked file (open in another program) gives a clear message", "open in another program" in t.lower() or "acrobat" in t.lower() or "couldn" in t.lower(), t[:200])
    if dialog(pg).count(): pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    if dialog(pg).count(): dialog(pg).get_by_role("button").last.click(); pg.wait_for_timeout(300)
    pg.evaluate("__nl.writeFail = null")

    # New with unsaved change -> asks
    pg.get_by_role("button", name="1 Test and data").click(); pg.wait_for_timeout(300)
    box = pg.locator("input[aria-label*='rradiance'], #irr, input[name=irradiance]").first
    if not box.count(): box = pg.get_by_label(re.compile("Irradiance", re.I)).first
    box.fill("12"); pg.wait_for_timeout(300)
    rec("Editing marks the test as unsaved", "unsaved changes" in body(pg))
    pg.keyboard.press("Control+n"); pg.wait_for_timeout(300)
    asked = dialog(pg).count() == 1 and "Don't save" in dialog(pg).inner_text()
    rec("New with unsaved changes asks first", asked)
    if asked: dialog(pg).get_by_role("button", name="Cancel").click(); pg.wait_for_timeout(300)
    rec("Cancel keeps the work", box.input_value() == "12")

    # Window close: asks, then Don't save closes
    pg.evaluate("Neutralino.events.fire('windowClose')"); pg.wait_for_timeout(300)
    asked = dialog(pg).count() == 1
    rec("Window X with unsaved work asks first", asked and pg.evaluate("__nl.exited") == 0)
    if asked: dialog(pg).get_by_role("button", name="Don't save").click(); pg.wait_for_timeout(600)
    rec("Don't save closes the app", pg.evaluate("__nl.exited") == 1)
    ctx2, pg2 = page(b)
    load_example(pg2); pg2.wait_for_timeout(400)
    pg2.locator("#irr").fill("12"); pg2.wait_for_timeout(200)
    pg2.evaluate("__nl.saveAnswer = 'C:/x/closing test'; Neutralino.events.fire('windowClose')"); pg2.wait_for_timeout(300)
    if dialog(pg2).count(): dialog(pg2).get_by_role("button", name="Save", exact=True).click()
    try: pg2.wait_for_function("__nl.exited > 0", timeout=4000)
    except Exception: pass
    w2 = pg2.evaluate("__nl.writes")
    rec("Window X, then Save: saves the file and closes the app", pg2.evaluate("__nl.exited") == 1 and any(x["p"] == "C:/x/closing test.csv" for x in w2), w2[-1:])
    pg2.keyboard.press("Control+n"); pg2.wait_for_timeout(300)
    load_example(pg2); pg2.wait_for_timeout(400)
    pg2.evaluate("__nl.exited = 0; __nl.saveAnswer = ''"); pg2.locator("#irr").fill("13"); pg2.wait_for_timeout(200)
    pg2.evaluate("Neutralino.events.fire('windowClose')"); pg2.wait_for_timeout(300)
    if dialog(pg2).count(): dialog(pg2).get_by_role("button", name="Save", exact=True).click(); pg2.wait_for_timeout(800)
    rec("…cancelling Windows' Save dialog keeps the app open", pg2.evaluate("__nl.exited") == 0)
    ctx2.close()

    # Open the saved csv
    pg.keyboard.press("Control+n"); pg.wait_for_timeout(300)
    if dialog(pg).count(): dialog(pg).get_by_role("button", name="Don't save").click(); pg.wait_for_timeout(300)
    pg.evaluate("__nl.openAnswer = ['C:\\\\Users\\\\T\\\\Alumina run 1.csv']; __nl.readText = " + json.dumps(saved_csv))
    pg.keyboard.press("Control+o"); pg.wait_for_timeout(600)
    pg.get_by_role("button", name="2 Working curve").click(); pg.wait_for_timeout(300)
    t = body(pg)
    rec("Opening the saved .csv gives back the same results (Dp 77.0, Ec 7.59)", "77.0" in t and "7.59" in t and "Alumina run 1" in t, t[:150])
    rec("Open dialog filters for CSV tests", "csv" in (pg.evaluate("__nl.lastOpen") or {}).get("filters", [{}])[0].get("extensions", []))
    pg.evaluate("__nl.openAnswer = ['C:/gone.csv']; __nl.readText = ''; __nl.readFail = {code:'NE_FS_FILRDER', message:'File not found'}")
    pg.keyboard.press("Control+o"); pg.wait_for_timeout(500)
    t = dialog(pg).inner_text() if dialog(pg).count() else toast(pg)
    rec("An unreadable file gives a clear message", "File not found" in t or "couldn" in t.lower(), t[:150])
    if dialog(pg).count(): dialog(pg).get_by_role("button").last.click(); pg.wait_for_timeout(300)
    pg.evaluate("__nl.readFail = null")

    # Excel-style CSV with decimal commas and semicolons
    xl = "Exposure time (s);CD 1 (µm);CD 2;CD 3;CD 4;CD 5\n2;74,1;66;79;70;77\n3;101;110;104;99;112\n4,5;139;131;145;134;142\n7;168;180;173;165;178\n"
    pg.evaluate("__nl.openAnswer = ['C:/x/excel.csv']; __nl.readText = " + json.dumps(xl))
    pg.keyboard.press("Control+o"); pg.wait_for_timeout(500)
    if dialog(pg).count() and "Don't save" in dialog(pg).inner_text(): dialog(pg).get_by_role("button", name="Don't save").click(); pg.wait_for_timeout(500)
    mp = pg.locator("[aria-labelledby=map-title]")
    rec("Opening someone else's CSV shows the column chooser", mp.count() == 1 and "Will load: 4 exposure times, 5 thicknesses each" in mp.inner_text(), mp.inner_text()[-300:] if mp.count() else body(pg)[:100])
    if mp.count(): mp.get_by_role("button", name=re.compile("^(Load into table|Replace this series)$")).click(); pg.wait_for_timeout(400)
    times = [x.input_value() for x in pg.locator("table input[type=number]").all()]
    vals = [x.input_value() for x in pg.locator("table input:not([type=number]):not([type=checkbox])").all()]
    rec("…loads it with ; separators and decimal commas (4.5 s, 74.1 µm)", times[:4] == ["2", "3", "4.5", "7"] and vals[0].replace(" ", "").startswith("74.1,66"), (times, vals[:1]))
    rec("…and names the test after the file", "excel" in body(pg)[:400], body(pg)[:200])
    if dialog(pg).count(): dialog(pg).get_by_role("button").last.click(); pg.wait_for_timeout(300)

    # Blocked browser keys
    prevented = pg.evaluate("""() => { const r = {}; for (const [n, o] of [["F5", {key:"F5"}], ["Ctrl+R", {key:"r", ctrlKey:true}], ["Alt+Left", {key:"ArrowLeft", altKey:true}], ["Ctrl+F", {key:"f", ctrlKey:true}], ["plain a", {key:"a"}]]) {
        const e = new KeyboardEvent("keydown", {...o, bubbles:true, cancelable:true}); document.body.dispatchEvent(e); r[n] = e.defaultPrevented; } return r; }""")
    rec("Reload/back/find keys do nothing; normal typing unaffected", all(prevented[k] for k in ("F5", "Ctrl+R", "Alt+Left", "Ctrl+F")) and not prevented["plain a"], prevented)
    cm = pg.evaluate("() => { const e = new MouseEvent('contextmenu', {bubbles:true, cancelable:true}); document.body.dispatchEvent(e); const i = document.querySelector('input'); const e2 = new MouseEvent('contextmenu', {bubbles:true, cancelable:true}); i.dispatchEvent(e2); return [e.defaultPrevented, e2.defaultPrevented] }")
    rec("No browser right-click menu, but text boxes keep Cut/Copy/Paste", cm == [True, False], cm)

    # Settings saved as a file in %APPDATA%\WCURVE
    pg.get_by_role("button", name="Settings").click(); pg.locator("[aria-labelledby=set-title]").get_by_role("radio", name="Dark").click(); pg.keyboard.press("Escape"); pg.wait_for_timeout(800)
    files = pg.evaluate("__nl.files")
    k = [x for x in files if x.endswith("WCURVE\\settings.json")]
    rec("Settings saved to %APPDATA%\\WCURVE\\settings.json", k and '"theme":"dark"' in files[k[0]].replace(" ", ""), list(files)[:3])
    ctx.close()

    # restart with that settings file -> dark mode
    ctx, pg = page(b, files={k[0]: files[k[0]]} if k else None)
    rec("Settings are read back at start-up (opens in dark mode)", pg.evaluate("document.documentElement.dataset.theme") == "dark" or pg.evaluate("document.documentElement.classList.contains('dark')"))
    ctx.close()
    ctx, pg = page(b, files={"C:\\Users\\T\\AppData\\Roaming\\WCURVE\\settings.json": "{broken"})
    rec("A damaged settings file doesn't stop the app opening", "Download example data" in body(pg) and not [e for e in pg.errs if "settings" not in e.lower()], pg.errs[:2])
    ctx.close()

    # Drag-and-drop a CSV onto the window
    ctx, pg = page(b)
    pg.evaluate("""(t) => { const dt = new DataTransfer(); dt.items.add(new File([t], 'Dropped test.csv', {type:'text/csv'}));
        for (const ty of ['dragover','drop']) window.dispatchEvent(new DragEvent(ty, {dataTransfer: dt, bubbles:true, cancelable:true})); }""", saved_csv)
    pg.wait_for_timeout(600)
    rec("Dropping a saved .csv on the window opens it", "Alumina run 1" in body(pg) or "Dropped test" in body(pg), body(pg)[:120])
    ctx.close()


    # Thanos's Origin worksheet: Time | Irradiance | Energy Dose | lnE | CD1-5 | Curing Depth | Sigma
    ctx, pg = page(b)
    ctx.grant_permissions(["clipboard-read", "clipboard-write"])
    his = "2\t17.643\t35.286\t3.56349\t89\t89\t91\t89\t87\t89\t1.41421\n4\t17.643\t70.572\t4.25663\t109\t108\t112\t112\t109\t110\t1.87083\n6\t17.643\t105.858\t4.6621\t124\t126\t125\t124\t125\t124.8\t0.83666\n8\t17.643\t141.144\t4.94978\t134\t135\t138\t137\t140\t136.8\t2.38747\n10\t17.643\t176.43\t5.17292\t149\t148\t145\t148\t146\t147.2\t1.64317"
    pg.get_by_role("button", name="1 Test and data").click() if pg.get_by_role("button", name="1 Test and data").count() else None
    first = pg.locator("table input[type=number]").first
    if not first.count():
        load_example(pg); pg.wait_for_timeout(300); pg.keyboard.press("Control+n"); pg.wait_for_timeout(300)
        first = pg.locator("table input[type=number]").first
    first.evaluate("(el, t) => { const dt = new DataTransfer(); dt.setData('text/plain', t); el.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true})) }", his)
    pg.wait_for_timeout(500)
    mp = pg.locator("[aria-labelledby=map-title]")
    sel = [mp.get_by_label(f"Column {c} is").input_value() for c in "ABCDEFGHIJK"] if mp.count() else []
    rec("Pasting an Origin worksheet opens the column chooser with a correct first guess", sel == ["time", "irradiance", "ignore", "ignore"] + ["thickness"] * 5 + ["ignore", "ignore"], sel)
    # a wrong choice is flagged; a missing time column blocks loading
    mp.get_by_label("Column J is").select_option("thickness"); pg.wait_for_timeout(150)
    rec("…marking the mean column as a thickness gives a warning", "looks like the mean" in mp.inner_text(), mp.inner_text()[-200:])
    mp.get_by_label("Column J is").select_option("ignore"); mp.get_by_label("Column A is").select_option("ignore"); pg.wait_for_timeout(150)
    rec("…without a time column, Load is blocked with a clear reason", mp.get_by_role("button", name=re.compile("^(Load into table|Replace this series)$")).is_disabled() and "Choose which column holds the exposure times" in mp.inner_text())
    mp.get_by_label("Column A is").select_option("time"); pg.wait_for_timeout(150)
    mp.get_by_role("button", name=re.compile("^(Load into table|Replace this series)$")).click(); pg.wait_for_timeout(400)
    irr = pg.locator("#irr").input_value()
    vals = [x.input_value() for x in pg.locator("table input:not([type=number]):not([type=checkbox])").all()][:5]
    rec("Pasting an Origin worksheet: irradiance 17.643 filled in, only CD1-CD5 kept as thicknesses", irr == "17.643" and vals and vals[0].replace(" ", "") == "89,89,91,89,87", (irr, vals[:2], toast(pg)))
    rec("…and confirms what was loaded", "5 exposure times" in toast(pg), toast(pg))
    # times along a row (Excel block turned round)
    across = "Time (s)\t2\t3\t4.5\nFilm 1\t74\t101\t139\nFilm 2\t66\t110\t131\nFilm 3\t79\t104\t145"
    pg.get_by_role("button", name="Paste data").click(); pg.wait_for_timeout(200)
    mp = pg.locator("[aria-labelledby=map-title]"); mp.get_by_label("Data to load").fill(across); pg.wait_for_timeout(300)
    rec("Times along a row are recognised (Paste data)", mp.get_by_role("button", name="along a row").get_attribute("aria-pressed") == "true" and "3 exposure times, 3 thicknesses each" in mp.inner_text(), mp.inner_text()[-200:])
    mp.get_by_role("button", name="Cancel").click(); pg.wait_for_timeout(200)
    rec("Cancel closes the chooser and changes nothing", pg.locator("[aria-labelledby=map-title]").count() == 0 and pg.locator("#irr").input_value() == "17.643")
    pg.get_by_role("button", name="2 Working curve").click(); pg.wait_for_timeout(300); t = body(pg)
    rec("…fit matches numpy: Dp 35.9 µm, Ec 3.10 mJ/cm², R² 0.9924", "35.9" in t and "3.10" in t and "0.9924" in t, re.findall(r"R² = [0-9.]+", t))
    pg.get_by_role("button", name="1 Test and data").click(); pg.wait_for_timeout(200)
    pg.get_by_role("button", name="Import & export…").click(); pg.wait_for_timeout(200)
    io = pg.locator("[aria-labelledby=io-title]")
    rec("Import & export opens as a pop-up", io.count() == 1)
    io.get_by_role("radio", name="Format").click(); io.get_by_role("radio", name="Origin").click(); io.get_by_role("radio", name="Copy out").click(); pg.wait_for_timeout(150)
    io.get_by_role("button", name="Copy data").click(); pg.wait_for_timeout(400)
    clip = pg.evaluate("navigator.clipboard.readText()")
    lines = clip.split("\n")
    rec("Copy data (Origin) gives Long Name, Units, Comments rows like Thanos's worksheet", lines[0].split("\t")[:5] == ["Time", "Irradiance", "Energy Dose", "lnE", "CD\\-(1)"] and lines[0].endswith("Curing Depth\tSigma") and lines[1].startswith("s\tmW·cm\\+(-2)\tmJ·cm\\+(-2)"), lines[:3])
    rec("…data row matches the worksheet (2 s: E 35.286, lnE 3.56349, mean 89, SD 1.41421)", lines[3].split("\t") == ["2", "17.643", "35.286", "3.56349", "89", "89", "91", "89", "87", "89", "1.41421"], lines[3:4])
    io.get_by_role("radio", name="Format").click(); io.get_by_role("radio", name="Excel / Word").click(); pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
    rec("Escape closes the Import & export pop-up", pg.locator("[aria-labelledby=io-title]").count() == 0)
    # test conditions are optional
    tick = pg.get_by_label(re.compile("Record test conditions"))
    rec("Test conditions are hidden until 'Record test conditions' is ticked", not tick.is_checked() and pg.locator("#c-wl").count() == 0)
    tick.check(); pg.wait_for_timeout(150); pg.locator("#c-wl").fill("385"); pg.wait_for_timeout(150)
    pg.get_by_role("button", name="Import & export…").click(); pg.wait_for_timeout(200)
    io.get_by_role("button", name="Copy results").click(); pg.wait_for_timeout(300)
    with_c = pg.evaluate("navigator.clipboard.readText()")
    pg.keyboard.press("Escape"); tick.uncheck(); pg.wait_for_timeout(150)
    pg.get_by_role("button", name="Import & export…").click(); pg.wait_for_timeout(200)
    io.get_by_role("button", name="Copy results").click(); pg.wait_for_timeout(300)
    without = pg.evaluate("navigator.clipboard.readText()"); pg.keyboard.press("Escape")
    rec("Conditions go into copied results only when ticked (and empty ones are left out)", "385" in with_c and "Light source" not in with_c and "385" not in without and "Test conditions" not in without, (with_c[-120:], without[-80:]))
    # exposure planner pop-up
    pg.get_by_role("button", name="Plan exposure times…").click(); pg.wait_for_timeout(200)
    pl = pg.locator("[aria-labelledby=plan-title]")
    rec("Plan exposure times opens as a pop-up with suggested times", pl.count() == 1 and "Suggested times" in pl.inner_text())
    rec("…with data already entered it offers a new series or replacing the table", pl.get_by_role("button", name="Use for a new series").count() == 1 and pl.get_by_role("button", name="Replace this table").count() == 1)
    pl.get_by_role("button", name="Use for a new series").click(); pg.wait_for_timeout(300)
    rec("…'Use for a new series' adds Series 2 with the planned times, keeping the data", pg.locator("[aria-labelledby=plan-title]").count() == 0 and pg.locator("table input[type=number]").first.input_value() == "2" and "2 of 2" in body(pg))
    pg.get_by_role("button", name="Series").first.click(); pg.get_by_role("button", name=re.compile("^Delete")).click(); pg.get_by_role("button", name="Delete", exact=True).click(); pg.wait_for_timeout(300)
    rec("Deleting a series asks first, then removes it", "of 2" not in body(pg) and pg.locator("#irr").input_value() == "17.643")
    # figure page
    pg.get_by_role("button", name="4 Figure").click(); pg.wait_for_timeout(300)
    t = body(pg)
    rec("Figure page: no Results column, journal size by default (85 mm, 8 pt ticks, 9.2 pt titles)", "Least-squares fit" not in t and "85 × 68 mm" in t and "tick labels 8 pt, axis titles 9.2 pt" in t, t[t.find("Printed size"):][:90])
    pg.select_option("#fig-dest", "slide"); pg.wait_for_timeout(200)
    rec("Choosing Slide changes size and text together (220 mm, 16 pt)", "220 × 136 mm" in body(pg) and "tick labels 16 pt" in body(pg))
    pg.locator("#fig-scale").fill("1.25"); pg.wait_for_timeout(200)
    rec("The Text and lines slider scales the text (16 → 20 pt)", "tick labels 20 pt" in body(pg), body(pg)[body(pg).find("Printed size"):][:90])
    pg.locator("summary", has_text="Fine-tune size").click(); pg.locator("#fw").fill("100"); pg.wait_for_timeout(200)
    rec("Fine-tune switches to a custom size", "100 × " in body(pg) and pg.locator("#fig-dest").input_value() == "custom")
    pg.select_option("#fig-dest", "journal1"); pg.wait_for_timeout(200)
    rec("Picking a destination again returns to automatic sizes", "85 × 68 mm" in body(pg))
    ctx.close()

    # Helper never connects -> clear message after 15 s
    ctx, pg = page(b, ready=False); pg.wait_for_timeout(16000)
    t = body(pg)
    rec("If the file helper never starts, a clear message is shown", "reopen" in t.lower() or "file helper" in t.lower(), t[:200])
    ctx.close()
    b.close()

json.dump(results, open(pathlib.Path(__file__).parent / "app_test.result.json", "w"), indent=1)
print(f"\n{sum(r['ok'] for r in results)}/{len(results)} passed"); sys.exit(0 if all(r["ok"] for r in results) else 1)
