// ── Servidor (Google Apps Script) ───────────────────────────
const API_URL = 'https://script.google.com/macros/s/AKfycbwoiQpw0B0yMp-wPyxPj2SE9kSrDq8vBDlofYQMuzqsE_baQYhTw4PRslmnORXoehJzAQ/exec';
let PW = ls.get('rcs_cc_pw', '');
let TASKS = [], TASKS_READY = false, AI = null, SERVER_AT = null, CATS = {};
const CAT_TO_STAGE = {ideia:'idea', roteiro:'script', a_gravar:'torecord', filmado:'recorded', em_edicao:'editing', revisao_interna:'edited',
  aguardando_cliente:'client', aprovado:'approved', agendado:'scheduled', postado:'posted', outros:'canceled'};

// Admin actions carry the admin password (kept only for this browser tab) and always go by POST, never in the URL.
const ADMIN_ACTIONS = ['admin_ping', 'payout', 'payout_mark', 'finance', 'finance_config', 'people_admin', 'person_save', 'contracts_admin', 'contract_save', 'cycle_invoice', 'onb_link', 'onb_link_get', 'onb_answers_admin', 'onb_question_save', 'onb_questions_admin', 'brand_admin', 'bible_generate', 'script_rcs_approve', 'shooter_link', 'shooter_link_get', 'shooter_links'];
let APW = sessionStorage.getItem('rcs_apw') || '';
async function api(action, params = {}, post = false){
  let j;
  if (ADMIN_ACTIONS.includes(action)) { params = {...params, apw: APW}; post = true; }
  if (window.RCS_MOCK) j = await window.RCS_MOCK(action, {pw: PW, ...params});   // modo de teste local
  else {
    let res;
    if (post) res = await fetch(API_URL, {method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify({action, pw: PW, ...params})});
    else { const q = new URLSearchParams({action, pw: PW, ...params}); res = await fetch(API_URL + '?' + q.toString()); }
    if (!res.ok) throw Object.assign(new Error('Server answered ' + res.status), {code:'http'});
    j = await res.json();
  }
  if (!j.ok && ['admin_required', 'no_admin_password'].includes(j.code) && action !== 'admin_ping' && typeof setAdmin === 'function') setAdmin(false);
  if (!j.ok) throw Object.assign(new Error(j.error || 'Error'), {code: j.code || 'server'});
  return j;
}
let wantAI = false, loading = false;
async function loadAll(refresh){
  if (loading) return; loading = true;
  SOURCES.forEach(s => { if (enabled[s.key]) STATE[s.key] = {...STATE[s.key], state:'loading'}; });
  scheduleBuild();
  try {
    const j = await api('data', refresh ? {refresh:'1'} : {});
    if (j.people) setPeople(j.people); if (j.contracts) setContracts(j.contracts); if (j.cycles) CYCLES = j.cycles; applyData(j.data); setTasks(j.tasks); if (j.ai) AI = j.ai;
  } catch (e) {
    if (e.code === 'bad_password' || e.code === 'no_password') { showLogin(e.message); }
    SOURCES.forEach(s => { if (STATE[s.key].state === 'loading') STATE[s.key] = {...STATE[s.key], state: STATE[s.key].rows?.length ? 'ok' : 'err', error: e.message}; });
  }
  loading = false; scheduleBuild();
}
function applyData(d){
  SERVER_AT = d.at; CATS = d.categories || {};
  const byKey = Object.fromEntries((d.clients || []).map(c => [c.key, c]));
  SOURCES.forEach(s => {
    const c = byKey[s.key];
    if (!c) { STATE[s.key] = {state:'err', rows:[], error:'Not on the server'}; return; }
    if (c.error) { STATE[s.key] = {state:'err', rows:[], error:c.error}; return; }
    s.gid = c.gid; s.sheetName = c.sheetName; s.hasDelivered = !!c.hasDelivered; s.usesDelivered = s.hasDelivered && (c.rows || []).some(r => r.delivered); s.scripts = c.scripts || null;
    const rows = c.rows.map(r => ({postingDate:r.date, deliveryDate:r.delivery, deliveredDate:r.delivered, status:r.statusRaw, cat:r.status, title:r.title, category:r.category, editor:r.editor,
      raw:r.raw, rawLink:r.rawLink, editedLink:r.editedLink, igLink:r.igLink, _sheet:c.sheetName, _row:r.row, _wait:(d.waiting?.[s.key] || {})[r.row] || null}));
    STATE[s.key] = {state:'ok', rows, tabs:[c.sheetName], storedAt: Date.parse(d.at)};
  });
}
function setTasks(list){
  TASKS = (list || []).map(t => ({...t, created: Number(t.created) || 0}));
  TASKS_READY = true;
  $('task-status').textContent = `${TASKS.filter(t => t.status !== 'done').length} open`;
  renderTasks();
}
async function pollTasks(){
  if (!PW || document.hidden) return;
  try { const j = await api('tasks'); setTasks(j.tasks); if (j.ai && (!AI || j.ai.at > AI.at)) { AI = j.ai; buildOverview(); } else buildOverview(); } catch {}
}
function refreshAll(){ wantAI = true; loadAll(true); }

// ── Entrada com senha ───────────────────────────────────────
function showLogin(msg){
  $('login').hidden = false; $('login-msg').textContent = msg || ''; setTimeout(() => $('login-pw').focus(), 50);
}
async function doLogin(e){
  e.preventDefault();
  PW = $('login-pw').value.trim(); if (!PW) return;
  $('login-btn').disabled = true; $('login-msg').textContent = 'Checking…';
  try { await api('ping'); ls.set('rcs_cc_pw', PW); $('login').hidden = true; loadAll(false); }
  catch (err) { $('login-msg').textContent = err.code === 'bad_password' ? 'Wrong password.' : err.message; }
  $('login-btn').disabled = false;
}
