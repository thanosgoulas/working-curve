"""Cross-checks the app's calculations against an independent implementation (numpy).
Jacobs: CD = Dp ln(E/Ec); fit CD against ln E; Dp = slope, Ec = exp(-intercept/slope)."""
import json, subprocess, random, math, pathlib, sys
import numpy as np
HERE = pathlib.Path(__file__).parent
random.seed(7)
def case():
    Dp, Ec, I = random.uniform(20, 400), random.uniform(1, 60), random.choice([2, 5, 10, 21.5, 40])
    tmin = Ec / I * random.uniform(1.2, 3)
    ts = sorted({round(tmin * (1.35 ** k), 2) for k in range(random.randint(3, 9))})
    rows = []
    for t in ts:
        cd = Dp * math.log(I * t / Ec)
        rows.append({"t": t, "v": [round(cd + random.gauss(0, cd * random.uniform(0.005, 0.08)), 1) for _ in range(random.randint(2, 8))]})
    return {"I": I, "rows": rows}
cases = [case() for _ in range(3000)]
r = subprocess.run(["npx", "tsx", str(HERE / "engine_ts.ts")], input=json.dumps(cases), capture_output=True, text=True, cwd=HERE)
if r.returncode: print(r.stderr[:2000]); sys.exit(1)
ts = json.loads(r.stdout)
def ref(c, raw):
    xs, ys = [], []
    for row in c["rows"]:
        v = [x for x in row["v"] if x > 0]
        if not v: continue
        lnE = math.log(c["I"] * row["t"])
        if raw: xs += [lnE] * len(v); ys += v
        else: xs.append(lnE); ys.append(sum(v) / len(v))
    if len(xs) < 2: return None
    b, a = np.polyfit(xs, ys, 1)
    pred = a + b * np.array(xs); ssr = ((np.array(ys) - pred) ** 2).sum(); sst = ((np.array(ys) - np.mean(ys)) ** 2).sum()
    se = math.sqrt(ssr / (len(xs) - 2) / ((np.array(xs) - np.mean(xs)) ** 2).sum()) if len(xs) > 2 else float('nan')
    return {"Dp": b, "Ec": math.exp(-a / b), "r2": 1 - ssr / sst, "seDp": se}
bad = 0; worst = 0
for c, t in zip(cases, ts):
    for mode in ("means", "raw"):
        R, T = ref(c, mode == "raw"), t[mode]
        for k in ("Dp", "Ec", "r2", "seDp"):
            if R is None or T is None or T.get(k) is None or (isinstance(R[k], float) and math.isnan(R[k])): continue
            d = abs(R[k] - T[k]) / max(abs(R[k]), 1e-12); worst = max(worst, d)
            if d > 1e-7: bad += 1; print("MISMATCH", mode, k, R[k], T[k]) if bad < 5 else None
print(json.dumps({"name": "Engine matches an independent calculation (3000 random tests, both fit modes)", "ok": bad == 0, "detail": f"largest relative difference {worst:.1e}"}))
