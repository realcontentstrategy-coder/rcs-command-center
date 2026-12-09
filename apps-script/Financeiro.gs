// ============================================================
// FINANCE (roadmap D1) — admin only (ADMIN_ACTIONS in Main.gs)
// Reads the "Lançamentos" tab of the team's finance sheet. The sheet id lives in the FINANCE_SHEET_ID script
// property (set once with the admin action finance_config), never in this public repo. Nothing is cached:
// every call reads the sheet, and the panel keeps the answer only in memory.
// ============================================================
function financeConfig(sheetId) {
  const id = String(sheetId || "").trim();
  if (!/^[A-Za-z0-9_-]{30,}$/.test(id)) throw new Error("Invalid sheet id");
  const name = SpreadsheetApp.openById(id).getName();   // fails if the script can't open it
  PropertiesService.getScriptProperties().setProperty("FINANCE_SHEET_ID", id);
  return { name };
}
function financeData() {
  const id = PropertiesService.getScriptProperties().getProperty("FINANCE_SHEET_ID");
  if (!id) throw new Error("The finance sheet isn't set yet (FINANCE_SHEET_ID).");
  const ss = SpreadsheetApp.openById(id), tz = ss.getSpreadsheetTimeZone();
  const sh = ss.getSheetByName("Lançamentos"); if (!sh) throw new Error('Tab "Lançamentos" not found');
  const data = sh.getDataRange().getValues();
  const norm = v => String(v == null ? "" : v).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  let h = -1;
  for (let i = 0; i < Math.min(10, data.length); i++) if (data[i].some(c => norm(c) === "descricao")) { h = i; break; }
  if (h < 0) throw new Error('Header row with "Descrição" not found');
  const head = data[h].map(norm), col = re => head.findIndex(x => re.test(x));
  const c = { desc: col(/^descricao/), due: col(/^data prev/), cls: col(/^classifica/), type: col(/^tipo/), client: col(/^cliente/),
    account: col(/^conta/), value: col(/^valor/), cur: col(/^moeda/), cad: col(/^ref\.? ?cad/), obs: col(/^obs/), paid: col(/^data pgto/),
    status: col(/^situa/), month: col(/^mes lanc/), year: col(/^ano/) };
  const num = v => { if (typeof v === "number") return v; const s = String(v || "").replace(/[^\d,.\-]/g, "");
    if (!s) return null; const n = Number(s.indexOf(",") >= 0 ? s.replace(/\./g, "").replace(",", ".") : s); return isNaN(n) ? null : n; };
  const day = v => v instanceof Date ? Utilities.formatDate(v, tz, "yyyy-MM-dd") : "";
  const txt = (r, k) => c[k] >= 0 ? String(r[c[k]] == null ? "" : r[c[k]]).trim() : "";
  const rows = [];
  for (let i = h + 1; i < data.length; i++) {
    const r = data[i]; const desc = txt(r, "desc"); const cad = c.cad >= 0 ? num(r[c.cad]) : null;
    if (!desc && cad == null) continue;
    rows.push({ row: i + 1, desc: desc.slice(0, 160), due: c.due >= 0 ? day(r[c.due]) : "", cls: txt(r, "cls"), type: txt(r, "type"),
      client: txt(r, "client"), account: txt(r, "account"), value: c.value >= 0 ? num(r[c.value]) : null, cur: txt(r, "cur"), cad,
      obs: txt(r, "obs").slice(0, 200), paid: c.paid >= 0 ? day(r[c.paid]) : "", status: txt(r, "status"),
      month: Number(txt(r, "month")) || null, year: Number(txt(r, "year")) || null });
  }
  return { at: new Date().toISOString(), url: ss.getUrl(), rows, missing: Object.keys(c).filter(k => c[k] < 0) };
}
