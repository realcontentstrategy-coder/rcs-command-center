// ── Calendar ─────────────────────────────────────────────────
// The client's content calendar inside the dashboard, same columns as the sheet (English standard),
// from Aug 1 2026 on. Stage 2: cells are edited here and written to the client's sheet (the sheet stays the source).
// Every write carries the values the panel saw; if the row changed in the sheet, nothing is written and the row reloads.
const CAL_STAGE = {'Idea':'idea', 'Need to create script':'script', 'Script - for approval':'script', 'To record':'torecord',
  'Recorded':'recorded', 'To edit':'recorded', 'Change':'editing', 'Edited':'edited', 'Approved - RCS':'client',
  'Approved':'approved', 'Scheduled':'scheduled', 'Posted':'posted', 'Posted Trials':'posted'};
const CAL_CLOSED = ['Posted', 'Posted Trials', 'Not posted', 'Canceled'];
const CAL = {key: ls.get('rcs_cal_client', SOURCES[0].key), data: {}, sort: {k: 'row', dir: 1}, loading: false};
const fmtCalDate = s => { const d = parseDate(s); return d ? d.toLocaleDateString('en-US', {weekday:'short', month:'short', day:'numeric'}) : esc(s); };
function calStatus(s){
  if (!s) return '<span class="faint">—</span>';
  const st = STAGE[CAL_STAGE[s]];
  if (!st) { const red = /^Not approved/.test(s); return `<span class="badge ${red ? 'b-red' : 'b-gray'}">${esc(s)}</span>`; }
  const light = ['idea','script','torecord','recorded','edited','scheduled'].includes(st.k);
  return `<span class="badge" style="background:${st.c};color:${light ? '#1f2328' : '#fff'}">${esc(s)}</span>`;
}
function calCell(c, r){
  const v = r.v[c.k] || '', url = safeUrl(r.l[c.k]);
  if (c.type === 'date') return v ? `<span class="cal-date">${fmtCalDate(v)}</span>` : '';
  if (c.type === 'status') return calStatus(v) + (r.v.statusRaw && r.v.statusRaw !== v ? `<div class="faint cal-raw" title="As written in the sheet">${esc(r.v.statusRaw)}</div>` : '');
  if (c.type === 'link') return url ? `<a class="cal-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(/^https?:/.test(v) || !v ? 'Open' : v.slice(0, 30))} ↗</a>` : (v ? `<span class="faint">${esc(v.slice(0, 40))}</span>` : '');
  if (c.type === 'long') return v || url ? `<button class="cal-long" data-row="${r.row}" data-col="${c.k}">${esc(v.slice(0, 140)) || 'Open link'}</button>` : '';
  return esc(v);
}
function calRows(){
  const d = CAL.data[CAL.key]; if (!d) return [];
  const q = norm($('cal-search').value), fs = $('cal-status').value, fe = $('cal-editor').value;
  let rows = d.rows.filter(r => {
    if (fs === '__open' && CAL_CLOSED.includes(r.v.status)) return false;
    if (fs && fs !== '__open' && r.v.status !== fs) return false;
    if (fe && (r.v.editor || '') !== fe) return false;
    return !q || norm(Object.values(r.v).join(' ')).includes(q);
  });
  const {k, dir} = CAL.sort;
  if (k === 'row') rows.sort((a, b) => (a.row - b.row) * dir);
  else rows.sort((a, b) => { const x = a.v[k] || '', y = b.v[k] || ''; if (!x !== !y) return x ? -1 : 1; return x.localeCompare(y) * dir || a.row - b.row; });
  return rows;
}
function renderCalendar(){
  const d = CAL.data[CAL.key], src = SOURCES.find(s => s.key === CAL.key);
  if (!d) { $('cal-table').innerHTML = `<div class="empty-state">${CAL.loading ? 'Loading calendar…' : 'No data yet'}</div>`; $('cal-meta').textContent = ''; return; }
  const editors = [...new Set(d.rows.map(r => r.v.editor).filter(Boolean))].sort();
  const keepSel = (id, html) => { const el = $(id), v = el.value; el.innerHTML = html; el.value = [...el.options].some(o => o.value === v) ? v : el.options[0].value; };
  keepSel('cal-editor', '<option value="">All editors</option>' + editors.map(e => `<option>${esc(e)}</option>`).join(''));
  $('cal-editor').hidden = !d.cols.some(c => c.k === 'editor');
  const rows = calRows();
  const arrow = k => CAL.sort.k === k ? (CAL.sort.dir > 0 ? ' ↑' : ' ↓') : '';
  const sheetUrl = r => `https://docs.google.com/spreadsheets/d/${src.id}/edit#gid=${d.gid}&range=A${r}`;
  const head = `<thead><tr><th class="cal-sticky" data-sort="row">#${arrow('row')}</th>${d.cols.map(c => `<th data-sort="${c.k}" class="cal-${c.type}">${esc(c.label)}${arrow(c.k)}</th>`).join('')}</tr></thead>`;
  const body = rows.map(r => `<tr class="${CAL_CLOSED.includes(r.v.status) ? 'cal-closed' : ''}${CAL.flash === r.row ? ' cal-flash' : ''}" data-row="${r.row}"><td class="cal-sticky"><a href="${esc(sheetUrl(r.row))}" target="_blank" rel="noopener" title="Open this row in the sheet">${r.row}</a></td>${d.cols.map(c => `<td class="cal-${c.type} ed${CAL.saving === r.row + c.k ? ' saving' : ''}" data-k="${c.k}" title="Click to edit">${calCell(c, r)}</td>`).join('')}</tr>`).join('');
  $('cal-table').innerHTML = `<div class="tbl-wrap cal-wrap"><table class="cal">${head}<tbody>${body || `<tr><td colspan="${d.cols.length + 1}" class="faint" style="padding:16px">No rows with these filters</td></tr>`}</tbody></table></div>`;
  const when = new Date(d.at).toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit'});
  $('cal-meta').innerHTML = `${rows.length} of ${d.rows.length} rows · from Aug 1 plus open backlog · tab “${esc(d.tab)}” · read at ${when}` +
    (d.missing.length ? ` · <span title="These standard columns don't exist in this client's sheet">not in this sheet: ${esc(d.missing.join(', '))}</span>` : '');
  $('cal-open').href = `https://docs.google.com/spreadsheets/d/${src.id}/edit#gid=${d.gid}`;
}
async function loadCalendar(refresh){
  if (!PW) return;
  const key = CAL.key; CAL.loading = true; if (!CAL.data[key]) renderCalendar();
  $('cal-refresh').disabled = true;
  try { const j = await api('calendar', {client: key, refresh: refresh ? '1' : ''}); CAL.data[key] = j.calendar; if (CAL.key === key) renderCalendar(); }
  catch (err) { if (CAL.key === key) $('cal-table').innerHTML = `<div class="empty-state">Couldn't read the calendar (${esc(err.code || err.message || 'error')}).</div>`; }
  CAL.loading = false; $('cal-refresh').disabled = false;
}
function initCalendar(){
  $('cal-client').innerHTML = SOURCES.map(s => `<option value="${s.key}">${esc(s.name)}</option>`).join('');
  if (!SOURCES.some(s => s.key === CAL.key)) CAL.key = SOURCES[0].key;
  $('cal-client').value = CAL.key;
  $('cal-status').innerHTML = '<option value="">All statuses</option><option value="__open">Open (not posted or canceled)</option>' +
    Object.keys(CAL_STAGE).concat(['Not posted', 'Canceled', 'Not approved - Re make']).map(s => `<option>${esc(s)}</option>`).join('');
}
let longOpen = null;
function showLong(row, col){
  const d = CAL.data[CAL.key]; const r = d && d.rows.find(x => x.row === row); if (!r) return;
  const c = d.cols.find(x => x.k === col), url = safeUrl(r.l[col]);
  // a cell whose link isn't written in its text would lose the link if rewritten: edit those in the sheet
  const locked = !!url && !String(r.v[col] || '').includes(url);
  longOpen = {row, col, locked};
  $('cal-long-title').textContent = `${c.label} · row ${row}${r.v.type ? ' · ' + r.v.type : ''}`;
  $('cal-long-text').value = r.v[col] || ''; $('cal-long-text').readOnly = locked;
  $('cal-long-note').textContent = locked ? 'This cell has a link inside the text. Edit it in the sheet so the link is kept.' : '';
  $('cal-long-save').hidden = locked;
  $('cal-long-link').hidden = !url; if (url) $('cal-long-link').href = url;
  $('cal-long').hidden = false; if (!locked) setTimeout(() => $('cal-long-text').focus(), 30);
}
async function saveLong(){
  if (!longOpen || longOpen.locked) return;
  const {row, col} = longOpen; $('cal-long-save').disabled = true;
  const ok = await saveCell(row, col, $('cal-long-text').value);
  $('cal-long-save').disabled = false; if (ok) $('cal-long').hidden = true;
}

// ── Editing ──
function calMsg(t, bad){ $('cal-msg').textContent = t || ''; $('cal-msg').className = 'cal-msg' + (bad ? ' red' : ''); if (t && !bad) setTimeout(() => { if ($('cal-msg').textContent === t) $('cal-msg').textContent = ''; }, 4000); }
// Writes one cell. Returns true when saved.
async function saveCell(row, k, value){
  const d = CAL.data[CAL.key], key = CAL.key; const r = d.rows.find(x => x.row === row); if (!r || !PW) return false;
  const old = r.v[k] || ''; if (String(value) === String(old)) return true;
  const expect = {[k]: old}; ['type', 'posting'].forEach(x => { if (x !== k && r.v[x] != null) expect[x] = r.v[x]; });
  CAL.saving = row + k; renderCalendar();
  try {
    const j = await api('cal_update', {client: key, row, patch: {[k]: value}, expect}, true);
    if (j.conflict) { Object.assign(r.v, j.row.v); calMsg(`Row ${row} changed in the sheet (${j.fields.join(', ')}). It was reloaded, nothing was written.`, true); return false; }
    Object.assign(r.v, j.row.v); if (CAL_STAGE_LINK.has(k)) { const u = safeUrl(value); if (u) r.l[k] = u; else delete r.l[k]; }
    CAL.flash = row; calMsg(`Saved row ${row} in the sheet.`); return true;
  } catch (err) { calMsg(`Couldn't save row ${row}: ${err.message || err.code || 'error'}`, true); return false; }
  finally { CAL.saving = null; if (CAL.key === key) renderCalendar(); setTimeout(() => { if (CAL.flash === row) { CAL.flash = null; } }, 1500); }
}
const CAL_STAGE_LINK = new Set(['raw', 'edited', 'ig', 'freebieLink']);
function editCell(td){
  const d = CAL.data[CAL.key]; const tr = td.closest('tr'); const row = Number(tr.dataset.row), k = td.dataset.k;
  const r = d.rows.find(x => x.row === row), c = d.cols.find(x => x.k === k); if (!r || !c || td.querySelector('.cal-in')) return;
  if (c.type === 'long') { showLong(row, k); return; }
  const cur = r.v[k] || '';
  const opts = list => ['', ...new Set([...(list || []), cur].filter(x => x !== undefined))].map(o => `<option value="${esc(o)}" ${o === cur ? 'selected' : ''}>${esc(o || '—')}</option>`).join('');
  let html;
  if (c.type === 'date') html = `<input class="cal-in" type="date" value="${esc(/^\d{4}-\d{2}-\d{2}$/.test(cur) ? cur : '')}">`;
  else if (c.type === 'status') html = `<select class="cal-in">${opts(d.status)}</select>`;
  else if (c.type === 'list' && d.options[k]) html = `<select class="cal-in">${opts(d.options[k])}</select>`;
  else html = `<input class="cal-in" type="text" value="${esc(c.type === 'link' && safeUrl(r.l[k]) && !/^https?:/.test(cur) ? r.l[k] : cur)}" ${c.type === 'link' ? 'placeholder="https://…"' : ''}>`;
  td.innerHTML = html; const inp = td.querySelector('.cal-in'); inp.focus();
  let done = false;
  const finish = save => { if (done) return; done = true; if (save) saveCell(row, k, inp.value.trim()); else renderCalendar(); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } if (e.key === 'Escape') { e.stopPropagation(); finish(false); } });
  inp.addEventListener('blur', () => finish(inp.tagName === 'SELECT' || c.type === 'date' ? inp.value !== (c.type === 'date' && !/^\d{4}/.test(cur) ? '' : cur) : true));
  if (inp.tagName === 'SELECT') inp.addEventListener('change', () => finish(true));
}

// ── New row ──
const NEW_ROW_KEYS = ['posting', 'type', 'category', 'status', 'editor', 'strategy', 'delivery', 'script'];
function openNewRow(){
  const d = CAL.data[CAL.key]; if (!d) return;
  const field = c => {
    const id = 'nr-' + c.k;
    if (c.type === 'date') return `<label>${esc(c.label)}<input class="inp" type="date" id="${id}"></label>`;
    if (c.type === 'status') return `<label>${esc(c.label)}<select class="inp" id="${id}">${d.status.map(s => `<option ${s === 'Idea' ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`;
    if (c.type === 'list' && d.options[c.k]) return `<label>${esc(c.label)}<select class="inp" id="${id}"><option value="">—</option>${d.options[c.k].map(o => `<option>${esc(o)}</option>`).join('')}</select></label>`;
    if (c.type === 'long') return `<label class="nr-wide">${esc(c.label)}<textarea class="inp" id="${id}" rows="5"></textarea></label>`;
    return `<label class="nr-wide">${esc(c.label)}<input class="inp" id="${id}"></label>`;
  };
  $('nr-fields').innerHTML = d.cols.filter(c => NEW_ROW_KEYS.includes(c.k)).map(field).join('');
  $('nr-title').textContent = `New row · ${SOURCES.find(s => s.key === CAL.key).name}`;
  $('nr-msg').textContent = ''; $('cal-new').hidden = false;
}
async function saveNewRow(e){
  e.preventDefault(); const d = CAL.data[CAL.key], key = CAL.key; if (!d || !PW) return;
  const values = {}; d.cols.filter(c => NEW_ROW_KEYS.includes(c.k)).forEach(c => { const v = $('nr-' + c.k).value.trim(); if (v) values[c.k] = v; });
  if (!values.type && !values.script && !values.category) { $('nr-msg').textContent = 'Give it a title (Type of post) or a script.'; return; }
  $('nr-save').disabled = true; $('nr-msg').textContent = 'Saving in the sheet…';
  try {
    const j = await api('cal_add', {client: key, values}, true);
    d.rows.push({row: j.row.row, v: j.row.v, l: {}}); CAL.flash = j.row.row; CAL.sort = {k: 'row', dir: 1};
    $('cal-new').hidden = true; renderCalendar(); calMsg(`Added row ${j.row.row} to the sheet.`);
    setTimeout(() => document.querySelector(`tr[data-row="${j.row.row}"]`)?.scrollIntoView({block: 'center'}), 50);
  } catch (err) { $('nr-msg').textContent = "Couldn't add: " + (err.message || err.code || 'error'); }
  $('nr-save').disabled = false;
}
$('cal-client').addEventListener('change', e => { CAL.key = e.target.value; ls.set('rcs_cal_client', CAL.key); renderCalendar(); loadCalendar(false); });
['cal-status', 'cal-editor'].forEach(id => $(id).addEventListener('change', renderCalendar));
$('cal-search').addEventListener('input', renderCalendar);
$('cal-refresh').addEventListener('click', () => loadCalendar(true));
$('cal-table').addEventListener('click', e => {
  const th = e.target.closest('th[data-sort]');
  if (th) { const k = th.dataset.sort; CAL.sort = {k, dir: CAL.sort.k === k ? -CAL.sort.dir : 1}; renderCalendar(); return; }
  const b = e.target.closest('.cal-long'); if (b) { showLong(Number(b.dataset.row), b.dataset.col); return; }
  if (e.target.closest('a, .cal-in')) return;
  const td = e.target.closest('td.ed'); if (td) editCell(td);
});
$('cal-add').addEventListener('click', openNewRow);
$('nr-form').addEventListener('submit', saveNewRow);
$('nr-cancel').addEventListener('click', () => { $('cal-new').hidden = true; });
$('cal-new').addEventListener('click', e => { if (e.target.id === 'cal-new') $('cal-new').hidden = true; });
$('cal-long-save').addEventListener('click', saveLong);
$('cal-long').addEventListener('click', e => { if (e.target.id === 'cal-long' || e.target.id === 'cal-long-close') $('cal-long').hidden = true; });
initCalendar();
