# Working Curve

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25217505.svg)](https://doi.org/10.5281/zenodo.25217505)

Find the **penetration depth (D<sub>p</sub>)** and **critical energy (E<sub>c</sub>)** of a photocurable resin from the thickness of a few cured films. Then get the exposure time per layer for printing.

![Working Curve](docs/screenshots/working-curve.png)

## Download (Windows)

1. Go to **[Releases](../../releases/latest)** and download **`Working Curve v1.0.zip`**.
2. Unzip it and double-click **`Working Curve v1.0.exe`**. There is nothing to install.
3. If Windows says "Windows protected your PC", click **More info → Run anyway**. The app is safe, it just isn't code-signed.

No Windows? Open `index.html` from this page in any web browser.

## How to use it

1. **Cure films** of your resin at several exposure times (for example 2, 3, 4.5, 7, 10 s) and measure their thickness. Five or more films per time is best.
2. **Type in** the irradiance and the thicknesses, or copy them straight from Excel or Origin and click **Paste data**.
3. **Read D<sub>p</sub> and E<sub>c</sub>.** The app tells you if the fit is good, and **Find linear region** removes points where the curve levels off.
4. **Printing exposure:** enter your layer thickness to get the exposure time per layer.
5. **Figure** for your lab book or a paper. **Save** keeps everything in one `.csv` file that also opens in Excel.

Comparing resins? Add more **series** (for example 40, 45 and 50 vol.% solids) to see their working curves on one plot, and how D<sub>p</sub> and E<sub>c</sub> change between them.

Not sure what something means? Click **Help** in the app. It has a step-by-step guide and explains every term.

## Example

Open it in the app with **Open…**, or drag it onto the window.


- [Example dataset](examples/Example%20dataset.csv)

## More

- [User guide](docs/USER_GUIDE.md): how the app works, the method and the references
- [Changelog](CHANGELOG.md)
- For developers: [Building](docs/BUILDING.md) · [Testing](docs/TESTING.md)

## How to cite

If Working Curve helps your work, please cite it:

Goulas, A. (2026). *Working Curve* (Version 1.0) [Computer software]. Zenodo. https://doi.org/10.5281/zenodo.25217505

## Licence

Free for non-commercial academic, teaching and research use, with credit. See [LICENCE.md](LICENCE.md).

## Contact

I made this app to make working curves quick and consistent for students and researchers working with vat photopolymerisation (SLA/DLP). Questions, bugs or ideas: **thanosgoulas@outlook.com**

Dr Athanasios (Thanos) Goulas
