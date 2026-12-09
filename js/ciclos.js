// ── Cycle close checklist (roadmap step 7) ───────────────────
// When a batch is complete (the cycle's last video posted): report sent → invoice issued → paid. Dates only.
// Complete = the posts themselves (cyclesOf); report and invoice = tab "Ciclos"; paid = the contract's payment dates
// (payment k+1 pays cycle k, as in the Timeline). Report: anyone marks it; invoice and paid: admin.
// Shows the cycles completed in the last CLOSE_DAYS days that still miss a step. A report missing REPORT_DAYS
// after the cycle closed becomes a task for the client's account manager.
let CYCLES = [];
const CLOSE_DAYS = 60, REPORT_DAYS = 2, REPORT_TASK = 'Send the cycle report';
// cycles that closed before the checklist existed only show in the strip (their report may already be sent): no task
const REPORT_TASK_FROM = parseDate('2026-12-09');
const cycleRec = (key, k) => CYCLES.find(c => c.key === key && c.cycle === k) || {};
function closingList(act){
  const out = [];
  act.forEach(s => {
    const cy = cyclesOf(s); if (!cy) return;
    const ct = s.contract, monthly = ct?.model === 'monthly';
    cy.list.filter(c => c.rows.length === cy.n).forEach(c => {
      const done = c.rows[c.rows.length - 1]._date; if (!done || done < addDays(TODAY, -CLOSE_DAYS)) return;
      const rec = cycleRec(s.key, c.k), paid = monthly ? null : (ct?.paid || [])[c.k] || '';
      const item = {s, k: c.k, done, report: rec.report || '', invoice: rec.invoice || '', paid, monthly, canPay: !monthly && !!ct?.signed && (ct.paid || []).length === c.k};
      item.closed = !!item.report && (monthly || (!!item.invoice && !!item.paid));
      out.push(item);
    });
  });
  return out.sort((a, b) => a.closed - b.closed || a.done - b.done);
}
function closeStrip(list){
  const open = list.filter(x => !x.closed); if (!list.length) return '';
  const d = v => fmtDate(parseDate(v));
  const admin = document.body.classList.contains('is-admin');
  const step = (x, k, val, canMark, label) => val ? `<span class="cl-step ok" title="${label} ${d(val)}">✓ ${label} ${d(val)}</span>`
    : canMark ? `<button class="btn-sm cl-mark" data-k="${esc(x.s.key)}" data-c="${x.k}" data-step="${k}" type="button">${label}: mark today</button>`
    : `<span class="cl-step">${label} pending</span>`;
  return `<div class="close-strip"><b>Cycle close</b> <span class="faint">${open.length ? `${open.length} open` : 'all closed'} · last ${CLOSE_DAYS} days</span>
    ${list.filter(x => !x.closed).map(x => {
      const late = !x.report && daysFromToday(x.done) <= -REPORT_DAYS;
      return `<div class="cl-row"><span class="cl-name">${esc(x.s.name)} · cycle ${x.k}</span><span class="faint">complete ${fmtDate(x.done)}</span>
        ${step(x, 'report', x.report, true, 'Report sent').replace('cl-step"', late ? 'cl-step late"' : 'cl-step"')}
        ${x.monthly ? '<span class="cl-step faint">monthly billing</span>' : step(x, 'invoice', x.invoice, admin, 'Invoice') + step(x, 'paid', x.paid, admin && x.canPay, 'Paid')}</div>`;
    }).join('')}</div>`;
}
const closeAsked = new Set();
async function ensureCloseTasks(list){
  if (!PW || !TASKS_READY) return;
  for (const x of list) {
    const id = x.s.key + x.k;
    if (x.report || !x.s.am || closeAsked.has(id) || x.done < REPORT_TASK_FROM || daysFromToday(x.done) > -REPORT_DAYS) continue;
    closeAsked.add(id);
    const task = {text: `${REPORT_TASK}: ${x.s.name} cycle ${x.k}`, owner: x.s.am, client: x.s.name, area: 'clients', due: ymd(TODAY),
      desc: `Automatic (panel, Overview). Cycle ${x.k} was complete on ${fmtDate(x.done)}: send the cycle report to the client, then mark "Report sent" in the Overview.`};
    try { const j = await api('task_ensure', {task, match: REPORT_TASK, quietDays: 3}, true);
      if (!j.existed) { TASKS.push({...j.task, created: Number(j.task.created)}); renderTasks(); } }
    catch (e) { closeAsked.delete(id); }
  }
}
$('close-box').addEventListener('click', async e => {
  const b = e.target.closest('.cl-mark'); if (!b) return;
  const key = b.dataset.k, k = Number(b.dataset.c), stepK = b.dataset.step, today = ymd(TODAY);
  b.disabled = true; b.textContent = 'Saving…';
  try {
    if (stepK === 'paid') {
      const list = (await api('contracts_admin')).contracts, c = currentContractIn(list, key);
      if (!c || (c.paid || []).length !== k) throw new Error('record the earlier payments in Contracts first');
      const saved = (await api('contract_save', {contract: {...c, paid: [...c.paid, today]}})).contract;
      setContracts(list.map(x => x.id === saved.id ? saved : x).map(({notes, end_reason, ...x}) => x));
    } else {
      const j = await api(stepK === 'report' ? 'cycle_report' : 'cycle_invoice', {key, cycle: k, date: today}, true);
      CYCLES = CYCLES.filter(c => !(c.key === key && c.cycle === k)).concat(j.cycle);
    }
    buildOverview();
  } catch (err) { b.disabled = false; b.textContent = "Couldn't save: " + (err.message || err.code); }
});
function currentContractIn(list, key){
  const mine = list.filter(c => c.client === key).sort((a, b) => (b.signed || '').localeCompare(a.signed || ''));
  return mine.find(c => c.status !== 'ended') || mine[0] || null;
}
