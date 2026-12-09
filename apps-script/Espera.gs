// ============================================================
// WAITING STATUSES (roadmap step 6) — tab "Espera" in the panel's data spreadsheet
// The sheets don't record when a status changed, so the panel notes the day it first sees a video in a waiting
// status (Edited, Approved - RCS, Change, Not approved - Re make) and forgets it when the video leaves it.
// The first time (tab empty) a video already "Edited"/"Approved - RCS" uses its "Date it was delivered" as the
// start (est = true): the editor delivered it, so it has been waiting since then at least.
// Runs on each fresh read of the data (every ~15 min while someone has the panel open). Never writes the sheets.
// ============================================================
const WAIT_STATUSES = ["Edited", "Approved - RCS", "Change", "Not approved - Re make"];
const WAIT_COLS = ["key", "row", "title", "status", "since", "est", "seen"];
function waitSheet() {
  const ss = getDataSpreadsheet();
  let sh = ss.getSheetByName("Espera");
  if (!sh) { sh = ss.insertSheet("Espera"); sh.getRange(1, 1, 1, WAIT_COLS.length).setValues([WAIT_COLS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function trackWaiting(clients) {
  try {
    return withLock(() => {
      const sh = waitSheet(), last = sh.getLastRow(), today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
      const old = {}; const first = last < 2;
      if (!first) sh.getRange(2, 1, last - 1, WAIT_COLS.length).getDisplayValues().forEach(r => { old[r[0] + "|" + r[1] + "|" + r[3]] = r; });
      const out = {}, rows = [];
      clients.forEach(c => (c.rows || []).forEach(p => {
        const st = statusEn(p.statusRaw); if (WAIT_STATUSES.indexOf(st) < 0) return;
        const id = c.key + "|" + p.row + "|" + st, prev = old[id];
        // same row and status, but another video moved into that row: start again
        const same = prev && (!prev[2] || !p.title || prev[2] === p.title.slice(0, 80));
        let since = same ? prev[4] : today, est = same ? prev[5] === "yes" : false;
        if (!same && first && (st === "Edited" || st === "Approved - RCS") && p.delivered && p.delivered < today) { since = p.delivered; est = true; }
        rows.push([c.key, String(p.row), (p.title || "").slice(0, 80), st, since, est ? "yes" : "", today]);
        (out[c.key] = out[c.key] || {})[p.row] = { status: st, since, est };
      }));
      if (last > 1) sh.getRange(2, 1, last - 1, WAIT_COLS.length).clearContent();
      if (rows.length) sh.getRange(2, 1, rows.length, WAIT_COLS.length).setNumberFormat("@").setValues(rows);
      return out;
    });
  } catch (e) { console.log("trackWaiting: " + e.message); return {}; }
}
