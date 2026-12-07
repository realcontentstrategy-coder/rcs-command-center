// ── Atividades ───────────────────────────────────────────────
let tGroup = 'owner', editingId = null;
const clientNames = () => [...SOURCES.filter(s => !s.off || enabled[s.key]).map(s => s.name), ...OTHER_CLIENTS];
function fillTaskSelects(){
  const owners = TEAM.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('');
  const clients = clientNames().map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  const keep = (id, html, first='') => { const el = $(id), v = el.value; el.innerHTML = first + html; if (v) el.value = v; };
  keep('t-owner', owners); keep('t-client', clients);
  keep('t-fowner', owners, '<option value="">Todas as pessoas</option>'); keep('t-fclient', clients, '<option value="">Todos os clientes</option>');
}
function dueBadge(t){
  if (!t.due) return '';
  const d = parseDate(t.due); const diff = daysFromToday(d);
  if (t.status === 'done') return `<span class="faint">prazo ${fmtDate(d)}</span>`;
  const cls = diff < 0 ? 'b-red' : diff <= 1 ? 'b-orange' : diff <= 3 ? 'b-yellow' : 'b-gray';
  return `<span class="badge ${cls}">${diff < 0 ? Math.abs(diff)+'d atrasada' : diff === 0 ? 'hoje' : diff === 1 ? 'amanhã' : 'até '+fmtDate(d)}</span>`;
}
function taskCard(t, showClient, showOwner){
  const color = srcOf(SOURCES.find(s => s.name === t.client)?.key)?.color || '#57606a';
  return `<div class="task ${t.status==='done'?'done':''}" data-id="${esc(t.id)}">
    <input type="checkbox" data-act="toggle" ${t.status==='done'?'checked':''} aria-label="Concluir">
    <div><div class="t-text">${esc(t.text)}</div>
      <div class="t-meta">${showClient && t.client ? pill(t.client, color) : ''}${showOwner && t.owner ? `<b>${esc(t.owner)}</b>` : ''}${dueBadge(t)}
        ${t.status==='doing' ? '<span class="t-doing">EM ANDAMENTO</span>' : ''}
        <span class="t-act">${t.status!=='done' ? `<button data-act="doing">${t.status==='doing'?'pausar':'iniciar'}</button>` : ''}<button data-act="edit">editar</button><button data-act="del" class="danger">apagar</button></span></div></div></div>`;
}
function renderTasks(){
  const fc = $('t-fclient').value, fo = $('t-fowner').value, showDone = $('t-showdone').checked;
  let list = TASKS.filter(t => (showDone || t.status !== 'done') && (!fc || t.client === fc) && (!fo || t.owner === fo));
  // Melhorias de gestão/tec: decisões de processo para consultar o time, em seção própria
  const imp = list.filter(t => t.kind === 'melhoria'); list = list.filter(t => t.kind !== 'melhoria');
  const impOpen = imp.filter(t => t.status !== 'done').length;
  $('improve').hidden = !imp.length;
  $('improve').innerHTML = imp.length ? `<h3>Melhorias de gestão/tec <span class="count">${impOpen}</span></h3>
    <p class="faint eq-sub">Pontos de processo para decidir com o time antes de mudar planilha ou painel.</p>
    <div class="improve-list">${imp.sort((a,b) => (a.status==='done')-(b.status==='done') || (a.created||0)-(b.created||0)).map(t => taskCard(t, true, true)).join('')}</div>` : '';
  const order = t => (t.status === 'done' ? 2 : t.status === 'doing' ? 0 : 1);
  list.sort((a,b) => order(a)-order(b) || (a.due||'9999').localeCompare(b.due||'9999') || (a.created||0)-(b.created||0));
  const groups = tGroup === 'owner' ? TEAM.concat([...new Set(list.map(t => t.owner).filter(o => o && !TEAM.includes(o)))]) : clientNames().filter(c => list.some(t => t.client === c));
  const html = groups.map(g => {
    const items = list.filter(t => (tGroup === 'owner' ? t.owner : t.client) === g);
    if (tGroup === 'owner' && fo && g !== fo) return '';
    const open = items.filter(t => t.status !== 'done').length;
    const late = items.filter(t => t.status !== 'done' && t.due && daysFromToday(parseDate(t.due)) < 0).length;
    return `<div class="col"><h3>${esc(g)} <span class="count">${open}</span>${late?`<span class="badge b-red">${late} atrasada${late>1?'s':''}</span>`:''}</h3>
      ${items.map(t => taskCard(t, tGroup === 'owner', tGroup === 'client')).join('') || '<div class="faint" style="font-size:12px;padding:4px">Nada aberto</div>'}</div>`;
  }).join('');
  if (TASKS_READY) $('task-status').textContent = `${TASKS.filter(t => t.status !== 'done').length} abertas`;
  $('board').innerHTML = html || `<div class="empty-state">${TASKS_READY ? 'Nenhuma atividade com esses filtros' : 'Carregando atividades…'}</div>`;
}
async function saveTask(e){
  e.preventDefault(); if (!PW) return;
  const text = $('t-text').value.trim(); if (!text) return;
  const body = {text, owner:$('t-owner').value, client:$('t-client').value, due:$('t-due').value || '', kind:$('t-kind').value};
  $('t-save').disabled = true;
  try {
    if (editingId) { const j = await api('task_update', {id: editingId, patch: body}, true); TASKS = TASKS.map(t => t.id === editingId ? {...j.task, created:Number(j.task.created)} : t); }
    else { const j = await api('task_add', {task: {...body, status:'todo', meeting: ymd(TODAY)}}, true); TASKS.push({...j.task, created:Number(j.task.created)}); }
    renderTasks(); buildOverview();
    $('t-text').value = ''; $('t-due').value = ''; cancelEdit();
  } catch (err) { $('task-status').textContent = 'Não foi possível salvar (' + (err.code||'erro') + ').'; }
  $('t-save').disabled = false;
}
function cancelEdit(){ editingId = null; $('t-save').textContent = 'Adicionar'; $('t-cancel-edit').hidden = true; }
const pendingDel = new Set();
const onTaskClick = async e => {
  const b = e.target.closest('[data-act]'); if (!b || !PW) return;
  const card = b.closest('.task'); const id = card?.dataset.id; const t = TASKS.find(x => x.id === id); if (!t) return;
  try {
    const upd = async patch => { const prev = {...t}; Object.assign(t, patch); renderTasks(); buildOverview();
      try { const j = await api('task_update', {id, patch}, true); Object.assign(t, j.task); } catch (err) { Object.assign(t, prev); renderTasks(); throw err; } };
    if (b.dataset.act === 'toggle') await upd({status: b.checked ? 'done' : 'todo'});
    else if (b.dataset.act === 'doing') await upd({status: t.status === 'doing' ? 'todo' : 'doing'});
    else if (b.dataset.act === 'edit') {
      editingId = id; $('t-text').value = t.text || ''; $('t-kind').value = t.kind || ''; $('t-owner').value = t.owner || TEAM[0]; $('t-client').value = t.client || ''; $('t-due').value = t.due || '';
      $('t-save').textContent = 'Salvar'; $('t-cancel-edit').hidden = false; $('t-text').focus(); window.scrollTo({top:0, behavior:'smooth'});
    } else if (b.dataset.act === 'del') {
      if (!pendingDel.has(id)) { pendingDel.add(id); b.textContent = 'confirmar?'; setTimeout(() => { pendingDel.delete(id); if (b.isConnected) b.textContent = 'apagar'; }, 3000); return; }
      pendingDel.delete(id); TASKS = TASKS.filter(x => x.id !== id); renderTasks(); buildOverview(); await api('task_delete', {id}, true);
    }
  } catch (err) { $('task-status').textContent = 'Não foi possível salvar (' + (err.code||'erro') + ').'; }
};
$('board').addEventListener('click', onTaskClick);
$('improve').addEventListener('click', onTaskClick);
