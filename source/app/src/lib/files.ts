// In a published artifact, downloads go through the platform's "downloads" capability.
// Elsewhere (opened as a local file / desktop app) a normal browser download is used.
type DL = { save: (r: { filename: string; data: Blob | string }) => Promise<{ status: string }> } | null;
let dl: Promise<DL> | null = null;
function getDownloads(): Promise<DL> {
  if (!dl) {
    const c = (window as any).claude;
    dl = c?.use ? Promise.race([c.use("downloads") as Promise<DL>, new Promise<DL>(r => setTimeout(() => r(null), 10000))]).catch(() => null) : Promise.resolve(null);
  }
  return dl;
}
if (typeof window !== "undefined") setTimeout(() => { getDownloads(); }, 0);

/** Offer a file to the viewer. Resolves "saved", "declined" or "failed". */
/** Present only inside the Windows app (native Save/Open dialogs, data files, close prompt). */
export const native: undefined | {
  saveFile: (o: { defaultName: string; data: ArrayBuffer; startPath?: string }) => Promise<{ status: "saved" | "cancelled"; path?: string }>;
  openFile: (kind?: string) => Promise<{ name: string; text: string; path?: string } | null>;
  writeTo?: (path: string, data: ArrayBuffer) => Promise<{ status: "saved"; path: string }>;
  onMenu: (cb: (cmd: string) => void) => void;
  confirmClose?: () => void;
  /** Windows app only: the app's data files in %APPDATA%\WCURVE. */
  storeRead?: (names: string[]) => Promise<Record<string, string>>;
  storeWrite?: (name: string, text: string) => void;
} = typeof window !== "undefined" ? (window as any).workingCurveNative : undefined;

/** Why the last native save failed (shown to the user). */
export let lastSaveError = "";
/** Windows app: where the last save went. */
export let lastSavedPath = "";
/** startPath (Windows app): the Save dialog starts at this file, e.g. the one last opened or saved. overwritePath: write there without asking. */
export async function downloadBlob(blob: Blob, filename: string, overwritePath?: string, startPath?: string): Promise<"saved" | "declined" | "failed"> {
  if (native) {
    try {
      const data = await blob.arrayBuffer()
      const r = overwritePath && native.writeTo ? await native.writeTo(overwritePath, data) : await native.saveFile({ defaultName: filename, data, startPath });
      if (r.status === "saved") { lastSavedPath = r.path || ""; return "saved" } return "declined";
    }
    catch (e: any) { lastSaveError = (e && (e.message || e.code)) ? String(e.message || e.code) : String(e); return "failed"; }
  }
  const ns = await getDownloads();
  if (ns) {
    try { await ns.save({ filename, data: blob }); return "saved"; }
    catch (e: any) { return e?.code === "declined" ? "declined" : "failed"; }
  }
  if ((window as any).claude?.use) return "failed"; // inside the artifact viewer without the capability
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "saved";
  } catch { return "failed"; }
}

export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    try {
      const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok;
    } catch { return false; }
  }
}
/** Saved tests are plain .csv files (Excel opens them too). */
export const isTestFile = (n: string) => /\.(csv|txt|tsv)$/i.test(n)
export function pickFile(): Promise<{ name: string; text: string; path?: string } | null> {
  if (native) return native.openFile("csv").catch((e: any) => { throw new Error(e && (e.message || e.code) ? String(e.message || e.code) : String(e)); });
  return new Promise(resolve => {
    const input = document.createElement("input"); input.type = "file"; input.accept = ".csv,.txt,.tsv";
    input.onchange = async () => { const f = input.files?.[0]; if (!f) return resolve(null); resolve({ name: f.name, text: await f.text() }); };
    input.click();
  });
}
/** A file name Windows accepts: no reserved characters or names, no trailing dots/spaces, not too long. */
export const safeFilename = (name: string) => {
  let s = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 120).replace(/[. ]+$/, "");
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i.test(s)) s = "_" + s;
  return s || "working curve";
};
export const stem = (fname: string) => fname.replace(/\.[^.]+$/, "");

/** Title + description for a failed save. */
export function saveFailure(fallback: string) {
  if (!native) return { title: "Saving files isn't available here.", description: fallback };
  return { title: "Couldn't save the file", description: "If it's open in another program (such as Excel or Acrobat), close it there and try again." + (lastSaveError ? ` (${lastSaveError})` : "") };
}
