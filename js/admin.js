// ── Admin area (roadmap step 2) ──────────────────────────────
// "Admin" asks for the admin password (Leo and Letícia). It is kept only while this browser tab is open
// (sessionStorage) and sent only with admin actions (ADMIN_ACTIONS in api.js). Admin unlocks Payout, the
// "view as" preview and, next, Finance. The server checks the password again on every admin action.
function setAdmin(on){
  if (!on) { APW = ''; sessionStorage.removeItem('rcs_apw'); if (VIEW.role !== 'all') setView({role:'all', who:''}); }
  document.body.classList.toggle('is-admin', !!on);
  $('btn-admin').textContent = on ? 'Lock admin' : 'Admin';
  if (!on && !$('payout-section').hidden) $('ed-mode').querySelector('[data-m="queue"]').click();
  if (!on) { if (typeof clearFinance === 'function') clearFinance(); if (typeof PP !== 'undefined') PP.list = null; if (typeof CT !== 'undefined') CT.list = null; if (['finance', 'people', 'contracts'].includes(document.querySelector('.nav-tab.active')?.dataset.view)) document.querySelector('.nav-tab[data-view="overview"]').click(); }
  if (on) fillViewAs();
  if (typeof ONB !== 'undefined') { ONB.answers = null; ONB.brand = {}; ONB.mode = 'client'; if (document.querySelector('.nav-tab.active')?.dataset.view === 'onboarding') renderOnb(); }
}
async function unlockAdmin(e){
  e.preventDefault(); const v = $('admin-pw').value; if (!v) return;
  APW = v; $('admin-btn').disabled = true; $('admin-msg').textContent = 'Checking…';
  try { await api('admin_ping'); sessionStorage.setItem('rcs_apw', APW); $('admin-login').hidden = true; setAdmin(true); }
  catch (err) {
    APW = '';
    $('admin-msg').textContent = {admin_required: 'Wrong admin password.', no_admin_password: "The admin password isn't set on the server yet (ADMIN_PASSWORD)."}[err.code] || err.message;
  }
  $('admin-pw').value = ''; $('admin-btn').disabled = false;
}
$('btn-admin').addEventListener('click', () => {
  if (document.body.classList.contains('is-admin')) { setAdmin(false); return; }
  $('admin-msg').textContent = ''; $('admin-login').hidden = false; setTimeout(() => $('admin-pw').focus(), 50);
});
$('admin-form').addEventListener('submit', unlockAdmin);
$('admin-cancel').addEventListener('click', () => { $('admin-login').hidden = true; $('admin-pw').value = ''; });

// ── View as (preview of each profile) ──
// manager: only her clients · editor: their queue · client: the production board of that client (portal preview).
const VIEW_TABS = {editor: ['queue', 'editors'], client: ['tasks']};
let viewPrevMode = null;
function fillViewAs(){
  const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  const grp = (label, list) => list.length ? `<optgroup label="${label}">${list.join('')}</optgroup>` : '';
  const ams = [...new Set(SOURCES.filter(s => !s.off && s.am && s.am !== 'Let').map(s => s.am))];
  const eds = [...new Set(ALL.map(r => who(r.editor)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (VIEW.role === 'editor' && !eds.includes(VIEW.who)) eds.push(VIEW.who);
  $('view-as').innerHTML = opt('all:', 'View as: admin (all)') + grp('Account manager', ams.map(a => opt('manager:' + a, a)))
    + grp('Editor', eds.map(e => opt('editor:' + e, e))) + grp('Client (portal preview)', SOURCES.filter(s => !s.off).map(s => opt('client:' + s.key, s.name)));
  $('view-as').value = VIEW.role + ':' + VIEW.who;
}
function setView(v){
  const was = VIEW.role;
  VIEW = v; sessionStorage.setItem('rcs_view', JSON.stringify(v)); document.body.dataset.role = v.role;
  if (v.role === 'client') { if (was !== 'client') viewPrevMode = tMode; tMode = 'production'; PROD.client = v.who; }
  else if (was === 'client') { tMode = viewPrevMode || 'tasks'; PROD.client = ls.get('rcs_prod_client', '__all'); }
  if (v.role === 'editor') openEditor = v.who; else if (was === 'editor') closeEditorQueue();
  const label = v.role === 'client' ? srcOf(v.who)?.name : v.who;
  $('view-banner').textContent = v.role === 'all' ? '' : `Viewing as ${v.role === 'manager' ? 'account manager' : v.role} ${label}: a preview. Everyone with the team password still sees everything until individual logins (step 11).`;
  $('view-banner').hidden = v.role === 'all';
  initCalendar(); scheduleBuild(); renderTasks();
  const allowed = VIEW_TABS[v.role], active = document.querySelector('.nav-tab.active');
  if (allowed && !allowed.includes(active.dataset.view)) document.querySelector(`.nav-tab[data-view="${allowed[0]}"]`).click();
  if (v.role === 'client') openBoard();
  else if (CAL.key && document.querySelector('.nav-tab.active')?.dataset.view === 'calendar') loadCalendar(false);
}
$('view-as').addEventListener('change', e => { const [role, ...rest] = e.target.value.split(':'); setView({role, who: rest.join(':')}); });
if (APW) { setAdmin(true); try { const v = JSON.parse(sessionStorage.getItem('rcs_view') || 'null'); if (v && v.role !== 'all') setView(v); } catch {} }
