// ── Production board ─────────────────────────────────────────
// Kanban of the content itself (one card = one row of the client's calendar), by status, as the meeting of
// 2026-12-07 asked. Separate from Tasks (people's to-dos). Same data and same write rule as Calendar:
// dragging a card to another column writes the new status in the client's sheet (with `expect`).
const PROD_COLS = ['Idea', 'Need to create script', 'Script - for approval', 'To record', 'Recorded', 'To edit', 'Change',
  'Edited', 'Approved - RCS', 'Approved', 'Scheduled', 'Posted'];
const PROD_SHORT = {'Need to create script':'Need script', 'Script - for approval':'Script approval', 'Approved - RCS':'Approved RCS'};
const PROD_INTO = {'Posted Trials':'Posted', 'Not approved - Re make':'Change'};   // statuses shown in another column
const PROD_EDITING = ['Recorded', 'To edit', 'Change'];                                // the editor's deadline applies here
const PROD_POSTED_DAYS = 14;
const PROD = {client: ls.get('rcs_prod_client', '__all'), person: ls.get('rcs_prod_person', ''), loading: new Set(), dragKey: null, dragRow: null};
const prodSources = () => SOURCES.filter(s => !s.off && inView(s));
// Who on the team answers for a card at each stage (shown in Tasks with the person's "Production" switch on).
// 'am' = the client's account manager; 'editor' = the video's editor (not a team column).
const PROD_OWNER = {'Idea':'am', 'Need to create script':'am', 'Script - for approval':'Let', 'To record':'Let',
  'Recorded':'editor', 'To edit':'editor', 'Change':'editor', 'Edited':'Let', 'Approved - RCS':'am', 'Approved':'am', 'Scheduled':'am'};
function prodOwner(it){ const w = PROD_OWNER[it.col]; return w === 'am' ? it.src.am : w === 'editor' ? who(it.r.v.editor) : w || ''; }

// all = every loaded client, ignoring the board's filters (used by Tasks)
function prodItems(all){
  const keys = all || PROD.client === '__all' ? prodSources().map(s => s.key) : [PROD.client];
  const q = all ? '' : norm($('prod-search').value), p = all ? '' : PROD.person;
  const out = [];
  keys.forEach(key => {
    const d = CAL.data[key], src = SOURCES.find(s => s.key === key); if (!d) return;
    if (p.startsWith('am:') && src.am !== p.slice(3)) return;
    d.rows.forEach(r => {
      const col = PROD_INTO[r.v.status] || r.v.status; if (!PROD_COLS.includes(col)) return;
      if (p.startsWith('ed:') && who(r.v.editor) !== p.slice(3)) return;
      if (p.startsWith('who:') && prodOwner({col, src, r}) !== p.slice(4)) return;
      const title = r.v.type || r.v.category || String(r.v.script || '').split('\n')[0] || `Row ${r.row}`;
      if (q && !norm([title, r.v.editor, r.v.script, src.name].join(' ')).includes(q)) return;
      const dueS = PROD_EDITING.includes(col) ? (r.v.delivery || r.v.posting) : r.v.posting;
      const due = dueS ? parseDate(dueS) : null;
      out.push({key, src, r, col, title, due, dueKind: PROD_EDITING.includes(col) && r.v.delivery ? 'delivery' : 'posting'});
    });
  });
  return out;
}
function prodCard(it){
  const {r, due} = it, late = due && due < TODAY && it.col !== 'Posted';
  const dueTxt = due ? `${it.col === 'Posted' ? 'Posted' : it.dueKind === 'delivery' ? 'Delivery' : 'Posting'} ${fmtDate(due)}` : 'No date';
  const saving = CAL.saving === it.key + r.row + 'status';
  return `<div class="prod-card${saving ? ' saving' : ''}${late ? ' late' : ''}" draggable="true" data-key="${it.key}" data-row="${r.row}" title="Click to open · drag to change the status">
    <div class="prod-title">${esc(it.title)}</div>
    <div class="prod-meta">${PROD.client === '__all' ? `<span class="prod-client">${esc(it.src.name)}</span>` : ''}${r.v.editor ? chip('editor', r.v.editor, false).replace('<i>▾</i>', '') : ''}</div>
    ${typeof rcsOk === 'function' && it.col === 'Script - for approval' ? `<div class="prod-fb ${rcsOk(it.key, r) ? 'ok' : ''}">${rcsOk(it.key, r) ? 'With the client' : 'Waiting for RCS approval'}</div>` : ''}
    ${typeof fbOpen === 'function' && fbOpen(it.key, r) ? `<div class="prod-fb" title="${esc(fbOpen(it.key, r).text)}">Client asked for changes</div>` : ''}
    <div class="prod-due${late ? ' late' : ''}">${late ? 'Late · ' : ''}${dueTxt}${TEAM.includes(prodOwner(it)) ? ` · <b>${esc(prodOwner(it))}</b>` : ''}</div></div>`;
}
function renderBoard(){
  if (!$('prod-board')) return;
  const items = prodItems(), byCol = Object.fromEntries(PROD_COLS.map(c => [c, []]));
  items.forEach(it => byCol[it.col].push(it));
  const recent = new Date(TODAY); recent.setDate(recent.getDate() - PROD_POSTED_DAYS);
  let olderPosted = 0;
  byCol.Posted = byCol.Posted.filter(it => { const keep = it.due && it.due >= recent; if (!keep) olderPosted++; return keep; });
  Object.values(byCol).forEach(list => list.sort((a, b) => (a.due ? 0 : 1) - (b.due ? 0 : 1) || (a.due - b.due) || a.r.row - b.r.row));
  const cols = PROD_COLS.map(c => {
    const [bg, fg] = CHIP[STATUS_CHIP[c] || 'gray'], list = byCol[c];
    const lateN = list.filter(it => it.due && it.due < TODAY && c !== 'Posted').length;
    return `<div class="prod-col" data-col="${esc(c)}">
      <div class="prod-col-h" style="background:${bg};color:${fg}"><span>${esc(PROD_SHORT[c] || c)}</span><span>${lateN ? `<b title="late">${lateN} late</b> · ` : ''}${list.length}</span></div>
      <div class="prod-cards">${list.map(prodCard).join('') || '<div class="prod-empty">—</div>'}${c === 'Posted' && olderPosted ? `<div class="prod-empty">+${olderPosted} posted before the last ${PROD_POSTED_DAYS} days</div>` : ''}</div></div>`;
  }).join('');
  $('prod-board').innerHTML = `<div class="prod-board">${cols}</div>`;
  const keys = PROD.client === '__all' ? prodSources().map(s => s.key) : [PROD.client];
  const missing = keys.filter(k => !CAL.data[k]).length;
  $('prod-meta').textContent = `${items.length - olderPosted} cards` + (missing ? ` · loading ${missing} client${missing > 1 ? 's' : ''}…` : '') + ' · from the client sheets (Aug 1 on plus open backlog)';
}
function fillBoardFilters(){
  $('prod-client').innerHTML = '<option value="__all">All clients</option>' + prodSources().map(s => `<option value="${s.key}">${esc(s.name)}</option>`).join('');
  if (![...$('prod-client').options].some(o => o.value === PROD.client)) PROD.client = '__all';
  $('prod-client').value = PROD.client;
  const ams = [...new Set(prodSources().map(s => s.am).filter(Boolean))];
  const eds = [...new Set(Object.values(CAL.data).flatMap(d => d.rows.map(r => who(r.v.editor))).filter(Boolean))].sort();
  if (PROD.person.startsWith('ed:') && !eds.includes(PROD.person.slice(3))) eds.push(PROD.person.slice(3));
  $('prod-person').innerHTML = '<option value="">Everyone</option>' +
    `<optgroup label="Responsible now">${TEAM.map(a => `<option value="who:${esc(a)}">${esc(a)}</option>`).join('')}</optgroup>` +
    `<optgroup label="Account manager">${ams.map(a => `<option value="am:${esc(a)}">${esc(a)}'s clients</option>`).join('')}</optgroup>` +
    (eds.length ? `<optgroup label="Editor">${eds.map(e => `<option value="ed:${esc(e)}">${esc(e)}</option>`).join('')}</optgroup>` : '');
  $('prod-person').value = PROD.person;
}
async function loadBoard(refresh, all){
  if (!PW) return;
  const keys = all || PROD.client === '__all' ? prodSources().map(s => s.key) : [PROD.client];
  const todo = keys.filter(k => refresh || (!CAL.data[k] && !PROD.loading.has(k)));
  if (refresh) todo.forEach(k => delete CAL.data[k]);
  renderBoard();
  await Promise.all(todo.map(async key => {
    PROD.loading.add(key);
    try { const j = await api('calendar', {client: key, refresh: refresh ? '1' : ''}); CAL.data[key] = j.calendar; }
    catch (err) { calMsg(`Couldn't read ${SOURCES.find(s => s.key === key).name}: ${err.message || err.code || 'error'}`, true); }
    PROD.loading.delete(key); fillBoardFilters(); if (typeof refreshHashes === 'function') await refreshHashes(); renderBoard(); if (CAL.key === key) renderCalendar(); if (tMode !== 'production') renderTasks();
  }));
}
function openBoard(){ fillBoardFilters(); renderBoard(); loadBoard(false); if (typeof loadFeedback === 'function') loadFeedback(); }

// ── Drag a card to another column = change its status in the sheet ──
$('prod-board').addEventListener('dragstart', e => {
  const c = e.target.closest('.prod-card'); if (!c) return;
  PROD.dragKey = c.dataset.key; PROD.dragRow = Number(c.dataset.row); c.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.key + ':' + c.dataset.row);
});
$('prod-board').addEventListener('dragend', () => { PROD.dragKey = null; document.querySelectorAll('.prod-card.dragging, .prod-col.drop-zone').forEach(x => x.classList.remove('dragging', 'drop-zone')); });
$('prod-board').addEventListener('dragover', e => {
  const col = e.target.closest('.prod-col'); if (!col || !PROD.dragKey) return;
  e.preventDefault(); document.querySelectorAll('.prod-col.drop-zone').forEach(x => x !== col && x.classList.remove('drop-zone')); col.classList.add('drop-zone');
});
$('prod-board').addEventListener('drop', async e => {
  const col = e.target.closest('.prod-col'); if (!col || !PROD.dragKey) return; e.preventDefault();
  const key = PROD.dragKey, row = PROD.dragRow, status = col.dataset.col; col.classList.remove('drop-zone');
  const d = CAL.data[key], r = d && d.rows.find(x => x.row === row); if (!r) return;
  if ((PROD_INTO[r.v.status] || r.v.status) === status) return;
  const name = SOURCES.find(s => s.key === key).name;
  if (d.status && !d.status.includes(status)) { calMsg(`${name}'s sheet has no "${status}" option. Nothing was written.`, true); return; }
  if (await saveCell(row, 'status', status, key)) calMsg(`${name} row ${row} → ${status}, saved in the sheet.`);
});
$('prod-board').addEventListener('click', e => {
  const c = e.target.closest('.prod-card'); if (c) openContent(c.dataset.key, Number(c.dataset.row));
});
$('prod-client').addEventListener('change', e => { PROD.client = e.target.value; ls.set('rcs_prod_client', PROD.client); renderBoard(); loadBoard(false); });
$('prod-person').addEventListener('change', e => { PROD.person = e.target.value; ls.set('rcs_prod_person', PROD.person); renderBoard(); });
$('prod-search').addEventListener('input', renderBoard);
$('prod-refresh').addEventListener('click', () => { loadBoard(true); if (typeof loadFeedback === 'function') loadFeedback(); });
