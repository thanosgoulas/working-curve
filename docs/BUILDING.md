# Building Working Curve

Needs **Node.js 20 or newer** and an internet connection the first time (npm packages and the Neutralinojs binaries).

From the repository root:

```
node source/tools/build-windows.mjs
```

This (1) builds the app in `source/app` into one self-contained `index.html`, (2) wraps it with Neutralinojs (`source/desktop`) into a single .exe with everything embedded, and (3) adds the icon and version details and zips it. The results go to `release/`:

- `Working Curve v1.0.exe`
- `Working Curve v1.0.zip` (for the GitHub release)

The build works on Windows, macOS and Linux; the output is always the Windows .exe.

To work on the app itself: `cd source/app`, `npm ci`, `npm run dev` (opens it in the browser with live reload), `npm run typecheck`, `npm run build`.

To update the browser version at the top of the repository, copy `source/app/dist/index.html` to `index.html`.
