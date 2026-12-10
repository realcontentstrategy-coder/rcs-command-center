// ============================================================
// ONBOARDING (roadmap step 8) — four tabs in the panel's data spreadsheet:
//   "Onb perguntas"  the form's questions (editable by admin; seeded from ONB_SEED)
//   "Onb respostas"  one row per client and question (the source for the research and Bible prompts later)
//   "Onb links"      one secret link per client (token), until individual logins (step 11)
//   "Onb checklist"  one row per client and item, with date and link
// Answers to "admin only" questions (money: prices, revenue, average client value) never reach the team.
// The client's page (form.html) calls form_get / form_save with the token only: see handlePublic.
// ============================================================
const ONB_Q_COLS = ["id", "section", "order", "text", "type", "options", "admin_only", "active", "updated"];
const ONB_A_COLS = ["key", "qid", "answer", "updated", "by"];
const ONB_L_COLS = ["key", "name", "token", "active", "created", "submitted", "opened"];
const ONB_C_COLS = ["key", "item", "date", "link", "note", "updated"];
const ONB_TYPES = ["short", "long", "single", "multi"];
const ONB_ITEMS = ["research", "form_sent", "folder", "access", "bible", "scripts", "first_recording"];
function onbSheet(name, cols, seed) {
  const ss = getDataSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name); sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight("bold"); sh.setFrozenRows(1);
    if (seed && seed.length) sh.getRange(2, 1, seed.length, cols.length).setNumberFormat("@").setValues(seed);
  }
  return sh;
}
function onbRows(sh, cols) {
  const last = sh.getLastRow(); if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, cols.length).getDisplayValues().filter(r => r[0])
    .map((r, i) => { const o = { _row: i + 2 }; cols.forEach((k, j) => o[k] = String(r[j] || "")); return o; });
}
const onbQSheet = () => onbSheet("Onb perguntas", ONB_Q_COLS, ONB_SEED.map(r => [r[0], r[1], String(r[2]), r[3], r[4], r[5], r[6], "yes", ""]));
const onbASheet = () => onbSheet("Onb respostas", ONB_A_COLS);
const onbLSheet = () => onbSheet("Onb links", ONB_L_COLS);
const onbCSheet = () => onbSheet("Onb checklist", ONB_C_COLS);
function onbQuestions(all) {
  return onbRows(onbQSheet(), ONB_Q_COLS).map(q => ({ id: q.id, section: q.section, order: Number(q.order) || 0, text: q.text, type: q.type,
    options: q.options ? q.options.split("|").map(s => s.trim()).filter(Boolean) : [], admin: q.admin_only === "yes", active: q.active !== "no" }))
    .filter(q => all || q.active).sort((a, b) => a.order - b.order);
}
function onbKey(k) { const s = String(k || "").trim(); if (!/^[a-z0-9-]{2,30}$/.test(s)) throw new Error("Invalid client key"); return s; }

// ── team (team password) ──
// overview of every client in onboarding: link state (never the token), answers count, checklist
function onbOverview() {
  const links = onbRows(onbLSheet(), ONB_L_COLS), answers = onbRows(onbASheet(), ONB_A_COLS), checks = onbRows(onbCSheet(), ONB_C_COLS);
  const qn = onbQuestions(false).length, keys = {};
  links.forEach(l => keys[l.key] = { key: l.key, name: l.name, link: { active: l.active === "yes", created: l.created, submitted: l.submitted, opened: l.opened } });
  answers.forEach(a => { (keys[a.key] = keys[a.key] || { key: a.key }); keys[a.key].answered = (keys[a.key].answered || 0) + (a.answer ? 1 : 0); });
  checks.forEach(c => { (keys[c.key] = keys[c.key] || { key: c.key }); (keys[c.key].checks = keys[c.key].checks || {})[c.item] = { date: c.date, link: c.link, note: c.note }; });
  return { questions: qn, clients: Object.values(keys) };
}
function onbAnswers(key, admin) {
  const k = onbKey(key), qs = onbQuestions(true), adminQ = {}; qs.forEach(q => adminQ[q.id] = q.admin);
  const ans = {}; onbRows(onbASheet(), ONB_A_COLS).forEach(a => { if (a.key !== k) return; if (adminQ[a.qid] && !admin) return; ans[a.qid] = { answer: a.answer, updated: a.updated, by: a.by }; });
  return { questions: qs.map(q => admin || !q.admin ? q : { ...q, hidden: true }), answers: ans };
}
function onbCheck(key, item, date, link, note) {
  const k = onbKey(key); if (ONB_ITEMS.indexOf(item) < 0) throw new Error("Unknown item");
  const d = String(date || "").trim(); if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error("Date as YYYY-MM-DD");
  const l = String(link || "").trim(); if (l && !/^https:\/\//.test(l)) throw new Error("Links start with https://");
  return withLock(() => {
    const sh = onbCSheet(), rows = onbRows(sh, ONB_C_COLS), hit = rows.find(r => r.key === k && r.item === item);
    const row = [k, item, d, l, String(note || "").slice(0, 300), new Date().toISOString()];
    (hit ? sh.getRange(hit._row, 1, 1, ONB_C_COLS.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, ONB_C_COLS.length)).setNumberFormat("@").setValues([row]);
    return { item, date: d, link: l, note: row[4] };
  });
}
// ── admin ──
function onbLink(key, name, mode) {   // mode: "new" (creates or replaces the token), "off", "on"
  const k = onbKey(key);
  return withLock(() => {
    const sh = onbLSheet(), hit = onbRows(sh, ONB_L_COLS).find(r => r.key === k);
    const token = mode === "new" || !hit ? (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "") : hit.token;
    const row = [k, String(name || (hit && hit.name) || k).slice(0, 80), token, mode === "off" ? "no" : "yes",
      mode === "new" || !hit ? new Date().toISOString() : hit.created, hit ? hit.submitted : "", hit ? hit.opened : ""];
    (hit ? sh.getRange(hit._row, 1, 1, ONB_L_COLS.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, ONB_L_COLS.length)).setNumberFormat("@").setValues([row]);
    return { key: k, token, active: row[3] === "yes" };
  });
}
function onbLinkToken(key) { const hit = onbRows(onbLSheet(), ONB_L_COLS).find(r => r.key === onbKey(key)); return hit ? { token: hit.token, active: hit.active === "yes" } : null; }
function onbQuestionSave(q) {
  const text = String(q.text || "").trim(); if (!text) throw new Error("Question text is required");
  const type = ONB_TYPES.indexOf(q.type) >= 0 ? q.type : "long";
  const opts = (Array.isArray(q.options) ? q.options : String(q.options || "").split(/\n|\|/)).map(s => String(s).trim()).filter(Boolean);
  if ((type === "single" || type === "multi") && opts.length < 2) throw new Error("Choice questions need at least 2 options");
  return withLock(() => {
    const sh = onbQSheet(), rows = onbRows(sh, ONB_Q_COLS), hit = q.id && rows.find(r => r.id === q.id);
    const id = hit ? hit.id : "q" + Date.now().toString(36);
    const order = q.order != null && q.order !== "" ? Number(q.order) : (hit ? Number(hit.order) : Math.max(0, ...rows.map(r => Number(r.order) || 0)) + 1);
    const row = [id, String(q.section || "").trim().slice(0, 80), String(order), text.slice(0, 500), type, opts.join(" | "), q.admin ? "yes" : "", q.active === false ? "no" : "yes", new Date().toISOString()];
    (hit ? sh.getRange(hit._row, 1, 1, ONB_Q_COLS.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, ONB_Q_COLS.length)).setNumberFormat("@").setValues([row]);
    return onbQuestions(true).find(x => x.id === id);
  });
}
// ── public: the client's page, with the secret token only ──
function onbByToken(t) {
  const tok = String(t || ""); if (!/^[a-f0-9]{64}$/.test(tok)) return null;
  const hit = onbRows(onbLSheet(), ONB_L_COLS).find(r => r.token === tok && r.active === "yes");
  return hit || null;
}
function handlePublic(action, p) {
  const cache = CacheService.getScriptCache(), slot = "pub_" + Math.floor(Date.now() / 60000), n = Number(cache.get(slot) || 0);
  if (n > 120) return { ok: false, code: "busy", error: "Too many requests. Try again in a minute." };
  cache.put(slot, String(n + 1), 120);
  if (/^shooter_/.test(action)) return handleShooter(action, p);
  const link = onbByToken(p.t);
  if (!link) return { ok: false, code: "bad_link", error: "This link isn't valid anymore. Ask RCS for a new one." };
  try {
    if (action === "portal_get") return { ok: true, ...portalGet(link) };
    if (action === "upload_start") return { ok: true, ...uploadStart(link.key, p.row, p.title, p.file, "client", p.origin) };
    if (action === "upload_done") return { ok: true, ...uploadDone(link.key, p.row, p.title, p.fileId, "client") };
    if (action === "portal_review") return { ok: true, ...portalReview(link, p.row, p.title, p.decision, p.comment) };
    if (action === "portal_mark") return { ok: true, ...portalMark(link, p.row, p.title, p.done !== false) };
    if (action === "form_get") {
      const sh = onbLSheet(); if (!link.opened) sh.getRange(link._row, 7).setNumberFormat("@").setValue(new Date().toISOString());
      const ans = {}; onbRows(onbASheet(), ONB_A_COLS).forEach(a => { if (a.key === link.key) ans[a.qid] = a.answer; });
      return { ok: true, name: link.name, submitted: link.submitted, questions: onbQuestions(false).map(({ admin, active, ...q }) => q), answers: ans };
    }
    if (action === "form_save") {
      const valid = {}; onbQuestions(false).forEach(q => valid[q.id] = q);
      const given = p.answers && typeof p.answers === "object" ? p.answers : {};
      const ids = Object.keys(given).filter(id => valid[id]).slice(0, 200);
      withLock(() => {
        const sh = onbASheet(), rows = onbRows(sh, ONB_A_COLS), now = new Date().toISOString(), add = [];
        ids.forEach(id => {
          let v = given[id]; v = Array.isArray(v) ? v.map(String).join(" | ") : String(v == null ? "" : v);
          v = v.slice(0, 5000);
          const hit = rows.find(r => r.key === link.key && r.qid === id);
          if (hit ? hit.answer === v : !v) return;
          const row = [link.key, id, v, now, "client"];
          if (hit) sh.getRange(hit._row, 1, 1, ONB_A_COLS.length).setNumberFormat("@").setValues([row]);   // changed answers: few per save
          else add.push(row);
        });
        if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, ONB_A_COLS.length).setNumberFormat("@").setValues(add);
        if (p.submit) onbLSheet().getRange(link._row, 6).setNumberFormat("@").setValue(now);
      });
      return { ok: true, saved: ids.length, submitted: !!p.submit };
    }
    return { ok: false, error: "unknown action" };
  } catch (err) { return { ok: false, error: err.message }; }
}
