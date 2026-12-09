// ── Fila e editores ──────────────────────────────────────────
function fillSelect(id, values){
  const sel = $(id); const cur = sel.value; const first = sel.options[0].outerHTML;
  sel.innerHTML = first + values.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  if (values.includes(cur)) sel.value = cur;
}
function buildFilters(){
  fillSelect('f-client', [...new Set(ROWS.map(r => r._client))]);
  fillSelect('f-editor', [...new Set(ROWS.map(r => who(r.editor)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en')));
}
function renderQueue(){
  const fc = $('f-client').value, fe = VIEW.role === 'editor' ? VIEW.who : $('f-editor').value, fs = $('f-status').value, q = norm($('f-search').value);
  let rows = fs === 'issues' ? ROWS.filter(r => rowIssues(r).length) : ROWS.filter(r => !isDone(r));
  if (fc) rows = rows.filter(r => r._client === fc);
  if (fe) rows = rows.filter(r => who(r.editor) === fe);
  if (q) rows = rows.filter(r => norm([r._client, r.editor, r.title, r.category, r.status, statusEn(r.status)].join(' ')).includes(q));
  if (['overdue','crit','soon','ok'].includes(fs)) rows = rows.filter(r => urgencyOf(r) === fs);
  else if (fs === 'blocked') rows = rows.filter(isBlocked);
  else if (fs === 'no-editor') rows = rows.filter(noEditor);
  else if (fs === 'backlog') rows = rows.filter(r => !r._date);
  rows.sort(byDate);
  if (typeof renderApprovals === 'function') renderApprovals();
  $('queue-table').innerHTML = rows.length ? fullTable(rows, true) : `<div class="empty-state">${ALL.length ? 'No content with these filters' : 'Loading the sheets…'}</div>`;
}
let openEditor = null;
const edName = r => who(r.editor) || '(No editor)';
// O editor responde pelo que está em Gravado/Em edição (prazo = data de entrega, ou a de postagem se não houver).
// Vídeo já entregue não conta como atraso dele; se faltar a data em que entregou, vira "A preencher".
const fillIssue = r => rowIssues(r).some(x => x.k === 'delivered');
function buildEditors(){
  const map = {}; const E = n => map[n] || (map[n] = {total:0, crit:0, overdue:0, week:0, fill:0});
  ROWS.forEach(r => {
    if (EDIT_STAGES.includes(r._ns)) {
      const e = E(edName(r)); e.total++;
      if (editorLate(r)) e.overdue++; else if (editorSoon(r)) e.crit++;
      const d = editorDue(r); if (d && daysFromToday(d) >= 0 && daysFromToday(d) <= 7) e.week++;
    }
    if (fillIssue(r)) E(edName(r)).fill++;
  });
  const list = Object.entries(map).sort((a,b) => (b[1].overdue+b[1].crit+b[1].fill) - (a[1].overdue+a[1].crit+a[1].fill) || b[1].total - a[1].total);
  $('editor-grid').innerHTML = list.length ? list.map(([n, d]) => `<button class="editor-card" data-editor="${esc(n)}">
    <div class="e-name">${esc(n)}</div><div class="editor-stat-row">
      <div><div class="e-num">${d.total}</div><div class="e-lbl">To edit</div></div>
      <div><div class="e-num">${d.week}</div><div class="e-lbl">Next 7 days</div></div>
      <div><div class="e-num" style="color:${d.overdue?'var(--red)':'var(--fg3)'}">${d.overdue}</div><div class="e-lbl">Late</div></div>
      <div><div class="e-num" style="color:${d.crit?'var(--orange)':'var(--fg3)'}">${d.crit}</div><div class="e-lbl">Urgent</div></div>
      <div><div class="e-num" style="color:${d.fill?'var(--orange)':'var(--fg3)'}">${d.fill}</div><div class="e-lbl">To fill in</div></div></div></button>`).join('')
    : `<div class="empty-state">No content in production</div>`;
}
function openEditorQueue(name){
  openEditor = name; $('editor-queue-name').textContent = name;
  const mine = ROWS.filter(r => edName(r) === name);
  const edit = mine.filter(r => EDIT_STAGES.includes(r._ns)).sort((a,b) => (editorDue(a)||new Date(2099,0,1)) - (editorDue(b)||new Date(2099,0,1)));
  const fill = mine.filter(fillIssue).sort(byDate);
  const after = mine.filter(r => !EDIT_STAGES.includes(r._ns) && !isDone(r) && !fillIssue(r)).sort(byDate);
  const sec = (t, sub, rows, badge) => `<h3 class="eq-h">${t} <span class="count">${rows.length}</span></h3><p class="faint eq-sub">${sub}</p>` + (rows.length ? fullTable(rows, true, badge) : '<div class="empty-state">Nothing here</div>');
  $('editor-queue-table').innerHTML =
      sec('To edit', 'Recorded or being edited. Lateness counts from the delivery date (or the posting date if there is none).', edit, editorBadge)
    + sec('To fill in on the sheet', 'The video is past editing, but "Date it was delivered" is empty.', fill, fillBadge)
    + sec('Already delivered', 'With RCS, the client, or scheduled. Not pending on the editor.', after, () => '');
  if (!$('payout-section').hidden) return;   // Payout mode keeps its own screen
  $('editor-queue-section').hidden = false; $('editor-grid-section').hidden = true;
}
function closeEditorQueue(){ openEditor = null; $('editor-queue-section').hidden = true; $('editor-grid-section').hidden = !$('payout-section').hidden; }
