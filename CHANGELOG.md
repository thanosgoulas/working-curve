# Changelog

## 1.0 — December 2026

First release.

- Jacobs working curve: D<sub>p</sub> (slope) and E<sub>c</sub> (x-intercept) from cure depth against ln E, fitted to the mean per exposure time or to all individual films.
- Uncertainty: standard error of D<sub>p</sub>; E<sub>c</sub> range from ±1 standard error of ln E<sub>c</sub>.
- Quality checks: R² rating, replicates per exposure time, CoV, exposure spacing, deepest cure depth against 4 D<sub>p</sub>, consistency with exposures that gave no film (type 0 as the thickness).
- Linear-region finder, residual plot, error bars of ±1 SD.
- Several exposure series in one test (for example different solids loadings or photoinitiator contents), compared on one plot and in one table, with D<sub>p</sub> and E<sub>c</sub> plotted against the number in each series name.
- Exposure time per layer for a chosen layer thickness and cure depth / layer ratio, with a ratio comparison table and guidance. Experimental: worst-case overhang growth.
- Data in any layout, pasted or opened from a file: a column chooser lets you say which columns are exposure time, thickness and irradiance (and which to ignore), with a first guess and warnings for columns that look like a mean, SD, ln E or dose. Decimal commas accepted. Copy out data, summary, results and plot data for Excel or Origin (with Long Name, Units and Comments rows).
- Exposure-time planner (times spaced evenly in ln E).
- Publication figure of one series or a comparison, with optional D<sub>p</sub> and E<sub>c</sub> panels; size presets (journal, thesis, slide, poster) or set size in mm and font in pt; SVG or 600 dpi PNG.
- Tests saved and opened as `.csv` files; drag and drop a test onto the window. An example dataset is in `examples/`.
- Light and dark appearance, four text sizes, colour-blind friendly colours.
- Windows app (single .exe, about 5 MB); settings kept in `%APPDATA%\WCURVE`.
