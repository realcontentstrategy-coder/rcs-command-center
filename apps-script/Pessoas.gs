// ============================================================
// PEOPLE (roadmap step 3) — tab "Pessoas" in the panel's data spreadsheet
// One row per person: role, clients (keys), the names used for them in the client sheets (aliases).
// Never pay or rates here (those stay in the admin-only finance sheet).
// Everyone with the team password reads it (to join "Daniel" and "Marques Daniel"); only admin saves.
// Email and notes go only to admin.
// ============================================================
const PEOPLE_COLS = ["id", "name", "short", "role", "clients", "aliases", "email", "active", "notes", "updated"];
const PEOPLE_ROLES = ["admin", "manager", "editor", "shooter", "staff", "other"];
const PEOPLE_SEED = [
  ["p_leo", "Leo", "Leo", "admin", "", ""],
  ["p_let", "Letícia", "Let", "admin", "rcs", ""],
  ["p_mony", "Mony", "Mony", "manager", "wewrapit,mbtax,dzap,pritcf", ""],
  ["p_flavia", "Flávia", "Flávia", "manager", "lakehouse,miguel,onpod", ""],
];
function peopleSheet() {
  const ss = getDataSpreadsheet();
  let sh = ss.getSheetByName("Pessoas");
  if (!sh) {
    sh = ss.insertSheet("Pessoas");
    sh.getRange(1, 1, 1, PEOPLE_COLS.length).setValues([PEOPLE_COLS]).setFontWeight("bold"); sh.setFrozenRows(1);
    const now = new Date().toISOString();
    sh.getRange(2, 1, PEOPLE_SEED.length, PEOPLE_COLS.length)
      .setValues(PEOPLE_SEED.map(r => r.concat(["", "yes", "", now])));
  }
  return sh;
}
function listPeople(admin) {
  const sh = peopleSheet(), last = sh.getLastRow(); if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, PEOPLE_COLS.length).getDisplayValues()
    .filter(r => r[0])
    .map(r => {
      const o = {}; PEOPLE_COLS.forEach((k, i) => o[k] = String(r[i] || "").trim());
      o.clients = o.clients ? o.clients.split(",").map(s => s.trim()).filter(Boolean) : [];
      o.aliases = o.aliases ? o.aliases.split(/\s*;\s*|\s*,\s*/).filter(Boolean) : [];
      o.active = o.active !== "no";
      if (!admin) { delete o.email; delete o.notes; }
      return o;
    });
}
function savePerson(p) {
  return withLock(() => {
    const name = String(p.name || "").trim(); if (!name) throw new Error("Name is required");
    const role = PEOPLE_ROLES.indexOf(p.role) >= 0 ? p.role : "other";
    const list = v => (Array.isArray(v) ? v : String(v || "").split(/[;,]/)).map(s => String(s).trim()).filter(Boolean);
    const sh = peopleSheet(), last = sh.getLastRow();
    const ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues().map(r => String(r[0])) : [];
    const id = p.id && ids.indexOf(p.id) >= 0 ? p.id : "p" + Date.now();
    const row = [id, name, String(p.short || "").trim(), role, list(p.clients).join(","), list(p.aliases).join("; "),
      String(p.email || "").trim(), p.active === false ? "no" : "yes", String(p.notes || "").slice(0, 500), new Date().toISOString()];
    const at = ids.indexOf(id);
    if (at >= 0) sh.getRange(at + 2, 1, 1, PEOPLE_COLS.length).setValues([row]);
    else sh.appendRow(row);
    return listPeople(true).find(x => x.id === id);
  });
}
