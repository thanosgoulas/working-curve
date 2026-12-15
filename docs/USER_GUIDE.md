# Working Curve 1.0 — User guide

## Getting started

Open the app. It starts blank with a three-step guide and these choices: **Open a saved test**, **Download example data** (the example dataset from the `examples` folder on GitHub), **Plan exposure times** and **Copy blank template for Excel** (an empty table to fill in and paste back).

The work is in four steps, shown along the top:

1. **Test and data** — the measured film thicknesses and, if you like, the test conditions.
2. **Working curve** — the plot, the fit and the results.
3. **Printing exposure** — exposure time per layer for a layer thickness of your choice.
4. **Figure** — a publication figure to export.

Results update as you type; there is no Calculate button. Rows that are not finished are skipped. **Help** in the sidebar has a step-by-step guide and explains every term.

## Entering data

- **Irradiance** at the resin surface (mW/cm²) is required.
- One row per exposure time; type the film thicknesses for that time separated by commas or spaces. Decimal commas (`74,5`) are accepted.
- **No film:** type `0` as the thickness for an exposure that gave no film. It is kept on record and left out of the fit, and it is used to check E<sub>c</sub> (a no-film exposure should be below E<sub>c</sub>).
- **Fit** tick boxes choose which exposure times are fitted.
- Replicates per exposure time are colour coded: fewer than 5 films is *not good*, 5 or more is *good*.
- **Test conditions** (wavelength, light source, cure direction, substrate, thickness instrument and precision, notes) are optional. Tick **Record test conditions** to add them; they are then copied with the results and figure caption. The NIST interlaboratory study found that most labs left them out, which made results impossible to compare.
- **Plan exposure times** suggests times spaced evenly in ln E (each time a fixed multiple of the one before), which gives the fit evenly spread points.

### Several series

A test can hold several **exposure series**, for example 40, 45 and 50 vol.% solids, or three photoinitiator contents. Use the **Series** menu above the steps to add, duplicate, delete or switch between them. Each series has its own name (the **Series name** box), irradiance and table.

On **Working curve**, **Compare series** shows the ticked series on one plot and in one table, with D<sub>p</sub> and E<sub>c</sub> plotted against the first number in each series name (so name them like "40 vol.% 3YSZ"). Click a name in the table to open that series.

### From Excel, Origin or any other table

Everyone keeps their data differently, so the app asks rather than assumes:

1. Copy the cells (any layout — with headers, units, comments, sample names, extra columns such as energy dose, ln E, mean or SD), then click **Paste data**. You can also paste into any Time box, or **Open** a `.csv`, `.txt` or `.tsv` file that isn't a saved Working Curve test.
2. A window shows the block. Above each column, choose **Exposure time**, **Thickness**, **Irradiance** or **Ignore**, and say whether the exposure times run **down a column** or **along a row**. The app fills in a first guess from the numbers and the column names; check it and change anything that is wrong.
3. Rows without a number in the time column (headers, units, comments) are skipped. The window warns when a column chosen as a thickness looks like a mean, an SD, ln E or an energy dose. It won't load without exactly one time column and at least one thickness column.
4. Load the data into the current series, replace it, or add it as a new series. An irradiance column fills in the irradiance if it is the same in every row. **Undo** brings back the previous table.

**Import & export** has the copy options: data, summary, results, plot data, the graph as a picture, everything in one block, and a blank template. Choose **Excel** or **Origin** as the layout, and decimal points or commas. With **Origin**, **Data** copies the worksheet layout back — Long Name, Units and Comments rows, then Time, Irradiance, Energy Dose, lnE, C<sub>D1</sub>…C<sub>Dn</sub>, Curing Depth (mean) and Sigma (SD). In Origin click the Long Name cell of column A and press Ctrl+V, then set Sigma as Y Error.

## The method

The Jacobs working curve relates the cure depth to the exposure dose E = I·t:

```math
C_D = D_p \ln\left(\frac{E}{E_c}\right)
```

C<sub>D</sub> is plotted against ln E and a straight line is fitted by least squares. The slope is the **penetration depth D<sub>p</sub>** and the intercept with C<sub>D</sub> = 0 gives **ln E<sub>c</sub>** (critical energy E<sub>c</sub>).

- **Fit using**: *Means* fits the mean thickness per exposure time; *All measurements* fits every film.
- **Uncertainty**: the standard error of the slope for D<sub>p</sub>; the E<sub>c</sub> range is ±1 standard error of the x-intercept. Error bars on the plot are ±1 SD.
- **Validity (R²)**: ≥ 0.99 good, 0.98–0.99 acceptable, below 0.98 not acceptable — the basic model does not describe the data.
- **Linear region**: at high doses the curve levels off. **Find linear region** picks the longest run of consecutive exposure times with R² ≥ 0.99 and leaves the rest out (shown grey). D<sub>p</sub> and E<sub>c</sub> are calibration values for this resin, light source and set-up, valid only within the fitted range.
- **Other checks**: deepest fitted C<sub>D</sub> against 4 D<sub>p</sub> (Jacobs), CoV per exposure time, and exposure spacing in ln E.

## Printing exposure

Uses the fitted D<sub>p</sub> and E<sub>c</sub> backwards: E = E<sub>c</sub>·exp(C<sub>D</sub>/D<sub>p</sub>), t = E / I. Choose the layer thickness and how deep each layer should cure relative to it (C<sub>D</sub>/h). **Compare ratios** shows ratios from 1 to 3 with the overcure and the dose at the layer interface. A warning shows when the cure depth is outside the fitted range (extrapolated) or above 4 D<sub>p</sub>.

The result is a starting point. The working curve shows where the resin gels, not how strong a layer is at the joint with the one below. Ratios of 1.5–2 suit top-down printers best. Bottom-up printers peel every layer off the vat film, and highly loaded or high-refractive-index suspensions (for example zirconia) cure less well at the joint, so they often need far more exposure. Find it with printing tests on your own printer. **How to choose the ratio** in the app gives more detail with references.

### Experimental: overhang growth, worst case

Light from every layer printed later also passes through an overhang and can keep curing resin below it. Counting all of it, the underside of an overhang grows by the overcure of the layer itself plus

```math
D_p \ln\left(\frac{1}{1 - e^{-h/D_p}}\right)
```

from the layers above (h = layer thickness), the dose of all later layers summed (Beer–Lambert, as in Jacobs' working-curve model; P. F. Jacobs, *Rapid Prototyping & Manufacturing: Fundamentals of Stereolithography*, SME, 1992). It assumes the resin keeps reciprocity, that cured layers absorb like liquid resin, no scattering, and that uncured resin stays under the overhang, so treat it as an upper estimate, not a measurement.

## Figure

**Figure of** one series or the comparison of the ticked series. Choose a size preset (journal single or double column, thesis, slide, poster) or set the size in mm and the font in pt. For a comparison, choose a colour per series or black with different line styles, and add panels of D<sub>p</sub> and E<sub>c</sub> against the series (type the x-axis title of the panels). **Save** or **Copy** as SVG (for Inkscape, Illustrator, PowerPoint or Word) or PNG at 600 dpi.

## Files

- **Save** stores the whole test (all series, conditions, data, fit choices) as a `.csv` file that also opens in Excel. In the Windows app the Windows Save dialog opens every time, starting at the file you last opened or saved: keep the name to replace it, or change it to save a copy. In a web browser the file goes to your Downloads folder.
- **Open**, or drag a `.csv` onto the window, to load a test. Excel CSV files with `;` separators and decimal commas open too.
- The app remembers its settings (appearance, text size, colours, copy layout, figure options) in `%APPDATA%\WCURVE\settings.json`. Your tests are only kept where you save them.

## Keyboard

Ctrl+N new · Ctrl+O open · Ctrl+S save · Escape closes any pop-up. The app asks before closing or starting a new test if there are unsaved changes.

## Good to know

- The Windows app is not code-signed: Windows may show "Windows protected your PC" the first time → **More info → Run anyway**.
- The Windows app opens maximised the first time; after that it remembers the window size.
- The app works offline. In a web browser (open `index.html`), files go to your Downloads folder instead of through a Save dialog.

## References

1. P. F. Jacobs, *Rapid Prototyping & Manufacturing: Fundamentals of Stereolithography*, Society of Manufacturing Engineers, Dearborn, MI, 1992.
2. T. J. Kolibaba et al., Results of an interlaboratory study on the working curve in vat photopolymerization, *Additive Manufacturing* 84 (2024) 104082.
3. T. J. Kolibaba et al., Results of an interlaboratory study on the working curve in vat photopolymerization II: Towards a standardized method, *Additive Manufacturing* 110 (2025) 104919.
4. J. Bennett, Measuring UV curing parameters of commercial photopolymers used in additive manufacturing, *Additive Manufacturing* 18 (2017) 203–212.
5. NIST, A practical guide to hydrogel working curves for bioprinting.
6. S. P. Gentry, J. W. Halloran, Depth and width of cured lines in photopolymerizable ceramic suspensions, *Journal of the European Ceramic Society* 33 (2013) 1981–1988.
7. N. Pestian, J. Gockel, Factors affecting measurement of cure depth and excess width for ceramic vat photopolymerization, euspen (2025).
8. ASTM WK98873, New Test Method for Vat Photopolymerization Cure Depth Measurement (in development).
9. Y. Hu, R. Robinson, C. N. Bowman, Benefits and limits of the Jacobs working curve: a kinetics-grounded reassessment, *Materials Advances* 7 (2026) 8816.
10. 3D Systems stereolithography patents, e.g. US 5,609,813 and US 6,036,911.
11. X. Li et al., Selection strategy of curing depth for vat photopolymerization 3D printing of Al<sub>2</sub>O<sub>3</sub> ceramics, *Additive Manufacturing* 88 (2024) 104240.
12. M. Mohammadi, B. Coppola, L. Montanaro, P. Palmero, Digital light processing of high-strength hydroxyapatite ceramics: role of particle size and printing parameters on microstructural defects and mechanical properties, *Journal of the European Ceramic Society* 43 (2023) 2761–2772.
