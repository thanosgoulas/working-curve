// Runs the app's own calculation code on test cases from stdin (JSON) and prints the results.
import { groups, fit, findLinear, type Row } from '../app/src/calc'
const cases = JSON.parse(require('node:fs').readFileSync(0, 'utf8'))
const out = cases.map((c: { I: number; rows: { t: number; v: number[] }[] }) => {
  const rows: Row[] = c.rows.map((r, i) => ({ id: i + 1, time: String(r.t), values: r.v.join(', '), include: true }))
  const gs = groups(rows, c.I)
  const m = fit(gs, 'means'), r = fit(gs, 'raw'), fl = findLinear(gs, 'means')
  const pick = (f: any) => f && { Dp: f.Dp, Ec: f.Ec, r2: f.r2, seDp: f.seDp }
  return { means: pick(m), raw: pick(r), finder: fl ? fl.ids.length : 0 }
})
console.log(JSON.stringify(out))
