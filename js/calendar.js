// ── Calendar ─────────────────────────────────────────────────
// The client's content calendar inside the dashboard, same columns as the sheet (English standard),
// from Aug 1 2026 on. Stage 1: read-only. Editing writes back to the sheet in stage 2.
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
  const body = rows.map(r => `<tr class="${CAL_CLOSED.includes(r.v.status) ? 'cal-closed' : ''}"><td class="cal-sticky"><a href="${esc(sheetUrl(r.row))}" target="_blank" rel="noopener" title="Open this row in the sheet">${r.row}</a></td>${d.cols.map(c => `<td class="cal-${c.type}">${calCell(c, r)}</td>`).join('')}</tr>`).join('');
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
function showLong(row, col){
  const d = CAL.data[CAL.key]; const r = d && d.rows.find(x => x.row === row); if (!r) return;
  const c = d.cols.find(x => x.k === col), url = safeUrl(r.l[col]);
  $('cal-long-title').textContent = `${c.label} · row ${row}${r.v.type ? ' · ' + r.v.type : ''}`;
  $('cal-long-body').textContent = r.v[col] || '';
  $('cal-long-link').hidden = !url; if (url) $('cal-long-link').href = url;
  $('cal-long').hidden = false;
}
$('cal-client').addEventListener('change', e => { CAL.key = e.target.value; ls.set('rcs_cal_client', CAL.key); renderCalendar(); loadCalendar(false); });
['cal-status', 'cal-editor'].forEach(id => $(id).addEventListener('change', renderCalendar));
$('cal-search').addEventListener('input', renderCalendar);
$('cal-refresh').addEventListener('click', () => loadCalendar(true));
$('cal-table').addEventListener('click', e => {
  const th = e.target.closest('th[data-sort]');
  if (th) { const k = th.dataset.sort; CAL.sort = {k, dir: CAL.sort.k === k ? -CAL.sort.dir : 1}; renderCalendar(); return; }
  const b = e.target.closest('.cal-long'); if (b) showLong(Number(b.dataset.row), b.dataset.col);
});
$('cal-long').addEventListener('click', e => { if (e.target.id === 'cal-long' || e.target.id === 'cal-long-close') $('cal-long').hidden = true; });
initCalendar();
