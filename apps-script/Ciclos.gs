// ============================================================
// CYCLE CLOSE (roadmap step 7) — tab "Ciclos" in the panel's data spreadsheet. Dates only, never amounts.
// One row per client and cycle: when the report was sent and when the invoice was issued. The cycle's completion
// date comes from the posts themselves and the payment date from the contract (tab "Contratos", paid).
// Report: anyone with the team password marks it. Invoice: admin only (cycle_invoice in ADMIN_ACTIONS).
// ============================================================
const CYCLE_COLS = ["key", "cycle", "report", "invoice", "updated", "by"];
function cycleSheet() {
  const ss = getDataSpreadsheet();
  let sh = ss.getSheetByName("Ciclos");
  if (!sh) { sh = ss.insertSheet("Ciclos"); sh.getRange(1, 1, 1, CYCLE_COLS.length).setValues([CYCLE_COLS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  // rows for a client that doesn't exist (a test) are removed
  const last = sh.getLastRow(), keys = CLIENTS.map(c => c.key);
  if (last > 1) sh.getRange(2, 1, last - 1, 1).getValues().map((r, i) => [String(r[0]), i + 2])
    .filter(([k]) => k && keys.indexOf(k) < 0).reverse().forEach(([, n]) => sh.deleteRow(n));
  return sh;
}
function listCycles() {
  const sh = cycleSheet(), last = sh.getLastRow(); if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, CYCLE_COLS.length).getDisplayValues().filter(r => r[0])
    .map(r => ({ key: r[0], cycle: Number(r[1]), report: r[2], invoice: r[3], updated: r[4], by: r[5] }));
}
function markCycle(key, cycle, step, date) {
  if (["report", "invoice"].indexOf(step) < 0) throw new Error("Unknown step");
  const d = String(date || "").trim();
  if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error("Date as YYYY-MM-DD");
  const k = String(key || ""), n = Number(cycle); if (!k || !(n > 0)) throw new Error("Client and cycle are required");
  if (!CLIENTS.some(c => c.key === k)) throw new Error("Unknown client");
  return withLock(() => {
    const sh = cycleSheet(), last = sh.getLastRow();
    const rows = last > 1 ? sh.getRange(2, 1, last - 1, 2).getDisplayValues() : [];
    const at = rows.findIndex(r => r[0] === k && Number(r[1]) === n);
    const rowN = at >= 0 ? at + 2 : last + 1;
    if (at < 0) sh.getRange(rowN, 1, 1, CYCLE_COLS.length).setNumberFormat("@").setValues([[k, String(n), "", "", "", ""]]);
    sh.getRange(rowN, CYCLE_COLS.indexOf(step) + 1).setNumberFormat("@").setValue(d);
    sh.getRange(rowN, 5, 1, 2).setValues([[new Date().toISOString(), step === "invoice" ? "admin" : "team"]]);
    return listCycles().find(c => c.key === k && c.cycle === n);
  });
}
