# How Working Curve is put together

```
source/
  app/       the app (React + TypeScript, built with Vite into one index.html)
    src/calc.ts               the calculations: groups, least-squares fit, linear-region finder, checks, layer planner, exposure planner
    src/App.tsx               the interface (four steps, series, sidebar, dialogs, Help)
    src/figure.ts             publication figure: one series or a comparison with D_p / E_c panels (SVG in pt/mm, PNG export)
    src/lib/testfile.ts       the .csv test file format (read and write)
    src/lib/files.ts          save/open: native dialogs in the Windows app, downloads in a browser
    src/lib/storage.ts        settings (settings.json in %APPDATA%\WCURVE, browser storage as a quick copy)
    src/components/compare.tsx   comparison plot and D_p / E_c trend charts
    src/components/mapper.tsx    column chooser for pasted or opened tables
    src/components/            other interface parts in the shadcn/ui style (Radix); charts with Recharts
  desktop/   the Windows wrapper (Neutralinojs): configuration, icon, and resources/js/bridge.js
  tools/     build-windows.mjs (one-command build) and set-exe-info.mjs (icon and version details)
  tests/     automated tests (see TESTING.md)
```

**Calculations.** E = I·t; for each exposure time the mean, SD (n − 1) and CoV of the films that formed. Ordinary least squares of C<sub>D</sub> on ln E (means or all films): D<sub>p</sub> = slope, ln E<sub>c</sub> = −intercept / slope. SE of the slope from the residual variance; the E<sub>c</sub> range is exp(ln E<sub>c</sub> ± SE), with the standard error of the x-intercept from the usual inverse-prediction formula, √(s²/D<sub>p</sub>² · (1/n + (ln E<sub>c</sub> − mean ln E)²/S<sub>xx</sub>)). Comparison panels plot each series' D<sub>p</sub> and E<sub>c</sub> against the first number in its name.

**Test file (.csv).** UTF-8 with BOM. First line `Working Curve test,v1.0`, then `key,value` lines for the conditions and settings, then one block per series: a blank line, `Series,<name>`, `Irradiance (mW/cm²)`, `Fit using`, `Value`, `Show in comparison`, and the data table `Exposure time (s),In fit (1 = yes),No film (1 = yes),CD 1 (µm),…`. Reading also accepts older single-series files, `;` or tab separators, decimal commas, and a bare table without the header block.

**Windows app.** Neutralinojs 6.10 with the page embedded in the .exe (WebView2 shows it). Settings: `applicationId` `WCURVE`, `dataLocation: system` (window position kept in `%APPDATA%\WCURVE`, nothing written beside the .exe), `port: 0` (a free port each launch, so two copies can run), one-time token. `bridge.js` gives the page native Save/Open dialogs, keeps the settings file, opens the window maximised the first time, asks the page before the window closes, opens web links in the default browser, and blocks reload/back/find/print keys and the browser right-click menu (a reload would disconnect the file helper). If the helper does not start within 15 s, the page shows a message.
