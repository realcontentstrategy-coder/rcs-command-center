/**
 * RCS Command Center - Google Apps Script Web App (v3)
 * - Lê as planilhas dos clientes e classifica os status pelo "Mapa de Status" (IA para status novos)
 * - v3: dados completos por linha, atividades da equipe e análise da IA, protegidos por senha
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   ANTHROPIC_API_KEY  chave da API da Anthropic
 *   TEAM_PASSWORD      senha única da equipe para o painel
 */

const CLIENTS = [
  { key: "lakehouse", name: "Lakehouse", handle: "@lakehouse", spreadsheetId: "1gQwguAaoWHvysL45ADFpQHA8HOrQKJPDKZI5zEM-Vgw", tabHints: ["Content Calendar"] },
  { key: "miguel", name: "Theagentmiguel", handle: "@theagentmiguel", spreadsheetId: "1eXdX3R5JIUSeSHKSTHndcmPc_ZkyoZ0xaQRdVRlpwc0", tabHints: ["Content Calendar", "@theagentmiguel", "agent", "Criação", "CC"] },
  { key: "onpod", name: "OnPod", handle: "@onpod", spreadsheetId: "1SKFYWUTu0Nfb_UjbLkeZECe4f9RY6fEfCk5clwm1Bwo", tabHints: ["Content Calendar"] },
  { key: "wewrapit", name: "WeWrapIt", handle: "@wewrapit", spreadsheetId: "18l_NrviZr5pYhxmBrDRpHwybiLl8zinbhvCeblHvJuQ", tabHints: ["Content Calendar", "@WeWrapIt", "WeWrapIt", "Criação", "CC"] },
  { key: "mbtax", name: "MB Tax", handle: "@mbtax", spreadsheetId: "1I9xdCfxnUId7vKHYd9g20v1WB2w7VSgEtAXromoXb-I", tabHints: ["Content Calendar", "@MB", "MB Tax", "Criação", "CC"] },
  { key: "dzap", name: "DZAP", handle: "@dzapoficial", spreadsheetId: "1YCDYq4UiXwUdc8uDaYNzr6uBEZ8mJYEegdG81Rhz56Y", tabHints: ["Criação de conteúdo", "@DZAP", "DZAP", "Criação", "CC", "Content Calendar"] },
  { key: "pritcf", name: "Pri TCF", handle: "@pritcf", spreadsheetId: "1RJ6za9NRHmjwsFF7RNRVO7mjuAmOAFSG2oGrNTrXrik", tabHints: ["Criação de conteúdo", "@Pri", "TCF", "Criação", "CC", "Content Calendar"] },
  { key: "rcs", name: "RCS", handle: "@RealContentStrategy", spreadsheetId: "1v9J5Gk_606DWr4u_NvEMRd-TSh17rZ_I9QQJQY2dNxY", tabHints: ["@RealContentStrategy", "CC", "Content Calendar", "Criação"] },
  { key: "luielts", name: "Lu IELTS", handle: "@luielts", spreadsheetId: "1jiGkY24wmwKKqmM4b8NCAFjvEA_X4sWcj8KycRi6VMU", tabHints: ["Criação de conteúdo", "@Lu", "IELTS", "Criação", "CC", "Content Calendar"] },
  { key: "leticia", name: "Leticia", handle: "@leticia", spreadsheetId: "1q6lhuyw-PAVR2PR6_DmLH5Dvo1wKww8k_EcFYptIQgs", tabHints: ["@Leticia", "Leticia", "Criação", "CC", "Content Calendar"] }
];

// ============================================================
// ETAPAS DO FLUXO DE PRODUÇÃO (categorias do painel)
// ============================================================
const CATEGORIES = {
  ideia:              "Ideia / banco de ideias, ainda sem roteiro",
  roteiro:            "Roteiro sendo escrito ou aguardando aprovação do roteiro",
  a_gravar:           "Roteiro aprovado, aguardando gravação",
  filmado:            "Vídeo gravado, aguardando o editor começar",
  em_edicao:          "Em edição, a editar ou voltou para ajustes/alterações",
  revisao_interna:    "Editado, aguardando aprovação interna da RCS (gestor revisa o trabalho de alguém mais novo)",
  aguardando_cliente: "Aprovado internamente pela RCS e enviado; aguardando aprovação do cliente",
  aprovado:           "Aprovado pelo cliente, pronto para agendar/postar",
  agendado:           "Agendado para publicação",
  postado:            "Publicado",
  outros:             "Não é etapa de vídeo (blog, arquivado, cancelado, referência etc.)"
};



const AI_MODEL = "claude-haiku-5-5";          // classificação de status
const AI_MODEL_ANALYSIS = "claude-sonnet-5-5"; // análise da semana
const MAP_SHEET_NAME = "Mapa de Status";
const CACHE_MINUTES = 15;

// ============================================================
// ROTEADOR
// ============================================================
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!p.action) return json(legacyData());           // painéis antigos
  return json(handle(p.action, p, p.pw));
}
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents || "{}"); } catch (err) { return json({ ok: false, error: "invalid body" }); }
  return json(handle(body.action, body, body.pw));
}
function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function legacyData() {
  try { return getAllClientsData(); }
  catch (error) { return { success: false, error: error.message, timestamp: new Date().toISOString() }; }
}
function handle(action, p, pw) {
  const expected = PropertiesService.getScriptProperties().getProperty("TEAM_PASSWORD");
  if (!expected) return { ok: false, code: "no_password", error: "Set TEAM_PASSWORD in the script properties." };
  if (String(pw || "") !== expected) return { ok: false, code: "bad_password", error: "Wrong password." };
  try {
    switch (action) {
      case "ping": return { ok: true };
      case "data": return { ok: true, data: getDataV3(p.refresh === "1" || p.refresh === true), tasks: listTasks(), ai: latestAI() };
      case "tasks": return { ok: true, tasks: listTasks(), ai: latestAI() };
      case "task_add": return { ok: true, task: addTask(p.task || {}) };
      case "task_update": return { ok: true, task: updateTask(p.id, p.patch || {}) };
      case "task_delete": deleteTask(p.id); return { ok: true };
      case "calendar": return { ok: true, calendar: readCalendar(p.client || "", p.refresh === true || p.refresh === "1") };
      case "cal_update": return { ok: true, ...calUpdate(p.client || "", p.row, p.patch || {}, p.expect || {}, !!p.dry) };
      case "cal_add": return { ok: true, ...calAdd(p.client || "", p.values || {}, !!p.dry) };
      case "payout": return { ok: true, payout: payoutData(p.refresh === true || p.refresh === "1") };
      case "payout_mark": return { ok: true, ...payoutMark(p.items || [], p.date || "", !!p.dry) };
      case "sheet_schema": return { ok: true, schema: sheetSchema(p.client || "") };
      case "task_reorder": return { ok: true, count: reorderTasks(p.ids || [], p.moved || "", p.patch || null) };
      case "tasks_import": return { ok: true, count: importTasks(p.tasks || []) };
      case "ai": return { ok: true, ai: runAnalysis(String(p.prompt || "")) };
      default: return { ok: false, error: "unknown action" };
    }
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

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
    return { key: x.c.key, name: x.c.name, spreadsheetId: x.c.spreadsheetId, sheetName: x.r.sheetName, gid: x.r.gid, hasDelivered: !!x.r.hasDelivered, rows: x.r.rows, scripts, error: null };
  });
  const out = { at: new Date().toISOString(), categories: CATEGORIES, statusMapUrl: getMapSpreadsheet().getUrl(), clients };
  const str = JSON.stringify(out);
  const size = 90000, n = Math.ceil(str.length / size), put = {};
  for (let i = 0; i < n; i++) put["v3_" + i] = str.slice(i * size, (i + 1) * size);
  try { cache.putAll(put, CACHE_MINUTES * 60); cache.put("v3_meta", n + "|" + out.at, CACHE_MINUTES * 60); } catch (e) {}
  return out;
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
  const txt = (row, c) => c >= 0 ? String(row[c] == null ? "" : row[c]).trim() : "";
  const rows = [];
  for (let i = h + 1; i < data.length; i++) {
    const r = data[i], j = i - h - 1;
    const statusRaw = txt(r, col.status);
    const title = txt(r, col.title) || txt(r, col.script).slice(0, 120);
    if (!statusRaw && !title) continue;
    rows.push({
      row: i + 1, date: col.date >= 0 ? fmt(r[col.date]) : "", delivery: col.delivery >= 0 ? fmt(r[col.delivery]) : "",
      delivered: col.delivered >= 0 ? fmt(r[col.delivered]) : "",
      statusRaw, title: title.slice(0, 160), category: txt(r, col.category), editor: txt(r, col.editor),
      raw: txt(r, col.raw).slice(0, 80), rawLink: links.raw ? links.raw[j] : "", editedLink: links.edited ? links.edited[j] : "", igLink: links.ig ? links.ig[j] : ""
    });
  }
  return { sheetName: sheet.getName(), gid: sheet.getSheetId(), hasDelivered: col.delivered >= 0, rows };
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

// ============================================================
// PLANILHA DE DADOS DO PAINEL (atividades e análises)
// ============================================================
// kind: "" = atividade; "melhoria" = melhoria de gestão/tec para consultar o time
// desc: descrição longa do cartão; prio: posição manual (menor = mais acima), definida ao arrastar
const TASK_COLS = ["id", "text", "owner", "client", "due", "status", "created", "meeting", "done_at", "updated", "kind", "desc", "prio"];
const TASK_KINDS = ["", "melhoria"];
function getDataSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty("PANEL_DATA_ID");
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create("RCS Command Center – Dados");
  const t = ss.getSheets()[0]; t.setName("Atividades");
  t.getRange(1, 1, 1, TASK_COLS.length).setValues([TASK_COLS]).setFontWeight("bold"); t.setFrozenRows(1);
  const a = ss.insertSheet("IA"); a.getRange(1, 1, 1, 2).setValues([["quando", "json"]]).setFontWeight("bold");
  props.setProperty("PANEL_DATA_ID", ss.getId());
  return ss;
}
function taskSheet() {
  const sh = getDataSpreadsheet().getSheetByName("Atividades");
  // colunas novas no fim: escreve os cabeçalhos que faltarem (linhas antigas ficam com o campo vazio)
  const head = sh.getRange(1, 1, 1, TASK_COLS.length).getValues()[0];
  if (head.some((h, i) => h !== TASK_COLS[i])) sh.getRange(1, 1, 1, TASK_COLS.length).setValues([TASK_COLS]).setFontWeight("bold");
  return sh;
}
function listTasks() {
  const sh = taskSheet(); const last = sh.getLastRow(); if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, TASK_COLS.length).getDisplayValues()
    .filter(r => r[0]).map(r => Object.fromEntries(TASK_COLS.map((k, i) => [k, r[i]])));
}
function cleanTask(t) {
  const out = {};
  ["text", "owner", "client", "due", "status", "meeting", "kind"].forEach(k => { if (t[k] != null) out[k] = String(t[k]).slice(0, 600); });
  if (t.desc != null) out.desc = String(t.desc).slice(0, 5000);
  if (t.prio != null) out.prio = /^-?\d+(\.\d+)?$/.test(String(t.prio)) ? String(t.prio) : "";
  if (out.kind != null && TASK_KINDS.indexOf(out.kind) < 0) out.kind = "";
  if (out.status && ["todo", "doing", "done"].indexOf(out.status) < 0) out.status = "todo";
  if (out.due && !/^\d{4}-\d{2}-\d{2}$/.test(out.due)) out.due = "";
  return out;
}
function withLock(fn) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function addTask(t) {
  return withLock(() => {
    const c = cleanTask(t); const now = String(Date.now());
    const task = { id: "t" + now + Math.floor(Math.random() * 1000), text: c.text || "", owner: c.owner || "", client: c.client || "", due: c.due || "",
      status: c.status || "todo", created: now, meeting: c.meeting || "", done_at: "", updated: now, kind: c.kind || "", desc: c.desc || "", prio: c.prio || "" };
    if (!task.text) throw new Error("Task without text");
    const sh = taskSheet(); sh.getRange(sh.getLastRow() + 1, 1, 1, TASK_COLS.length).setNumberFormat("@").setValues([TASK_COLS.map(k => task[k])]);
    return task;
  });
}
function findTaskRow(sh, id) {
  const last = sh.getLastRow(); if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getDisplayValues().map(r => r[0]);
  const i = ids.indexOf(String(id)); return i < 0 ? -1 : i + 2;
}
function updateTask(id, patch) {
  return withLock(() => {
    const sh = taskSheet(); const r = findTaskRow(sh, id); if (r < 0) throw new Error("Task not found");
    const row = sh.getRange(r, 1, 1, TASK_COLS.length).getDisplayValues()[0];
    const cur = Object.fromEntries(TASK_COLS.map((k, i) => [k, row[i]]));
    const c = cleanTask(patch); Object.assign(cur, c);
    if (c.status === "done" && !cur.done_at) cur.done_at = String(Date.now());
    if (c.status && c.status !== "done") cur.done_at = "";
    cur.updated = String(Date.now());
    sh.getRange(r, 1, 1, TASK_COLS.length).setNumberFormat("@").setValues([TASK_COLS.map(k => cur[k])]);
    return cur;
  });
}
function deleteTask(id) {
  withLock(() => { const sh = taskSheet(); const r = findTaskRow(sh, id); if (r > 0) sh.deleteRow(r); });
}
// Ordem manual: recebe os ids na ordem nova e grava prio = posição (só desses cartões).
// patch opcional ({owner} ou {client}) vale para o cartão arrastado para outra coluna.
function reorderTasks(ids, movedId, patch) {
  return withLock(() => {
    const sh = taskSheet(); const last = sh.getLastRow(); if (last < 2) return 0;
    const all = sh.getRange(2, 1, last - 1, TASK_COLS.length).getDisplayValues();
    const P = TASK_COLS.indexOf("prio"), U = TASK_COLS.indexOf("updated");
    const pos = {}; (ids || []).forEach((id, i) => { pos[String(id)] = i; });
    const c = patch ? cleanTask(patch) : {}; const allowed = ["owner", "client"];
    const now = String(Date.now()); let n = 0;
    all.forEach(row => {
      if (pos[row[0]] != null) { row[P] = String(pos[row[0]]); n++; }
      if (movedId && row[0] === String(movedId)) { allowed.forEach(k => { if (c[k] != null) row[TASK_COLS.indexOf(k)] = c[k]; }); row[U] = now; }
    });
    sh.getRange(2, 1, all.length, TASK_COLS.length).setNumberFormat("@").setValues(all);
    return n;
  });
}
function importTasks(tasks) {
  return withLock(() => {
    const sh = taskSheet(); const existing = listTasks().map(t => t.id);
    const rows = tasks.filter(t => t && t.id && existing.indexOf(String(t.id)) < 0).map(t => {
      const c = cleanTask(t); return [String(t.id), c.text || "", c.owner || "", c.client || "", c.due || "", c.status || "todo", String(t.created || Date.now()), c.meeting || "", String(t.done_at || ""), String(Date.now()), c.kind || "", c.desc || "", c.prio || ""];
    });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, TASK_COLS.length).setNumberFormat("@").setValues(rows);
    return rows.length;
  });
}

// ============================================================
// CALENDAR TAB: the client's content calendar from Aug 1 2026 on, in the dashboard's English standard.
// Columns follow the English sheets (Lakehouse, Miguel, OnPod, We Wrap It); Portuguese headers are mapped
// onto them. Email-marketing columns and Portuguese-only extras are left out. Statuses are mapped to the
// English list; statuses that carry an editor's name fall into the generic one (To edit / Edited / Change).
// ============================================================
const CAL_SINCE = new Date(2026, 7, 1);
const CAL_CLOSED = ["Posted", "Posted Trials", "Not posted", "Canceled"];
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
  "Approved - RCS", "Change", "Approved", "Scheduled", "Posted", "Posted Trials", "Not posted", "Canceled", "Not approved - Re make"];
function statusEn(raw) {
  const s = String(raw || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const same = STATUS_EN.find(x => x.toLowerCase() === s); if (same) return same;
  const rules = [
    [/^nao aprovado/, "Not approved - Re make"], [/^nao postado/, "Not posted"], [/^postado trials/, "Posted Trials"],
    [/^postado/, "Posted"], [/^agendado/, "Scheduled"], [/^cancelado/, "Canceled"], [/alteracao/, "Change"],
    [/^aprovado - rcs/, "Approved - RCS"], [/^aprovado - a gravar/, "To record"], [/editado e aprovado/, "Approved"],
    [/^aprovado$/, "Approved"], [/roteiro - a aprovar|script\/post pronto/, "Script - for approval"],
    [/^precisa criar|^blog criado/, "Need to create script"], [/^ideia/, "Idea"],
    [/editou|editado/, "Edited"], [/editar/, "To edit"], [/gravado/, "Recorded"]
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
  body.forEach((r, j) => {
    const v = calRowValues(ctx, r), l = {};
    if (!Object.keys(v).some(k => k !== "statusRaw" && v[k])) return;
    Object.keys(links).forEach(k => { if (links[k][j]) l[k] = links[k][j]; });
    const pd = parseDate(r[idx.posting]);
    if (pd && pd < CAL_SINCE) return;
    // no posting date: keep only the active backlog (old posted/canceled rows and rows without status stay out)
    if (!pd && (!v.status || CAL_CLOSED.indexOf(v.status) >= 0)) return;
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

// ── Editor payout ──
// A video goes into the next payout when it has an editor, a "Date it was delivered" and an empty "Editor Paym.",
// whatever month it belongs to. Marking as paid writes the payout date in "Editor Paym.". Counts only, never amounts.
const AFTER_EDIT_EN = ["Edited", "Approved - RCS", "Change", "Approved", "Scheduled", "Posted", "Posted Trials"];
function payoutData(refresh) {
  const cache = CacheService.getScriptCache();
  if (!refresh) { const hit = cache.get("payout1"); if (hit) return JSON.parse(hit); }
  const items = [], skipped = [];
  CLIENTS.forEach(client => {
    let ctx; try { ctx = calContext(client.key); } catch (e) { skipped.push({ key: client.key, why: String(e.message || e) }); return; }
    const need = ["editor", "delivered", "paid"].filter(k => ctx.idx[k] < 0);
    if (need.length) { skipped.push({ key: client.key, why: "no " + need.map(k => CAL_COLS.find(c => c.k === k).label).join(", ") + " column" }); return; }
    ctx.body.forEach((r, j) => {
      const v = calRowValues(ctx, r);
      if (!v.editor || v.status === "Canceled") return;
      const recent = [v.posting, v.delivered, v.paid].some(d => /^\d{4}-/.test(d || "") && d >= "2026-08-01") || (!v.posting && !v.delivered);
      if (!recent) return;
      const state = v.paid ? "paid" : v.delivered ? "topay" : AFTER_EDIT_EN.indexOf(v.status) >= 0 ? "nodate" : "";
      if (!state) return;
      items.push({ key: client.key, row: ctx.first + j, state, editor: v.editor, title: (v.type || v.category || v.script || "").slice(0, 120),
        posting: v.posting || "", delivered: v.delivered || "", paid: v.paid || "", status: v.status || "" });
    });
  });
  const out = { items, skipped, at: Date.now() };
  try { const txt = JSON.stringify(out); if (txt.length < 95000) cache.put("payout1", txt, 300); } catch (e) {}
  return out;
}
// Marks videos as paid on `date`. Each item carries what the panel saw (editor, delivered); a row that changed is skipped.
function payoutMark(items, date, dry) {
  const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) throw new Error("Invalid payout date");
  const when = new Date(+m[1], +m[2] - 1, +m[3]);
  return withLock(() => {
    const done = [], skipped = [], byKey = {};
    (items || []).forEach(it => { (byKey[it.key] = byKey[it.key] || []).push(it); });
    Object.keys(byKey).forEach(key => {
      const ctx = calContext(key);
      byKey[key].forEach(it => {
        const j = Number(it.row) - ctx.first; const r = ctx.body[j];
        if (!r) { skipped.push({ ...it, why: "row not found" }); return; }
        const v = calRowValues(ctx, r);
        if (v.paid) { skipped.push({ ...it, why: "already paid on " + v.paid }); return; }
        if (v.editor !== it.editor || v.delivered !== it.delivered) { skipped.push({ ...it, why: "row changed in the sheet" }); return; }
        if (!dry) ctx.sheet.getRange(Number(it.row), ctx.idx.paid + 1).setValue(when);
        done.push({ key, row: Number(it.row) });
      });
    });
    if (!dry) { SpreadsheetApp.flush(); CacheService.getScriptCache().removeAll(["payout1"].concat(Object.keys(byKey).map(k => "cal2_" + k))); }
    return { dry: !!dry, done, skipped };
  });
}

// ============================================================
// ESTRUTURA DAS PLANILHAS (só leitura): cabeçalhos, listas de opções e volume por cliente.
// Base para replicar o calendário de conteúdo dentro do painel. Não devolve valores das células.
// ============================================================
function sheetSchema(onlyKey) {
  const since = new Date(2026, 7, 1);
  return CLIENTS.filter(c => !onlyKey || c.key === onlyKey).map(client => {
    try {
      const ss = SpreadsheetApp.openById(client.spreadsheetId);
      const sheet = findContentCalendarSheet(ss, client.tabHints);
      if (!sheet) return { key: client.key, error: "aba não encontrada", tabs: ss.getSheets().map(s => s.getName()) };
      const lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
      const top = sheet.getRange(1, 1, Math.min(6, lastRow), lastCol).getValues();
      let h = top.findIndex(r => r.some(c => String(c).toLowerCase().trim() === "status")); if (h < 0) h = 0;
      const headers = top[h].map(String);
      const first = h + 2, n = Math.max(0, lastRow - h - 1);
      const body = n ? sheet.getRange(first, 1, n, lastCol) : null;
      const vals = body ? body.getValues() : [];
      const dv = n ? sheet.getRange(first, 1, Math.min(n, 60), lastCol).getDataValidations() : [];
      const fm = n ? sheet.getRange(first, 1, Math.min(n, 60), lastCol).getFormulas() : [];
      const head = headers.map(x => x.toLowerCase());
      const dateCol = head.findIndex(x => /(posting|post|publish).*date|data.*(postagem|publica)|^data$/.test(x));
      const filled = vals.filter(r => r.some(c => c !== "" && c !== false)).length;
      const recent = dateCol < 0 ? null : vals.filter(r => r[dateCol] instanceof Date && r[dateCol] >= since).length;
      const cols = headers.map((name, i) => {
        const rules = dv.map(r => r[i]).filter(Boolean);
        let kind = "", options = [];
        if (rules.length) {
          const r = rules[0], t = r.getCriteriaType(), args = r.getCriteriaValues();
          kind = String(t);
          if (t === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) options = (args[0] || []).slice(0, 40).map(String);
          if (t === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) options = ["(intervalo) " + args[0].getA1Notation()];
        }
        const types = {}; vals.slice(0, 200).forEach(r => { const v = r[i]; if (v === "" ) return; const k = v instanceof Date ? "data" : typeof v; types[k] = (types[k] || 0) + 1; });
        return { i, name, hidden: sheet.isColumnHiddenByUser(i + 1), width: sheet.getColumnWidth(i + 1), kind, options,
          formula: fm.some(r => r[i]), types, links: n ? 0 : 0 };
      });
      return { key: client.key, name: client.name, tab: sheet.getName(), headerRow: h + 1, frozen: sheet.getFrozenRows(), rows: filled,
        sinceAug: recent, cols, cf: sheet.getConditionalFormatRules().length, otherTabs: ss.getSheets().map(s => s.getName()).filter(x => x !== sheet.getName()) };
    } catch (e) { return { key: client.key, error: String(e.message || e) }; }
  });
}

// ============================================================
// ANÁLISE DA IA (prompt montado pelo painel)
// ============================================================
function latestAI() {
  const sh = getDataSpreadsheet().getSheetByName("IA"); const last = sh.getLastRow(); if (last < 2) return null;
  const r = sh.getRange(last, 1, 1, 2).getValues()[0];
  try { return { at: Number(r[0]), result: JSON.parse(r[1]) }; } catch (e) { return null; }
}
function callClaude(model, prompt, maxTokens) {
  const key = PropertiesService.getScriptProperties().getProperty("ANTHROPIC_API_KEY");
  if (!key) throw new Error("Set ANTHROPIC_API_KEY in the script properties.");
  const res = UrlFetchApp.fetch("https://api.anthropic.com/v1/messages", {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    payload: JSON.stringify({ model: model, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] })
  });
  if (res.getResponseCode() !== 200) throw new Error("AI answered " + res.getResponseCode() + ": " + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText()).content.map(c => c.text || "").join("");
}
function extractJson(text) {
  const t = String(text).replace(/```(json)?/g, "");
  return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
}
function runAnalysis(prompt) {
  if (!prompt || prompt.length > 200000) throw new Error("Invalid prompt");
  const text = callClaude(AI_MODEL_ANALYSIS, prompt + "\n\nIMPORTANTE: responda com JSON válido, sem comentários, sem texto fora do JSON, aspas duplas escapadas dentro dos textos.", 8000);
  let result;
  try { result = extractJson(text); }
  catch (e) {
    // conserta o JSON com uma segunda chamada curta
    const fixed = callClaude(AI_MODEL, "Corrija este conteúdo para ser um JSON válido, mantendo o mesmo texto e estrutura. Responda só com o JSON corrigido.\n\n" + text, 8000);
    result = extractJson(fixed);
  }
  const at = Date.now();
  getDataSpreadsheet().getSheetByName("IA").appendRow([at, JSON.stringify(result)]);
  return { at, result };
}

// Rodar uma vez no editor depois de colar esta versão: cria a planilha de dados e testa a leitura
function setupV3() {
  const ss = getDataSpreadsheet();
  const d = getDataV3(true);
  Logger.log("Planilha de dados: " + ss.getUrl());
  Logger.log("Clientes lidos: " + d.clients.map(c => c.name + "=" + c.rows.length + (c.error ? " (" + c.error + ")" : "")).join(", "));
}

// ============================================================
// LEITURA DE TODAS AS PLANILHAS
// ============================================================
function getAllClientsData() {
  const timestamp = new Date().toISOString();
  const errors = [];
  const raws = [];

  // 1ª passada: lê as linhas cruas de todas as planilhas
  for (const client of CLIENTS) {
    try {
      raws.push({ client, raw: readClientSheet(client) });
    } catch (error) {
      errors.push({ client: client.name, error: error.message });
      raws.push({ client, error: error.message });
    }
  }

  // 2ª: status nunca vistos -> IA (ou regras) -> grava no Mapa de Status
  const statusMap = loadStatusMap();
  const unknown = {};
  for (const r of raws) {
    if (!r.raw) continue;
    for (const p of r.raw.posts) {
      const key = statusKey(p.statusRaw);
      if (statusMap[key] || unknown[key]) {
        if (unknown[key] && unknown[key].examples.length < 3 && p.title) unknown[key].examples.push(p.title.slice(0, 80));
        continue;
      }
      unknown[key] = { status: p.statusRaw, client: r.client.name, examples: p.title ? [p.title.slice(0, 80)] : [] };
    }
  }
  let aiInfo = null;
  if (Object.keys(unknown).length) {
    aiInfo = registerNewStatuses(Object.values(unknown), statusMap);
  }

  // 3ª: classifica e calcula métricas
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const clientsData = raws.map(r => {
    if (!r.raw) return createEmptyClientData(r.client, r.error);
    const posts = r.raw.posts.map(p => {
      const entry = statusMap[statusKey(p.statusRaw)];
      p.status = entry ? entry.categoria : ruleCategory(p.statusRaw);
      return p;
    });
    const metrics = calculateMetrics(posts, today);
    return {
      name: r.client.name,
      handle: r.client.handle,
      spreadsheetId: r.client.spreadsheetId,
      sheetName: r.raw.sheetName,
      totalRows: posts.length,
      metrics: metrics,
      recentPosts: getRecentPosts(posts, today, 7),
      statusBreakdown: posts.reduce((acc, p) => { const k = p.statusRaw + " → " + p.status; acc[k] = (acc[k] || 0) + 1; return acc; }, {}),
      pendingPosts: posts.filter(p => p.status !== "postado").map(p => ({ row: p.row, date: p.date, statusRaw: p.statusRaw, status: p.status, title: p.title, editor: p.editor })),
      hasData: posts.length > 0,
      error: null
    };
  });

  return {
    success: true,
    timestamp: timestamp,
    categories: CATEGORIES,
    statusMapUrl: getMapSpreadsheet().getUrl(),
    ai: aiInfo,
    clients: clientsData,
    errors: errors.length > 0 ? errors : null
  };
}

// ============================================================
// LEITURA DE UMA PLANILHA DE CLIENTE (linhas cruas)
// ============================================================
function readClientSheet(client) {
  const ss = SpreadsheetApp.openById(client.spreadsheetId);
  const tz = ss.getSpreadsheetTimeZone();
  const sheet = findContentCalendarSheet(ss, client.tabHints);
  if (!sheet) {
    throw new Error(`Aba do calendário de conteúdo não encontrada. Abas disponíveis: ${ss.getSheets().map(s => s.getName()).join(', ')}`);
  }
  const sheetName = sheet.getName();
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return { sheetName, posts: [] };

  const { headerRow, dateCol, statusCol, titleCols, editorCol } = detectColumns(data);
  if (statusCol === -1) throw new Error(`Coluna 'Status' não encontrada na aba '${sheetName}'`);

  const posts = [];
  for (let i = headerRow + 1; i < data.length; i++) {
    const row = data[i];
    const statusRaw = String(row[statusCol] || "").trim();
    if (!statusRaw) continue;

    let postDateStr = null;
    if (dateCol !== -1 && row[dateCol]) {
      const postDate = parseDate(row[dateCol]);
      if (postDate) postDateStr = formatDate(postDate, tz);
    }
    let title = "";
    for (const c of titleCols) {
      const t = String(row[c] || "").trim();
      if (t) { title = t; break; }
    }
    posts.push({
      row: i + 1,
      date: postDateStr,
      statusRaw: statusRaw,
      title: title,
      editor: editorCol !== -1 ? String(row[editorCol] || "").trim() : ""
    });
  }
  return { sheetName, posts };
}

// ============================================================
// MAPA DE STATUS (planilha editável) + IA
// ============================================================
function statusKey(s) {
  return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function getMapSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty("STATUS_MAP_ID");
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) {}
  }
  const ss = SpreadsheetApp.create("RCS Painel – Mapa de Status");
  const sh = ss.getSheets()[0];
  sh.setName(MAP_SHEET_NAME);
  sh.getRange(1, 1, 1, 6).setValues([["Status (como está na planilha)", "Categoria", "Origem", "Cliente", "Visto pela 1ª vez", "Motivo"]])
    .setFontWeight("bold").setBackground("#fde68a");
  sh.setFrozenRows(1);
  sh.setColumnWidth(1, 260); sh.setColumnWidth(2, 170); sh.setColumnWidth(6, 420);
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(CATEGORIES), true).build();
  sh.getRange("B2:B1000").setDataValidation(rule);

  const leg = ss.insertSheet("Categorias");
  leg.getRange(1, 1, 1, 2).setValues([["Categoria", "Significado"]]).setFontWeight("bold").setBackground("#fde68a");
  leg.getRange(2, 1, Object.keys(CATEGORIES).length, 2).setValues(Object.entries(CATEGORIES));
  leg.setColumnWidth(1, 170); leg.setColumnWidth(2, 600);
  leg.getRange(Object.keys(CATEGORIES).length + 3, 1).setValue(
    "Para corrigir uma classificação, mude a coluna Categoria na aba 'Mapa de Status' e escreva 'manual' em Origem. O painel usa este mapa na próxima atualização.");

  props.setProperty("STATUS_MAP_ID", ss.getId());
  return ss;
}

function loadStatusMap() {
  const sh = getMapSpreadsheet().getSheetByName(MAP_SHEET_NAME);
  const map = {};
  const last = sh.getLastRow();
  if (last < 2) return map;
  const rows = sh.getRange(2, 1, last - 1, 2).getValues();
  for (const [status, cat] of rows) {
    const c = String(cat || "").trim();
    if (status && CATEGORIES[c]) map[statusKey(status)] = { categoria: c };
  }
  return map;
}

function registerNewStatuses(items, statusMap) {
  let ai = {};
  let info = { used: false, count: items.length };
  try {
    ai = classifyWithAI(items);
    info.used = Object.keys(ai).length > 0;
  } catch (e) {
    info.error = e.message;
  }
  const now = Utilities.formatDate(new Date(), "America/Sao_Paulo", "dd/MM/yyyy HH:mm");
  const rows = items.map(it => {
    const r = ai[it.status];
    const fromAI = r && CATEGORIES[r.categoria];
    const cat = fromAI ? r.categoria : ruleCategory(it.status);
    statusMap[statusKey(it.status)] = { categoria: cat };
    return [it.status, cat, fromAI ? "IA" : "regra (sem IA)", it.client, now, fromAI ? (r.motivo || "") : ""];
  });
  const lock = LockService.getScriptLock();
  if (lock.tryLock(15000)) {
    try {
      const sh = getMapSpreadsheet().getSheetByName(MAP_SHEET_NAME);
      const existing = loadStatusMap();
      const fresh = rows.filter(r => !existing[statusKey(r[0])]);
      if (fresh.length) sh.getRange(sh.getLastRow() + 1, 1, fresh.length, 6).setValues(fresh);
    } finally {
      lock.releaseLock();
    }
  }
  return info;
}

function classifyWithAI(items) {
  const key = PropertiesService.getScriptProperties().getProperty("ANTHROPIC_API_KEY");
  if (!key) return {};

  const prompt =
`Você classifica status de planilhas de produção de vídeos de uma agência de conteúdo (RCS).
Cada cliente tem uma planilha própria, com status escritos de formas diferentes (português e inglês).

Fluxo da agência: ideia → roteiro (escrito e aprovado) → gravação → edição → revisão interna da RCS
(quando o vídeo foi feito por alguém mais novo, um gestor aprova antes) → envio ao cliente → aprovação do
cliente → agendamento → postagem. "Aprovado - RCS" / "Approved - RCS" significa aprovado internamente e
aguardando o cliente. "Aprovado"/"Approved" sem RCS significa aprovado pelo cliente. Pedidos de
alteração ("Change", "Ajustes") voltam para edição.

Categorias possíveis:
${Object.entries(CATEGORIES).map(([k, v]) => `- ${k}: ${v}`).join("\n")}

Status para classificar (com cliente e exemplos de títulos):
${items.map(it => `- "${it.status}" (cliente: ${it.client}${it.examples.length ? "; ex.: " + it.examples.join(" | ") : ""})`).join("\n")}

Responda SOMENTE com um JSON no formato:
{"<status exatamente como recebido>": {"categoria": "<uma das categorias>", "motivo": "<frase curta>"}}`;

  const res = UrlFetchApp.fetch("https://api.anthropic.com/v1/messages", {
    method: "post",
    contentType: "application/json",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    payload: JSON.stringify({ model: AI_MODEL, max_tokens: 4000, messages: [{ role: "user", content: prompt }] }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error("AI answered " + res.getResponseCode() + ": " + res.getContentText().slice(0, 200));
  const text = JSON.parse(res.getContentText()).content.map(c => c.text || "").join("");
  return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
}

// Reenvia para a IA tudo que foi classificado só por regra (rodar após configurar a chave)
function reclassificarComIA() {
  const sh = getMapSpreadsheet().getSheetByName(MAP_SHEET_NAME);
  const last = sh.getLastRow();
  if (last < 2) return "Mapa vazio";
  const values = sh.getRange(2, 1, last - 1, 6).getValues();
  const items = values.filter(r => String(r[2]).indexOf("regra") === 0)
    .map(r => ({ status: String(r[0]), client: String(r[3]), examples: [] }));
  if (!items.length) return "Nada para reclassificar";
  const ai = classifyWithAI(items);
  let n = 0;
  values.forEach((r, i) => {
    const a = ai[String(r[0])];
    if (String(r[2]).indexOf("regra") === 0 && a && CATEGORIES[a.categoria]) {
      sh.getRange(i + 2, 2, 1, 1).setValue(a.categoria);
      sh.getRange(i + 2, 3, 1, 1).setValue("IA");
      sh.getRange(i + 2, 6, 1, 1).setValue(a.motivo || "");
      n++;
    }
  });
  return n + " status reclassificados pela IA";
}

// Rodar uma vez no editor: cria o Mapa de Status e autoriza os acessos
function setup() {
  const r = getAllClientsData();
  Logger.log("Mapa de Status: " + r.statusMapUrl);
  Logger.log("IA: " + JSON.stringify(r.ai));
  return r.statusMapUrl;
}

// Classificação por regras (usada quando não há IA ou como reserva)
function ruleCategory(statusRaw) {
  const s = statusKey(statusRaw);
  const has = (...w) => w.some(x => s.includes(x));
  if (has("postado", "posted", "publicado")) return "postado";
  if (has("agendado", "scheduled")) return "agendado";
  if (has("aprovado", "approved") && has("rcs", "interno")) return "aguardando_cliente";
  if (has("enviado", "sent to client", "aguardando cliente")) return "aguardando_cliente";
  if (has("aprovado", "approved") && has("gravar", "record")) return "a_gravar";
  if (has("a gravar", "to record")) return "a_gravar";
  if (has("roteiro", "script")) return "roteiro";
  if (has("a aprovar", "to approve", "review", "revis")) return "revisao_interna";
  if (has("aprovado", "approved")) return "aprovado";
  if (s === "editado" || s === "edited") return "revisao_interna";
  if (has("edi", "edit", "change", "ajuste", "altera")) return "em_edicao";
  if (has("gravado", "filmado", "recorded", "filmed")) return "filmado";
  if (has("ideia", "idea")) return "ideia";
  return "outros";
}

// ============================================================
// ENCONTRAR ABA DO CALENDÁRIO DE CONTEÚDO
// ============================================================
function findContentCalendarSheet(ss, hints) {
  const isOld = (n) => /antigo|old|copy of|c[oó]pia|backup/i.test(n);
  const sheets = ss.getSheets().filter(s => !isOld(s.getName()));

  for (const hint of hints) {
    for (const sheet of sheets) {
      if (sheet.getName().trim().toLowerCase() === hint.toLowerCase() && hasStatusColumn(sheet)) return sheet;
    }
  }
  for (const hint of hints) {
    for (const sheet of sheets) {
      if (sheet.getName().toLowerCase().includes(hint.toLowerCase()) && hasStatusColumn(sheet)) return sheet;
    }
  }
  for (const sheet of sheets) {
    const name = sheet.getName();
    if (/Settings|Tracker|Goals|Pilares|Infos|Monthly|Anual|Testes/.test(name)) continue;
    if (hasStatusColumn(sheet)) return sheet;
  }
  return null;
}

function hasStatusColumn(sheet) {
  try {
    const firstRows = sheet.getRange(1, 1, Math.min(5, sheet.getLastRow()), sheet.getLastColumn()).getValues();
    for (const row of firstRows) for (const cell of row) if (String(cell).toLowerCase().trim() === "status") return true;
  } catch (e) {}
  return false;
}

// ============================================================
// DETECTAR COLUNAS DA PLANILHA
// ============================================================
function detectColumns(data) {
  let headerRow = -1, dateCol = -1, statusCol = -1, editorCol = -1;
  let titleCands = [];
  const titlePriority = ["conteúdo/ script", "conteúdo/script", "conteudo/script", "script", "roteiro", "título", "titulo", "title", "content", "conteúdo", "tipo de post", "type of post"];

  for (let i = 0; i < Math.min(5, data.length); i++) {
    const row = data[i];
    if (!row.some(c => String(c).toLowerCase().trim() === "status")) continue;
    headerRow = i;
    for (let j = 0; j < row.length; j++) {
      const cell = String(row[j]).toLowerCase().trim();
      if (cell === "status" && statusCol === -1) statusCol = j;
      else if (["posting date", "data de postagem", "data de publicação", "data"].includes(cell) && dateCol === -1) dateCol = j;
      else if (cell === "editor" && editorCol === -1) editorCol = j;
      const p = titlePriority.indexOf(cell);
      if (p !== -1) titleCands.push({ j, p });
    }
    break;
  }
  const titleCols = titleCands.sort((a, b) => a.p - b.p).map(x => x.j);
  return { headerRow, dateCol, statusCol, titleCols, editorCol };
}

// ============================================================
// MÉTRICAS
// ============================================================
function calculateMetrics(posts, today) {
  const thisMonth = today.getMonth();
  const thisYear = today.getFullYear();
  const metrics = { total: posts.length, thisMonth: { total: 0, postado: 0 } };
  for (const k of Object.keys(CATEGORIES)) metrics[k] = 0;

  for (const post of posts) {
    const cat = CATEGORIES[post.status] ? post.status : "outros";
    metrics[cat]++;
    if (post.date) {
      const parts = post.date.split('/');
      if (parseInt(parts[1]) - 1 === thisMonth && parseInt(parts[2]) === thisYear) {
        metrics.thisMonth.total++;
        if (cat === "postado") metrics.thisMonth.postado++;
      }
    }
  }
  metrics.percentPostado = metrics.total > 0 ? Math.round((metrics.postado / metrics.total) * 100) : 0;
  metrics.filaEdicao = metrics.em_edicao + metrics.filmado;
  return metrics;
}

// ============================================================
// HELPERS
// ============================================================
function parseDate(value) {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const parts = String(value).trim().split('/');
  if (parts.length === 3) {
    const d = parseInt(parts[0]), m = parseInt(parts[1]) - 1, y = parseInt(parts[2]);
    if (!isNaN(d) && !isNaN(m) && !isNaN(y)) return new Date(y, m, d, 12);
  }
  const parsed = new Date(String(value));
  return isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(date, tz) {
  if (!date) return null;
  return Utilities.formatDate(date, tz || Session.getScriptTimeZone(), "dd/MM/yyyy");
}

function getRecentPosts(posts, today, days) {
  const startDate = new Date(today); startDate.setDate(startDate.getDate() - days);
  const endDate = new Date(today); endDate.setDate(endDate.getDate() + days);
  return posts.filter(p => {
    if (!p.date) return false;
    const pt = p.date.split('/');
    const d = new Date(parseInt(pt[2]), parseInt(pt[1]) - 1, parseInt(pt[0]));
    return d >= startDate && d <= endDate;
  }).map(p => ({ row: p.row, date: p.date, status: p.status, statusRaw: p.statusRaw, title: p.title, editor: p.editor }));
}

function createEmptyClientData(client, errorMsg) {
  const metrics = { total: 0, thisMonth: { total: 0, postado: 0 }, percentPostado: 0, filaEdicao: 0 };
  for (const k of Object.keys(CATEGORIES)) metrics[k] = 0;
  return {
    name: client.name, handle: client.handle, spreadsheetId: client.spreadsheetId,
    sheetName: null, totalRows: 0, metrics, recentPosts: [], statusBreakdown: {}, pendingPosts: [],
    hasData: false, error: errorMsg
  };
}


// Importação única das atividades da reunião de 04/12 (pode apagar depois)
function importarAtividadesIniciais() {
  const n = importTasks([{"id": "r00", "text": "Rever vídeos editados e aprovar", "owner": "Let", "client": "DZAP", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000000}, {"id": "r01", "text": "Rever carrosséis da Black", "owner": "Let", "client": "DZAP", "due": "2026-12-04", "status": "todo", "meeting": "2026-12-04", "created": 1796400000001}, {"id": "r02", "text": "Atualizar número de vendas da Black (13 em 04/12)", "owner": "Leo", "client": "DZAP", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000002}, {"id": "r03", "text": "Agendar carrosséis e posts da próxima semana", "owner": "Mony", "client": "DZAP", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000003}, {"id": "r04", "text": "Não editar mais de 10 vídeos para TCF", "owner": "Mony", "client": "DZAP", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000004}, {"id": "r05", "text": "Editar vídeo do Christmas Market", "owner": "Let", "client": "LeticiainOttawa", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000005}, {"id": "r06", "text": "Rever 5 vídeos que foram alterados e editados", "owner": "Let", "client": "MB Tax", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000006}, {"id": "r07", "text": "Receber da Gabi o calendário anual aprovado", "owner": "Mony", "client": "MB Tax", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000007}, {"id": "r08", "text": "Pensar em como aumentar leads (freebies etc.)", "owner": "Mony", "client": "MB Tax", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000008}, {"id": "r09", "text": "Conteúdos até janeiro: aprovados por todos", "owner": "Mony", "client": "MB Tax", "due": "2027-01-06", "status": "todo", "meeting": "2026-12-04", "created": 1796400000009}, {"id": "r10", "text": "Conteúdos até janeiro: aprovados pela RCS", "owner": "Mony", "client": "MB Tax", "due": "2027-01-18", "status": "todo", "meeting": "2026-12-04", "created": 1796400000010}, {"id": "r11", "text": "Conteúdos até janeiro: editados", "owner": "Mony", "client": "MB Tax", "due": "2027-01-27", "status": "todo", "meeting": "2026-12-04", "created": 1796400000011}, {"id": "r12", "text": "Conteúdos até janeiro: gravados", "owner": "Mony", "client": "MB Tax", "due": "2027-03-08", "status": "todo", "meeting": "2026-12-04", "created": 1796400000012}, {"id": "r13", "text": "Rever vídeos editados na planilha", "owner": "Let", "client": "We Wrap It", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000013}, {"id": "r14", "text": "Revisar o doc do plano de conteúdo", "owner": "Let", "client": "We Wrap It", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000014}, {"id": "r15", "text": "Falar com Oussama sobre o plano de gravação", "owner": "Let", "client": "We Wrap It", "due": "2026-12-04", "status": "todo", "meeting": "2026-12-04", "created": 1796400000015}, {"id": "r16", "text": "Ajudar a Mony com o final do carrossel CTA", "owner": "Leo", "client": "We Wrap It", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000016}, {"id": "r17", "text": "Organizar roteiros de dezembro", "owner": "Mony", "client": "We Wrap It", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000017}, {"id": "r18", "text": "Gravações do Miguel em 12/12 e 18/12", "owner": "Let", "client": "Agent Miguel", "due": "2026-12-12", "status": "todo", "meeting": "2026-12-04", "created": 1796400000018}, {"id": "r19", "text": "Treinar Flávia para criar novos roteiros (Miguel, Lakehouse, OnPod)", "owner": "Let", "client": "Geral", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000019}, {"id": "r20", "text": "Ajustar acesso ao IG do Miguel", "owner": "Let", "client": "Agent Miguel", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000020}, {"id": "r21", "text": "Atualizar planilha: sequência de posts, datas de publicação e status", "owner": "Flávia", "client": "Agent Miguel", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000021}, {"id": "r22", "text": "Ver conteúdos gravados para criar novos", "owner": "Flávia", "client": "Agent Miguel", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000022}, {"id": "r23", "text": "Sinalizar ao Leo quando fechar os 10 vídeos", "owner": "Flávia", "client": "Agent Miguel", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000023}, {"id": "r24", "text": "Relatório de métricas", "owner": "Flávia", "client": "Agent Miguel", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000024}, {"id": "r25", "text": "Falar com a Lakehouse sobre a entrega dos vídeos no Brasil", "owner": "Let", "client": "Lakehouse", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000025}, {"id": "r26", "text": "Enviar as modificações para os editores", "owner": "Flávia", "client": "Lakehouse", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000026}, {"id": "r27", "text": "Testar entrega de vídeos no Canadá via VPN", "owner": "Flávia", "client": "Lakehouse", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000027}, {"id": "r28", "text": "Sinalizar ao Leo quando fechar os 12 vídeos", "owner": "Flávia", "client": "Lakehouse", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000028}, {"id": "r29", "text": "Relatório de métricas", "owner": "Flávia", "client": "Lakehouse", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000029}, {"id": "r30", "text": "Conversar com Jeremy sobre quem vai gravar os próximos vídeos", "owner": "Let", "client": "OnPod", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000030}, {"id": "r31", "text": "Planejar oferta de ads", "owner": "Leo", "client": "OnPod", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000031}, {"id": "r32", "text": "Sinalizar ao Leo quando fechar os vídeos", "owner": "Flávia", "client": "OnPod", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000032}, {"id": "r33", "text": "Organizar planilha da OnPod", "owner": "Flávia", "client": "OnPod", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000033}, {"id": "r34", "text": "Relatório de métricas", "owner": "Flávia", "client": "OnPod", "due": "", "status": "todo", "meeting": "2026-12-04", "created": 1796400000034}]);
  Logger.log(n + ' atividades importadas');
}
