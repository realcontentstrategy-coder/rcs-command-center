// ── Contracts (roadmap step 4) ───────────────────────────────
// Read from the "Contratos" tab (everyone, without notes) and edited by admin in the "Contracts" tab. Never amounts.
// The current contract of each client (the newest one that isn't ended) sets the cycle size (s.target), day zero,
// prep and cycle days, how many cycles and the payment dates used in the Overview and the Timeline.
let CONTRACT_LIST = [];
function currentContract(key){
  const mine = CONTRACT_LIST.filter(c => c.client === key).sort((a, b) => (b.signed || '').localeCompare(a.signed || ''));
  return mine.find(c => c.status !== 'ended') || mine[0] || null;
}
function setContracts(list){
  CONTRACT_LIST = Array.isArray(list) ? list : [];
  Object.keys(CONTRACTS).forEach(k => delete CONTRACTS[k]);
  SOURCES.forEach(s => {
    const c = currentContract(s.key); s.contract = c; if (!c) return;
    if (c.status === 'ended') { s.target = 0; return; }
    if (c.size) s.target = c.size;
    if (c.signed && c.size) CONTRACTS[s.key] = {d0: c.signed, n: c.size, monthly: c.model === 'monthly', paid: c.paid || [],
      prep: c.prep_days ?? 28, cyc: c.cycle_days || 30, cycles: c.cycles || null, research: c.research, status: c.status, end: c.end};
  });
  if (document.querySelector('.nav-tab.active')?.dataset.view === 'contracts') renderContracts();
}
// short tag shown next to the client in the Overview
function contractTag(s){
  const c = s.contract; if (!c || c.status === 'active') return '';
  const t = {ending: 'Ending', ended: 'Contract ended', paused: 'Paused'}[c.status];
  return `<span class="ctag ctag-${c.status}" title="${esc(t + (c.end ? ' · ' + fmtDate(parseDate(c.end)) : ''))}">${t}${c.end ? ' ' + fmtDate(parseDate(c.end)) : ''}</span>`;
}

// ── Admin screen ──
const CT = {list: null, edit: null, msg: ''};
const CT_STATUS = {active: 'Active', paused: 'Paused', ending: 'Ending', ended: 'Ended'};
const CT_POSTS = {'': '—', rcs: 'RCS directly', client: 'The client', ghl: 'GoHighLevel'};
async function loadContractsAdmin(){
  if (!APW) return;
  try { CT.list = (await api('contracts_admin')).contracts; } catch (err) { CT.msg = "Couldn't read: " + (err.message || err.code); }
  renderContracts();
}
function renderContracts(){
  const box = $('contracts-body'); if (!box) return;
  const list = (CT.list || CONTRACT_LIST).slice().sort((a, b) => (a.status === 'ended') - (b.status === 'ended') || (srcOf(a.client)?.name || a.client).localeCompare(srcOf(b.client)?.name || b.client));
  const d = v => v ? fmtDate(parseDate(v)) : '<span class="faint">—</span>';
  const missing = SOURCES.filter(s => !s.off && !CONTRACT_LIST.some(c => c.client === s.key));
  box.innerHTML = `${CT.msg ? `<div class="muted" style="margin-bottom:8px">${esc(CT.msg)}</div>` : ''}
    <table class="fin-table fin-list people-table"><thead><tr><th>Client</th><th>Status</th><th>Day zero</th><th>Model</th><th>Videos per cycle</th><th>Prep · cycle</th><th>Cycles</th><th>Research phase</th><th>Posts by</th><th>Payments in</th><th>End</th><th></th></tr></thead><tbody>
    ${list.map(c => `<tr class="${c.status === 'ended' ? 'faint' : ''}"><th>${esc(srcOf(c.client)?.name || c.client)}</th><td>${CT_STATUS[c.status] || c.status}</td><td>${d(c.signed)}</td>
      <td>${c.model === 'monthly' ? 'Monthly' : 'Per batch'}</td><td>${c.size ?? '<span class="faint">—</span>'}</td><td>${c.prep_days ?? 28} · ${c.cycle_days ?? 30} days</td>
      <td>${c.cycles || '<span class="faint">open</span>'}</td><td>${c.research ? 'Yes, 1st month' : 'No'}</td><td>${CT_POSTS[c.posts_by || '']}</td>
      <td>${c.paid?.length ? `${c.paid.length} · last ${fmtDate(parseDate(c.paid[c.paid.length - 1]))}` : '<span class="faint">—</span>'}</td><td>${d(c.end)}</td>
      <td><button class="btn-sm" data-edit="${esc(c.id)}" type="button">Edit</button></td></tr>`).join('')}
    </tbody></table>
    ${missing.length ? `<p class="muted" style="font-size:12px">No contract yet: ${missing.map(s => esc(s.name)).join(', ')}.</p>` : ''}
    <p class="faint fin-note">Saved in the "Contratos" tab of the panel's data sheet. Dates only, never amounts. Day zero = signature; the first post is expected after the prep days, then one batch per cycle. Missing day zero = the Overview counts cycles but doesn't project payments. A renewal is a new contract.</p>`;
}
function openContract(c){
  CT.edit = c || {client: '', status: 'active', signed: '', model: 'batch', size: null, prep_days: 28, cycle_days: 30, cycles: null, research: false, posts_by: '', paid: [], end: '', end_reason: '', notes: ''};
  const e = CT.edit, v = (id, x) => $(id).value = x ?? '';
  $('contract-title').textContent = e.id ? 'Contract · ' + (srcOf(e.client)?.name || e.client) : 'New contract';
  $('cf-client').innerHTML = SOURCES.map(s => `<option value="${s.key}">${esc(s.name)}</option>`).join('');
  v('cf-client', e.client || SOURCES[0].key); v('cf-status', e.status); v('cf-signed', e.signed); v('cf-model', e.model); v('cf-size', e.size);
  v('cf-prep', e.prep_days ?? 28); v('cf-cycle', e.cycle_days ?? 30); v('cf-cycles', e.cycles); v('cf-posts', e.posts_by);
  v('cf-paid', (e.paid || []).join('; ')); v('cf-end', e.end); v('cf-reason', e.end_reason); v('cf-notes', e.notes);
  $('cf-research').checked = !!e.research; $('cf-msg').textContent = '';
  $('contract-modal').hidden = false;
}
$('cf-paid-today').addEventListener('click', () => { const x = $('cf-paid').value.trim(); $('cf-paid').value = (x ? x + '; ' : '') + ymd(TODAY); });
$('contract-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const g = id => $(id).value.trim();
  const contract = {...CT.edit, client: g('cf-client'), status: g('cf-status'), signed: g('cf-signed'), model: g('cf-model'), size: g('cf-size'),
    prep_days: g('cf-prep'), cycle_days: g('cf-cycle'), cycles: g('cf-cycles'), posts_by: g('cf-posts'), paid: g('cf-paid'),
    end: g('cf-end'), end_reason: g('cf-reason'), notes: $('cf-notes').value, research: $('cf-research').checked};
  $('cf-save').disabled = true; $('cf-msg').textContent = 'Saving…';
  try {
    const saved = (await api('contract_save', {contract})).contract;
    const i = CT.list.findIndex(x => x.id === saved.id); if (i >= 0) CT.list[i] = saved; else CT.list.push(saved);
    setContracts(CT.list.map(({notes, end_reason, ...x}) => x)); scheduleBuild(); renderContracts();
    $('contract-modal').hidden = true;
  } catch (err) { $('cf-msg').textContent = "Couldn't save: " + (err.message || err.code); }
  $('cf-save').disabled = false;
});
$('contracts-body').addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) openContract(CT.list.find(c => c.id === b.dataset.edit)); });
$('contracts-add').addEventListener('click', () => openContract(null));
$('cf-cancel').addEventListener('click', () => { $('contract-modal').hidden = true; });
