// ── Approvals queue (roadmap step 6) ─────────────────────────
// Videos waiting on someone, with how many days they have been waiting. The server notes the day it first saw each
// video in the status (tab "Espera"); "≥" = started from the delivery date, the real wait may be longer.
// Internal review (Edited) → Letícia approves · With the client (Approved - RCS) → the account manager follows up ·
// Change / Re make → back with the editor, with a deadline of CHANGE_DAYS from when it came back.
const CHANGE_DAYS = 2;
const WAIT_STAGES = [
  {k: 'review', label: 'Internal review', st: ['Edited'], limit: 2, owner: () => 'Let', hint: 'Edited by the editor, waiting for the RCS approval'},
  {k: 'client', label: 'With the client', st: ['Approved - RCS'], limit: 3, owner: r => srcOf(r._key)?.am || '', hint: 'Sent to the client, waiting for their approval; the account manager follows up'},
  {k: 'change', label: 'Changes with the editor', st: ['Change', 'Not approved - Re make'], limit: CHANGE_DAYS, owner: r => who(r.editor) || '(no editor)', hint: `Back with the editor; deadline ${CHANGE_DAYS} days after it came back`},
];
const waitDays = r => r._wait?.since ? Math.max(0, Math.round((TODAY - parseDate(r._wait.since)) / DAY)) : null;
function waitingRows(){
  return ROWS.filter(r => r._wait && !isDone(r)).map(r => {
    const stage = WAIT_STAGES.find(g => g.st.includes(r._wait.status)); if (!stage) return null;
    const days = waitDays(r);
    return {r, stage, days, owner: stage.owner(r), late: days != null && days > stage.limit,
      due: stage.k === 'change' && r._wait.since ? addDays(parseDate(r._wait.since), CHANGE_DAYS) : null};
  }).filter(Boolean);
}
function renderApprovals(){
  const box = $('approvals'); if (!box) return;
  const fc = $('f-client').value, fe = VIEW.role === 'editor' ? VIEW.who : $('f-editor').value;
  let list = waitingRows();
  if (fc) list = list.filter(x => x.r._client === fc);
  if (fe) list = list.filter(x => x.stage.k === 'change' && who(x.r.editor) === fe);
  if (!ALL.length) { box.innerHTML = ''; return; }
  const cols = WAIT_STAGES.map(g => {
    const items = list.filter(x => x.stage === g).sort((a, b) => (b.days ?? -1) - (a.days ?? -1));
    const lateN = items.filter(x => x.late).length;
    return `<div class="appr-col"><div class="appr-h" title="${esc(g.hint)}"><b>${g.label}</b><span>${lateN ? `<b class="red">${lateN} over ${g.limit} days</b> · ` : ''}${items.length}</span></div>
      ${items.map(x => `<div class="appr-item${x.late ? ' late' : ''}">
        <span class="appr-days" title="${x.r._wait.est ? 'At least: counted from the delivery date' : 'Days since the panel first saw it in this status'}">${x.days == null ? '—' : (x.r._wait.est ? '≥' : '') + x.days + 'd'}</span>
        <span class="appr-main"><a class="row-link" href="${esc(rowUrl(x.r))}" target="_blank" rel="noopener">${esc(titleOf(x.r))}</a>
          <small class="faint">${esc(x.r._client)}${x.r._date ? ' · posting ' + fmtDate(x.r._date) : ''}${x.due ? ` · <span class="${x.due < TODAY ? 'red' : ''}">due ${fmtDate(x.due)}</span>` : ''}</small></span>
        <span class="appr-who">${esc(x.owner)}</span></div>`).join('') || '<div class="faint appr-empty">Nothing waiting</div>'}</div>`;
  }).join('');
  box.innerHTML = `<div class="section-head" style="margin-top:0"><h2 style="font-size:15px">Waiting for approval</h2>
    <span class="muted" style="font-size:12px">Days in the status, counted by the panel from Dec 9 (the sheets don't record it). ≥ = at least, from the delivery date.</span></div>
    <div class="appr-cols">${cols}</div>`;
}
