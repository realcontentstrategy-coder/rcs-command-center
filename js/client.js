// ── Client area (client.html#t=TOKEN) ────────────────────────
// Same secret link as the onboarding form (apps-script/Portal.gs: portal_get / portal_mark). The client sees the
// scripts of their contents in "To record", reads them in the teleprompter and marks them recorded, which moves
// the content to Recorded in their calendar. The token stays in the URL hash, so it isn't sent to GitHub Pages.
const C_API = 'https://script.google.com/macros/s/AKfycbwoiQpw0B0yMp-wPyxPj2SE9kSrDq8vBDlofYQMuzqsE_baQYhTw4PRslmnORXoehJzAQ/exec';   // same as js/api.js
const TOKEN = (location.hash.match(/t=([a-f0-9]{64})/) || [])[1] || '';
const C = {name: '', scripts: [], recent: [], cur: null};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function call(action, params){
  if (window.RCS_MOCK) return window.RCS_MOCK(action, {t: TOKEN, ...params});
  const r = await fetch(C_API, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({action, t: TOKEN, ...params})});
  return r.json();
}
const words = t => (String(t).match(/\S+/g) || []).length;
const dur = t => { const s = Math.round(words(t) / 150 * 60); return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s'; };
const day = s => { const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en', {month: 'short', day: 'numeric'}) : ''; };
function toast(t){ const d = document.createElement('div'); d.className = 'c-toast'; d.setAttribute('role', 'status'); d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 3200); }
function render(){
  const card = (s, done) => `<article class="c-card ${done ? 'c-done' : ''}">
    <h3>${esc(s.title)}</h3>
    <p class="c-meta">${s.posting ? 'Posting ' + day(s.posting) + ' · ' : ''}${s.script ? words(s.script) + ' words · about ' + dur(s.script) : 'No script yet'}</p>
    ${!done && s.script ? `<p class="c-prev">${esc(s.script)}</p>` : ''}
    <div class="c-acts">${done ? `<span class="c-meta" style="margin:0">Marked as recorded</span><button class="f-btn ghost" type="button" data-undo="${s.row}">Undo</button>`
      : `${s.script ? `<button class="f-btn" type="button" data-tp-open="${s.row}">Open teleprompter</button>` : ''}<button class="f-btn ghost" type="button" data-rec="${s.row}">I recorded this</button>`}</div></article>`;
  $('c-main').innerHTML = `<section class="f-hero"><h1>${C.name ? esc(C.name) + ', ready' : 'Ready'} to record</h1>
      <p>These are the videos waiting for you. Open the teleprompter, record, and mark each one when it's done so our team starts editing.</p></section>
    ${C.scripts.length ? `<div class="c-list">${C.scripts.map(s => card(s, false)).join('')}</div>`
      : `<div class="c-empty">Nothing to record right now. We'll let you know when new scripts are ready.</div>`}
    ${C.recent.length ? `<h2 class="c-h">Recorded in the last 2 days</h2><div class="c-list">${C.recent.map(s => card(s, true)).join('')}</div>` : ''}`;
}
async function load(){
  if (!TOKEN) { $('c-main').innerHTML = '<div class="f-error">This link is incomplete. Please use the full link RCS sent you.</div>'; return; }
  $('c-form-link').href = 'form.html#t=' + TOKEN;
  try { const j = await call('portal_get', {}); if (!j.ok) throw new Error(j.error); Object.assign(C, {name: j.name, scripts: j.scripts, recent: j.recent}); render(); }
  catch (e) { $('c-main').innerHTML = `<div class="f-error">${esc(e.message || "Couldn't open your scripts.")}</div>`; }
}
async function mark(row, done){
  const s = (done ? C.scripts : C.recent).find(x => x.row === row); if (!s) return;
  document.querySelectorAll(`[data-rec="${row}"],[data-undo="${row}"]`).forEach(b => { b.disabled = true; b.textContent = 'Saving…'; });
  try {
    const j = await call('portal_mark', {row, title: s.title, done}); if (!j.ok) throw new Error(j.error);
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
function tpOpen(row){
  const s = C.scripts.find(x => x.row === row); if (!s) return; C.cur = s;
  $('tp-text').textContent = s.script;
  $('tp-end').innerHTML = `<button class="f-btn" type="button" data-rec="${s.row}" data-tp-done="1">I recorded this</button>`;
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
  if (o) tpOpen(Number(o.dataset.tpOpen));
  if (r) { if (r.dataset.tpDone) tpClose(); mark(Number(r.dataset.rec), true); }
  if (u) mark(Number(u.dataset.undo), false);
});
load();
