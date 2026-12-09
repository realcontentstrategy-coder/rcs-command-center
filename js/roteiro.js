// ── Script editor ────────────────────────────────────────────
// First step of keeping documents inside the platform: the script of a content is written here, with word
// count, estimated length and version history. Saving writes the client's sheet (Script column, cal_update with
// `expect`) and logs a version in the panel's data (apps-script/Roteiros.gs). An edit made straight in the sheet
// shows up here and is kept as a version before the next one. Opens from the content card ("Script editor").
const SE_WPM = 150;   // speaking pace used for the estimated length
let SE = null;        // {key, row, title, base, versions}
// what clients said on their scripts in the client area (approve / changes + comment), last 45 days
let FEEDBACK = null;
// RCS approval (admin) comes before the client's: tied to the exact text, so any change asks for it again
let RCSA = [];
const HASH = new Map(), normScript = t => String(t || '').replace(/\r/g, '').trim();
async function sha(t){ const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function refreshHashes(){
  const todo = Object.values(CAL.data).flatMap(d => d.rows).filter(r => statusEn(r.v.status) === 'Script - for approval').map(r => normScript(r.v.script)).filter(t => !HASH.has(t));
  for (const t of new Set(todo)) HASH.set(t, await sha(t));
}
const rcsOk = (key, r) => { const a = RCSA.find(x => x.key === key && x.row === r.row); return !!(a && a.hash === HASH.get(normScript(r.v.script))); };
async function loadFeedback(){
  try { const j = await api('client_feedback'); FEEDBACK = j.feedback; RCSA = j.rcs || []; } catch { FEEDBACK = FEEDBACK || []; }
  await refreshHashes(); renderBoard();
}
const fbOf = (key, row) => (FEEDBACK || []).filter(f => f.key === key && f.row === row).sort((a, b) => b.at.localeCompare(a.at));
// the latest client request for changes that the team hasn't answered yet (content still before the client's approval)
const fbOpen = (key, r) => { const f = fbOf(key, r.row)[0]; return f && f.decision === 'changes' && ['Idea', 'Need to create script'].includes(statusEn(r.v.status)) ? f : null; };
function seRow(){ const d = SE && CAL.data[SE.key]; return d && d.rows.find(x => x.row === SE.row); }
function seStats(t){
  const words = (String(t).match(/\S+/g) || []).length, sec = Math.round(words / SE_WPM * 60);
  const hooks = (String(t).match(/^\s*hook\s*\d+/gim) || []).length;
  return `${words} words · about ${sec < 60 ? sec + ' s' : Math.floor(sec / 60) + ' min ' + String(sec % 60).padStart(2, '0') + ' s'} spoken${hooks > 1 ? ` · ${hooks} hooks (length counts all of them)` : ''}`;
}
async function openScript(key, row){
  const d = CAL.data[key], r = d && d.rows.find(x => x.row === row); if (!r) return;
  const src = SOURCES.find(s => s.key === key), title = r.v.type || r.v.category || `Row ${row}`;
  SE = {key, row, title, base: r.v.script || '', versions: null};
  $('se-head').innerHTML = `${chip('status', r.v.status, false).replace('<i>▾</i>', '')}<span class="cm-client">${esc(src.name)}</span><span class="faint">row ${row}</span>`;
  $('se-title').textContent = title;
  $('se-text').value = SE.base; $('se-text').readOnly = !!(r.l.script && !String(SE.base).includes(r.l.script));
  $('se-stats').textContent = seStats(SE.base);
  const forAppr = (d.status || []).find(o => statusEn(o) === 'Script - for approval');
  $('se-approve').hidden = !forAppr || ['Script - for approval', 'To record', 'Recorded', 'To edit', 'Edited', 'Approved - RCS', 'Approved', 'Scheduled', 'Posted'].includes(statusEn(r.v.status));
  $('se-approve').dataset.status = forAppr || '';
  seMsg($('se-text').readOnly ? 'This cell has a link inside the text: edit it in the sheet so the link is kept.' : '');
  $('se-hist').innerHTML = '<div class="faint">Loading history…</div>';
  $('script-modal').hidden = false; $('se-text').focus();
  try { const [h] = await Promise.all([api('script_history', {key, row, title}), FEEDBACK ? null : loadFeedback()]); SE.versions = h.versions; } catch (err) { SE.versions = SE.versions || []; }
  if (SE && SE.key === key && SE.row === row) seHistory();
}
function seMsg(t, bad){ $('se-msg').textContent = t; $('se-msg').className = bad ? 'red' : 'muted'; }
function seHistory(){
  const vs = SE.versions || [], when = s => { const d = new Date(s); return isNaN(d) ? '' : fmtDate(d) + ' ' + d.toTimeString().slice(0, 5); };
  const outside = vs.length && vs[0].text !== SE.base, fb = fbOf(SE.key, SE.row);
  const r = seRow(), inAppr = r && statusEn(r.v.status) === 'Script - for approval', ok = inAppr && rcsOk(SE.key, r), a = RCSA.find(x => x.key === SE.key && x.row === SE.row);
  $('se-rcs').hidden = !inAppr;
  $('se-rcs').innerHTML = !inAppr ? '' : ok
    ? `<b>Approved by RCS</b> <span class="faint">${when(a.at)} · now with the client</span>${isAdmin() ? ' <button class="btn-sm" type="button" data-rcs="undo">Withdraw</button>' : ''}`
    : `<b>Waiting for RCS approval</b> <span class="faint">${a ? 'the text changed after the last approval · ' : ''}the client only sees it after an admin approves</span>${isAdmin() ? ' <button class="btn-sm btn-primary" type="button" data-rcs="ok">Approve for the client</button>' : ''}`;
  $('se-hist').innerHTML = (fb.length ? `<div class="se-fb"><b>Client feedback</b>${fb.map(f => `<div class="se-fb-i ${f.decision}"><span class="faint">${when(f.at)} · ${f.decision === 'approve' ? 'approved' : 'asked for changes'}</span>${f.text ? `<div>${esc(f.text)}</div>` : ''}</div>`).join('')}</div>` : '')
    + (outside ? '<div class="se-note">The sheet has a newer text than the last version here (edited in the sheet). It will be kept in the history when you save.</div>' : '')
    + (vs.length ? vs.map((v, i) => `<button type="button" class="se-v" data-i="${i}"><b>${i === 0 && !outside ? 'Current' : when(v.at)}</b>
        <span class="faint">${v.source === 'sheet' ? 'from the sheet' : 'in the panel'} · ${(v.text.match(/\S+/g) || []).length} words</span></button>`).join('')
      : '<div class="faint">No versions yet. The first save keeps the sheet\'s text as the starting version.</div>');
}
function closeScript(){
  if (SE && $('se-text').value !== SE.base && !confirm('Close without saving the script?')) return;
  $('script-modal').hidden = true; SE = null;
}
async function saveScript(status){
  const r = seRow(); if (!r || !PW || $('se-text').readOnly) return;
  const text = $('se-text').value.replace(/\s+$/, ''), {key, row, title} = SE;
  if (text === SE.base && !status) { seMsg('No changes.'); return; }
  const patch = {}; if (text !== SE.base) patch.script = text; if (status) patch.status = status;
  document.querySelectorAll('#se-form button').forEach(b => b.disabled = true); seMsg('Saving in the sheet…');
  try {
    const j = await api('cal_update', {client: key, row, patch, expect: cmExpect(r, Object.keys(patch))}, true);
    if (j.conflict) { Object.assign(r.v, j.row.v); SE.base = r.v.script || ''; seMsg(`This row changed in the sheet (${j.fields.join(', ')}). Nothing was written; your text is still here. Check and save again.`, true); seHistory(); return; }
    const prev = SE.base; Object.assign(r.v, j.row.v); SE.base = r.v.script || text;
    if ('script' in patch) { try { SE.versions = (await api('script_log', {key, row, title, text: SE.base, prev}, true)).versions; } catch { seMsg('Saved in the sheet, but the history could not be updated.', true); } }
    seHistory(); renderCalendar(); renderBoard();
    if (CM && CM.key === key && CM.row === row) openContent(key, row);
    seMsg(status ? `Saved and sent for approval (${status}).` : 'Saved in the sheet and in the history.');
    if (status) $('se-approve').hidden = true;
  } catch (err) { seMsg("Couldn't save: " + (err.message || err.code || 'error'), true); }
  finally { document.querySelectorAll('#se-form button').forEach(b => b.disabled = false); }
}
$('se-form').addEventListener('submit', e => { e.preventDefault(); saveScript(''); });
$('se-approve').addEventListener('click', () => saveScript($('se-approve').dataset.status));
$('se-close').addEventListener('click', closeScript);
const isAdmin = () => document.body.classList.contains('is-admin');
$('se-rcs').addEventListener('click', async e => {
  const b = e.target.closest('[data-rcs]'); if (!b || !SE) return;
  if ($('se-text').value.replace(/\s+$/, '') !== SE.base) { seMsg('Save the script first, then approve it.', true); return; }
  const undo = b.dataset.rcs === 'undo', {key, row, title} = SE; b.disabled = true;
  try {
    await api('script_rcs_approve', {key, row, title, text: SE.base, undo}, true);
    RCSA = RCSA.filter(x => !(x.key === key && x.row === row));
    if (!undo) { const t = normScript(SE.base); HASH.set(t, await sha(t)); RCSA.push({key, row, title, hash: HASH.get(t), at: new Date().toISOString(), action: 'approve'}); }
    seHistory(); renderBoard(); seMsg(undo ? 'Approval withdrawn: the client no longer sees this script.' : 'Approved. The client now sees it in their area.');
  } catch (err) { seMsg("Couldn't: " + (err.message || err.code), true); b.disabled = false; }
});
$('se-text').addEventListener('input', () => { $('se-stats').textContent = seStats($('se-text').value); });
$('se-hist').addEventListener('click', e => {
  const b = e.target.closest('.se-v'); if (!b || !SE) return; const v = SE.versions[Number(b.dataset.i)];
  if ($('se-text').value !== v.text && confirm('Put this version in the editor? Save to make it the current one.')) { $('se-text').value = v.text; $('se-stats').textContent = seStats(v.text); seMsg('Old version in the editor. Save to restore it.'); }
});
document.addEventListener('keydown', e => { if (!$('script-modal').hidden && (e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); saveScript(''); } });
