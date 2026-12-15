"""Runs every test and prints a summary. Needs: the built page (node source/tools/build-windows.mjs, or
copy app/dist/index.html to desktop/resources/), Python Playwright with Chromium, numpy, and `npm ci` in tests/."""
import subprocess, sys, json, pathlib
HERE = pathlib.Path(__file__).parent
suites = [("Calculations vs independent check", ["python3", "engine_check.py"]), ("Workflows and Windows file helper", ["python3", "app_test.py"]),
          ("Layout, themes, text sizes, accessibility", ["python3", "ui_deep.py"]), ("Edge cases and stress", ["python3", "stress_test.py"]), ("Random clicking", ["python3", "monkey.py"])]
total = failed = 0
for name, cmd in suites:
    r = subprocess.run(cmd, cwd=HERE, capture_output=True, text=True)
    lines = [l for l in r.stdout.splitlines() if l.startswith(("PASS", "FAIL")) or l.startswith("{")]
    n = len(lines); f = sum(1 for l in lines if l.startswith("FAIL") or ('"ok": false' in l))
    total += n; failed += f
    print(f"{'OK  ' if r.returncode == 0 else 'FAIL'} {name}: {n - f}/{n}")
    for l in lines:
        if l.startswith("FAIL") or '"ok": false' in l: print("     ", l[:220])
    if r.returncode and not lines: print("     ", (r.stderr or r.stdout)[-400:])
print(f"\nTotal: {total - failed}/{total} checks passed")
sys.exit(1 if failed else 0)
