// Settings (appearance, copy formats, figure options).
// In the Windows app they are kept as a file in %APPDATA%\WCURVE\settings.json;
// the browser's storage is used as a quick copy, and as the only store when running in a browser.
// Tests themselves are never stored here: they are saved as .csv files the user chooses.
import { native } from "./files";

export const KEYS = { settings: "wcurve.settings.v1" };
/** File name in %APPDATA%\WCURVE for each stored item. */
export const FILES: Record<string, string> = { [KEYS.settings]: "settings.json" };
const mem: Record<string, string> = {};

export function load<T>(key: string, fallback: T): T {
  try {
    let raw: string | null | undefined = mem[key];
    if (raw === undefined) { try { raw = localStorage.getItem(key); } catch { raw = null; } }
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}
export function save(key: string, value: unknown) {
  const text = JSON.stringify(value);
  if (mem[key] === text) return true;
  mem[key] = text;
  if (native?.storeWrite && FILES[key]) { try { native.storeWrite(FILES[key], JSON.stringify(value, null, 2)); } catch { /* ignore */ } }
  try { localStorage.setItem(key, text); return true; } catch { return !!native?.storeWrite; }
}

/** Windows app: read the data files before the app starts. Anything not yet saved as a file is written out now. */
export async function loadDataFiles() {
  if (!native?.storeRead) return;
  const names = Object.values(FILES);
  const files = await Promise.race([native.storeRead(names).catch(() => null), new Promise<null>(r => setTimeout(() => r(null), 6000))]);
  if (!files) return;
  for (const [key, name] of Object.entries(FILES)) {
    const raw = files[name];
    if (raw !== undefined) {
      try { const v = JSON.parse(raw); if (v && typeof v === "object") { mem[key] = JSON.stringify(v); try { localStorage.setItem(key, mem[key]); } catch { /* ignore */ } continue } }
      catch { /* damaged */ }
      native.storeWrite!(name + ".damaged", raw) // keep a copy of a damaged file, then fall through
    }
    let cur: string | null = null; try { cur = localStorage.getItem(key); } catch { /* ignore */ }
    if (cur) { try { native.storeWrite!(name, JSON.stringify(JSON.parse(cur), null, 2)); } catch { /* ignore */ } }
  }
}
