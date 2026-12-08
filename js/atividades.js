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
  const clients = clientNames().map(c => `<option value="${esc(c)}">${esc(clientLabel(c))}</option>`).join('');
  const keep = (id, html, first='') => { const el = $(id), v = el.value; el.innerHTML = first + html; if (v) el.value = v; };
  keep('t-owner', owners); keep('t-client', clients);
  keep('t-fowner', owners, '<option value="">All people</option>'); keep('t-fclient', clients, '<option value="">All clients</option>');
}
function dueBadge(t){
  if (!t.due) return '';
  const d = parseDate(t.due); const diff = daysFromToday(d);
  if (t.status === 'done') return `<span class="faint">due ${fmtDate(d)}</span>`;
  const cls = diff < 0 ? 'b-red' : diff <= 1 ? 'b-orange' : diff <= 3 ? 'b-yellow' : 'b-gray';
  return `<span class="badge ${cls}">${diff < 0 ? Math.abs(diff)+'d late' : diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : 'by '+fmtDate(d)}</span>`;
}
// Areas of the company (filter on the board). Old "melhoria" cards count as Process & tech.
const AREAS = [['production','Production','#0a53a8','#bfe1f6'], ['clients','Clients','#11734b','#d4edbc'], ['process','Process & tech','#5a3286','#e6cff2'],
  ['sales','Sales & marketing','#753800','#ffc8aa'], ['admin','Admin & finance','#3c4043','#e8eaed']];
const AREA = Object.fromEntries(AREAS.map(([k, l, fg, bg]) => [k, {k, l, fg, bg}]));
const areaOf = t => t.area || (t.kind === 'melhoria' ? 'process' : '');
const areaTag = k => AREA[k] ? `<span class="area-tag" style="background:${AREA[k].bg};color:${AREA[k].fg}">${esc(AREA[k].l)}</span>` : '';
let tMode = ls.get('rcs_board_mode', 'tasks');              // tasks | production | gantt
const prodFor = new Set(ls.get('rcs_task_prod', []));      // people whose production cards show in Tasks
function taskCard(t, showClient, showOwner){
  const color = srcOf(SOURCES.find(s => s.name === t.client)?.key)?.color || '#57606a';
  const late = t.status !== 'done' && t.due && daysFromToday(parseDate(t.due)) < 0;
  return `<div class="tcard prod-card${t.status==='done'?' done':''}${late?' late':''}${t.status==='doing'?' doing':''}" data-id="${esc(t.id)}" ${t.status!=='done'?'draggable="true"':''}>
    <div class="tc-top"><input type="checkbox" data-act="toggle" ${t.status==='done'?'checked':''} aria-label="Done"><div class="prod-title" data-act="open">${esc(t.text)}</div></div>
    ${t.desc ? `<div class="t-desc" data-act="open">${esc(t.desc.split('\n')[0])}</div>` : ''}
    <div class="prod-meta">${areaTag(areaOf(t))}${showClient && t.client ? pill(t.client, color) : ''}${showOwner && t.owner ? `<b class="tc-owner">${esc(t.owner)}</b>` : ''}${t.status==='doing' ? '<span class="t-doing">IN PROGRESS</span>' : ''}${dueBadge(t)}</div></div>`;
}
// production cards of one team member (see prodOwner in producao.js), read-only here: click opens the content card
function prodCardsFor(name){
  if (!prodFor.has(name) || typeof prodItems !== 'function') return '';
  const items = prodItems(true).filter(it => it.col !== 'Posted' && prodOwner(it) === name)
    .sort((a, b) => (a.due ? 0 : 1) - (b.due ? 0 : 1) || (a.due - b.due));
  if (!items.length) return `<div class="prod-empty">${Object.keys(CAL.data).length ? 'No production cards' : 'Loading production…'}</div>`;
  return items.map(it => { const [bg, fg] = CHIP[STATUS_CHIP[it.col] || 'gray'], late = it.due && it.due < TODAY;
    return `<div class="pcard${late ? ' late' : ''}" data-key="${it.key}" data-row="${it.r.row}" style="border-left-color:${bg}" title="Production · click to open">
      <span class="chip pill" style="background:${bg};color:${fg}"><b>${esc(PROD_SHORT[it.col] || it.col)}</b></span><span class="pcard-t">${esc(it.title)}</span>
      <span class="pcard-m">${esc(it.src.name)}${it.due ? ' · ' + (late ? 'late · ' : '') + fmtDate(it.due) : ''}</span></div>`; }).join('');
}
function taskList(){
  const fc = $('t-fclient').value, fo = $('t-fowner').value, fa = $('t-farea').value, showDone = $('t-showdone').checked;
  return TASKS.filter(t => (showDone || t.status !== 'done') && (!fc || t.client === fc) && (!fo || t.owner === fo) && (!fa || areaOf(t) === fa));
}
function renderTasks(){
  ['tasks', 'production', 'gantt'].forEach(m => { $('mode-' + m).hidden = tMode !== m; });
  $('board-mode').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.m === tMode));
  $('t-group').hidden = tMode !== 'tasks'; $('task-controls').hidden = tMode === 'production';
  if (TASKS_READY) $('task-status').textContent = `${TASKS.filter(t => t.status !== 'done').length} open tasks`;
  if (tMode === 'gantt') { renderGantt(); return; }
  if (tMode !== 'tasks') return;
  const fo = $('t-fowner').value;
  const list = taskList().sort(byPriority);
  const groups = tGroup === 'owner' ? TEAM.concat([...new Set(list.map(t => t.owner).filter(o => o && !TEAM.includes(o)))]) : clientNames().filter(c => list.some(t => t.client === c));
  const html = groups.map(g => {
    if (tGroup === 'owner' && fo && g !== fo) return '';
    const items = list.filter(t => (tGroup === 'owner' ? t.owner : t.client) === g);
    const open = items.filter(t => t.status !== 'done').length;
    const late = items.filter(t => t.status !== 'done' && t.due && daysFromToday(parseDate(t.due)) < 0).length;
    const toggle = tGroup === 'owner' && TEAM.includes(g) ? `<label class="tc-prod" title="Show this person's production cards"><input type="checkbox" data-prod="${esc(g)}" ${prodFor.has(g) ? 'checked' : ''}>Production</label>` : '';
    return `<div class="prod-col tcol" data-g="${esc(g)}"><div class="prod-col-h tcol-h"><span>${esc(clientLabel(g))} <span class="count">${open}</span>${late ? ` <b class="red">${late} late</b>` : ''}</span>${toggle}</div>
      <div class="prod-cards">${items.map(t => taskCard(t, tGroup === 'owner', tGroup === 'client')).join('') || '<div class="prod-empty">Nothing open</div>'}
      ${tGroup === 'owner' ? prodCardsFor(g) : ''}</div></div>`;
  }).join('');
  $('board').innerHTML = html ? `<div class="prod-board tboard">${html}</div>` : `<div class="empty-state">${TASKS_READY ? 'No tasks with these filters' : 'Loading tasks…'}</div>`;
}

// ── Gantt: one bar per task from its start (or creation) to its due date; production as milestones ──
function renderGantt(){
  const list = taskList(), fo = $('t-fowner').value, DAYW = 26;
  const startOf = t => parseDate(t.start) || new Date(new Date(Number(t.created) || Date.now()).setHours(0,0,0,0));
  const people = TEAM.concat([...new Set(list.map(t => t.owner).filter(o => o && !TEAM.includes(o)))]).filter(p => !fo || p === fo);
  const prodBy = {}; people.forEach(p => { if (prodFor.has(p) && typeof prodItems === 'function') prodBy[p] = prodItems(true).filter(it => it.col !== 'Posted' && it.due && prodOwner(it) === p); });
  let lo = new Date(TODAY); lo.setDate(lo.getDate() - 7); let hi = new Date(TODAY); hi.setDate(hi.getDate() + 28);
  list.forEach(t => { const a = startOf(t), b = parseDate(t.due); if (a < lo && b && b >= lo) lo = new Date(a); if (b && b > hi) hi = new Date(b); });
  Object.values(prodBy).flat().forEach(it => { if (it.due > hi) hi = new Date(it.due); });
  if ((hi - lo) / DAY > 120) hi = new Date(lo.getTime() + 120 * DAY);
  const days = Math.round((hi - lo) / DAY) + 1, W = days * DAYW, x = d => Math.round((d - lo) / DAY) * DAYW;
  let head = '', grid = '';
  for (let i = 0; i < days; i++) { const d = new Date(lo.getTime() + i * DAY), we = d.getDay() === 0 || d.getDay() === 6, first = d.getDate() === 1 || i === 0;
    head += `<div class="g-day${we ? ' we' : ''}${dkey(d) === dkey(TODAY) ? ' today' : ''}" style="left:${i * DAYW}px">${first ? `<b>${d.toLocaleDateString('en-US', {month:'short'})}</b>` : ''}${d.getDate()}</div>`;
    if (we) grid += `<div class="g-we" style="left:${i * DAYW}px;width:${DAYW}px"></div>`; }
  const rows = people.map(p => {
    const ts = list.filter(t => t.owner === p).sort((a, b) => startOf(a) - startOf(b));
    const prod = prodBy[p] || [];
    if (!ts.length && !prod.length) return '';
    const bars = ts.map(t => {
      const a = startOf(t), b = parseDate(t.due), ar = AREA[areaOf(t)], late = t.status !== 'done' && b && b < TODAY;
      const left = x(a < lo ? lo : a), right = b ? x(b > hi ? hi : b) + DAYW : left + DAYW;
      return `<div class="g-row"><div class="g-label" data-id="${esc(t.id)}" title="${esc(t.text)}">${esc(t.text)}</div>
        <div class="g-track" style="width:${W}px"><div class="g-bar ${b ? '' : 'nodue'}${late ? ' late' : ''}${t.status === 'done' ? ' done' : ''}" data-id="${esc(t.id)}"
          style="left:${left}px;width:${Math.max(right - left, DAYW)}px;background:${ar ? ar.bg : 'var(--bg3)'};color:${ar ? ar.fg : 'var(--fg)'}" title="${esc(t.text)}${b ? ' · due ' + fmtDate(b) : ' · no due date'}">${esc(t.text)}</div></div></div>`;
    }).join('');
    const ms = prod.length ? `<div class="g-row"><div class="g-label faint">Production (${prod.length})</div><div class="g-track" style="width:${W}px">${prod.map(it => {
      const [bg] = CHIP[STATUS_CHIP[it.col] || 'gray']; return `<div class="g-ms${it.due < TODAY ? ' late' : ''}" data-key="${it.key}" data-row="${it.r.row}" style="left:${x(it.due) + DAYW / 2 - 6}px;background:${bg}" title="${esc(it.src.name + ' · ' + it.title + ' · ' + it.col + ' · ' + fmtDate(it.due))}"></div>`; }).join('')}</div></div>` : '';
    return `<div class="g-person">${esc(p)}</div>${bars}${ms}`;
  }).join('');
  $('gantt').innerHTML = rows ? `<div class="g-wrap"><div class="g-inner" style="width:${W + 220}px">
    <div class="g-head"><div class="g-label"></div><div class="g-track" style="width:${W}px">${head}</div></div>
    <div class="g-body"><div class="g-grid" style="width:${W}px">${grid}<div class="g-now" style="left:${x(TODAY) + DAYW / 2}px"></div></div>${rows}</div></div></div>
    <div class="faint" style="font-size:11px;margin-top:6px">Bars go from the start date (or the day the task was created) to the due date. Diamonds are production cards of people with “Production” on in the Tasks view.</div>`
    : `<div class="empty-state">No tasks with these filters</div>`;
  const today = $('gantt').querySelector('.g-wrap'); if (today) today.scrollLeft = Math.max(0, x(TODAY) - 3 * DAYW);
}
async function saveTask(e){
  e.preventDefault(); if (!PW) return;
  const text = $('t-text').value.trim(); if (!text) return;
  const body = {text, owner:$('t-owner').value, client:$('t-client').value, due:$('t-due').value || '', area:$('t-area').value};
  $('t-save').disabled = true;
  try {
    const j = await api('task_add', {task: {...body, status:'todo', meeting: ymd(TODAY)}}, true); TASKS.push({...j.task, created:Number(j.task.created)});
    renderTasks(); buildOverview(); $('t-text').value = ''; $('t-due').value = '';
  } catch (err) { $('task-status').textContent = "Couldn't save (" + (err.code||'error') + ').'; }
  $('t-save').disabled = false;
}

// ── Cartão aberto: título, descrição e todos os campos ──
let openId = null;
function openTask(id){
  const t = TASKS.find(x => x.id === id); if (!t) return; openId = id;
  const owners = TEAM.concat(t.owner && !TEAM.includes(t.owner) ? [t.owner] : []);
  const clients = clientNames().concat(t.client && !clientNames().includes(t.client) ? [t.client] : []);
  const opt = (list, v) => list.map(o => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(clientLabel(o))}</option>`).join('');
  $('tm-text').value = t.text || ''; $('tm-desc').value = t.desc || '';
  $('tm-area').value = areaOf(t); $('tm-start').value = t.start || ''; $('tm-status').value = t.status || 'todo'; $('tm-due').value = t.due || '';
  $('tm-owner').innerHTML = opt(owners, t.owner); $('tm-client').innerHTML = opt(clients, t.client);
  const when = ms => ms ? new Date(Number(ms)).toLocaleString('en-US', {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'}) : '—';
  $('tm-meta').textContent = `Created ${when(t.created)} · updated ${when(t.updated)}${t.done_at ? ' · done ' + when(t.done_at) : ''}`;
  $('tm-del').textContent = 'Delete'; $('tm-msg').textContent = '';
  $('task-modal').hidden = false; setTimeout(() => $('tm-desc').focus(), 30);
}
function closeTask(){ $('task-modal').hidden = true; openId = null; }
async function saveOpenTask(e){
  e.preventDefault(); const t = TASKS.find(x => x.id === openId); if (!t || !PW) return;
  const patch = {text:$('tm-text').value.trim(), desc:$('tm-desc').value, area:$('tm-area').value, kind:'', start:$('tm-start').value || '', status:$('tm-status').value,
    owner:$('tm-owner').value, client:$('tm-client').value, due:$('tm-due').value || ''};
  if (!patch.text) { $('tm-msg').textContent = "The title can't be empty."; return; }
  $('tm-save').disabled = true;
  try { const j = await api('task_update', {id: openId, patch}, true); Object.assign(t, j.task, {created:Number(j.task.created)}); renderTasks(); buildOverview(); closeTask(); }
  catch (err) { $('tm-msg').textContent = "Couldn't save (" + (err.code||'error') + ').'; }
  $('tm-save').disabled = false;
}
async function deleteOpenTask(){
  const id = openId; if (!id || !PW) return;
  if ($('tm-del').textContent !== 'Confirm delete') { $('tm-del').textContent = 'Confirm delete'; return; }
  TASKS = TASKS.filter(x => x.id !== id); renderTasks(); buildOverview(); closeTask();
  try { await api('task_delete', {id}, true); } catch (err) { $('task-status').textContent = "Couldn't delete (" + (err.code||'error') + ').'; }
}
async function moveOpenToTop(){
  const t = TASKS.find(x => x.id === openId); if (!t) return;
  const sameCol = TASKS.filter(x => x.status !== 'done' && x.id !== t.id && x[tGroup] === t[tGroup]).sort(byPriority);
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
    $('task-status').textContent = "Couldn't save the order (" + (err.code||'error') + ').';
  }
}
let dragId = null;
function dropTarget(e){
  const zone = e.target.closest('[data-g]'); if (!zone || !dragId) return null;
  const card = e.target.closest('.tcard:not(.done)');
  const after = card ? (e.clientY - card.getBoundingClientRect().top) > card.offsetHeight / 2 : true;
  return {zone, card, after};
}
function clearDrop(){ document.querySelectorAll('.drop-before,.drop-after,.drop-zone').forEach(x => x.classList.remove('drop-before','drop-after','drop-zone')); }
function onDragStart(e){ const c = e.target.closest('.tcard[draggable]'); if (!c) return; dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId); }
function onDragOver(e){
  const d = dropTarget(e); if (!d) return;
  if (!TASKS.find(x => x.id === dragId)) return;
  e.preventDefault(); clearDrop(); d.zone.classList.add('drop-zone');
  if (d.card && d.card.dataset.id !== dragId) d.card.classList.add(d.after ? 'drop-after' : 'drop-before');
}
function onDrop(e){
  const d = dropTarget(e); clearDrop(); if (!d) return; e.preventDefault();
  const t = TASKS.find(x => x.id === dragId); if (!t) return;
  const g = d.zone.dataset.g;
  const ids = [...d.zone.querySelectorAll('.tcard:not(.done)')].map(x => x.dataset.id).filter(id => id !== dragId);
  let at = ids.length;
  if (d.card && d.card.dataset.id !== dragId) at = ids.indexOf(d.card.dataset.id) + (d.after ? 1 : 0);
  else if (d.card) return;                                     // soltou sobre ele mesmo
  ids.splice(at, 0, dragId);
  const patch = t[tGroup] !== g ? {[tGroup]: g} : null;
  saveOrder(ids, dragId, patch);
}
function onDragEnd(){ clearDrop(); document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); dragId = null; }
['board'].forEach(id => {
  $(id).addEventListener('dragstart', onDragStart); $(id).addEventListener('dragover', onDragOver);
  $(id).addEventListener('drop', onDrop); $(id).addEventListener('dragend', onDragEnd);
});
const pendingDel = new Set();
const onTaskClick = async e => {
  const b = e.target.closest('[data-act]'); if (!b || !PW) return;
  const card = b.closest('.tcard'); const id = card?.dataset.id; const t = TASKS.find(x => x.id === id); if (!t) return;
  try {
    const upd = async patch => { const prev = {...t}; Object.assign(t, patch); renderTasks(); buildOverview();
      try { const j = await api('task_update', {id, patch}, true); Object.assign(t, j.task); } catch (err) { Object.assign(t, prev); renderTasks(); throw err; } };
    if (b.dataset.act === 'toggle') await upd({status: b.checked ? 'done' : 'todo'});
    else if (b.dataset.act === 'doing') await upd({status: t.status === 'doing' ? 'todo' : 'doing'});
    else if (b.dataset.act === 'open') openTask(id);
    else if (b.dataset.act === 'del') {
      if (!pendingDel.has(id)) { pendingDel.add(id); b.textContent = 'confirm?'; setTimeout(() => { pendingDel.delete(id); if (b.isConnected) b.textContent = 'delete'; }, 3000); return; }
      pendingDel.delete(id); TASKS = TASKS.filter(x => x.id !== id); renderTasks(); buildOverview(); await api('task_delete', {id}, true);
    }
  } catch (err) { $('task-status').textContent = "Couldn't save (" + (err.code||'error') + ').'; }
};
$('board').addEventListener('click', e => {
  const pc = e.target.closest('.pcard'); if (pc) { openContent(pc.dataset.key, Number(pc.dataset.row)); return; }
  if (e.target.closest('.tcard') && !e.target.closest('[data-act]') && !e.target.closest('input')) { openTask(e.target.closest('.tcard').dataset.id); return; }
  onTaskClick(e);
});
$('board').addEventListener('change', e => {
  const p = e.target.dataset?.prod; if (!p) return;
  if (e.target.checked) prodFor.add(p); else prodFor.delete(p); ls.set('rcs_task_prod', [...prodFor]);
  if (e.target.checked) loadBoard(false, true); renderTasks();
});
$('gantt').addEventListener('click', e => {
  const b = e.target.closest('[data-id]'); if (b) { openTask(b.dataset.id); return; }
  const m = e.target.closest('.g-ms'); if (m) openContent(m.dataset.key, Number(m.dataset.row));
});
$('board-mode').addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b) return; tMode = b.dataset.m; ls.set('rcs_board_mode', tMode); renderTasks();
  if (tMode === 'production') openBoard(); else if (prodFor.size) loadBoard(false, true);
});
$('t-farea').addEventListener('change', renderTasks);
