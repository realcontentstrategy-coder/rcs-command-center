// ── Client onboarding page (form.html#t=TOKEN) ───────────────
// The client's secret link opens only their form (Onboarding.gs, form_get / form_save). The token stays in the
// URL hash, so it isn't sent to GitHub Pages. Answers save by themselves a moment after typing; "Send" marks
// the form as finished (it can still be changed later).
const FORM_API = 'https://script.google.com/macros/s/AKfycbwoiQpw0B0yMp-wPyxPj2SE9kSrDq8vBDlofYQMuzqsE_baQYhTw4PRslmnORXoehJzAQ/exec';   // same as js/api.js
const TOKEN = (location.hash.match(/t=([a-f0-9]{64})/) || [])[1] || '';
const F = {questions: [], answers: {}, sections: [], cur: 0, dirty: {}, timer: 0, name: '', submitted: ''};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function call(action, params){
  if (window.RCS_MOCK) return window.RCS_MOCK(action, {t: TOKEN, ...params});
  const r = await fetch(FORM_API, {method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({action, t: TOKEN, ...params})});
  return r.json();
}
const filled = q => { const v = F.answers[q.id]; return Array.isArray(v) ? v.length > 0 : !!String(v ?? '').trim(); };
function render(){
  const total = F.questions.length, done = F.questions.filter(filled).length, sec = F.sections[F.cur];
  const qs = F.questions.filter(q => q.section === sec);
  const input = q => {
    const v = F.answers[q.id], id = 'q_' + q.id;
    if (q.type === 'single' || q.type === 'multi') {
      const sel = q.type === 'multi' ? (Array.isArray(v) ? v : String(v || '').split(' | ').filter(Boolean)) : [v];
      return `<div class="f-opts" role="group" aria-labelledby="l_${q.id}">${q.options.map(o => `<label><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="${id}" value="${esc(o)}" ${sel.includes(o) ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</div>`;
    }
    return q.type === 'short' ? `<input type="text" id="${id}" value="${esc(v || '')}">` : `<textarea id="${id}">${esc(v || '')}</textarea>`;
  };
  $('f-main').innerHTML = `
    <section class="f-hero"><h1>Welcome${F.name ? ', ' + esc(F.name) : ''}</h1>
      <p>This is your space with Real Content Strategy. Your answers are the base of our research and of your content strategy, so the more detail, the better.</p>
      <p>Everything saves as you type. You can stop and come back with the same link.</p>
      <div class="f-progress"><i style="width:${total ? Math.round(done / total * 100) : 0}%"></i></div>
      <div class="f-count">${done} of ${total} answered</div>
      <nav class="f-nav" aria-label="Sections">${F.sections.map((s, i) => { const sq = F.questions.filter(q => q.section === s);
        return `<button type="button" data-s="${i}" class="${i === F.cur ? 'on' : ''} ${sq.every(filled) ? 'full' : ''}">${i + 1}. ${esc(s)}</button>`; }).join('')}</nav></section>
    ${F.submitted ? `<div class="f-done">Thank you, your form was sent. You can still change any answer here.</div>` : ''}
    <section class="f-sec"><h2>${F.cur + 1}. ${esc(sec)}</h2><p class="f-sub">${qs.filter(filled).length} of ${qs.length} answered</p>
      ${qs.map(q => `<div class="f-q" data-q="${q.id}"><label class="f-l" id="l_${q.id}" for="q_${q.id}">${esc(q.text)}</label>${input(q)}</div>`).join('')}</section>
    <div class="f-actions">
      <button class="f-btn ghost" type="button" data-go="-1" ${F.cur === 0 ? 'disabled' : ''}>Back</button>
      ${F.cur < F.sections.length - 1 ? `<button class="f-btn" type="button" data-go="1">Next section</button>`
        : `<button class="f-btn" type="button" id="f-send">${F.submitted ? 'Send again' : 'Send my answers'}</button>`}
    </div>`;
}
function readQ(el){
  const box = el.closest('.f-q'); if (!box) return; const q = F.questions.find(x => x.id === box.dataset.q); if (!q) return;
  if (q.type === 'multi') F.answers[q.id] = [...box.querySelectorAll('input:checked')].map(i => i.value);
  else if (q.type === 'single') F.answers[q.id] = box.querySelector('input:checked')?.value || '';
  else F.answers[q.id] = el.value;
  F.dirty[q.id] = true; saved('Saving…'); clearTimeout(F.timer); F.timer = setTimeout(save, 1200);
}
function saved(t){ $('f-saved').textContent = t; }
async function save(submit){
  const ids = Object.keys(F.dirty); if (!ids.length && !submit) return true;
  const answers = {}; ids.forEach(id => answers[id] = F.answers[id]); F.dirty = {};
  try {
    const j = await call('form_save', {answers, submit: !!submit});
    if (!j.ok) throw new Error(j.error);
    saved('All changes saved'); return true;
  } catch (e) { ids.forEach(id => F.dirty[id] = true); saved("Couldn't save. Check your connection; we'll try again."); clearTimeout(F.timer); F.timer = setTimeout(save, 5000); return false; }
}
document.addEventListener('input', e => { if (e.target.closest('.f-q') && e.target.matches('input[type=text],textarea')) readQ(e.target); });
document.addEventListener('change', e => { if (e.target.closest('.f-q') && e.target.matches('input[type=radio],input[type=checkbox]')) { readQ(e.target); render(); } });
document.addEventListener('click', async e => {
  const s = e.target.closest('[data-s]'), g = e.target.closest('[data-go]');
  if (s || g) { await save(); F.cur = s ? Number(s.dataset.s) : Math.max(0, Math.min(F.sections.length - 1, F.cur + Number(g.dataset.go))); render(); scrollTo({top: 0, behavior: 'smooth'}); return; }
  if (e.target.id === 'f-send') { e.target.disabled = true; e.target.textContent = 'Sending…';
    if (await save(true)) { F.submitted = new Date().toISOString(); render(); scrollTo({top: 0, behavior: 'smooth'}); } else { e.target.disabled = false; e.target.textContent = 'Send my answers'; } }
});
window.addEventListener('beforeunload', e => { if (Object.keys(F.dirty).length) { save(); e.preventDefault(); } });
(async () => {
  if (!TOKEN) { $('f-main').innerHTML = '<div class="f-error">This link is incomplete. Please use the full link RCS sent you.</div>'; return; }
  try {
    const j = await call('form_get', {});
    if (!j.ok) throw new Error(j.error);
    F.name = j.name; F.submitted = j.submitted; F.questions = j.questions;
    F.questions.forEach(q => { const v = j.answers[q.id]; F.answers[q.id] = q.type === 'multi' ? String(v || '').split(' | ').filter(Boolean) : (v || ''); });
    F.sections = [...new Set(F.questions.map(q => q.section || 'Questions'))];
    F.questions.forEach(q => { if (!q.section) q.section = 'Questions'; });
    const first = F.sections.findIndex(s => F.questions.some(q => q.section === s && !filled(q)));
    F.cur = first < 0 ? 0 : first; render();
  } catch (e) { $('f-main').innerHTML = `<div class="f-error">${esc(e.message || "Couldn't open the form.")}</div>`; }
})();
