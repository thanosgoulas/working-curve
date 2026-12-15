// Desktop bridge for Working Curve 1.0 (Neutralino build).
// Gives the page native Save/Open dialogs, opens links in the user's own apps,
// and lets the page offer to save before the window closes.
(function () {
  var listeners = [], resolveReady, rejectReady;
  var ready = new Promise(function (res, rej) { resolveReady = res; rejectReady = rej; });
  ready.catch(function () {});
  // Never leave Save/Open hanging if the native helper doesn't answer.
  var failed = false;
  function fail(e) {
    rejectReady(e);
    if (!failed) { failed = true; try { window.dispatchEvent(new Event("wcurve-native-failed")); } catch (x) {} }
  }
  ready.then(function () { failed = true; }, function () {}); // once connected, a late timer can't report failure
  setTimeout(function () { fail(new Error("The app's file helper did not start. Close and reopen the app.")); }, 15000);
  function ext(n) { var m = /\.([a-z0-9]+)$/i.exec(n); return m ? m[1].toLowerCase() : ""; }
  var KINDS = {
    csv: { name: "Working Curve test (CSV)", extensions: ["csv", "txt", "tsv"] },
    pdf: { name: "PDF report", extensions: ["pdf"] },
    png: { name: "PNG image", extensions: ["png"] },
    svg: { name: "SVG image", extensions: ["svg"] }
  };
  function filterFor(e) { return [KINDS[e] || { name: e.toUpperCase() + " file", extensions: [e] }]; }

  // The app's own data lives as plain files in %APPDATA%\WCURVE (the same folder Neutralino uses for the window position).
  var dirP = null;
  function dataDir() {
    if (!dirP) dirP = ready.then(function () { return Neutralino.os.getEnv("APPDATA"); }).then(function (a) {
      if (!a) throw new Error("APPDATA not found");
      var d = a + "\\WCURVE";
      return Neutralino.filesystem.createDirectory(d).catch(function () {}).then(function () { return d; });
    });
    return dirP;
  }
  var writing = {}, queued = {}, pending = 0, idle = [];
  function settle() { if (!pending) { var w = idle; idle = []; w.forEach(function (f) { f(); }); } }
  function writeNow(name, text) {
    pending++; writing[name] = true;
    dataDir().then(function (d) {
      var dest = d + "\\" + name, tmp = dest + ".saving";
      // write a temporary copy first, then swap it in, so a crash never leaves a half-written file
      return Neutralino.filesystem.writeFile(tmp, text)
        .then(function () { return Neutralino.filesystem.move(tmp, dest); })
        .catch(function () { return Neutralino.filesystem.writeFile(dest, text).then(function () { return Neutralino.filesystem.remove(tmp).catch(function () {}); }); });
    }).catch(function () {}).then(function () {
      writing[name] = false; pending--;
      if (queued[name] !== undefined) { var q = queued[name]; delete queued[name]; writeNow(name, q); }
      settle();
    });
  }

  window.workingCurveNative = {
    saveFile: function (o) {
      return ready.then(function () {
        var e = ext(o.defaultName);
        return Neutralino.os.getPath("documents").catch(function () { return ""; }).then(function (docs) {
          return Neutralino.os.showSaveDialog("Save", { defaultPath: o.startPath || (docs ? docs + "/" + o.defaultName : o.defaultName), filters: filterFor(e) });
        }).then(function (p) {
          if (!p) return { status: "cancelled" };
          if (e && !p.toLowerCase().endsWith("." + e)) p += "." + e;
          return Neutralino.filesystem.writeBinaryFile(p, o.data).then(function () { return { status: "saved", path: p }; });
        });
      });
    },
    // Save again to a file chosen earlier (plain "Save" after the first time)
    writeTo: function (p, data) {
      return ready.then(function () { return Neutralino.filesystem.writeBinaryFile(p, data); }).then(function () { return { status: "saved", path: p }; });
    },
    openFile: function (kind) {
      return ready.then(function () {
        return Neutralino.os.showOpenDialog("Open", { filters: filterFor(kind || "csv"), multiSelections: false });
      }).then(function (paths) {
        var p = paths && paths[0]; if (!p) return null;
        return Neutralino.filesystem.readFile(p).then(function (text) { return { name: p.split(/[\\/]/).pop(), text: text, path: p }; });
      });
    },
    // Read all of the app's data files at start-up: { "settings.json": "...", ... } (missing files are left out)
    storeRead: function (names) {
      return dataDir().then(function (d) {
        var out = {};
        return Promise.all(names.map(function (n) {
          return Neutralino.filesystem.readFile(d + "\\" + n).then(function (t) { out[n] = t; }).catch(function () {});
        })).then(function () { return out; });
      });
    },
    // Save one data file. Writes are queued per file, and never overlap.
    storeWrite: function (name, text) { if (writing[name]) queued[name] = text; else writeNow(name, text); },
    dataFolder: function () { return dataDir(); },
    onMenu: function (cb) { listeners.push(cb); },
    // Close the app once every data file has been written.
    confirmClose: function () {
      var done = false; function exit() { if (!done) { done = true; Neutralino.app.exit(); } }
      if (!pending) exit(); else { idle.push(exit); setTimeout(exit, 3000); }
    }
  };

  function askClose() {
    // The page offers to save unsaved work, then calls confirmClose. No page listener → close straight away.
    if (!listeners.length) { Neutralino.app.exit(); return; }
    listeners.forEach(function (cb) { cb("close-request"); });
  }

  // First start: open maximised so the whole page is visible. After that Windows remembers the size the user leaves it at.
  function firstRunWindow() {
    dataDir().then(function (d) {
      var flag = d + "\\window-opened-before.txt";
      return Neutralino.filesystem.readFile(flag).catch(function () {
        return Neutralino.window.maximize().catch(function () {}).then(function () {
          return Neutralino.filesystem.writeFile(flag, "The window size and position are kept by the app.\r\n");
        });
      });
    }).catch(function () {});
  }
  function start() {
    if (!window.Neutralino || !window.NL_PORT) { setTimeout(function () { fail(new Error("The app's file helper is missing. Close and reopen the app.")); }, 1500); return; }
    try { Neutralino.init(); } catch (e) { setTimeout(function () { fail(e); }, 1500); return; }
    Neutralino.events.on("ready", function () { resolveReady(); firstRunWindow(); });
    Neutralino.events.on("windowClose", askClose);
    // This is an app, not a web browser: no reload/back/find shortcuts and no browser right-click menu
    // (a reload would disconnect the file helper). Text boxes keep their normal Cut/Copy/Paste menu.
    document.addEventListener("keydown", function (ev) {
      var k = (ev.key || "").toLowerCase(), c = ev.ctrlKey || ev.metaKey;
      if (k === "f5" || k === "browserrefresh" || k === "browserback" || k === "browserforward" || k === "f3" || k === "f7" ||
          (c && (k === "r" || k === "f" || k === "g" || k === "j" || k === "u" || k === "h" || k === "l")) ||
          (ev.altKey && (k === "arrowleft" || k === "arrowright" || k === "home"))) { ev.preventDefault(); }
    }, true);
    document.addEventListener("contextmenu", function (ev) {
      var t = ev.target;
      if (!(t && t.closest && t.closest("input, textarea, [contenteditable=true]"))) ev.preventDefault();
    }, true);
    document.addEventListener("click", function (ev) {
      var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
      if (a && /^(https?:|mailto:)/i.test(a.href)) { ev.preventDefault(); Neutralino.os.open(a.href); }
    }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
