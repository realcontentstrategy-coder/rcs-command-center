// ============================================================
// PLANILHA DE DADOS DO PAINEL (atividades e análises)
// ============================================================
// kind: "" = atividade; "melhoria" = melhoria de gestão/tec para consultar o time
// desc: descrição longa do cartão; prio: posição manual (menor = mais acima), definida ao arrastar
const TASK_COLS = ["id", "text", "owner", "client", "due", "status", "created", "meeting", "done_at", "updated", "kind", "desc", "prio", "area", "start"];
const TASK_KINDS = ["", "melhoria"];
// area of the company the card belongs to (filter on the board); "melhoria" cards count as "process"
const TASK_AREAS = ["", "production", "clients", "process", "sales", "admin"];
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
  ["text", "owner", "client", "due", "status", "meeting", "kind", "area", "start"].forEach(k => { if (t[k] != null) out[k] = String(t[k]).slice(0, 600); });
  if (t.desc != null) out.desc = String(t.desc).slice(0, 5000);
  if (t.prio != null) out.prio = /^-?\d+(\.\d+)?$/.test(String(t.prio)) ? String(t.prio) : "";
  if (out.kind != null && TASK_KINDS.indexOf(out.kind) < 0) out.kind = "";
  if (out.status && ["todo", "doing", "done"].indexOf(out.status) < 0) out.status = "todo";
  if (out.due && !/^\d{4}-\d{2}-\d{2}$/.test(out.due)) out.due = "";
  if (out.start && !/^\d{4}-\d{2}-\d{2}$/.test(out.start)) out.start = "";
  if (out.area != null && TASK_AREAS.indexOf(out.area) < 0) out.area = "";
  return out;
}
function withLock(fn) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function addTask(t) { return withLock(() => appendTask(t)); }
// call inside withLock. area/start were missing here, so cards added in the panel lost their area.
function appendTask(t) {
  const c = cleanTask(t); const now = String(Date.now());
  const task = { id: "t" + now + Math.floor(Math.random() * 1000), text: c.text || "", owner: c.owner || "", client: c.client || "", due: c.due || "",
    status: c.status || "todo", created: now, meeting: c.meeting || "", done_at: "", updated: now, kind: c.kind || "", desc: c.desc || "", prio: c.prio || "",
    area: c.area || "", start: c.start || "" };
  if (!task.text) throw new Error("Task without text");
  const sh = taskSheet(); sh.getRange(sh.getLastRow() + 1, 1, 1, TASK_COLS.length).setNumberFormat("@").setValues([TASK_COLS.map(k => task[k])]);
  return task;
}
// Automatic task (e.g. "Scripts ahead under 2 weeks"): adds it only if the same client has no open task whose text starts
// with `match`, nor one closed in the last `quietDays` days. Under the lock, so two people opening the panel don't duplicate it.
function ensureTask(t, match, quietDays) {
  return withLock(() => {
    const m = String(match || "").trim(); if (!m) throw new Error("ensure without match");
    const since = Date.now() - (Number(quietDays) || 0) * 86400000;
    const hit = listTasks().find(x => x.client === String(t.client || "") && String(x.text).indexOf(m) === 0 &&
      (x.status !== "done" || Number(x.done_at) > since));
    return hit ? { task: hit, existed: true } : { task: appendTask(t), existed: false };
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
      const c = cleanTask(t); return [String(t.id), c.text || "", c.owner || "", c.client || "", c.due || "", c.status || "todo", String(t.created || Date.now()), c.meeting || "", String(t.done_at || ""), String(Date.now()), c.kind || "", c.desc || "", c.prio || "", c.area || "", c.start || ""];
    });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, TASK_COLS.length).setNumberFormat("@").setValues(rows);
    return rows.length;
  });
}

