// ============================================================
// SCRIPTS (roteiros) — first step of keeping documents inside the platform (decision of 2026-12-09).
// The text of each content's script is written in the panel's script editor and saved in two places:
// the client's sheet (Script column, the live copy the team still reads) and here, as a version history.
// Tab "Roteiros" in the panel's data spreadsheet: one row per version. Edits made straight in the sheet are
// caught on the next save in the panel (kept as a "sheet" version before the new one), so nothing is lost.
// Linked to the content by client + sheet row, with the title as a fallback when rows move.
// ============================================================
const SCRIPT_COLS = ["key", "row", "title", "text", "source", "at"];
function scriptSheet() {
  const ss = getDataSpreadsheet(); let sh = ss.getSheetByName("Roteiros");
  if (!sh) { sh = ss.insertSheet("Roteiros"); sh.getRange(1, 1, 1, SCRIPT_COLS.length).setValues([SCRIPT_COLS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function scriptVersions(key, row, title) {
  if (!CLIENTS.some(c => c.key === key)) throw new Error("Unknown client");
  const sh = scriptSheet(), last = sh.getLastRow(); if (last < 2) return [];
  const t = String(title || "").trim(), r = String(row || "");
  return sh.getRange(2, 1, last - 1, SCRIPT_COLS.length).getDisplayValues()
    .filter(x => x[0] === key && (x[1] === r || (t && x[2].trim() === t)))
    .map(x => ({ row: Number(x[1]), title: x[2], text: x[3], source: x[4], at: x[5] }))
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40);
}
// prev = the sheet's text before this save: kept first when it isn't the last version (edited in the sheet)
function scriptLog(key, row, title, text, prev) {
  const t = String(text || ""), p = String(prev || "");
  if (t.length > 45000) throw new Error("Script too long");
  return withLock(() => {
    const vs = scriptVersions(key, row, title), lastText = vs.length ? vs[0].text : null, sh = scriptSheet(), now = new Date();
    const add = [];
    if (p.trim() && p !== lastText && p !== t) add.push([key, String(row), String(title || "").slice(0, 300), p, "sheet", new Date(now - 1000).toISOString()]);
    if (t !== (add.length ? p : lastText)) add.push([key, String(row), String(title || "").slice(0, 300), t, "panel", now.toISOString()]);
    if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, SCRIPT_COLS.length).setNumberFormat("@").setValues(add);
    return scriptVersions(key, row, title);
  });
}
