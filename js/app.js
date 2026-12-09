// ── Fontes ───────────────────────────────────────────────────
let draft = null;
function buildSourceList(){
  if ($('overlay').hidden) return;
  $('src-list').innerHTML = SOURCES.map(s => {
    const st = STATE[s.key]; const on = draft ? draft[s.key] : enabled[s.key];
    let txt = 'off', cls = '';
    if (on && st.state === 'loading') txt = 'loading…';
    else if (on && st.state === 'err') { txt = st.error; cls = 'err'; }
    else if (on && st.state === 'ok') txt = `${st.rows.length} rows · ${(st.tabs||[]).join(', ')}`;
    else if (on) txt = 'on (save to load)';
    return `<label class="src-row"><input type="checkbox" data-src="${esc(s.key)}" ${on?'checked':''}><span style="font-weight:600">${esc(s.name)}</span><span class="src-state ${cls}">${esc(txt)}</span></label>`;
  }).join('');
}
function showSources(){ draft = {...enabled}; $('since-input').value = since; $('overlay').hidden = false; buildSourceList(); }
function hideSources(){ $('overlay').hidden = true; draft = null; }
function saveSources(){
  enabled = {...draft}; since = $('since-input').value || defaultSince();
  ls.set('rcs_cc_enabled', enabled); ls.set('rcs_cc_since', since);
  hideSources(); scheduleBuild();
}


// ── Eventos ──────────────────────────────────────────────────
$('nav-tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-view]'); if (!b) return;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(x => x.classList.remove('active'));
  $('view-' + b.dataset.view).classList.add('active'); b.classList.add('active'); closePop();
  document.querySelectorAll('#view-' + b.dataset.view + ' .tl').forEach(drawTimeline);
  if (b.dataset.view === 'calendar' && !CAL.data[CAL.key]) loadCalendar(false);
  if (b.dataset.view === 'finance' && !FIN.data) loadFinance();
  if (b.dataset.view === 'people') { renderPeople(); if (!PP.list) loadPeopleAdmin(); }
  if (b.dataset.view === 'contracts') { renderContracts(); if (!CT.list) loadContractsAdmin(); }
  if (b.dataset.view === 'onboarding') loadOnb();
  if (b.dataset.view === 'tasks') { if (tMode === 'production') openBoard(); else if (prodFor.size) loadBoard(false, true); }
});
document.addEventListener('click', e => {
  if (onTimelineClick(e)) return;
  const row = e.target.closest('.crow[data-row]');
  if (row && !e.target.closest('.tip')) { const k = row.dataset.row; expanded.has(k) ? expanded.delete(k) : expanded.add(k); buildOverview(); return; }
  const lb = e.target.closest('[data-list]');
  if (lb) { const id = lb.dataset.list; openLists.has(id) ? openLists.delete(id) : openLists.add(id); id.startsWith('ov-') ? buildOverview() : buildTimelines(); return; }
  if (e.target.closest('[data-act="ai"]')) runAI();
});
document.addEventListener('change', e => {
  const sel = e.target.closest('.cyc'); if (!sel) return;
  selCycle[sel.dataset.cyc] = +sel.value; FOCUS[sel.dataset.cyc] = true; buildOverview(); FOCUS[sel.dataset.cyc] = true; buildTimelines();
});
['f-client','f-editor','f-status'].forEach(id => $(id).addEventListener('change', renderQueue));
$('f-search').addEventListener('input', renderQueue);
$('editor-grid').addEventListener('click', e => { const c = e.target.closest('[data-editor]'); if (c) openEditorQueue(c.dataset.editor); });
$('btn-editor-back').addEventListener('click', closeEditorQueue);
$('btn-sources').addEventListener('click', showSources);
$('btn-src-cancel').addEventListener('click', hideSources);
$('btn-src-save').addEventListener('click', saveSources);
$('overlay').addEventListener('click', e => { if (e.target.id === 'overlay') hideSources(); });
$('src-list').addEventListener('change', e => { const k = e.target.dataset?.src; if (k && draft) draft[k] = e.target.checked; });
$('btn-refresh').addEventListener('click', refreshAll);
$('task-form').addEventListener('submit', saveTask);
$('tm-form').addEventListener('submit', saveOpenTask);
$('tm-cancel').addEventListener('click', closeTask);
$('tm-del').addEventListener('click', deleteOpenTask);
$('tm-top').addEventListener('click', moveOpenToTop);
$('task-modal').addEventListener('click', e => { if (e.target.id === 'task-modal') closeTask(); });
$('t-group').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; tGroup = b.dataset.g; $('t-group').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderTasks(); });
['t-fclient','t-fowner','t-showdone'].forEach(id => $(id).addEventListener('change', renderTasks));
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closePop(); $('cal-long').hidden = true; if (!$('task-modal').hidden) closeTask(); if (!$('content-modal').hidden) closeContent(); if (!$('overlay').hidden) hideSources(); } });

// ── Início ───────────────────────────────────────────────────
fillTaskSelects(); buildAll(); renderTasks();
$('login-form').addEventListener('submit', doLogin);
$('btn-logout').addEventListener('click', () => { PW = ''; ls.set('rcs_cc_pw', ''); showLogin(''); });
if (PW) loadAll(false); else showLogin('');
setInterval(pollTasks, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) pollTasks(); });
