// ============================================================
// CLIENT AREA v0 (client.html#t=TOKEN) — the same secret link per client as the onboarding form, until individual
// logins (step 11). The client sees only the scripts of contents in "To record" (title, script, posting date:
// never any other column of the sheet), reads them in a teleprompter and marks "recorded", which sets the
// content's status to Recorded in their sheet. They can undo within 2 days. Log in tab "Gravações".
// ============================================================
const REC_COLS = ["key", "row", "title", "action", "at"];
function recSheet() {
  const ss = getDataSpreadsheet(); let sh = ss.getSheetByName("Gravações");
  if (!sh) { sh = ss.insertSheet("Gravações"); sh.getRange(1, 1, 1, REC_COLS.length).setValues([REC_COLS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
const portalTitle = v => String(v.type || v.category || "").trim();
function portalGet(link) {
  if (!CLIENTS.some(c => c.key === link.key)) return { name: link.name, scripts: [], recent: [], noSheet: true };
  const cal = readCalendar(link.key, false);
  let files = []; try { files = upFiles(link.key); } catch (e) {}
  const item = r => ({ row: r.row, title: portalTitle(r.v) || "Video", script: String(r.v.script || ""), posting: r.v.posting || "",
    files: files.filter(f => f.row === r.row).map(f => ({ name: f.name, at: f.at, by: f.by })) });
  const scripts = cal.rows.filter(r => r.v.status === "To record").map(item)
    .sort((a, b) => (a.posting || "9") .localeCompare(b.posting || "9") || a.row - b.row);
  // marked by the client in the last 2 days and still Recorded: can be undone
  const since = Date.now() - 2 * 86400000, sh = recSheet(), last = sh.getLastRow(), marks = {};
  if (last > 1) sh.getRange(2, 1, last - 1, REC_COLS.length).getDisplayValues()
    .forEach(x => { if (x[0] === link.key) marks[x[1]] = { action: x[3], at: x[4] }; });
  const recent = cal.rows.filter(r => r.v.status === "Recorded" && marks[r.row] && marks[r.row].action === "recorded" && new Date(marks[r.row].at).getTime() > since)
    .map(r => ({ ...item(r), at: marks[r.row].at }));
  // scripts waiting for the client's approval, with what they said last time about that content
  const fb = feedbackRows(link.key);
  const apps = rcsApprovals(link.key);   // only scripts an RCS admin approved (this exact text) reach the client
  const approve = cal.rows.filter(r => r.v.status === "Script - for approval" && rcsApproved(apps, link.key, r.row, r.v.script)).map(r => {
    const last = fb.filter(f => f.row === r.row).sort((a, b) => b.at.localeCompare(a.at))[0];
    return { ...item(r), last: last ? { decision: last.decision, text: last.text, at: last.at } : null };
  }).sort((a, b) => (a.posting || "9").localeCompare(b.posting || "9") || a.row - b.row);
  return { name: link.name, scripts, recent, approve };
}
// ── client feedback on scripts: approve (→ To record) or ask for changes with a comment (→ Need to create script) ──
const FB_COLS = ["key", "row", "title", "decision", "text", "at"];
function fbSheet() {
  const ss = getDataSpreadsheet(); let sh = ss.getSheetByName("Comentários");
  if (!sh) { sh = ss.insertSheet("Comentários"); sh.getRange(1, 1, 1, FB_COLS.length).setValues([FB_COLS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function feedbackRows(key, days) {
  const sh = fbSheet(), last = sh.getLastRow(); if (last < 2) return [];
  const since = days ? new Date(Date.now() - days * 86400000).toISOString() : "";
  return sh.getRange(2, 1, last - 1, FB_COLS.length).getDisplayValues()
    .filter(x => (!key || x[0] === key) && x[5] >= since)
    .map(x => ({ key: x[0], row: Number(x[1]), title: x[2], decision: x[3], text: x[4], at: x[5] }));
}
function portalReview(link, row, title, decision, comment) {
  if (["approve", "changes"].indexOf(decision) < 0) throw new Error("Unknown decision");
  const text = String(comment || "").trim().slice(0, 4000);
  if (decision === "changes" && text.length < 3) throw new Error("Tell us what to change.");
  if (!CLIENTS.some(c => c.key === link.key)) throw new Error("No calendar for this client yet.");
  const ctx = calContext(link.key), j = Number(row) - ctx.first;
  if (!(j >= 0 && j < ctx.body.length)) throw new Error("This video isn't in the calendar anymore.");
  const cur = calRowValues(ctx, ctx.body[j]);
  if (portalTitle(cur) !== String(title || "").trim()) throw new Error("This video changed in the calendar. Reload the page.");
  if (cur.status !== "Script - for approval" || !rcsApproved(rcsApprovals(link.key), link.key, row, cur.script)) throw new Error("This script isn't waiting for your approval anymore. Reload the page.");
  const to = decision === "approve" ? "To record" : "Need to create script";
  const res = calUpdate(link.key, row, { status: to }, { status: "Script - for approval" });
  if (res.conflict) throw new Error("This video changed in the calendar. Reload the page.");
  const sh = fbSheet(); sh.getRange(sh.getLastRow() + 1, 1, 1, FB_COLS.length).setNumberFormat("@")
    .setValues([[link.key, String(row), portalTitle(cur).slice(0, 200), decision, text, new Date().toISOString()]]);
  return { row: Number(row), status: to };
}
function portalMark(link, row, title, done) {
  if (!CLIENTS.some(c => c.key === link.key)) throw new Error("No calendar for this client yet.");
  const ctx = calContext(link.key), j = Number(row) - ctx.first;
  if (!(j >= 0 && j < ctx.body.length)) throw new Error("This video isn't in the calendar anymore.");
  const cur = calRowValues(ctx, ctx.body[j]);
  if (portalTitle(cur) !== String(title || "").trim()) throw new Error("This video changed in the calendar. Reload the page.");
  const from = done ? "To record" : "Recorded", to = done ? "Recorded" : "To record";
  if (cur.status !== from) throw new Error(done ? "This video isn't waiting to be recorded anymore. Reload the page." : "This video already moved on, so it can't be undone here.");
  const res = calUpdate(link.key, row, { status: to }, { status: from });
  if (res.conflict) throw new Error("This video changed in the calendar. Reload the page.");
  const sh = recSheet(); sh.getRange(sh.getLastRow() + 1, 1, 1, REC_COLS.length).setNumberFormat("@")
    .setValues([[link.key, String(row), portalTitle(cur).slice(0, 200), done ? "recorded" : "undo", new Date().toISOString()]]);
  return { row: Number(row), status: to };
}

// ── RCS approval of scripts (decision of 2026-12-09): a script in "Script - for approval" is first approved by an
// admin of RCS, and only then shows up for the client. The approval is tied to the exact text: if the script
// changes afterwards, it has to be approved again. Kept in the panel's data (tab "Aprovações RCS"), not as a
// sheet status, because the sheets' dropdowns aren't changed by code.
const RCSA_COLS = ["key", "row", "title", "hash", "at", "action"];
function rcsaSheet() {
  const ss = getDataSpreadsheet(); let sh = ss.getSheetByName("Aprovações RCS");
  if (!sh) { sh = ss.insertSheet("Aprovações RCS"); sh.getRange(1, 1, 1, RCSA_COLS.length).setValues([RCSA_COLS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function scriptHash(text) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text || "").replace(/\r/g, "").trim(), Utilities.Charset.UTF_8);
  return b.map(x => ((x + 256) % 256).toString(16).padStart(2, "0")).join("");
}
// latest approval per client+row (an "undo" row cancels it)
function rcsApprovals(key) {
  const sh = rcsaSheet(), last = sh.getLastRow(), out = {}; if (last < 2) return out;
  sh.getRange(2, 1, last - 1, RCSA_COLS.length).getDisplayValues().forEach(x => {
    if (key && x[0] !== key) return;
    const k = x[0] + ":" + x[1]; if (!out[k] || x[4] >= out[k].at) out[k] = { key: x[0], row: Number(x[1]), title: x[2], hash: x[3], at: x[4], action: x[5] };
  });
  Object.keys(out).forEach(k => { if (out[k].action !== "approve") delete out[k]; });
  return out;
}
const rcsApproved = (apps, key, row, text) => { const a = apps[key + ":" + row]; return !!(a && a.hash === scriptHash(text)); };
function scriptRcsApprove(key, row, title, text, undo) {
  if (!CLIENTS.some(c => c.key === key)) throw new Error("Unknown client");
  const ctx = calContext(key), j = Number(row) - ctx.first;
  if (!(j >= 0 && j < ctx.body.length)) throw new Error("Row " + row + " not found");
  const cur = calRowValues(ctx, ctx.body[j]);
  if (!undo) {
    if (cur.status !== "Script - for approval") throw new Error("Only scripts in \"Script - for approval\" can be approved for the client.");
    if (String(cur.script || "").replace(/\r/g, "").trim() !== String(text || "").replace(/\r/g, "").trim()) throw new Error("The script in the sheet is different from the one you read. Reload and check it first.");
  }
  const sh = rcsaSheet();
  sh.getRange(sh.getLastRow() + 1, 1, 1, RCSA_COLS.length).setNumberFormat("@")
    .setValues([[key, String(row), portalTitle(cur).slice(0, 200), scriptHash(cur.script), new Date().toISOString(), undo ? "undo" : "approve"]]);
  return { approved: !undo };
}
// for the panel: which scripts are approved by RCS, with the hash of the approved text
function rcsApprovalList() { return Object.values(rcsApprovals("")); }
