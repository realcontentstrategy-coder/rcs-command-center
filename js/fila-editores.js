// ── Fila e editores ──────────────────────────────────────────
function fillSelect(id, values){
  const sel = $(id); const cur = sel.value; const first = sel.options[0].outerHTML;
  sel.innerHTML = first + values.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  if (values.includes(cur)) sel.value = cur;
}
function buildFilters(){
  fillSelect('f-client', [...new Set(ROWS.map(r => r._client))]);
  fillSelect('f-editor', [...new Set(ROWS.map(r => String(r.editor||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR')));
}
function renderQueue(){
  const fc = $('f-client').value, fe = $('f-editor').value, fs = $('f-status').value, q = norm($('f-search').value);
  let rows = ROWS.filter(r => !isDone(r));
  if (fc) rows = rows.filter(r => r._client === fc);
  if (fe) rows = rows.filter(r => String(r.editor||'').trim() === fe);
  if (q) rows = rows.filter(r => norm([r._client, r.editor, r.title, r.category, r.status].join(' ')).includes(q));
  if (['overdue','crit','soon','ok'].includes(fs)) rows = rows.filter(r => urgencyOf(r) === fs);
  else if (fs === 'blocked') rows = rows.filter(isBlocked);
  else if (fs === 'no-editor') rows = rows.filter(noEditor);
  rows.sort(byDate);
  $('queue-table').innerHTML = rows.length ? fullTable(rows, true) : `<div class="empty-state">${ALL.length ? 'Nenhum conteúdo com esses filtros' : 'Baixando as planilhas…'}</div>`;
}
let openEditor = null;
const edName = r => String(r.editor||'').trim() || '(Sem editor)';
function buildEditors(){
  const map = {};
  ROWS.filter(r => !isDone(r)).forEach(r => {
    const e = map[edName(r)] || (map[edName(r)] = {total:0, crit:0, overdue:0, week:0}); e.total++;
    const u = urgencyOf(r); if (u === 'crit') e.crit++; if (u === 'overdue') e.overdue++;
    if (r._date && daysFromToday(r._date) >= 0 && daysFromToday(r._date) <= 7) e.week++;
  });
  const list = Object.entries(map).sort((a,b) => (b[1].overdue+b[1].crit) - (a[1].overdue+a[1].crit) || b[1].total - a[1].total);
  $('editor-grid').innerHTML = list.length ? list.map(([n, d]) => `<button class="editor-card" data-editor="${esc(n)}">
    <div class="e-name">${esc(n)}</div><div class="editor-stat-row">
      <div><div class="e-num">${d.total}</div><div class="e-lbl">Na fila</div></div>
      <div><div class="e-num">${d.week}</div><div class="e-lbl">Próx. 7 dias</div></div>
      <div><div class="e-num" style="color:${d.overdue?'var(--red)':'var(--fg3)'}">${d.overdue}</div><div class="e-lbl">Atrasados</div></div>
      <div><div class="e-num" style="color:${d.crit?'var(--orange)':'var(--fg3)'}">${d.crit}</div><div class="e-lbl">Urgentes</div></div></div></button>`).join('')
    : `<div class="empty-state">Nenhum conteúdo em produção</div>`;
}
function openEditorQueue(name){
  openEditor = name; $('editor-queue-name').textContent = name;
  const rows = ROWS.filter(r => edName(r) === name && !isDone(r)).sort(byDate);
  $('editor-queue-table').innerHTML = rows.length ? fullTable(rows, true) : `<div class="empty-state">Nada na fila</div>`;
  $('editor-queue-section').hidden = false; $('editor-grid-section').hidden = true;
}
function closeEditorQueue(){ openEditor = null; $('editor-queue-section').hidden = true; $('editor-grid-section').hidden = false; }
