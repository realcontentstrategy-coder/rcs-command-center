// ── People (roadmap step 3) ──────────────────────────────────
// Who is who: role, clients, and the names written for each person in the client sheets (aliases).
// who(name) turns any of those names into the person's name, so "Daniel" and "Marques Daniel" count as one
// editor in Queue, Editors, Payout, Production and "view as". The sheets themselves are not changed.
// Managers' clients here replace the `am` in config.js. Editing is admin only (tab "People").
let PEOPLE = [];
let WHO = new Map();
function setPeople(list){
  PEOPLE = Array.isArray(list) ? list : [];
  WHO = new Map();
  PEOPLE.forEach(p => [p.name, p.short, ...(p.aliases || [])].filter(Boolean).forEach(n => WHO.set(norm(n), p.name)));
  // account manager of each client comes from People when set there
  const code = p => p.short || p.name;
  SOURCES.forEach(s => { const m = PEOPLE.find(p => p.active && p.role === 'manager' && (p.clients || []).includes(s.key)); if (m) s.am = code(m); });
  if (document.querySelector('.nav-tab.active')?.dataset.view === 'people') renderPeople();
}
const who = name => { const n = String(name || '').trim(); return n ? (WHO.get(norm(n)) || n) : ''; };
const personOf = name => PEOPLE.find(p => p.name === who(name));

// ── Admin screen ──
const PP = {list: null, edit: null, msg: ''};
const ROLES = {admin: 'Admin', manager: 'Account manager', editor: 'Editor', shooter: 'Video shooter', staff: 'Team', other: 'Other'};
async function loadPeopleAdmin(){
  if (!APW) return;
  try { const [a, l] = await Promise.all([api('people_admin'), api('shooter_links')]); PP.list = a.people; PP.links = l.links; } catch (err) { PP.msg = "Couldn't read: " + (err.message || err.code); }
  renderPeople();
}
// names written in the sheets (editor column) with how many videos, and whether they match a person
function sheetNames(){
  const c = {};
  ALL.forEach(r => { const n = String(r.editor || '').trim(); if (n) c[n] = (c[n] || 0) + 1; });
  return Object.entries(c).sort((a, b) => b[1] - a[1]);
}
function renderPeople(){
  const box = $('people-body'); if (!box) return;
  const list = PP.list || PEOPLE;
  const names = sheetNames(), loose = names.filter(([n]) => !WHO.has(norm(n)));
  const used = p => names.filter(([n]) => who(n) === p.name && n !== p.name);
  const cl = k => srcOf(k)?.name || k;
  const opts = list.filter(p => p.active).map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  box.innerHTML = `
    ${PP.msg ? `<div class="muted" style="margin-bottom:8px">${esc(PP.msg)}</div>` : ''}
    ${loose.length ? `<div class="people-loose"><h3 class="fin-h">Names in the sheets without a person <span class="count">${loose.length}</span></h3>
      <p class="faint" style="font-size:12px;margin:0 0 8px">Join each name to the person it belongs to, or create a new person. The sheets are not changed.</p>
      ${loose.map(([n, c]) => `<div class="loose-row" data-name="${esc(n)}"><b>${esc(n)}</b><span class="faint">${c} video${c > 1 ? 's' : ''}</span>
        <select class="filter-select loose-to"><option value="">Same person as…</option>${opts}</select>
        <button class="btn-sm" data-act="join" type="button">Join</button><button class="btn-sm" data-act="new" type="button">New editor</button></div>`).join('')}</div>` : ''}
    <h3 class="fin-h">People <span class="count">${list.length}</span></h3>
    <table class="fin-table fin-list people-table"><thead><tr><th>Name</th><th>Code</th><th>Role</th><th>Clients</th><th>Also written as</th><th></th></tr></thead><tbody>
    ${list.map(p => `<tr class="${p.active ? '' : 'faint'}"><th>${esc(p.name)}${p.active ? '' : ' <small>(inactive)</small>'}</th><td>${esc(p.short || '—')}</td><td>${ROLES[p.role] || p.role}</td>
      <td style="white-space:normal">${(p.clients || []).map(k => `<span class="chip-s">${esc(cl(k))}</span>`).join(' ') || '<span class="faint">—</span>'}</td>
      <td style="white-space:normal">${[...new Set([...(p.aliases || []), ...used(p).map(x => x[0])])].map(a => `<span class="chip-s">${esc(a)}</span>`).join(' ') || '<span class="faint">—</span>'}</td>
      <td style="white-space:nowrap"><button class="btn-sm" data-edit="${esc(p.id)}" type="button">Edit</button>${p.role === 'shooter' ? shooterBtns(p) : ''}</td></tr>`).join('')}
    </tbody></table>
    <p class="faint fin-note">Saved in the "Pessoas" tab of the panel's data sheet. Never pay or rates here. "Code" is the short name used in Tasks (Let, Leo…). Managers' clients decide who gets each client's automatic tasks.</p>`;
}
function openPerson(p){
  PP.edit = p || {name: '', short: '', role: 'editor', clients: [], aliases: [], email: '', active: true, notes: ''};
  const e = PP.edit;
  $('person-title').textContent = e.id ? 'Edit ' + e.name : 'New person';
  $('pf-name').value = e.name; $('pf-short').value = e.short || ''; $('pf-role').value = e.role || 'other';
  $('pf-aliases').value = (e.aliases || []).join('; '); $('pf-email').value = e.email || ''; $('pf-notes').value = e.notes || '';
  $('pf-active').checked = e.active !== false;
  $('pf-clients').innerHTML = SOURCES.map(s => `<label class="chk"><input type="checkbox" value="${s.key}" ${(e.clients || []).includes(s.key) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('');
  $('pf-msg').textContent = ''; $('person-modal').hidden = false; setTimeout(() => $('pf-name').focus(), 50);
}
async function savePersonForm(ev){
  ev.preventDefault();
  const person = {...PP.edit, name: $('pf-name').value.trim(), short: $('pf-short').value.trim(), role: $('pf-role').value,
    aliases: $('pf-aliases').value, email: $('pf-email').value.trim(), notes: $('pf-notes').value, active: $('pf-active').checked,
    clients: [...$('pf-clients').querySelectorAll('input:checked')].map(i => i.value)};
  $('pf-save').disabled = true; $('pf-msg').textContent = 'Saving…';
  try { await savePersonApi(person); $('person-modal').hidden = true; }
  catch (err) { $('pf-msg').textContent = "Couldn't save: " + (err.message || err.code); }
  $('pf-save').disabled = false;
}
async function savePersonApi(person){
  const saved = (await api('person_save', {person})).person;
  const i = PP.list.findIndex(x => x.id === saved.id); if (i >= 0) PP.list[i] = saved; else PP.list.push(saved);
  setPeople(PP.list.map(({email, notes, ...x}) => x)); scheduleBuild(); renderPeople(); fillViewAs();
  return saved;
}
// video shooter: secret link to client.html#s=TOKEN with their clients' scripts to record (apps-script/Shooter.gs)
function shooterBtns(p){
  const l = (PP.links || []).find(x => x.person === p.id);
  return l ? ` <button class="btn-sm" data-sl="copy" data-p="${esc(p.id)}" type="button" title="${l.opened ? 'Opened' : 'Not opened yet'}">Copy link</button><button class="btn-sm" data-sl="${l.active ? 'off' : 'on'}" data-p="${esc(p.id)}" type="button">${l.active ? 'Turn off' : 'Turn on'}</button><button class="btn-sm" data-sl="new" data-p="${esc(p.id)}" type="button" title="The old link stops working">New link</button>`
    : ` <button class="btn-sm btn-primary" data-sl="new" data-p="${esc(p.id)}" type="button">Create link</button>`;
}
async function shooterAct(id, mode){
  const url = tok => new URL('client.html#s=' + tok, location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '')).href;
  try {
    if (mode === 'copy') { const j = await api('shooter_link_get', {person: id}); await navigator.clipboard.writeText(url(j.link.token)); PP.msg = 'Shooter link copied. Send it to them.'; }
    else {
      if (mode === 'new' && (PP.links || []).some(x => x.person === id) && !confirm('Create a new link? The current one stops working.')) return;
      const j = await api('shooter_link', {person: id, mode});
      if (mode === 'new') { try { await navigator.clipboard.writeText(url(j.token)); } catch {} PP.msg = 'Link created and copied. Send it to them.'; }
      PP.links = (await api('shooter_links')).links;
    }
  } catch (err) { PP.msg = "Couldn't: " + (err.message || err.code); }
  renderPeople();
}
$('people-body').addEventListener('click', async e => {
  const sl = e.target.closest('[data-sl]'); if (sl) { shooterAct(sl.dataset.p, sl.dataset.sl); return; }
  const ed = e.target.closest('[data-edit]'); if (ed) { openPerson(PP.list.find(p => p.id === ed.dataset.edit)); return; }
  const b = e.target.closest('.loose-row button'); if (!b) return;
  const row = b.closest('.loose-row'), name = row.dataset.name;
  if (b.dataset.act === 'new') { openPerson(null); $('pf-name').value = name; return; }
  const p = PP.list.find(x => x.id === row.querySelector('.loose-to').value); if (!p) { PP.msg = 'Pick the person first.'; renderPeople(); return; }
  b.disabled = true; PP.msg = '';
  try { await savePersonApi({...p, aliases: [...(p.aliases || []), name]}); }
  catch (err) { PP.msg = "Couldn't save: " + (err.message || err.code); renderPeople(); }
});
$('people-add').addEventListener('click', () => openPerson(null));
$('person-form').addEventListener('submit', savePersonForm);
$('pf-cancel').addEventListener('click', () => { $('person-modal').hidden = true; });
