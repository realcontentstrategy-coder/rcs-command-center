// ============================================================
// CONTRACTS (roadmap step 4) — tab "Contratos" in the panel's data spreadsheet. Never amounts.
// One row per contract (a renewal is a new row). Day zero = signature. model: batch (pay per batch of posts)
// or monthly. size = videos per cycle. prep_days before the first post, cycle_days per cycle, cycles = how many
// (blank = open). research = paid research phase in the first month (new contract format). posts_by: who posts.
// paid = dates payments arrived (dates only, "2026-10-05; 2026-11-05"). Everyone reads it (cycles and payment
// dates in the Overview); notes go only to admin; only admin saves.
// ============================================================
const CONTRACT_COLS = ["id", "client", "status", "signed", "model", "size", "prep_days", "cycle_days", "cycles", "research",
  "posts_by", "paid", "end", "end_reason", "notes", "updated"];
const CONTRACT_STATUS = ["active", "paused", "ending", "ended"];
const CONTRACT_SEED = [
  ["c_lakehouse", "lakehouse", "active", "2026-09-01", "batch", 12, "", ""],
  ["c_miguel", "miguel", "active", "2026-09-02", "batch", 10, "", ""],
  ["c_onpod", "onpod", "active", "2026-09-26", "batch", 20, "", ""],
  ["c_wewrapit", "wewrapit", "active", "2026-10-05", "monthly", 20, "2026-10-05; 2026-11-05", ""],
  ["c_mbtax", "mbtax", "active", "", "batch", 20, "", ""],
  ["c_pritcf", "pritcf", "ending", "", "batch", "", "", ""],
  ["c_dzap", "dzap", "ended", "", "batch", "", "", ""],
];
function contractSheet() {
  const ss = getDataSpreadsheet();
  let sh = ss.getSheetByName("Contratos");
  if (!sh) {
    sh = ss.insertSheet("Contratos");
    sh.getRange(1, 1, 1, CONTRACT_COLS.length).setValues([CONTRACT_COLS]).setFontWeight("bold"); sh.setFrozenRows(1);
    const now = new Date().toISOString();
    // id, client, status, signed, model, size, prep, cycle, cycles, research, posts_by, paid, end, end_reason, notes, updated
    sh.getRange(2, 1, CONTRACT_SEED.length, CONTRACT_COLS.length).setNumberFormat("@").setValues(CONTRACT_SEED.map(r =>
      [r[0], r[1], r[2], r[3], r[4], String(r[5]), "28", "30", "", "no", "", r[6], r[7], "", "", now]));
  }
  return sh;
}
function listContracts(admin) {
  const sh = contractSheet(), last = sh.getLastRow(); if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, CONTRACT_COLS.length).getDisplayValues().filter(r => r[0] && r[1]).map(r => {
    const o = {}; CONTRACT_COLS.forEach((k, i) => o[k] = String(r[i] || "").trim());
    ["size", "prep_days", "cycle_days", "cycles"].forEach(k => o[k] = o[k] === "" ? null : Number(o[k]));
    o.paid = o.paid ? o.paid.split(/[;,\s]+/).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort() : [];
    o.research = o.research === "yes";
    if (!admin) { delete o.notes; delete o.end_reason; }
    return o;
  });
}
function saveContract(c) {
  return withLock(() => {
    const client = String(c.client || "").trim(); if (!client) throw new Error("Client is required");
    const day = v => { const s = String(v || "").trim(); if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error("Dates as YYYY-MM-DD: " + s); return s; };
    const n = v => v === "" || v == null ? "" : String(Math.max(0, Math.round(Number(v)) || 0));
    const paid = (Array.isArray(c.paid) ? c.paid : String(c.paid || "").split(/[;,\s]+/)).filter(Boolean).map(day).sort();
    const sh = contractSheet(), last = sh.getLastRow();
    const ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().map(r => String(r[0])) : [];
    const id = c.id && ids.indexOf(c.id) >= 0 ? c.id : "c" + Date.now();
    const row = [id, client, CONTRACT_STATUS.indexOf(c.status) >= 0 ? c.status : "active", day(c.signed),
      c.model === "monthly" ? "monthly" : "batch", n(c.size), n(c.prep_days === "" || c.prep_days == null ? 28 : c.prep_days),
      n(c.cycle_days === "" || c.cycle_days == null ? 30 : c.cycle_days), n(c.cycles), c.research ? "yes" : "no",
      ["rcs", "client", "ghl"].indexOf(c.posts_by) >= 0 ? c.posts_by : "", paid.join("; "), day(c.end),
      String(c.end_reason || "").slice(0, 200), String(c.notes || "").slice(0, 500), new Date().toISOString()];
    const at = ids.indexOf(id), rg = at >= 0 ? sh.getRange(at + 2, 1, 1, CONTRACT_COLS.length) : sh.getRange(last + 1, 1, 1, CONTRACT_COLS.length);
    rg.setNumberFormat("@").setValues([row]);
    return listContracts(true).find(x => x.id === id);
  });
}
