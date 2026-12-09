// ============================================================
// NEW STATUSES IN THE SHEETS' DROPDOWNS (roadmap step 5) — admin only
// Adds "Canceled - sold" (counts in the cycle: the client pays for it) and "Canceled - lost" (doesn't count)
// to the status dropdown of each client's calendar tab. Same spelling as the sheets' existing "Canceled";
// Portuguese sheets get "Cancelado - vendido" / "Cancelado - perdido".
// status_plan only reports (nothing written). status_test copies one calendar tab into a NEW spreadsheet and
// applies the change there, so the dropdown colours can be checked before touching the real sheets.
// status_apply is DISABLED (see below): writing by code removes the dropdown colours.
// Rows keep their values; only the list of options of the status column changes (rule.copy(), same options order).
// ============================================================
const NEW_STATUS_EN = ["Canceled - sold", "Canceled - lost"];
const NEW_STATUS_PT = ["Cancelado - vendido", "Cancelado - perdido"];
function statusGroups(ctx) {
  const col = ctx.idx.status; if (col < 0) throw new Error("Status column not found");
  const n = ctx.sheet.getMaxRows() - ctx.first + 1; if (n < 1) return [];
  const range = ctx.sheet.getRange(ctx.first, col + 1, n, 1), dvs = range.getDataValidations();
  const groups = []; let cur = null;
  dvs.forEach((r, i) => {
    const rule = r[0];
    const list = rule && rule.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST ? rule.getCriteriaValues() : null;
    const sig = list ? JSON.stringify(list[0]) : "";
    if (cur && cur.sig === sig) { cur.n++; return; }
    cur = { sig, from: i, n: 1, rule, options: list ? list[0].map(String) : null, dropdown: list ? list[1] !== false : true };
    groups.push(cur);
  });
  return groups.filter(g => g.options);
}
function statusPlanFor(key) {
  const ctx = calContext(key), groups = statusGroups(ctx);
  const opts = [...new Set([].concat(...groups.map(g => g.options)))];
  const pt = opts.some(o => /^(postado|cancelado|agendado)/i.test(o)) && !opts.some(o => /^(posted|canceled|scheduled)$/i.test(o));
  const want = pt ? NEW_STATUS_PT : NEW_STATUS_EN;
  const col = ctx.sheet.getRange(1, ctx.idx.status + 1).getA1Notation().replace(/\d+/, "");
  return { ctx, groups, want, out: { key, client: ctx.client.name, tab: ctx.sheet.getName(), lang: pt ? "pt" : "en",
    ranges: groups.map(g => ({ rows: `${col}${ctx.first + g.from}:${col}${ctx.first + g.from + g.n - 1}`, options: g.options.length,
      add: want.filter(w => g.options.indexOf(w) < 0) })),
    add: want.filter(w => groups.some(g => g.options.indexOf(w) < 0)),
    oldCanceled: ctx.body.filter(r => /^(canceled|cancelado|not posted|nao postado)$/.test(String(r[ctx.idx.status] || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim())).length,
    noDropdown: !groups.length } };
}
function newRule(g, add) {
  return g.rule.copy().requireValueInList(g.options.concat(add), g.dropdown).build();
}
// one write for the whole status column: each row keeps its own rule, with the missing options appended
function applyStatus(sheet, first, col, want) {
  const n = sheet.getMaxRows() - first + 1, range = sheet.getRange(first, col, n, 1), dvs = range.getDataValidations();
  const built = {}; let changed = 0;
  const out = dvs.map(r => {
    const rule = r[0]; if (!rule || rule.getCriteriaType() !== SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) return [rule];
    const v = rule.getCriteriaValues(), opts = v[0].map(String), add = want.filter(w => opts.indexOf(w) < 0);
    if (!add.length) return [rule];
    const sig = JSON.stringify(opts) + "|" + (v[1] !== false);
    if (!built[sig]) built[sig] = newRule({ rule, options: opts, dropdown: v[1] !== false }, add);
    changed++; return [built[sig]];
  });
  if (changed) range.setDataValidations(out);
  return changed;
}
function statusPlan(keys) {
  return (keys && keys.length ? keys : CLIENTS.map(c => c.key)).map(k => {
    try { return statusPlanFor(k).out; } catch (e) { return { key: k, error: e.message }; }
  });
}
function statusTest(key, noop) {
  const p = statusPlanFor(key); if (noop) p.want = [];
  const ss = SpreadsheetApp.create("TEST status dropdown" + (noop ? " (copy only)" : "") + " – " + p.out.client + " (delete me)");
  const copy = p.ctx.sheet.copyTo(ss); copy.setName(p.ctx.sheet.getName());
  ss.deleteSheet(ss.getSheets()[0]);
  const col = p.ctx.idx.status + 1;
  const rows = applyStatus(copy, p.ctx.first, col, p.want);
  return { url: ss.getUrl(), client: p.out.client, rows };
}
// DISABLED (2026-12-09): tested on copies of Lakehouse, any rule written by code (Apps Script or the Sheets API)
// drops the dropdown chip colours of the whole status column. The new options are added by hand in the Sheets
// UI; status_plan then checks which sheets have them. Kept for the record; refuses to run.
function statusApply(keys, confirm) {
  throw new Error("Disabled: writing the dropdown by code removes its colours. Add the options in Google Sheets.");
  if (!keys || !keys.length) throw new Error("No clients");
  if (String(confirm || "") !== keys.join(",")) throw new Error("Confirmation doesn't match the clients");
  return withLock(() => keys.map(k => {
    try {
      const p = statusPlanFor(k);
      const rows = applyStatus(p.ctx.sheet, p.ctx.first, p.ctx.idx.status + 1, p.want);
      return { key: k, client: p.out.client, rowsChanged: rows, added: p.out.add };
    } catch (e) { return { key: k, error: e.message }; }
  }));
}
