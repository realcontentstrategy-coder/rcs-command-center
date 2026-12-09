// ── Onboarding (roadmap step 8) ──────────────────────────────
// One screen per client: the secret form link (admin creates it), the checklist and the answers.
// Answers to "admin only" questions (money) are hidden unless the admin area is unlocked.
// The form itself is form.html#t=TOKEN; questions are edited here by admin ("Edit questions").
const ONB = {data: null, key: '', answers: null, edit: null, questions: null, mode: 'client', brand: {}, brandLoading: '', bible: {}, bibleEdit: false};
const onbBrand = k => ONB.brand[k + (isAdm() ? ':a' : '')];
const bCheck = (s, k) => s && onbBrand(s.key)?.checks.find(c => c.k === k && c.state === 'ok');
const ONB_STEPS = [
  {k: 'contract', l: 'Contract signed', auto: s => s?.contract?.signed ? {date: s.contract.signed, note: 'from Contracts'} : null},
  {k: 'research', l: 'Paid research phase', hint: 'new contract format: research paid in the first month', auto: s => s?.contract && !s.contract.research ? {skip: 'not in this contract'} : null},
  {k: 'form_sent', l: 'Form link sent to the client'},
  {k: 'form_done', l: 'Form answered', auto: (s, c, n) => c?.link?.submitted ? {date: c.link.submitted.slice(0, 10)} : c?.answered ? {partial: `${c.answered} of ${n} answered`} : null},
  {k: 'folder', l: 'Client folder created', link: true, hint: 'from "0. New Client (Template)" in Clients | Shared', auto: s => s && onbBrand(s.key)?.folder ? {date: '', note: 'found in Drive', link: onbBrand(s.key).folder.url} : null},
  {k: 'access', l: 'Social media access granted', hint: 'through GoHighLevel'},
  {k: 'posts_by', l: 'Who posts is defined', auto: s => s?.contract?.posts_by ? {date: '', note: {rcs: 'RCS directly', client: 'the client', ghl: 'GoHighLevel'}[s.contract.posts_by]} : null, hint: 'set it in Contracts'},
  {k: 'bible', l: 'Content Bible ready', link: true, auto: s => bCheck(s, 'bible') ? {date: '', note: 'found in Drive', link: bCheck(s, 'bible').link} : null},
  {k: 'scripts', l: 'Script Docs folder', link: true, auto: s => bCheck(s, 'scripts') ? {date: '', note: 'found in Drive', link: bCheck(s, 'scripts').link} : null},
  {k: 'first_recording', l: 'First recording booked'},
];
const isAdm = () => document.body.classList.contains('is-admin');
const formUrl = (tok, page) => new URL((page || 'form.html') + '#t=' + tok, location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '')).href;
async function loadOnb(){
  try { ONB.data = (await api('onb_overview')).onb; } catch (err) { $('onb-body').innerHTML = `<div class="empty-state">Couldn't read: ${esc(err.message)}</div>`; return; }
  renderOnb(); if (ONB.key && !onbBrand(ONB.key)) loadBrand(ONB.key, false); if (ONB.key && !ONB.bible[ONB.key]) loadBible(ONB.key);
}
function onbClients(){
  const list = SOURCES.filter(s => !s.off && inView(s)).map(s => ({key: s.key, name: s.name, s}));
  (ONB.data?.clients || []).forEach(c => { if (!list.some(x => x.key === c.key) && VIEW.role === 'all') list.push({key: c.key, name: c.name || c.key, s: null, isNew: true}); });
  return list;
}
function onbState(x){
  const c = (ONB.data?.clients || []).find(y => y.key === x.key) || {}, n = ONB.data?.questions || 0;
  return ONB_STEPS.map(st => { const auto = st.auto ? st.auto(x.s, c, n) : null, man = c.checks?.[st.k];
    const done = !!(man?.date || man?.link) || !!(auto && (auto.date || auto.note) && !auto.partial && !auto.skip);
    return {...st, auto, man, done, skip: !!auto?.skip}; });
}
function renderOnb(){
  const box = $('onb-body'); if (!box || !ONB.data) return;
  if (ONB.mode === 'questions') { renderOnbQuestions(); return; }
  const list = onbClients(); if (!list.some(x => x.key === ONB.key)) ONB.key = list[0]?.key || '';
  const x = list.find(y => y.key === ONB.key), c = (ONB.data.clients || []).find(y => y.key === ONB.key) || {};
  const steps = x ? onbState(x) : [], d = v => v ? fmtDate(parseDate(v.slice(0, 10))) : '';
  box.innerHTML = `<div class="onb-grid">
    <div class="onb-list">${list.map(y => { const st = onbState(y), dn = st.filter(s => s.done || s.skip).length;
      return `<button class="onb-cl ${y.key === ONB.key ? 'on' : ''}" data-k="${esc(y.key)}" type="button"><span>${esc(y.name)}${y.isNew ? ' <small class="faint">new</small>' : ''}</span><span class="faint">${dn}/${st.length}</span></button>`; }).join('')}
      ${isAdm() ? '<button class="btn-sm" id="onb-new" type="button" style="margin-top:8px;width:100%">New client…</button>' : ''}</div>
    <div class="onb-main">${x ? `
      <h3 style="margin:0 0 10px">${esc(x.name)}</h3>
      <div class="onb-link">${c.link ? `<b>Client link</b> ${c.link.active ? '<span class="cl-step ok">active</span>' : '<span class="cl-step">turned off</span>'}
          <span class="faint">created ${d(c.link.created)}${c.link.opened ? ' · opened ' + d(c.link.opened) : ' · not opened yet'}${c.link.submitted ? ' · sent ' + d(c.link.submitted) : ''}</span>`
        : '<b>Client link</b> <span class="faint">not created yet</span>'}
        ${isAdm() ? `<span class="onb-link-act">${c.link ? `<button class="btn-sm" data-l="copy" type="button" title="Onboarding form">Copy form link</button><button class="btn-sm" data-l="copyc" type="button" title="Scripts to record, teleprompter and 'I recorded this'">Copy recording link</button><button class="btn-sm" data-l="${c.link.active ? 'off' : 'on'}" type="button">${c.link.active ? 'Turn off' : 'Turn on'}</button><button class="btn-sm" data-l="new" type="button" title="The old link stops working">New link</button>`
          : '<button class="btn-sm btn-primary" data-l="new" type="button">Create link</button>'}</span><span class="faint" id="onb-link-msg"></span>` : '<span class="faint">(admin creates and copies it)</span>'}</div>
      <div class="onb-steps">${steps.map(st => `<div class="onb-step ${st.done ? 'done' : ''} ${st.skip ? 'skip' : ''}" data-st="${st.k}">
        <span class="onb-ck">${st.done ? '✓' : st.skip ? '–' : ''}</span>
        <span class="onb-sl"><b>${st.l}</b>${st.hint && !st.done ? ` <small class="faint">${esc(st.hint)}</small>` : ''}
          <small class="faint">${st.man?.date ? d(st.man.date) : st.auto?.date ? d(st.auto.date) : ''}${st.auto?.note ? ' · ' + esc(st.auto.note) : ''}${st.auto?.partial ? esc(st.auto.partial) : ''}${st.skip ? esc(st.auto.skip) : ''}
          ${(st.man?.link || st.auto?.link) ? ` · <a href="${esc(safeUrl(st.man?.link || st.auto.link))}" target="_blank" rel="noopener">open ↗</a>` : ''}</small></span>
        ${st.auto && !st.auto.partial ? '' : `<span class="onb-sa">${st.link ? `<input class="inp onb-in" placeholder="https://…" value="${esc(st.man?.link || '')}">` : ''}
          ${st.man?.date || st.man?.link ? '<button class="btn-sm" data-a="clear" type="button">Undo</button>' : `<button class="btn-sm" data-a="mark" type="button">${st.link ? 'Save' : 'Mark today'}</button>`}</span>`}</div>`).join('')}</div>
      <div class="onb-ans-h"><h3 style="margin:0">Brand profile <small class="faint" style="font-weight:400">Drive folder against the template</small></h3>${x.s ? `<button class="btn-sm" id="onb-brand" type="button">${onbBrand(x.key) ? 'Rescan' : 'Scan Drive'}</button>` : ''}</div>
      <div id="onb-brand-box">${onbBrandHtml(x)}</div>
      <div class="onb-ans-h"><h3 style="margin:0">Answers</h3><button class="btn-sm" id="onb-see" type="button">${ONB.answers?.key === x.key ? 'Reload' : 'Show answers'}</button></div>
      <div id="onb-answers">${ONB.answers?.key === x.key ? onbAnswersHtml() : ''}</div>
      <div class="onb-ans-h"><h3 style="margin:0">Content Bible <small class="faint" style="font-weight:400">AI draft from the answers · new clients only</small></h3></div>
      <div id="onb-bible">${onbBibleHtml(x)}</div>` : '<div class="empty-state">No client</div>'}</div></div>`;
}
function onbAnswersHtml(){
  const {questions, answers} = ONB.answers; let sec = '';
  const n = questions.filter(q => q.active && answers[q.id]?.answer).length;
  return `<p class="faint" style="font-size:12px">${n} of ${questions.filter(q => q.active).length} answered.${isAdm() ? '' : ' Answers to admin-only questions are hidden.'}</p>` + questions.filter(q => q.active).map(q => {
    const h = q.section !== sec ? `<h4 class="onb-sec">${esc(q.section || 'Questions')}</h4>` : ''; sec = q.section;
    const a = answers[q.id]?.answer;
    return h + `<div class="onb-qa"><div class="onb-q">${esc(q.text)}${q.admin ? ' <span class="cl-step">admin only</span>' : ''}</div>
      <div class="onb-a">${q.hidden ? '<span class="faint">hidden (admin only)</span>' : a ? esc(a).replace(/\n/g, '<br>') : '<span class="faint">—</span>'}</div></div>`;
  }).join('');
}
async function onbShowAnswers(){
  $('onb-answers').innerHTML = '<div class="faint">Loading…</div>';
  try { const j = await api(isAdm() ? 'onb_answers_admin' : 'onb_answers', {key: ONB.key}, true); ONB.answers = {key: ONB.key, ...j}; }
  catch (err) { $('onb-answers').innerHTML = `<div class="red">${esc(err.message)}</div>`; return; }
  renderOnb();
}
async function onbLinkAct(mode){
  const msg = t => { const m = $('onb-link-msg'); if (m) m.textContent = t; };
  try {
    if (mode === 'copy' || mode === 'copyc') { const j = await api('onb_link_get', {key: ONB.key}); await navigator.clipboard.writeText(formUrl(j.link.token, mode === 'copyc' ? 'client.html' : '')); msg(mode === 'copyc' ? 'Recording link copied. Send it to the client.' : 'Form link copied. Send it to the client.'); return; }
    if (mode === 'new' && (ONB.data.clients || []).some(c => c.key === ONB.key && c.link) && !confirm('Create a new link? The current one stops working.')) return;
    const x = onbClients().find(y => y.key === ONB.key);
    const j = await api('onb_link', {key: ONB.key, name: x?.name, mode});
    if (mode === 'new') { try { await navigator.clipboard.writeText(formUrl(j.token)); } catch {} }
    await loadOnb(); if (mode === 'new') msg('Link created and copied. Send it to the client.');
  } catch (err) { msg("Couldn't: " + (err.message || err.code)); }
}
async function onbStepAct(k, act, link){
  const c = (ONB.data.clients || []).find(y => y.key === ONB.key) || {key: ONB.key};
  const date = act === 'clear' ? '' : ymd(TODAY);
  try {
    const j = await api('onb_check', {key: ONB.key, item: k, date, link: act === 'clear' ? '' : link || ''}, true);
    if (!ONB.data.clients.includes(c)) ONB.data.clients.push(c);
    (c.checks = c.checks || {})[k] = j.check; renderOnb();
  } catch (err) { alert("Couldn't save: " + (err.message || err.code)); }
}
// ── question editor (admin) ──
async function renderOnbQuestions(){
  const box = $('onb-body');
  if (!ONB.questions) { box.innerHTML = '<div class="faint">Loading…</div>'; try { ONB.questions = (await api('onb_questions_admin')).questions; } catch (err) { box.innerHTML = `<div class="red">${esc(err.message)}</div>`; return; } }
  let sec = '';
  box.innerHTML = `<div class="section-head" style="margin-top:0"><button class="btn-sm" id="onb-back" type="button">← Back to clients</button>
    <span class="muted" style="font-size:12px">${ONB.questions.filter(q => q.active).length} active questions · changes show in every client's form right away</span>
    <button class="btn-sm btn-primary" id="onb-q-add" type="button" style="margin-left:auto">Add question</button></div>
    ${ONB.questions.map(q => { const h = q.section !== sec ? `<h4 class="onb-sec">${esc(q.section || '(no section)')}</h4>` : ''; sec = q.section;
      return h + `<div class="onb-qrow ${q.active ? '' : 'faint'}"><span class="faint">${q.order}</span><span>${esc(q.text)}${q.options.length ? ` <small class="faint">(${q.type}: ${esc(q.options.join(' · '))})</small>` : ` <small class="faint">(${q.type})</small>`}
        ${q.admin ? ' <span class="cl-step">admin only</span>' : ''}${q.active ? '' : ' <span class="cl-step">off</span>'}</span><button class="btn-sm" data-q="${esc(q.id)}" type="button">Edit</button></div>`; }).join('')}`;
}
function openOnbQuestion(q){
  ONB.edit = q || {section: ONB.questions?.[ONB.questions.length - 1]?.section || '', text: '', type: 'long', options: [], admin: false, active: true, order: ''};
  const e = ONB.edit;
  $('oq-title').textContent = e.id ? 'Edit question' : 'New question';
  $('oq-text').value = e.text; $('oq-section').value = e.section; $('oq-type').value = e.type; $('oq-order').value = e.order ?? '';
  $('oq-options').value = (e.options || []).join('\n'); $('oq-admin').checked = !!e.admin; $('oq-active').checked = e.active !== false;
  $('oq-sections').innerHTML = [...new Set((ONB.questions || []).map(x => x.section).filter(Boolean))].map(s => `<option value="${esc(s)}">`).join('');
  $('oq-msg').textContent = ''; $('onbq-modal').hidden = false;
}
$('onbq-form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const question = {...ONB.edit, text: $('oq-text').value, section: $('oq-section').value, type: $('oq-type').value, order: $('oq-order').value,
    options: $('oq-options').value, admin: $('oq-admin').checked, active: $('oq-active').checked};
  $('oq-save').disabled = true; $('oq-msg').textContent = 'Saving…';
  try { await api('onb_question_save', {question}); ONB.questions = null; $('onbq-modal').hidden = true; renderOnbQuestions(); loadOnb(); }
  catch (err) { $('oq-msg').textContent = "Couldn't save: " + (err.message || err.code); }
  $('oq-save').disabled = false;
});
$('oq-cancel').addEventListener('click', () => { $('onbq-modal').hidden = true; });
$('onb-edit-q').addEventListener('click', () => { ONB.mode = 'questions'; ONB.questions = null; renderOnb(); });
$('onb-body').addEventListener('click', e => {
  const t = e.target;
  if (t.id === 'onb-back') { ONB.mode = 'client'; renderOnb(); return; }
  if (t.id === 'onb-q-add') { openOnbQuestion(null); return; }
  if (t.dataset.q) { openOnbQuestion(ONB.questions.find(q => q.id === t.dataset.q)); return; }
  const cl = t.closest('.onb-cl'); if (cl) { ONB.key = cl.dataset.k; ONB.bibleEdit = false; renderOnb(); if (!onbBrand(ONB.key)) loadBrand(ONB.key, false); if (!ONB.bible[ONB.key]) loadBible(ONB.key); return; }
  if (t.id === 'onb-new') { const name = prompt('Client name (new client, before the sheet exists):'); if (!name) return;
    const key = norm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
    if (key.length < 2) return; ONB.key = key; ONB.data.clients.push({key, name}); onbLinkAct('new'); return; }
  if (t.dataset.l) { onbLinkAct(t.dataset.l); return; }
  if (t.id === 'onb-see') { onbShowAnswers(); return; }
  if (t.dataset.b) { bibleAct(t.dataset.b); return; }
  if (t.id === 'onb-brand') { loadBrand(ONB.key, !!onbBrand(ONB.key)); return; }
  const st = t.closest('.onb-step'); if (st && t.dataset.a) onbStepAct(st.dataset.st, t.dataset.a, st.querySelector('.onb-in')?.value.trim());
});

// ── Brand profile (D2): the client's Drive folder against "0. New Client (Template)" (apps-script/Marca.gs) ──
async function loadBrand(key, refresh){
  const x = onbClients().find(y => y.key === key); if (!x?.s || ONB.brandLoading === key) return;
  ONB.brandLoading = key; if (ONB.key === key && $('onb-brand-box')) $('onb-brand-box').innerHTML = `<div class="faint">${refresh ? 'Scanning the folder again' : 'Reading the Drive folder'}… (10–30 s)</div>`;
  try { const j = await api(isAdm() ? 'brand_admin' : 'brand', {key, refresh: refresh ? '1' : ''}, true); ONB.brand[key + (isAdm() ? ':a' : '')] = j.brand; }
  catch (err) { ONB.brandLoading = ''; if (ONB.key === key && $('onb-brand-box')) $('onb-brand-box').innerHTML = `<div class="red">Couldn't read the folder: ${esc(err.message || err.code)}</div>`; return; }
  ONB.brandLoading = ''; if (ONB.key === key) renderOnb();
}
function onbBrandHtml(x){
  if (!x.s) return '<div class="faint">New client: no sheet yet, so no folder to read.</div>';
  const b = onbBrand(x.key); if (!b) return `<div class="faint">${ONB.brandLoading === x.key ? 'Reading the Drive folder… (10–30 s)' : ''}</div>`;
  if (!b.folder) return '<div class="faint">The client\'s sheet isn\'t inside a folder in "Clients | Shared", so there\'s no folder to check.</div>';
  const st = {ok: ['✓', 'done'], empty: ['!', 'warn'], missing: ['', '']}, groups = [...new Set(b.checks.map(c => c.group))];
  const ok = b.checks.filter(c => c.state === 'ok').length, link = (u, t) => u ? `<a href="${esc(safeUrl(u))}" target="_blank" rel="noopener">${t}</a>` : t;
  return `<p class="faint" style="font-size:12px;margin:0 0 8px">${link(b.folder.url, esc(b.folder.name) + ' ↗')} · ${ok} of ${b.checks.length} items · read ${fmtDate(parseDate(b.at.slice(0, 10)))} ${b.at.slice(11, 16)} UTC</p>
    <div class="br-grid">${groups.map(g => `<div class="br-g"><h4 class="onb-sec" style="margin-top:4px">${esc(g)}</h4>${b.checks.filter(c => c.group === g).map(c => `
      <div class="onb-step br-row ${st[c.state][1]}"><span class="onb-ck">${st[c.state][0]}</span><span class="onb-sl"><b>${esc(c.label)}</b>
        <small class="faint">${c.state === 'ok' ? `${link(c.link, esc(c.name) + ' ↗')}${c.count > 1 ? ' · ' + c.count + ' files' : ''}${c.canva ? ' · ' + link(c.canva, 'Canva ↗') : ''}`
          : c.state === 'empty' ? `${link(c.link, 'folder')} exists but is empty` : 'not found'}</small></span></div>`).join('')}</div>`).join('')}</div>
    ${b.naming.length ? `<details class="br-more"><summary>${b.naming.length} folder name${b.naming.length > 1 ? 's' : ''} differ from the template</summary><ul>${b.naming.map(n => `<li>"${esc(n.now)}" → template: "${esc(n.template)}"</li>`).join('')}</ul><p class="faint">Nothing is renamed by the panel. Renaming is a decision for the team.</p></details>` : ''}
    ${b.files.length ? `<details class="br-more"><summary>Brand and document files (${b.files.length})</summary><ul>${b.files.map(f => `<li>${link(f.url, esc(f.name))} <span class="faint">${esc(f.path)} · ${esc(f.updated)}</span></li>`).join('')}</ul></details>` : ''}`;
}

// ── Content Bible draft (D5): only for new clients who sent the form here (apps-script/Bible.gs) ──
async function loadBible(key){
  try { const j = await api('bible', {key}); ONB.bible[key] = j; } catch (err) { ONB.bible[key] = {error: err.message || err.code}; }
  if (ONB.key === key) renderOnb();
}
// small Markdown → HTML for the draft (#, ##, ###, ####, -, 1., **bold**)
function mdHtml(md){
  const inl = t => esc(t).replace(/\*\*(.+?)\*\*/g, (m, x) => `<b>${x}</b>`).replace(/\[(to confirm[^\]]*)\]/gi, m => `<mark>${m}</mark>`);
  let out = '', list = '';
  const close = () => { if (list) { out += `</${list}>`; list = ''; } };
  String(md).split('\n').forEach(line => {
    const h = line.match(/^(#{1,4})\s+(.*)/), b = line.match(/^\s*[-*]\s+(.*)/), n = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (h) { close(); out += `<h${h[1].length + 1}>${inl(h[2])}</h${h[1].length + 1}>`; }
    else if (b || n) { const want = b ? 'ul' : 'ol'; if (list !== want) { close(); out += `<${want}>`; list = want; } out += `<li>${inl((b || n)[1])}</li>`; }
    else if (line.trim()) { close(); out += `<p>${inl(line)}</p>`; }
    else close();
  });
  close(); return out;
}
function onbBibleHtml(x){
  const b = ONB.bible[x.key];
  if (!b) return '<div class="faint">Loading…</div>';
  if (b.error) return `<div class="red">${esc(b.error)}</div>`;
  if (!b.eligible && !b.bible) return '<div class="faint">Available for new clients after they send the onboarding form through their link. Clients that already have a Bible in Drive keep it.</div>';
  const gen = isAdm() ? `<select class="inp" id="bible-lang" style="width:auto"><option value="pt">Portuguese</option><option value="en">English</option></select>
    <button class="btn-sm ${b.bible ? '' : 'btn-primary'}" data-b="gen" type="button">${b.bible ? 'New AI draft' : 'Generate AI draft'}</button>` : '';
  if (!b.bible) return `<div class="bible-bar"><span class="faint">Form sent ${fmtDate(parseDate(b.submitted.slice(0, 10)))}. No draft yet${isAdm() ? '' : ' (admin generates it)'}.</span>${gen}<span class="faint" id="bible-msg"></span></div>`;
  const v = b.bible, stName = {draft: 'AI draft', review: 'in review', approved: 'approved'}[v.status] || v.status;
  return `<div class="bible-bar"><span class="cl-step ${v.status === 'approved' ? 'ok' : ''}">${stName}</span>
      <span class="faint">version ${v.v} · ${v.lang === 'en' ? 'English' : 'Portuguese'} · ${v.by === 'AI' ? 'made by AI' : 'edited by the team'} ${fmtDate(parseDate(v.updated.slice(0, 10)))}</span>
      <span class="bible-act">${ONB.bibleEdit ? '<button class="btn-sm" data-b="cancel" type="button">Cancel</button><button class="btn-sm btn-primary" data-b="save" type="button">Save</button>'
        : `<button class="btn-sm" data-b="edit" type="button">Edit</button><button class="btn-sm" data-b="copy" type="button" title="Paste into a Google Doc with the formatting">Copy for Google Docs</button>
          ${v.status !== 'approved' ? '<button class="btn-sm" data-b="approve" type="button">Mark approved</button>' : '<button class="btn-sm" data-b="reopen" type="button">Reopen</button>'}${gen}`}</span>
      <span class="faint" id="bible-msg"></span></div>
    ${ONB.bibleEdit ? `<textarea class="inp bible-ed" id="bible-text">${esc(v.text)}</textarea><p class="faint" style="font-size:12px"># title · ## section · ### subsection · - bullet · **bold**</p>`
      : `<div class="bible-doc" id="bible-doc">${mdHtml(v.text)}</div>`}`;
}
async function bibleAct(a){
  const key = ONB.key, b = ONB.bible[key], msg = t => { const m = $('bible-msg'); if (m) m.textContent = t; };
  if (a === 'edit') { ONB.bibleEdit = true; renderOnb(); return; }
  if (a === 'cancel') { ONB.bibleEdit = false; renderOnb(); return; }
  if (a === 'copy') { const html = $('bible-doc').innerHTML;
    try { await navigator.clipboard.write([new ClipboardItem({'text/html': new Blob([html], {type: 'text/html'}), 'text/plain': new Blob([b.bible.text], {type: 'text/plain'})})]); msg('Copied. Paste it into the client\'s Bible doc.'); }
    catch { await navigator.clipboard.writeText(b.bible.text); msg('Copied as text.'); } return; }
  try {
    if (a === 'gen') {
      if (b.bible && !confirm('Make a new AI draft? It becomes the current version; the one you have stays in the sheet.')) return;
      msg('Writing the draft… (about 1–2 minutes)'); document.querySelectorAll('[data-b]').forEach(x => x.disabled = true);
      ONB.bible[key] = await api('bible_generate', {key, lang: $('bible-lang').value}, true);
    } else {
      const text = a === 'save' ? $('bible-text').value : b.bible.text;
      const status = a === 'approve' ? 'approved' : a === 'reopen' ? 'review' : (b.bible.status === 'approved' ? 'approved' : 'review');
      msg('Saving…'); ONB.bible[key] = await api('bible_save', {key, text, status}, true); ONB.bibleEdit = false;
    }
    if (ONB.key === key) renderOnb();
  } catch (err) { msg("Couldn't: " + (err.message || err.code)); document.querySelectorAll('[data-b]').forEach(x => x.disabled = false); }
}
