// ============================================================
// CALENDAR TAB: the client's content calendar from Aug 1 2026 on, in the dashboard's English standard.
// Columns follow the English sheets (Lakehouse, Miguel, OnPod, We Wrap It); Portuguese headers are mapped
// onto them. Email-marketing columns and Portuguese-only extras are left out. Statuses are mapped to the
// English list; statuses that carry an editor's name fall into the generic one (To edit / Edited / Change).
// ============================================================
const CAL_SINCE = new Date(2026, 7, 1);
const CAL_CLOSED = ["Posted", "Posted Trials", "Not posted", "Canceled", "Canceled - sold", "Canceled - lost"];
const CAL_COLS = [
  { k: "posting", label: "Posting Date", type: "date", re: /^posting date|^data.*(postagem|publica)/ },
  { k: "category", label: "Category", type: "text", re: /^categor/ },
  { k: "paid", label: "Editor Paym.", type: "date", re: /editor paym|pagamento/ },
  { k: "delivery", label: "Delivery Date", type: "date", re: /^(expected )?delivery date|^data.*entrega$|^prazo/ },
  { k: "delivered", label: "Date it was delivered", type: "date", re: /date it was delivered|entregue/ },
  { k: "type", label: "Type of post", type: "text", re: /type of post|tipo de post/ },
  { k: "status", label: "Status", type: "status", re: /^status$/ },
  { k: "editor", label: "Editor", type: "list", re: /^editora?$/ },
  { k: "strategy", label: "Strategy", type: "list", re: /^strateg|^estrateg/ },
  { k: "script", label: "Script", type: "long", re: /^script$|conteudo ?\/ ?script|^roteiro/ },
  { k: "freebie", label: "Freebie/Link", type: "list", re: /^freebie(\/link)?$/ },
  { k: "captions", label: "Captions", type: "long", re: /^captions?|^legenda/ },
  { k: "freebieLink", label: "Link freebie", type: "link", re: /^link freebie/ },
  { k: "raw", label: "Raw", type: "link", re: /^raw|material bruto/ },
  { k: "edited", label: "Edited", type: "link", re: /^edited|video editado/ },
  { k: "ig", label: "IG Link", type: "link", re: /ig link|link do video/ },
  { k: "refs", label: "References", type: "long", re: /^refer/ }
];
const CAL_SKIP = /email|mkt|aprovacao|ultimo erro/;
const STATUS_EN = ["Idea", "Need to create script", "Script - for approval", "To record", "Recorded", "To edit", "Edited",
  "Approved - RCS", "Change", "Approved", "Scheduled", "Posted", "Posted Trials", "Not posted", "Canceled", "Canceled - sold", "Canceled - lost", "Not approved - Re make"];
function statusEn(raw) {
  const s = String(raw || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const same = STATUS_EN.find(x => x.toLowerCase() === s); if (same) return same;
  const rules = [
    [/^nao aprovado/, "Not approved - Re make"], [/^nao postado/, "Not posted"], [/^postado trials/, "Posted Trials"],
    [/^postado/, "Posted"], [/^agendado/, "Scheduled"], [/^cancelado - vendido/, "Canceled - sold"], [/^cancelado - perdido/, "Canceled - lost"], [/^cancelado/, "Canceled"], [/alteracao/, "Change"],
    [/^aprovado - rcs/, "Approved - RCS"], [/^aprovado - a gravar/, "To record"], [/editado e aprovado/, "Approved"],
    [/^aprovado$/, "Approved"], [/roteiro - a aprovar|script\/post pronto/, "Script - for approval"],
    [/^precisa criar|^blog criado/, "Need to create script"], [/^ideia/, "Idea"],
    [/editou|editado/, "Edited"], [/editar|em edicao/, "To edit"], [/gravado/, "Recorded"],
    [/^ajuste/, "Change"], [/^a gravar/, "To record"], [/enviado ao cliente/, "Approved - RCS"], [/aprovado pelo cliente/, "Approved"]   // same as js/config.js
  ];
  const hit = rules.find(r => r[0].test(s)); return hit ? hit[1] : String(raw).trim();
}
// Opens the client's calendar tab and maps its columns onto CAL_COLS (shared by read, edit, add and payout).
function calContext(key) {
  const client = CLIENTS.find(c => c.key === key); if (!client) throw new Error("Unknown client");
  const ss = SpreadsheetApp.openById(client.spreadsheetId), tz = ss.getSpreadsheetTimeZone();
  const sheet = findContentCalendarSheet(ss, client.tabHints); if (!sheet) throw new Error("Calendar tab not found");
  const data = sheet.getDataRange().getValues();
  const h = data.slice(0, 6).findIndex(r => r.some(c => String(c).toLowerCase().trim() === "status")); if (h < 0) throw new Error("Status column not found");
  const head = data[h].map(c => String(c).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim());
  const body = data.slice(h + 1);
  const isCheckbox = i => { const v = body.slice(0, 50).map(r => r[i]).filter(x => x !== ""); return v.length > 0 && v.every(x => typeof x === "boolean"); };
  const idx = {};
  CAL_COLS.forEach(c => { idx[c.k] = head.findIndex((x, i) => x && !CAL_SKIP.test(x) && c.re.test(x) && !isCheckbox(i) && Object.values(idx).indexOf(i) < 0); });
  let dv = null;
  const listOptions = k => {
    const i = idx[k]; if (i < 0 || !body.length) return null;
    if (!dv) dv = sheet.getRange(h + 2, 1, Math.min(body.length, 30), head.length).getDataValidations();
    const rule = dv.map(r => r[i]).find(Boolean);
    return rule && rule.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST ? (rule.getCriteriaValues()[0] || []).map(String) : null;
  };
  return { key, client, ss, tz, sheet, h, head, body, idx, listOptions, first: h + 2 };
}
// One sheet row as the panel sees it: dates as yyyy-MM-dd, text trimmed, status in the English list.
function calRowValues(ctx, r) {
  const v = {};
  CAL_COLS.forEach(c => {
    const i = ctx.idx[c.k]; if (i < 0) return;
    const x = r[i];
    if (c.type === "date") { const d = parseDate(x); v[c.k] = d ? Utilities.formatDate(d, ctx.tz, "yyyy-MM-dd") : (x === "" || x === false ? "" : String(x).slice(0, 40)); }
    else v[c.k] = String(x == null ? "" : x).trim().slice(0, c.type === "long" ? 4000 : 300);
  });
  v.statusRaw = v.status || ""; if (v.status != null) v.status = statusEn(v.status);
  return v;
}
function readCalendar(key, refresh) {
  const cache = CacheService.getScriptCache(), ck = "cal2_" + key;
  if (!refresh) { const hit = cache.get(ck); if (hit) return JSON.parse(hit); }
  const ctx = calContext(key), { sheet, body, idx, h } = ctx;
  const options = {};
  ["editor", "strategy", "freebie"].forEach(k => { const o = ctx.listOptions(k); if (o) options[k] = o; });
  const statusList = ctx.listOptions("status");
  // English statuses this sheet can hold (its own list mapped to English); without a list, all of them
  const statusAllowed = statusList ? STATUS_EN.filter(s => statusList.some(o => statusEn(o) === s)) : STATUS_EN.slice();
  const links = {};
  CAL_COLS.filter(c => c.type === "link" || c.type === "long").forEach(c => {
    const i = idx[c.k]; if (i < 0 || !body.length) return;
    links[c.k] = sheet.getRange(h + 2, i + 1, body.length, 1).getRichTextValues().map(r => {
      const rt = r[0]; if (!rt) return "";
      let url = rt.getLinkUrl(); if (!url) { const run = rt.getRuns().find(x => x.getLinkUrl()); url = run ? run.getLinkUrl() : ""; }
      if (!url) { const m = String(rt.getText()).match(/https:\/\/\S+/); url = m ? m[0] : ""; }
      return url || "";
    });
  });
  const rows = [];
  let hidden = null;   // looked up only if there is an undated row to check
  body.forEach((r, j) => {
    const v = calRowValues(ctx, r), l = {};
    if (!Object.keys(v).some(k => k !== "statusRaw" && v[k])) return;
    Object.keys(links).forEach(k => { if (links[k][j]) l[k] = links[k][j]; });
    const pd = parseDate(r[idx.posting]);
    if (pd && pd < CAL_SINCE) return;
    // no posting date: keep only the active backlog (old posted/canceled rows and rows without status stay out)
    if (!pd && (!v.status || CAL_CLOSED.indexOf(v.status) >= 0)) return;
    // undated rows the team hid in the sheet (old history) stay out, same as the timeline backlog
    if (!pd && (hidden || (hidden = hiddenRowsOf(ctx.ss.getId(), sheet)))(h + 2 + j)) return;
    rows.push({ row: h + 2 + j, v, l });
  });
  const out = { key, tab: sheet.getName(), gid: sheet.getSheetId(), url: ctx.ss.getUrl(), since: "2026-08-01",
    cols: CAL_COLS.filter(c => idx[c.k] >= 0).map(c => ({ k: c.k, label: c.label, type: c.type })),
    missing: CAL_COLS.filter(c => idx[c.k] < 0).map(c => c.label), status: statusAllowed, options, rows, at: Date.now() };
  try { const txt = JSON.stringify(out); if (txt.length < 95000) cache.put(ck, txt, 300); } catch (e) {}
  return out;
}

// ── Editing from the panel (stage 2): the client's sheet stays the source ──
// Converts a panel value into what the sheet cell should hold. Status goes back in the sheet's own words.
function calCellValue(ctx, k, value, editor) {
  const c = CAL_COLS.find(x => x.k === k);
  if (!c || c.k === "statusRaw") throw new Error("Column " + k + " can't be edited");
  if (ctx.idx[k] < 0) throw new Error("This sheet has no " + c.label + " column");
  const s = String(value == null ? "" : value).trim();
  if (c.type === "date") {
    if (!s) return "";
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) throw new Error("Invalid date for " + c.label);
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  if (c.type === "status") {
    if (!s) return "";
    const list = ctx.listOptions("status");
    if (!list) return s;
    if (list.indexOf(s) >= 0) return s;
    const same = list.filter(o => statusEn(o) === s);
    if (!same.length) throw new Error("Status \"" + s + "\" isn't in this sheet's list");
    if (same.length === 1) return same[0];
    // several options mean the same (some carry an editor's name): prefer the generic one, then the row's editor
    const named = /gabi|gab\b|marcelle|mony|daniel|leticia|let\b/i;
    const generic = same.filter(o => !named.test(o)); if (generic.length) return generic[0];
    const first = String(editor || "").trim().split(/\s+/)[0];
    const mine = first ? same.filter(o => new RegExp("\\b" + first.slice(0, 3), "i").test(o)) : [];
    if (mine.length === 1) return mine[0];
    throw new Error("This sheet has more than one \"" + s + "\" option (" + same.join(", ") + "). Set it in the sheet.");
  }
  return s.slice(0, c.type === "long" ? 20000 : 1000);
}
// Updates cells of one row. `expect` holds the values the panel saw; if the row changed (or rows moved), nothing is written.
function calUpdate(key, row, patch, expect, dry) {
  return withLock(() => {
    const ctx = calContext(key), j = Number(row) - ctx.first;
    if (!(j >= 0 && j < ctx.body.length)) throw new Error("Row " + row + " not found");
    const cur = calRowValues(ctx, ctx.body[j]);
    const diff = Object.keys(expect || {}).filter(k => String(cur[k] == null ? "" : cur[k]) !== String(expect[k] == null ? "" : expect[k]));
    if (diff.length) return { conflict: true, fields: diff, row: { row: Number(row), v: cur } };
    const editor = patch.editor != null ? patch.editor : cur.editor;
    const writes = Object.keys(patch || {}).map(k => ({ k, col: ctx.idx[k] + 1, value: calCellValue(ctx, k, patch[k], editor) }));
    if (dry) return { dry: true, writes: writes.map(w => ({ k: w.k, a1: ctx.sheet.getRange(Number(row), w.col).getA1Notation(), value: w.value instanceof Date ? Utilities.formatDate(w.value, ctx.tz, "yyyy-MM-dd") : w.value })) };
    writes.forEach(w => ctx.sheet.getRange(Number(row), w.col).setValue(w.value));
    SpreadsheetApp.flush();
    CacheService.getScriptCache().removeAll(["cal2_" + key, "payout1"]);
    const fresh = ctx.sheet.getRange(Number(row), 1, 1, ctx.head.length).getValues()[0];
    return { row: { row: Number(row), v: calRowValues(ctx, fresh) } };
  });
}
// Adds a row right after the last row with content (the sheet keeps its own order and formatting).
function calAdd(key, values, dry) {
  return withLock(() => {
    const ctx = calContext(key);
    const core = ["posting", "type", "status", "script", "category", "editor"].map(k => ctx.idx[k]).filter(i => i >= 0);
    let last = -1; ctx.body.forEach((r, j) => { if (core.some(i => r[i] !== "" && r[i] !== false)) last = j; });
    const row = ctx.first + last + 1;
    const writes = Object.keys(values || {}).filter(k => String(values[k] || "").trim()).map(k => ({ k, col: ctx.idx[k] + 1, value: calCellValue(ctx, k, values[k], values.editor) }));
    if (!writes.length) throw new Error("Empty row");
    if (dry) return { dry: true, row, writes: writes.map(w => ({ k: w.k, value: w.value instanceof Date ? Utilities.formatDate(w.value, ctx.tz, "yyyy-MM-dd") : w.value })) };
    if (row > ctx.sheet.getMaxRows()) ctx.sheet.insertRowAfter(ctx.sheet.getMaxRows());
    writes.forEach(w => ctx.sheet.getRange(row, w.col).setValue(w.value));
    SpreadsheetApp.flush();
    CacheService.getScriptCache().removeAll(["cal2_" + key, "payout1"]);
    const fresh = ctx.sheet.getRange(row, 1, 1, ctx.head.length).getValues()[0];
    return { row: { row, v: calRowValues(ctx, fresh) } };
  });
}

// ── Insert a blank row next to a row / move a row up or down (stage 2: the sheet stays the source) ──
// Both check first that the row is still the one the panel saw (`expect`), like calUpdate.
function calCheckRow(ctx, row, expect) {
  const j = Number(row) - ctx.first;
  if (!(j >= 0 && j < ctx.body.length)) throw new Error("Row " + row + " not found");
  const cur = calRowValues(ctx, ctx.body[j]);
  const diff = Object.keys(expect || {}).filter(k => String(cur[k] == null ? "" : cur[k]) !== String(expect[k] == null ? "" : expect[k]));
  return diff.length ? { conflict: true, fields: diff, row: { row: Number(row), v: cur } } : null;
}
function calInsert(key, row, where, expect, dry) {
  return withLock(() => {
    const ctx = calContext(key), r = Number(row), bad = calCheckRow(ctx, r, expect); if (bad) return bad;
    const at = where === "above" ? r : r + 1;
    if (dry) return { dry: true, insertAt: at };
    if (where === "above") ctx.sheet.insertRowBefore(r); else ctx.sheet.insertRowAfter(r);   // copies the neighbour's formatting and dropdowns
    SpreadsheetApp.flush();
    CacheService.getScriptCache().removeAll(["cal2_" + key, "payout1"]);
    return { row: at };
  });
}
function calMove(key, row, dir, expect, dry) {
  return withLock(() => {
    const ctx = calContext(key), r = Number(row), d = Number(dir) < 0 ? -1 : 1, bad = calCheckRow(ctx, r, expect); if (bad) return bad;
    if (d < 0 && r - 1 < ctx.first) throw new Error("Already the first row");
    if (d > 0 && r + 1 > ctx.sheet.getLastRow()) throw new Error("Already the last row");
    if (dry) return { dry: true, from: r, to: r + d };
    ctx.sheet.moveRows(ctx.sheet.getRange(r + ":" + r), d < 0 ? r - 1 : r + 2);
    SpreadsheetApp.flush();
    CacheService.getScriptCache().removeAll(["cal2_" + key, "payout1"]);
    return { row: r + d };
  });
}
