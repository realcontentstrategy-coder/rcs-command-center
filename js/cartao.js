// ── Content card ─────────────────────────────────────────────
// A floating window with every field of one row of the client's calendar, for people who prefer a card to
// editing in rows. Opens from a Production card or from the row number in Calendar. Saving writes the changed
// cells in the client's sheet (cal_update, with `expect`); it can also insert a blank row or move the row.
const CM_GRID = ['posting', 'status', 'editor', 'strategy', 'delivery', 'delivered', 'paid', 'category', 'freebie'];
const CM_LINKS = ['raw', 'edited', 'ig', 'freebieLink'];
const CM_LONG = ['script', 'captions', 'refs'];
let CM = null;   // {key, row, init: {k: value shown}, locked: Set}

function cmRow(){ const d = CM && CAL.data[CM.key]; return d && d.rows.find(x => x.row === CM.row); }
function openContent(key, row){
  const d = CAL.data[key]; const r = d && d.rows.find(x => x.row === row); if (!r) return;
  const src = SOURCES.find(s => s.key === key), cols = Object.fromEntries(d.cols.map(c => [c.k, c]));
  CM = {key, row, init: {}, locked: new Set()};
  const val = k => { const cur = r.v[k] || '', url = safeUrl(r.l[k]); return cols[k]?.type === 'link' && url && !/^https?:/.test(cur) ? url : cur; };
  const opts = (list, cur) => ['', ...new Set([...(list || []), cur])].map(o => `<option value="${esc(o)}" ${o === cur ? 'selected' : ''}>${esc(o || '—')}</option>`).join('');
  const field = k => {
    const c = cols[k]; if (!c) return ''; const v = val(k); CM.init[k] = v; const id = 'cm-f-' + k;
    let inp;
    if (c.type === 'date') inp = `<input class="inp" type="date" id="${id}" value="${esc(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')}">`;
    else if (c.type === 'status') inp = `<select class="inp" id="${id}">${opts(d.status, v)}</select>`;
    else if (c.type === 'list' && d.options[k]) inp = `<select class="inp" id="${id}">${opts(d.options[k], v)}</select>`;
    else if (c.type === 'long') {
      const url = safeUrl(r.l[k]), locked = !!url && !String(v).includes(url); if (locked) CM.locked.add(k);
      inp = `<textarea class="inp" id="${id}" rows="${k === 'script' ? 8 : 4}" ${locked ? 'readonly title="This cell has a link inside the text: edit it in the sheet so the link is kept."' : ''}>${esc(v)}</textarea>`;
    }
    else inp = `<input class="inp" id="${id}" value="${esc(v)}" ${c.type === 'link' ? 'placeholder="https://…"' : ''}>`;
    const open = ((c.type === 'link' || c.type === 'long') && safeUrl(r.l[k]) ? ` <a href="${esc(safeUrl(r.l[k]))}" target="_blank" rel="noopener">open ↗</a>` : '')
      + (k === 'script' ? ` <button class="btn-sm" type="button" id="cm-script-ed" title="Bigger editor with length and version history">Script editor</button>` : '');
    return `<label class="${c.type === 'long' ? 'cm-wide' : ''}">${esc(c.label)}${open}${CM.locked.has(k) ? ' <span class="faint">(edit in the sheet)</span>' : ''}${inp}</label>`;
  };
  const title = cols.type ? 'type' : 'category';
  CM.init[title] = val(title);
  const fb = typeof fbOpen === 'function' ? fbOpen(key, r) : null;
  $('cm-head').innerHTML = `${chip('status', r.v.status, false).replace('<i>▾</i>', '')}<span class="cm-client">${esc(src.name)}</span><span class="faint">row ${row}</span>`
    + (fb ? `<div class="prod-fb" style="flex-basis:100%">Client asked for changes: “${esc(fb.text)}”</div>` : '');
  $('cm-title').value = CM.init[title]; $('cm-title').dataset.k = title; $('cm-title').placeholder = cols[title]?.label || 'Title';
  $('cm-fields').innerHTML = `<div class="tm-grid cm-grid">${CM_GRID.filter(k => k !== title).map(field).join('')}</div>
    <div class="tm-grid cm-grid">${CM_LINKS.map(field).join('')}</div>${CM_LONG.map(field).join('')}`;
  $('cm-sheet').href = `https://docs.google.com/spreadsheets/d/${src.id}/edit#gid=${d.gid}&range=A${row}`;
  $('cm-msg').textContent = ''; $('cm-msg').className = 'muted';
  $('content-modal').hidden = false;
  cmFiles();
}
function closeContent(){ $('content-modal').hidden = true; CM = null; }
function cmMsg(t, bad){ $('cm-msg').textContent = t; $('cm-msg').className = bad ? 'red' : 'muted'; }
function cmPatch(){
  const patch = {};
  Object.keys(CM.init).forEach(k => {
    if (CM.locked.has(k)) return;
    const el = k === $('cm-title').dataset.k ? $('cm-title') : $('cm-f-' + k); if (!el) return;
    const v = el.value.trim(); if (v !== String(CM.init[k]).trim()) patch[k] = v;
  });
  return patch;
}
function cmExpect(r, keys){
  const e = {}; keys.forEach(k => { e[k] = r.v[k] || ''; });
  ['type', 'posting'].forEach(x => { if (!(x in e) && r.v[x] != null) e[x] = r.v[x]; });
  return e;
}
async function saveContent(e){
  e.preventDefault(); const r = cmRow(); if (!r || !PW) return;
  const patch = cmPatch(); if (!Object.keys(patch).length) { closeContent(); return; }
  const {key, row} = CM; $('cm-save').disabled = true; cmMsg('Saving in the sheet…');
  try {
    const j = await api('cal_update', {client: key, row, patch, expect: cmExpect(r, Object.keys(patch))}, true);
    if (j.conflict) { Object.assign(r.v, j.row.v); renderCalendar(); renderBoard(); openContent(key, row); cmMsg(`This row changed in the sheet (${j.fields.join(', ')}). It was reloaded, nothing was written.`, true); return; }
    Object.assign(r.v, j.row.v);
    CM_LINKS.forEach(k => { if (k in patch) { const u = safeUrl(patch[k]); if (u) r.l[k] = u; else delete r.l[k]; } });
    CAL.flash = row; renderCalendar(); renderBoard(); calMsg(`Saved row ${row} in the sheet.`); closeContent();
  } catch (err) { cmMsg("Couldn't save: " + (err.message || err.code || 'error'), true); }
  finally { $('cm-save').disabled = false; }
}
// insert a blank row above/below, or move this row up/down; then reload the client's calendar
async function cmRowAction(action, arg){
  const r = cmRow(); if (!r || !PW) return;
  if (Object.keys(cmPatch()).length) { cmMsg('Save or undo your changes first.', true); return; }
  const {key, row} = CM; const btns = document.querySelectorAll('#cm-rowtools button'); btns.forEach(b => b.disabled = true);
  cmMsg(action === 'cal_move' ? 'Moving the row in the sheet…' : 'Inserting a row in the sheet…');
  try {
    const j = await api(action, {client: key, row, expect: cmExpect(r, []), ...(action === 'cal_move' ? {dir: arg} : {where: arg})}, true);
    if (j.conflict) { Object.assign(r.v, j.row.v); openContent(key, row); cmMsg(`This row changed in the sheet (${j.fields.join(', ')}). Nothing was changed.`, true); return; }
    const res = await api('calendar', {client: key, refresh: '1'}); CAL.data[key] = res.calendar;
    // a new blank row isn't listed by the server until it has content: keep it here so it can be filled in
    if (!CAL.data[key].rows.some(x => x.row === j.row)) { CAL.data[key].rows.push({row: j.row, v: {}, l: {}}); CAL.data[key].rows.sort((a, b) => a.row - b.row); }
    CAL.flash = j.row; if (CAL.key === key) renderCalendar(); renderBoard();
    openContent(key, j.row); cmMsg(action === 'cal_move' ? `Moved to row ${j.row}.` : `New row ${j.row} added in the sheet. Fill it in and save.`);
  } catch (err) { cmMsg("Couldn't change the sheet: " + (err.message || err.code || 'error'), true); }
  finally { btns.forEach(b => b.disabled = false); }
}
$('cm-form').addEventListener('submit', saveContent);
$('cm-close').addEventListener('click', closeContent);
$('cm-fields').addEventListener('click', e => {
  if (e.target.id !== 'cm-script-ed' || !CM) return;
  if (Object.keys(cmPatch()).length) { cmMsg('Save or undo your changes in the card first.', true); return; }
  openScript(CM.key, CM.row);
});
$('content-modal').addEventListener('click', e => { if (e.target.id === 'content-modal') closeContent(); });
$('cm-rowtools').addEventListener('click', e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const [action, arg] = b.dataset.act.split(':'); cmRowAction(action, action === 'cal_move' ? Number(arg) : arg);
});

// ── recorded files of this content (uploads by the client, a shooter or the team: apps-script/Upload.gs) ──
const FILES = {};   // key -> list
async function cmFiles(refresh){
  if (!CM) return; const {key, row} = CM, box = $('cm-files');
  if (!FILES[key] || refresh) { box.innerHTML = '<span class="faint">Files…</span>'; try { FILES[key] = (await api('files', {key})).files; } catch { FILES[key] = []; } }
  if (!CM || CM.key !== key || CM.row !== row) return;
  const list = FILES[key].filter(f => f.row === row);
  box.innerHTML = `<b>Recorded files</b> ${list.map(f => `<a href="${esc(safeUrl(f.url))}" target="_blank" rel="noopener" class="chip-s">${esc(f.name)}</a> <span class="faint">${esc(f.by)} · ${fmtSize(f.size)}</span>`).join(' ') || '<span class="faint">none yet</span>'}
    <label class="btn-sm" style="cursor:pointer">Upload<input type="file" id="cm-up" accept="video/*,audio/*,.mov,.mp4,.wav,.mp3,.m4a" multiple hidden></label><span class="faint" id="cm-up-msg"></span>`;
}
$('cm-files').addEventListener('change', async e => {
  if (e.target.id !== 'cm-up' || !CM) return; const r = cmRow(); if (!r) return;
  const {key, row} = CM, title = r.v.type || r.v.category || '', files = [...e.target.files], who = VIEW.who || 'team';
  for (const f of files) {
    const msg = t => { const m = $('cm-up-msg'); if (m) m.textContent = t; };
    try {
      const base = {key, row, title, origin: location.origin, who};
      await uploadFile(f, file => api('upload_start_team', {...base, file}, true), fileId => api('upload_done_team', {...base, fileId}, true), p => msg(`${f.name}: ${Math.round(p * 100)}%`));
      msg(`${f.name}: uploaded`);
    } catch (err) { msg(`${f.name}: ${err.message || err.code}`); return; }
  }
  cmFiles(true);
});
