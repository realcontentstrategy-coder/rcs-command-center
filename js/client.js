// ── Client area (client.html#t=TOKEN) ────────────────────────
// Same secret link as the onboarding form (apps-script/Portal.gs: portal_get / portal_mark). The client sees the
// scripts of their contents in "To record", reads them in the teleprompter and marks them recorded, which moves
// the content to Recorded in their calendar. The token stays in the URL hash, so it isn't sent to GitHub Pages.
const C_API = 'https://script.google.com/macros/s/AKfycbwoiQpw0B0yMp-wPyxPj2SE9kSrDq8vBDlofYQMuzqsE_baQYhTw4PRslmnORXoehJzAQ/exec';   // same as js/api.js
// #t= the client's link · #s= a video shooter's link (their assigned clients; no approvals)
const SHOOTER = /[#&]s=/.test(location.hash);
const TOKEN = (location.hash.match(/[ts]=([a-f0-9]{64})/) || [])[1] || '';
const C = {name: '', scripts: [], recent: [], approve: [], clients: [], cur: null, open: {}, asking: null};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function call(action, params){
  const tk = SHOOTER ? {s: TOKEN} : {t: TOKEN};
  if (window.RCS_MOCK) return window.RCS_MOCK(action, {...tk, ...params});
  const r = await fetch(C_API, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({action, ...tk, ...params})});
  return r.json();
}
const words = t => (String(t).match(/\S+/g) || []).length;
const dur = t => { const s = Math.round(words(t) / 150 * 60); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };
const day = s => { const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en', {month: 'short', day: 'numeric'}) : ''; };
function toast(t){ const d = document.createElement('div'); d.className = 'c-toast'; d.setAttribute('role', 'status'); d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 3200); }
function render(){
  const card = (s, done) => `<article class="c-card ${done ? 'c-done' : ''}">
    <h3>${esc(s.title)}</h3>${SHOOTER && C.clients.length > 1 ? `<p class="c-client">${esc(s.client)}</p>` : ''}
    <p class="c-meta">${s.posting ? 'Posting ' + day(s.posting) + ' · ' : ''}${s.script ? words(s.script) + ' words · about ' + dur(s.script) : 'No script yet'}</p>
    ${!done && s.script ? `<p class="c-prev">${esc(s.script)}</p>` : ''}
    ${upHtml(s)}
    <div class="c-acts">${done ? `<span class="c-meta" style="margin:0">Marked as recorded</span><label class="f-btn ghost c-up-btn">Upload files<input type="file" accept="video/*,audio/*,.mov,.mp4,.wav,.mp3,.m4a" multiple hidden data-up="${s.row}" data-key="${esc(s.key || '')}"></label><button class="f-btn ghost" type="button" data-undo="${s.row}" data-key="${esc(s.key || '')}">Undo</button>`
      : `<label class="f-btn ghost c-up-btn">Upload files<input type="file" accept="video/*,audio/*,.mov,.mp4,.wav,.mp3,.m4a" multiple hidden data-up="${s.row}" data-key="${esc(s.key || '')}"></label>${s.script ? `<button class="f-btn" type="button" data-tp-open="${s.row}" data-key="${esc(s.key || '')}">Open teleprompter</button>` : ''}<button class="f-btn ghost" type="button" data-rec="${s.row}" data-key="${esc(s.key || '')}">${SHOOTER ? 'Recorded' : 'I recorded this'}</button>`}</div></article>`;
  const ap = s => `<article class="c-card c-ap" data-ap="${s.row}">
    <h3>${esc(s.title)}</h3>
    <p class="c-meta">${s.posting ? 'Posting ' + day(s.posting) + ' · ' : ''}${words(s.script)} words · about ${dur(s.script)}</p>
    ${s.last && s.last.decision === 'changes' ? `<p class="c-last">You asked on ${day(s.last.at)}: “${esc(s.last.text)}”. This is the new version.</p>` : ''}
    <div class="c-full ${C.open[s.row] ? 'open' : ''}">${esc(s.script)}</div>
    ${C.open[s.row] ? '' : `<button class="c-more" type="button" data-more="${s.row}">Read the full script</button>`}
    ${C.asking === s.row ? `<label class="c-ask">What should we change?<textarea id="c-ask-text" rows="4" placeholder="E.g. change the hook, this detail is wrong, use another example…"></textarea></label>
      <div class="c-acts"><button class="f-btn" type="button" data-send="${s.row}">Send to RCS</button><button class="f-btn ghost" type="button" data-cancel="1">Cancel</button></div>`
      : `<div class="c-acts"><button class="f-btn" type="button" data-approve="${s.row}">Approve</button><button class="f-btn ghost" type="button" data-ask="${s.row}">Ask for changes</button></div>`}</article>`;
  const hero = C.approve.length && !C.scripts.length ? ['Scripts to approve', 'Read each script and approve it, or tell us what to change. Approved scripts move to your recording list.']
    : [`${C.name ? esc(C.name) + ', ready' : 'Ready'} to record`, "These are the videos waiting for you. Open the teleprompter, record, and mark each one when it's done so our team starts editing."];
  if (SHOOTER) { $('c-main').innerHTML = `<section class="f-hero"><h1>${C.name ? 'Hi ' + esc(C.name) + ', ready' : 'Ready'} to record</h1>
      <p>Scripts waiting to be recorded for your clients. Open the teleprompter with the client, record, and mark each one when it's done.</p></section>
    ${C.clients.length ? C.clients.map(cl => { const sc = C.scripts.filter(s => s.key === cl.key), rc = C.recent.filter(s => s.key === cl.key);
      return `<h2 class="c-h">${esc(cl.name)} · ${sc.length} to record</h2>${sc.length ? `<div class="c-list">${sc.map(s => card(s, false)).join('')}</div>` : '<div class="c-empty">Nothing to record for this client right now.</div>'}
        ${rc.length ? `<div class="c-list" style="margin-top:-28px">${rc.map(s => card(s, true)).join('')}</div>` : ''}`; }).join('')
      : '<div class="c-empty">No clients are assigned to you yet. Ask RCS.</div>'}`; return; }
  $('c-main').innerHTML = `<section class="f-hero"><h1>${hero[0]}</h1><p>${hero[1]}</p></section>
    ${C.approve.length ? `<h2 class="c-h">Scripts to approve (${C.approve.length})</h2><div class="c-list">${C.approve.map(ap).join('')}</div>` : ''}
    ${C.approve.length ? `<h2 class="c-h">To record (${C.scripts.length})</h2>` : ''}
    ${C.scripts.length ? `<div class="c-list">${C.scripts.map(s => card(s, false)).join('')}</div>`
      : `<div class="c-empty">Nothing to record right now. We'll let you know when new scripts are ready.</div>`}
    ${C.recent.length ? `<h2 class="c-h">Recorded in the last 2 days</h2><div class="c-list">${C.recent.map(s => card(s, true)).join('')}</div>` : ''}`;
}
async function load(){
  if (!TOKEN) { $('c-main').innerHTML = '<div class="f-error">This link is incomplete. Please use the full link RCS sent you.</div>'; return; }
  if (SHOOTER) $('c-form-link').hidden = true; else $('c-form-link').href = 'form.html#t=' + TOKEN;
  try {
    if (SHOOTER) { const j = await call('shooter_get', {}); if (!j.ok) throw new Error(j.error);
      const tag = (cl, l) => l.map(s => ({...s, key: cl.key, client: cl.name}));
      Object.assign(C, {name: j.name, clients: j.clients, scripts: j.clients.flatMap(cl => tag(cl, cl.scripts)), recent: j.clients.flatMap(cl => tag(cl, cl.recent)), approve: []}); render(); return; }
    const j = await call('portal_get', {}); if (!j.ok) throw new Error(j.error); Object.assign(C, {name: j.name, scripts: j.scripts, recent: j.recent, approve: j.approve || []}); render(); }
  catch (e) { $('c-main').innerHTML = `<div class="f-error">${esc(e.message || "Couldn't open your scripts.")}</div>`; }
}
async function mark(row, done, key){
  const s = (done ? C.scripts : C.recent).find(x => x.row === row && (!key || x.key === key)); if (!s) return;
  document.querySelectorAll(`[data-rec="${row}"],[data-undo="${row}"]`).forEach(b => { b.disabled = true; b.textContent = 'Saving…'; });
  try {
    const j = await call(SHOOTER ? 'shooter_mark' : 'portal_mark', {row, title: s.title, done, key: s.key}); if (!j.ok) throw new Error(j.error);
    if (done) { C.scripts = C.scripts.filter(x => x !== s); C.recent.unshift({...s, at: new Date().toISOString()}); toast('Marked as recorded. Thank you!'); }
    else { C.recent = C.recent.filter(x => x !== s); C.scripts.push(s); toast('Back on your list.'); }
    render();
  } catch (e) { toast(e.message || "Couldn't save."); load(); }
}
// ── teleprompter ──
const TP = {speed: Number(localStorage.getItem('rcs_tp_speed')) || 40, size: Number(localStorage.getItem('rcs_tp_size')) || (innerWidth < 600 ? 32 : 44),
  mirror: localStorage.getItem('rcs_tp_mirror') === '1', playing: false, raf: 0, last: 0, acc: 0, lock: null};
function tpSet(){
  $('tp').style.setProperty('--tp-size', TP.size + 'px'); $('tp').classList.toggle('mirror', TP.mirror);
  $('tp-speed').textContent = TP.speed + ' px/s'; $('tp-play').textContent = TP.playing ? 'Pause' : 'Start';
  $('tp').classList.toggle('playing', TP.playing);
  localStorage.setItem('rcs_tp_speed', TP.speed); localStorage.setItem('rcs_tp_size', TP.size); localStorage.setItem('rcs_tp_mirror', TP.mirror ? '1' : '0');
}
function tpOpen(row, key){
  const s = C.scripts.find(x => x.row === row && (!key || x.key === key)); if (!s) return; C.cur = s;
  $('tp-text').textContent = s.script;
  $('tp-end').innerHTML = `<button class="f-btn" type="button" data-rec="${s.row}" data-key="${esc(s.key || '')}" data-tp-done="1">${SHOOTER ? 'Recorded' : 'I recorded this'}</button>`;
  $('tp').hidden = false; $('tp-scroll').scrollTop = 0; TP.playing = false; tpSet(); document.body.style.overflow = 'hidden';
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then(l => TP.lock = l).catch(() => {});
}
function tpClose(){ tpPause(); $('tp').hidden = true; document.body.style.overflow = ''; if (TP.lock) { TP.lock.release().catch(() => {}); TP.lock = null; } }
function tpStep(t){
  if (!TP.playing) return; const el = $('tp-scroll'), dt = TP.last ? (t - TP.last) / 1000 : 0; TP.last = t;
  TP.acc += TP.speed * dt; const px = Math.floor(TP.acc); if (px) { el.scrollTop += px; TP.acc -= px; }
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { tpPause(); return; }
  TP.raf = requestAnimationFrame(tpStep);
}
function tpPlay(){
  if (TP.playing) return; let n = 3; $('tp-count').hidden = false; $('tp-count').textContent = n;
  const tick = setInterval(() => { n--; if (n > 0) { $('tp-count').textContent = n; return; } clearInterval(tick); $('tp-count').hidden = true;
    TP.playing = true; TP.last = 0; TP.acc = 0; tpSet(); TP.raf = requestAnimationFrame(tpStep); }, 800);
}
function tpPause(){ TP.playing = false; cancelAnimationFrame(TP.raf); tpSet(); }
$('tp-bar').addEventListener('click', e => {
  const a = e.target.closest('[data-tp]')?.dataset.tp; if (!a) return;
  if (a === 'close') tpClose();
  if (a === 'play') TP.playing ? tpPause() : tpPlay();
  if (a === 'slower') TP.speed = Math.max(10, TP.speed - 5);
  if (a === 'faster') TP.speed = Math.min(200, TP.speed + 5);
  if (a === 'smaller') TP.size = Math.max(20, TP.size - 4);
  if (a === 'bigger') TP.size = Math.min(96, TP.size + 4);
  if (a === 'mirror') TP.mirror = !TP.mirror;
  tpSet();
});
$('tp-scroll').addEventListener('click', () => { if (TP.playing) tpPause(); });
document.addEventListener('keydown', e => {
  if ($('tp').hidden) return;
  if (e.key === ' ') { e.preventDefault(); TP.playing ? tpPause() : tpPlay(); }
  if (e.key === 'Escape') tpClose();
  if (e.key === 'ArrowUp') { TP.speed = Math.min(200, TP.speed + 5); tpSet(); }
  if (e.key === 'ArrowDown') { TP.speed = Math.max(10, TP.speed - 5); tpSet(); }
});
document.addEventListener('click', e => {
  const o = e.target.closest('[data-tp-open]'), r = e.target.closest('[data-rec]'), u = e.target.closest('[data-undo]');
  if (o) tpOpen(Number(o.dataset.tpOpen), o.dataset.key);
  if (r) { if (r.dataset.tpDone) tpClose(); mark(Number(r.dataset.rec), true, r.dataset.key); }
  if (u) mark(Number(u.dataset.undo), false, u.dataset.key);
  const mo = e.target.closest('[data-more]'), a = e.target.closest('[data-approve]'), k = e.target.closest('[data-ask]'), sd = e.target.closest('[data-send]');
  if (mo) { C.open[Number(mo.dataset.more)] = true; render(); }
  if (k) { C.asking = Number(k.dataset.ask); C.open[C.asking] = true; render(); $('c-ask-text').focus(); }
  if (e.target.closest('[data-cancel]')) { C.asking = null; render(); }
  if (a) review(Number(a.dataset.approve), 'approve', '');
  if (sd) review(Number(sd.dataset.send), 'changes', $('c-ask-text').value);
});
async function review(row, decision, comment){
  const s = C.approve.find(x => x.row === row); if (!s) return;
  if (decision === 'changes' && comment.trim().length < 3) { toast('Tell us what to change.'); return; }
  document.querySelectorAll(`[data-ap="${row}"] button`).forEach(b => b.disabled = true);
  try {
    const j = await call('portal_review', {row, title: s.title, decision, comment}); if (!j.ok) throw new Error(j.error);
    C.approve = C.approve.filter(x => x !== s); C.asking = null;
    if (decision === 'approve') { C.scripts.push(s); toast('Approved. It is now on your recording list.'); }
    else toast('Sent. Our team will adjust the script and send it back.');
    render();
  } catch (e) { toast(e.message || "Couldn't save."); load(); }
}
load();

// ── upload of the recorded video or audio (js/upload.js) ──
const UPS = {};   // "key:row" -> [{name, pct, error}]
function upHtml(s){
  const k = (s.key || '') + ':' + s.row, live = UPS[k] || [], done = s.files || [];
  if (!live.length && !done.length) return '';
  return `<ul class="c-files">${done.map(f => `<li>✓ ${esc(f.name)} <span class="c-meta">${esc(f.by || '')}</span></li>`).join('')}
    ${live.map(u => `<li class="${u.error ? 'bad' : ''}">${esc(u.name)} · ${u.error ? esc(u.error) : u.pct >= 1 ? 'saving…' : Math.round(u.pct * 100) + '%'}${u.error ? '' : `<span class="c-bar"><i style="width:${Math.round(u.pct * 100)}%"></i></span>`}</li>`).join('')}</ul>`;
}
document.addEventListener('change', async e => {
  const inp = e.target.closest('input[data-up]'); if (!inp || !inp.files.length) return;
  const row = Number(inp.dataset.up), key = inp.dataset.key || '', s = [...C.scripts, ...C.recent].find(x => x.row === row && (!key || x.key === key)); if (!s) return;
  const k = key + ':' + row, files = [...inp.files]; inp.value = '';
  UPS[k] = (UPS[k] || []).concat(files.map(f => ({name: f.name, pct: 0})));
  render();
  for (const f of files) {
    const u = UPS[k].find(x => x.name === f.name && !x.done && !x.error); let t = 0;
    const paint = () => { const now = Date.now(); if (now - t > 400) { t = now; render(); } };
    try {
      const base = {row, title: s.title, key: s.key, origin: location.origin};
      const res = await uploadFile(f,
        async file => { const j = await call(SHOOTER ? 'shooter_upload_start' : 'upload_start', {...base, file}); if (!j.ok) throw new Error(j.error); return j; },
        async fileId => { const j = await call(SHOOTER ? 'shooter_upload_done' : 'upload_done', {...base, fileId}); if (!j.ok) throw new Error(j.error); return j; },
        p => { u.pct = p; paint(); });
      u.done = true; s.files = (s.files || []).concat([{name: res.file.name, by: res.file.by, at: res.file.at}]);
      UPS[k] = UPS[k].filter(x => x !== u); toast('Uploaded: ' + f.name);
    } catch (err) { u.error = err.message || 'Upload failed'; }
    render();
  }
});
window.addEventListener('beforeunload', e => { if (Object.values(UPS).some(l => l.some(u => !u.done && !u.error))) e.preventDefault(); });
