# Testing

```
cd source/tests
npm ci
pip install -r requirements.txt
python -m playwright install chromium
python run_all.py
```

Build first (`node source/tools/build-windows.mjs`), because the tests open the built page in Chromium — the same engine as WebView2, which the Windows app uses — with a simulated Windows file helper. Tests load `fixtures/example.csv` (made-up data used only for testing) by dropping it on the window, as a user would.

| Suite | Checks |
|---|---|
| `engine_check.py` | The app's calculation code against an independent numpy implementation on 3,000 random data sets, both fit modes (D<sub>p</sub>, E<sub>c</sub>, R², standard error). |
| `app_test.py` | Results, linear-region finder and printing exposure on the test data; the sidebar; Save (Windows Save dialog, starting at the last file, extension added, cancelled and locked files) and Open round trip; unreadable files; another program's CSV with `;` and decimal commas opening in the column chooser; pasting an Origin worksheet (first guess checked column by column, warnings, times along a row, Cancel) and copying data back in the Origin layout; unsaved-changes prompts for New and the window close button (Don't save, Save then close, cancelled Save keeps the app open); blocked reload/back/find/print keys and right-click menu; settings file in `%APPDATA%\WCURVE` (written, read back, damaged file); drag-and-drop; exposure planner; deleting a series; figure sizes; message when the file helper never starts. |
| `ui_deep.py` | Every screen in light and dark, at 1000×640, 1400×900 and 1920×1080, at all four text sizes: no sideways scrolling, nothing off-screen or cut off, dialogs and the column chooser fit; axe-core accessibility scan (WCAG 2 AA) including the colour-blind colours. Screenshots in `tests/shots/`. |
| `stress_test.py` | Three series saved and reopened; unticked series remembered; comparison figure with D<sub>p</sub> and E<sub>c</sub> panels; an older single-series file; irradiance of 0, letters, negative and huge values; duplicate and all-zero rows; decimal commas; 150 rows; 12 series; a long Greek/Chinese name giving a safe file name; another program's CSV added as a new series; Escape closes every pop-up. |
| `monkey.py` | Random clicks and entries: no errors, app still running. |

Result for 1.0: 140 of 140 checks passed.

Still to be checked by hand on a Windows PC: the .exe starts (maximised the first time); no `.tmp` folder appears beside it; Save, Open and re-opening a saved test; the close button asks about unsaved changes; dropping a `.csv` on the window; F5 and right-click do nothing; settings are kept after closing and reopening.

Known limit: at the largest text size in the smallest window (1000×640), the data table scrolls sideways inside its own box.
