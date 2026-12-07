// ── Atividades ───────────────────────────────────────────────
let tGroup = 'owner';
// Ordem do quadro: concluídas no fim; cartões com posição manual (prio, ao arrastar) primeiro, nessa ordem;
// os demais em seguida pela regra antiga (em andamento, prazo, criação).
const hasPrio = t => t.prio !== '' && t.prio != null && !isNaN(Number(t.prio));
function byPriority(a, b){
  const done = (a.status === 'done') - (b.status === 'done'); if (done) return done;
  const pa = hasPrio(a), pb = hasPrio(b);
  if (pa && pb) return Number(a.prio) - Number(b.prio) || (a.created||0)-(b.created||0);
  if (pa !== pb) return pa ? -1 : 1;
  const st = t => (t.status === 'doing' ? 0 : 1);
  return st(a)-st(b) || (a.due||'9999').localeCompare(b.due||'9999') || (a.created||0)-(b.created||0);
}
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
  return `<div class="task ${t.status==='done'?'done':''}" data-id="${esc(t.id)}" ${t.status!=='done'?'draggable="true"':''}>
    <input type="checkbox" data-act="toggle" ${t.status==='done'?'checked':''} aria-label="Concluir">
    <div><div class="t-text" data-act="open">${esc(t.text)}</div>${t.desc ? `<div class="t-desc" data-act="open">${esc(t.desc.split('\n')[0])}</div>` : ''}
      <div class="t-meta">${showClient && t.client ? pill(t.client, color) : ''}${showOwner && t.owner ? `<b>${esc(t.owner)}</b>` : ''}${dueBadge(t)}
        ${t.status==='doing' ? '<span class="t-doing">EM ANDAMENTO</span>' : ''}
        <span class="t-act">${t.status!=='done' ? `<button data-act="doing">${t.status==='doing'?'pausar':'iniciar'}</button>` : ''}<button data-act="open">abrir</button><button data-act="del" class="danger">apagar</button></span></div></div></div>`;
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
    <div class="improve-list" data-g="__melhoria">${imp.sort(byPriority).map(t => taskCard(t, true, true)).join('')}</div>` : '';
  list.sort(byPriority);
  const groups = tGroup === 'owner' ? TEAM.concat([...new Set(list.map(t => t.owner).filter(o => o && !TEAM.includes(o)))]) : clientNames().filter(c => list.some(t => t.client === c));
  const html = groups.map(g => {
    const items = list.filter(t => (tGroup === 'owner' ? t.owner : t.client) === g);
    if (tGroup === 'owner' && fo && g !== fo) return '';
    const open = items.filter(t => t.status !== 'done').length;
    const late = items.filter(t => t.status !== 'done' && t.due && daysFromToday(parseDate(t.due)) < 0).length;
    return `<div class="col" data-g="${esc(g)}"><h3>${esc(g)} <span class="count">${open}</span>${late?`<span class="badge b-red">${late} atrasada${late>1?'s':''}</span>`:''}</h3>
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
    const j = await api('task_add', {task: {...body, status:'todo', meeting: ymd(TODAY)}}, true); TASKS.push({...j.task, created:Number(j.task.created)});
    renderTasks(); buildOverview(); $('t-text').value = ''; $('t-due').value = '';
  } catch (err) { $('task-status').textContent = 'Não foi possível salvar (' + (err.code||'erro') + ').'; }
  $('t-save').disabled = false;
}

// ── Cartão aberto: título, descrição e todos os campos ──
let openId = null;
function openTask(id){
  const t = TASKS.find(x => x.id === id); if (!t) return; openId = id;
  const owners = TEAM.concat(t.owner && !TEAM.includes(t.owner) ? [t.owner] : []);
  const clients = clientNames().concat(t.client && !clientNames().includes(t.client) ? [t.client] : []);
  const opt = (list, v) => list.map(o => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('');
  $('tm-text').value = t.text || ''; $('tm-desc').value = t.desc || '';
  $('tm-kind').value = t.kind || ''; $('tm-status').value = t.status || 'todo'; $('tm-due').value = t.due || '';
  $('tm-owner').innerHTML = opt(owners, t.owner); $('tm-client').innerHTML = opt(clients, t.client);
  const when = ms => ms ? new Date(Number(ms)).toLocaleString('pt-BR', {day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}) : '—';
  $('tm-meta').textContent = `Criada em ${when(t.created)} · atualizada em ${when(t.updated)}${t.done_at ? ' · concluída em ' + when(t.done_at) : ''}`;
  $('tm-del').textContent = 'Apagar'; $('tm-msg').textContent = '';
  $('task-modal').hidden = false; setTimeout(() => $('tm-desc').focus(), 30);
}
function closeTask(){ $('task-modal').hidden = true; openId = null; }
async function saveOpenTask(e){
  e.preventDefault(); const t = TASKS.find(x => x.id === openId); if (!t || !PW) return;
  const patch = {text:$('tm-text').value.trim(), desc:$('tm-desc').value, kind:$('tm-kind').value, status:$('tm-status').value,
    owner:$('tm-owner').value, client:$('tm-client').value, due:$('tm-due').value || ''};
  if (!patch.text) { $('tm-msg').textContent = 'O título não pode ficar vazio.'; return; }
  $('tm-save').disabled = true;
  try { const j = await api('task_update', {id: openId, patch}, true); Object.assign(t, j.task, {created:Number(j.task.created)}); renderTasks(); buildOverview(); closeTask(); }
  catch (err) { $('tm-msg').textContent = 'Não foi possível salvar (' + (err.code||'erro') + ').'; }
  $('tm-save').disabled = false;
}
async function deleteOpenTask(){
  const id = openId; if (!id || !PW) return;
  if ($('tm-del').textContent !== 'Confirmar exclusão') { $('tm-del').textContent = 'Confirmar exclusão'; return; }
  TASKS = TASKS.filter(x => x.id !== id); renderTasks(); buildOverview(); closeTask();
  try { await api('task_delete', {id}, true); } catch (err) { $('task-status').textContent = 'Não foi possível apagar (' + (err.code||'erro') + ').'; }
}
async function moveOpenToTop(){
  const t = TASKS.find(x => x.id === openId); if (!t) return;
  const sameCol = TASKS.filter(x => x.status !== 'done' && x.id !== t.id && (t.kind === 'melhoria' ? x.kind === 'melhoria' : x.kind !== 'melhoria' && x[tGroup] === t[tGroup])).sort(byPriority);
  closeTask(); await saveOrder([t, ...sameCol].map(x => x.id), t.id, null);
}

// ── Arrastar para priorizar (topo = mais importante) ──
// Soltar em outra coluna troca a pessoa ou o cliente, conforme o agrupamento.
async function saveOrder(ids, movedId, patch){
  const prev = TASKS.map(t => ({id:t.id, prio:t.prio, owner:t.owner, client:t.client}));
  ids.forEach((id, i) => { const t = TASKS.find(x => x.id === id); if (t) t.prio = String(i); });
  if (patch) Object.assign(TASKS.find(x => x.id === movedId) || {}, patch);
  renderTasks(); buildOverview();
  try { await api('task_reorder', {ids, moved: movedId, patch}, true); }
  catch (err) {
    prev.forEach(p => Object.assign(TASKS.find(x => x.id === p.id) || {}, p)); renderTasks();
    $('task-status').textContent = 'Não foi possível salvar a ordem (' + (err.code||'erro') + ').';
  }
}
let dragId = null;
function dropTarget(e){
  const zone = e.target.closest('[data-g]'); if (!zone || !dragId) return null;
  const card = e.target.closest('.task:not(.done)');
  const after = card ? (e.clientY - card.getBoundingClientRect().top) > card.offsetHeight / 2 : true;
  return {zone, card, after};
}
function clearDrop(){ document.querySelectorAll('.drop-before,.drop-after,.drop-zone').forEach(x => x.classList.remove('drop-before','drop-after','drop-zone')); }
function onDragStart(e){ const c = e.target.closest('.task[draggable]'); if (!c) return; dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); }
function onDragOver(e){
  const d = dropTarget(e); if (!d) return;
  const t = TASKS.find(x => x.id === dragId); const isImp = d.zone.dataset.g === '__melhoria';
  if (!t || isImp !== (t.kind === 'melhoria')) return;        // melhorias só se reordenam entre si
  e.preventDefault(); clearDrop(); d.zone.classList.add('drop-zone');
  if (d.card && d.card.dataset.id !== dragId) d.card.classList.add(d.after ? 'drop-after' : 'drop-before');
}
function onDrop(e){
  const d = dropTarget(e); clearDrop(); if (!d) return; e.preventDefault();
  const t = TASKS.find(x => x.id === dragId); if (!t) return;
  const g = d.zone.dataset.g, isImp = g === '__melhoria';
  const ids = [...d.zone.querySelectorAll('.task:not(.done)')].map(x => x.dataset.id).filter(id => id !== dragId);
  let at = ids.length;
  if (d.card && d.card.dataset.id !== dragId) at = ids.indexOf(d.card.dataset.id) + (d.after ? 1 : 0);
  else if (d.card) return;                                     // soltou sobre ele mesmo
  ids.splice(at, 0, dragId);
  const patch = !isImp && t[tGroup] !== g ? {[tGroup]: g} : null;
  saveOrder(ids, dragId, patch);
}
function onDragEnd(){ clearDrop(); document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); dragId = null; }
['board', 'improve'].forEach(id => {
  $(id).addEventListener('dragstart', onDragStart); $(id).addEventListener('dragover', onDragOver);
  $(id).addEventListener('drop', onDrop); $(id).addEventListener('dragend', onDragEnd);
});
const pendingDel = new Set();
const onTaskClick = async e => {
  const b = e.target.closest('[data-act]'); if (!b || !PW) return;
  const card = b.closest('.task'); const id = card?.dataset.id; const t = TASKS.find(x => x.id === id); if (!t) return;
  try {
    const upd = async patch => { const prev = {...t}; Object.assign(t, patch); renderTasks(); buildOverview();
      try { const j = await api('task_update', {id, patch}, true); Object.assign(t, j.task); } catch (err) { Object.assign(t, prev); renderTasks(); throw err; } };
    if (b.dataset.act === 'toggle') await upd({status: b.checked ? 'done' : 'todo'});
    else if (b.dataset.act === 'doing') await upd({status: t.status === 'doing' ? 'todo' : 'doing'});
    else if (b.dataset.act === 'open') openTask(id);
    else if (b.dataset.act === 'del') {
      if (!pendingDel.has(id)) { pendingDel.add(id); b.textContent = 'confirmar?'; setTimeout(() => { pendingDel.delete(id); if (b.isConnected) b.textContent = 'apagar'; }, 3000); return; }
      pendingDel.delete(id); TASKS = TASKS.filter(x => x.id !== id); renderTasks(); buildOverview(); await api('task_delete', {id}, true);
    }
  } catch (err) { $('task-status').textContent = 'Não foi possível salvar (' + (err.code||'erro') + ').'; }
};
$('board').addEventListener('click', onTaskClick);
$('improve').addEventListener('click', onTaskClick);
