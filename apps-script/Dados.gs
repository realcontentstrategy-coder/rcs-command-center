
// ============================================================
// DADOS v3: todas as linhas do calendário de cada cliente
// ============================================================
function getDataV3(refresh) {
  const cache = CacheService.getScriptCache();
  if (!refresh) {
    const meta = cache.get("v3_meta");
    if (meta) {
      const n = Number(meta.split("|")[0]);
      const parts = cache.getAll(Array.from({ length: n }, (_, i) => "v3_" + i));
      const chunks = [];
      for (let i = 0; i < n; i++) { if (!parts["v3_" + i]) { chunks.length = 0; break; } chunks.push(parts["v3_" + i]); }
      if (chunks.length === n) return JSON.parse(chunks.join(""));
    }
  }
  const statusMap = loadStatusMap();
  const raws = CLIENTS.map(c => { try { return { c, r: readClientRowsV3(c) }; } catch (e) { return { c, error: e.message }; } });
  const unknown = {};
  raws.forEach(x => (x.r ? x.r.rows : []).forEach(p => {
    if (!p.statusRaw) return;
    const k = statusKey(p.statusRaw);
    if (!statusMap[k] && !unknown[k]) unknown[k] = { status: p.statusRaw, client: x.c.name, examples: p.title ? [p.title.slice(0, 80)] : [] };
  }));
  if (Object.keys(unknown).length) registerNewStatuses(Object.values(unknown), statusMap);
  const clients = raws.map(x => {
    if (!x.r) return { key: x.c.key, name: x.c.name, spreadsheetId: x.c.spreadsheetId, rows: [], error: x.error };
    x.r.rows.forEach(p => { const m = statusMap[statusKey(p.statusRaw)]; p.status = p.statusRaw ? (m ? m.categoria : ruleCategory(p.statusRaw)) : ""; });
    let scripts;
    try { scripts = readScriptDocs(x.c.spreadsheetId); } catch (e) { scripts = { folder: null, docs: [], error: e.message }; }
    return { key: x.c.key, name: x.c.name, spreadsheetId: x.c.spreadsheetId, sheetName: x.r.sheetName, gid: x.r.gid, hasDelivered: !!x.r.hasDelivered, hiddenSkipped: x.r.hiddenSkipped || 0, rows: x.r.rows, scripts, error: null };
  });
  const out = { at: new Date().toISOString(), categories: CATEGORIES, statusMapUrl: getMapSpreadsheet().getUrl(), clients, waiting: trackWaiting(clients) };
  const str = JSON.stringify(out);
  const size = 90000, n = Math.ceil(str.length / size), put = {};
  for (let i = 0; i < n; i++) put["v3_" + i] = str.slice(i * size, (i + 1) * size);
  try { cache.putAll(put, CACHE_MINUTES * 60); cache.put("v3_meta", n + "|" + out.at, CACHE_MINUTES * 60); } catch (e) {}
  return out;
}

// Which rows the team hid in the tab (hidden by hand, not by a filter): one call to the Sheets advanced service
// (appsscript.json). Asking isRowHiddenByUser row by row took minutes on DZAP. If the call fails, nothing counts as hidden.
function hiddenRowsOf(spreadsheetId, sheet) {
  try {
    const r = Sheets.Spreadsheets.get(spreadsheetId, { ranges: ["'" + sheet.getName().replace(/'/g, "''") + "'!A1:A" + sheet.getMaxRows()],
      fields: "sheets(data(startRow,rowMetadata(hiddenByUser)))" });
    const set = {};
    (((r.sheets || [])[0] || {}).data || []).forEach(b => (b.rowMetadata || []).forEach((m, k) => { if (m.hiddenByUser) set[(b.startRow || 0) + k + 1] = true; }));
    return row => !!set[row];
  } catch (e) { console.log("hiddenRowsOf: " + e.message); return () => false; }
}

function readClientRowsV3(client) {
  const ss = SpreadsheetApp.openById(client.spreadsheetId);
  const tz = ss.getSpreadsheetTimeZone();
  const sheet = findContentCalendarSheet(ss, client.tabHints);
  if (!sheet) throw new Error("Calendar tab not found");
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return { sheetName: sheet.getName(), gid: sheet.getSheetId(), rows: [] };
  let h = -1;
  for (let i = 0; i < Math.min(6, data.length); i++) if (data[i].some(c => String(c).toLowerCase().trim() === "status")) { h = i; break; }
  if (h < 0) throw new Error("Status column not found");
  const head = data[h].map(c => String(c).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim());
  const find = (re, not) => head.findIndex(x => re.test(x) && !(not && not.test(x)));
  const col = {
    date: find(/(posting|post|publish).*date|data.*(postagem|publica)|^data$/),
    delivered: find(/date it was delivered|delivered (on|at|date)|entregue em|data (em que foi |real (de|da) )?entreg(ue|a real)|^entregue$/),
    delivery: find(/^delivery|data.*entrega|^prazo/, /date it was delivered|delivered (on|at|date)|entregue em|entregue$|entrega real/),
    status: head.indexOf("status"),
    editor: find(/^edit(or|ora)\b/, /paym|pagam/),
    category: find(/^categor/),
    title: find(/type of post|^titulo|^title|^tema|nome do (video|post)|^post$/),
    script: find(/script|roteiro|conteudo/),
    raw: find(/^raw|bruto|^grava/),
    edited: find(/^edited|^editado|video final/),
    ig: find(/ig link|instagram|link (do )?(ig|post)/)
  };
  const n = data.length - h - 1;
  const links = {};
  ["raw", "edited", "ig"].forEach(k => {
    if (col[k] < 0 || n <= 0) return;
    links[k] = sheet.getRange(h + 2, col[k] + 1, n, 1).getRichTextValues().map(r => {
      const rt = r[0]; if (!rt) return "";
      let url = rt.getLinkUrl();
      if (!url) { const run = rt.getRuns().find(x => x.getLinkUrl()); url = run ? run.getLinkUrl() : ""; }
      if (!url) { const m = String(rt.getText()).match(/https:\/\/\S+/); url = m ? m[0] : ""; }
      return url || "";
    });
  });
  const fmt = v => { const d = parseDate(v); return d ? Utilities.formatDate(d, tz, "yyyy-MM-dd") : ""; };
  // checkbox cells come as true/false: they are not content (DZAP's title column is a checkbox, which made 489 empty rows look filled)
  const txt = (row, c) => c >= 0 && typeof row[c] !== "boolean" ? String(row[c] == null ? "" : row[c]).trim() : "";
  const rows = [];
  let hiddenSkipped = 0;
  const hidden = hiddenRowsOf(client.spreadsheetId, sheet);
  for (let i = h + 1; i < data.length; i++) {
    const r = data[i], j = i - h - 1;
    const statusRaw = txt(r, col.status);
    const title = txt(r, col.title) || txt(r, col.script).slice(0, 120);
    if (!statusRaw && !title) continue;
    // undated rows the team hid in the sheet (old history) stay out of the backlog
    if (col.date >= 0 && !fmt(r[col.date]) && hidden(i + 1)) { hiddenSkipped++; continue; }
    rows.push({
      row: i + 1, date: col.date >= 0 ? fmt(r[col.date]) : "", delivery: col.delivery >= 0 ? fmt(r[col.delivery]) : "",
      delivered: col.delivered >= 0 ? fmt(r[col.delivered]) : "",
      statusRaw, title: title.slice(0, 160), category: txt(r, col.category), editor: txt(r, col.editor),
      raw: txt(r, col.raw).slice(0, 80), rawLink: links.raw ? links.raw[j] : "", editedLink: links.edited ? links.edited[j] : "", igLink: links.ig ? links.ig[j] : ""
    });
  }
  return { sheetName: sheet.getName(), gid: sheet.getSheetId(), hasDelivered: col.delivered >= 0, hiddenSkipped, rows };
}

// ============================================================
// ROTEIROS NO DRIVE: pasta "Script Docs" ao lado da planilha do cliente
// Devolve os documentos e as linhas "Script N: título" de cada um, sem interpretar.
// Precisa da permissão de leitura do Drive (rodar autorizarLeituraDoDrive uma vez no editor).
// ============================================================
function readScriptDocs(spreadsheetId) {
  const parents = DriveApp.getFileById(spreadsheetId).getParents();
  if (!parents.hasNext()) return { folder: null, docs: [] };
  const parent = parents.next();
  let folder = null;
  const it = parent.getFolders();
  while (it.hasNext()) { const f = it.next(); if (/script/i.test(f.getName())) { folder = f; break; } }
  if (!folder) return { folder: null, parent: parent.getName(), docs: [] };
  const files = [];
  const fi = folder.getFilesByType(MimeType.GOOGLE_DOCS);
  while (fi.hasNext()) files.push(fi.next());
  files.sort((a, b) => b.getLastUpdated() - a.getLastUpdated());
  const token = ScriptApp.getOAuthToken();
  const docs = files.slice(0, 20).map(f => {
    const doc = { id: f.getId(), name: f.getName(), url: f.getUrl(), updated: f.getLastUpdated().toISOString(), scripts: [] };
    const opt = { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true };
    let res = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + f.getId() + "/export?mimeType=text%2Fplain&supportsAllDrives=true", opt);
    // documentos grandes (com muitas imagens) passam do limite da API de exportação: tenta o exportador do Docs
    if (res.getResponseCode() !== 200) res = UrlFetchApp.fetch("https://docs.google.com/feeds/download/documents/export/Export?id=" + f.getId() + "&exportFormat=txt", opt);
    if (res.getResponseCode() !== 200) {
      let why = ""; try { why = JSON.parse(res.getContentText()).error.message; } catch (e) { why = res.getContentText().replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 120); }
      doc.error = "Couldn't read (" + res.getResponseCode() + (why ? ": " + why : "") + ")"; return doc;
    }
    const seen = {};
    res.getContentText().split(/\r?\n/).forEach(line => {
      const m = line.match(/^\s*([^A-Za-z0-9]{0,12}?)\s*script\s*(\d+)\s*[:.\-–—]\s*(.{2,})$/i);
      if (!m || seen[m[2]]) return;
      seen[m[2]] = true;
      doc.scripts.push({ n: Number(m[2]), title: m[3].replace(/\*+/g, "").trim().slice(0, 160), mark: m[1].replace(/\s+/g, "") });
    });
    return doc;
  });
  return { folder: { name: folder.getName(), url: folder.getUrl() }, docs };
}

// Rodar UMA vez no editor do Apps Script (botão Executar) para dar ao painel a permissão de ler o Drive.
function autorizarLeituraDoDrive() {
  const r = readScriptDocs(CLIENTS[0].spreadsheetId);
  Logger.log("Pasta: " + (r.folder ? r.folder.name : "não encontrada") + " · documentos: " + r.docs.length);
}

