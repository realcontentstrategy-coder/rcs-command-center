// ── Ciclos, contrato e métricas ─────────────────────────────
const selCycle = {};
function primaryRows(key){
  const rows = ALL.filter(r => r._key === key);
  const prim = rows.filter(r => /calend|criac|conteudo/.test(norm(r._sheet)));
  return prim.length ? prim : rows;
}
function cyclesOf(s){
  const n = s.target; if (!n) return null;
  const rows = primaryRows(s.key);
  const posted = rows.filter(r => inCycle(r) && r._date).sort(byDate);
  const count = Math.floor(posted.length / n) + 1, list = [];
  for (let k = 1; k <= count; k++) list.push({k, rows: posted.slice((k-1)*n, k*n)});
  const cur = list[list.length-1];
  const sel = list[(selCycle[s.key] ?? list.length) - 1] || cur;
  return {n, list, cur, sel, isCur: sel === cur, posted};
}
function contractModel(key){
  const k = CONTRACTS[key]; const d0 = parseDate(k.d0); const n = k.n, prep = k.prep ?? 28, cyc = k.cyc || 30;
  const paidD = (k.paid || []).map(parseDate);
  if (k.monthly) {
    const all = primaryRows(key).filter(r => r._date);
    const posted = all.filter(inCycle).sort(byDate), pend = all.filter(r => !inCycle(r)).sort(byDate);
    const pay = [];
    for (let i = 0; i < (k.cycles || 12); i++) { const plan = new Date(d0.getFullYear(), d0.getMonth()+i, d0.getDate()); const pd = paidD[i];
      pay.push({i:i+1, plan, proj: pd || (plan < TODAY ? TODAY : plan), paid: !!pd}); if (plan > addDays(TODAY, 40)) break; }
    const planAt = t => Math.max(0, (t - d0)/DAY/30*n);
    return {d0, n, prep, cyc, posted, pend, pay, planAt, monthly:true, first: posted[0]?._date || null};
  }
  const all = primaryRows(key).filter(r => r._date);
  const posted = all.filter(inCycle).sort(byDate);
  const pend = all.filter(r => !inCycle(r)).sort(byDate);
  const seq = posted.map(r => r._date).concat(pend.map(r => r._date < TODAY ? TODAY : r._date));
  let last = seq.length ? seq[seq.length-1] : TODAY;
  while (seq.length < n) { last = addDays(last, Math.round(cyc/n)); seq.push(last); }
  const p2 = seq[n-1] > TODAY ? seq[n-1] : TODAY;
  // payment 1 at signature, then one per batch: the first batch ends prep + one cycle + 2 days after day zero
  // (28 + 32 = day 60, as the contracts count it), the next ones every cycle. Received dates replace the projection.
  const first = prep + cyc + 2, nb = Math.min(k.cycles || 3, 12);
  const pay = [{i:1, plan:d0, proj: paidD[0] || d0, paid:true}];
  for (let b = 1; b <= nb; b++) { const plan = addDays(d0, first + (b-1)*cyc), pd = paidD[b];
    pay.push({i:b+1, plan, proj: pd || addDays(p2, (b-1)*cyc), paid: !!pd}); }
  const planAt = t => { const x = (t - d0)/DAY; if (x <= prep) return 0; if (x <= first) return (x-prep)/(first-prep)*n; return Math.min(n + (x-first)/cyc*n, nb*n); };
  return {d0, n, prep, cyc, posted, pend, pay, planAt, first: posted[0]?._date || null};
}
function clientStats(s){
  const all = ALL.filter(r => r._key === s.key), rows = ROWS.filter(r => r._key === s.key);
  const overdue = rows.filter(isLate).sort(byDate);
  const next7 = rows.filter(r => !isDone(r) && r._date && daysFromToday(r._date) >= 0 && daysFromToday(r._date) <= 7);
  const blocked = rows.filter(isBlocked), noEd = rows.filter(noEditor), toApprove = rows.filter(r => r._ns === 'edited');
  const withClient = rows.filter(r => r._ns === 'client');
  const backlog = rows.filter(r => !r._date && !isDone(r));
  const scriptsOut = scriptsOutOfSheet(s.key);
  const issues = all.filter(r => rowIssues(r).length);
  const m = TODAY.getMonth(), y = TODAY.getFullYear();
  const month = all.filter(r => r._date && r._date.getMonth() === m && r._date.getFullYear() === y);
  const postedMonth = month.filter(r => r._ns === 'posted').length;
  const cy = cyclesOf(s);
  const cm = CONTRACTS[s.key] ? contractModel(s.key) : null;
  let expected = null, payDelay = null, nextPay = null;
  if (cm && cy) {
    expected = Math.max(0, Math.min(cy.n, Math.round(cm.planAt(TODAY)) - (cy.cur.k-1)*cy.n));
    // per batch: the payment of the current cycle (as before), or the next one not received yet when it already came in
    const bi = Math.min(cy.cur.k, cm.pay.length - 1);
    nextPay = cm.monthly ? (cm.pay.find(p => !p.paid) || cm.pay[cm.pay.length-1]) : (cm.pay.slice(bi).find(p => !p.paid) || cm.pay[bi]);
    payDelay = Math.round((nextPay.proj - nextPay.plan)/DAY);
  }
  const tasks = TASKS.filter(t => t.status !== 'done' && t.client === s.name);
  const behind = expected != null ? expected - cy.cur.rows.length : 0;
  let level = 'ok';
  if (overdue.length >= 3 || behind > 4 || payDelay > 21) level = 'critico';
  else if (overdue.length || blocked.length >= 3 || behind > 0 || payDelay > 0) level = 'atencao';
  const why = [overdue.length && `${overdue.length} late`, behind > 0 && `${behind} behind plan in the cycle`, payDelay > 0 && `payment ${payDelay} days later than planned`, blocked.length && `${blocked.length} without raw footage`].filter(Boolean).join(' · ');
  return {scriptsOut, issues, all, rows, overdue, next7, blocked, noEd, toApprove, withClient, backlog, month, postedMonth, cy, cm, expected, payDelay, nextPay, tasks, level, why};
}
// ── Content ahead (roadmap step 1) ──────────────────────────
// How many weeks of videos each client has ahead (posting date today or later, not posted), at three levels: planned,
// with script (past "Need to create script") and ready (edited or later). Weeks = videos ÷ weekly pace, where the
// pace is the contract's videos per 30 days or, without a target, what was posted in the last 4 weeks.
const AHEAD_MIN_WEEKS = 2, AHEAD_TASK = 'Scripts ahead under 2 weeks';
const NO_SCRIPT = ['Idea', 'Need to create script'];
function weeklyPace(s){
  if (s.target) return s.target * 7 / 30;
  const from = addDays(TODAY, -28);
  return primaryRows(s.key).filter(r => r._ns === 'posted' && r._date && r._date >= from && r._date <= TODAY).length / 4;
}
const hasScript = r => !['idea', 'none'].includes(r._ns) && !NO_SCRIPT.includes(statusEn(r.status));
function contentAhead(s){
  const pace = weeklyPace(s);
  const pend = primaryRows(s.key).filter(r => r._ns !== 'posted');
  // late rows are in the Late column; undated scripts may be old, so they're only mentioned
  const rows = pend.filter(r => r._date && r._date >= TODAY), undated = pend.filter(r => !r._date && hasScript(r)).length;
  const scripted = rows.filter(hasScript), ready = rows.filter(r => (STAGE[r._ns]?.i ?? -1) >= STAGE.edited.i);
  const wk = n => pace ? n / pace : null;
  const a = {pace, planned: rows.length, scripted: scripted.length, ready: ready.length,
    wPlanned: wk(rows.length), wScripted: wk(scripted.length), wReady: wk(ready.length)};
  a.low = a.wScripted != null && a.wScripted < AHEAD_MIN_WEEKS;
  const last = scripted.map(r => r._date).sort((x, y) => y - x)[0];
  a.why = pace ? `Scripts for ${a.wScripted.toFixed(1)} weeks (${a.scripted} videos at ${pace.toFixed(1)}/week${s.target ? '' : ', the pace of the last 4 weeks'}), the last one on ${last ? fmtDate(last) : '—'}. Planned: ${a.wPlanned.toFixed(1)} weeks (${a.planned}). Ready (edited or later): ${a.wReady.toFixed(1)} weeks (${a.ready}).${undated ? ` Plus ${undated} with a script and no posting date.` : ''}`
    : `No pace: no contract target and nothing posted in the last 4 weeks. ${a.planned} planned, ${a.scripted} with script, ${a.ready} ready${undated ? `, ${undated} scripts with no date` : ''}.`;
  return a;
}
function aheadCell(a){
  if (a.wScripted == null) return `<span class="faint" style="font-size:12px">${a.scripted} scripts</span>`;
  const W = v => Math.min(100, v / 4 * 100);   // the bar shows up to 4 weeks
  return tip(`<span class="ahead${a.low ? ' low' : ''}"><span class="abar"><i class="ap" style="width:${W(a.wPlanned)}%"></i><i class="as" style="width:${W(a.wScripted)}%"></i><i class="ar" style="width:${W(a.wReady)}%"></i><b style="left:50%"></b></span><b>${a.wScripted.toFixed(1)} wk</b></span>`, a.why);
}
// Clients under 2 weeks of scripts get a task for their manager, once (the server skips it if one is open or was closed in the last 3 days).
const aheadAsked = new Set();
async function ensureAheadTasks(list){
  if (!PW || !TASKS_READY) return;
  for (const {s, a} of list) {
    if (!a.low || !s.target || !s.am || aheadAsked.has(s.key)) continue;
    aheadAsked.add(s.key);
    const task = {text: `${AHEAD_TASK}: ${s.name}`, owner: s.am, client: s.name, area: 'production', due: ymd(addDays(TODAY, 3)),
      desc: `Automatic (panel, Overview). ${a.why} Goal: at least ${AHEAD_MIN_WEEKS} weeks of scripts ahead. Write or approve scripts, or schedule the next recording.`};
    try { const j = await api('task_ensure', {task, match: AHEAD_TASK, quietDays: 3}, true);
      if (!j.existed) { TASKS.push({...j.task, created: Number(j.task.created)}); renderTasks(); buildOverview(); } }
    catch (e) { aheadAsked.delete(s.key); }
  }
}
function aheadStrip(list){
  const low = list.filter(x => x.a.low).sort((x, y) => x.a.wScripted - y.a.wScripted);
  if (!low.length) return '';
  const open = t => t.status !== 'done' && t.text.startsWith(AHEAD_TASK);
  return `<div class="ahead-strip"><b>Under ${AHEAD_MIN_WEEKS} weeks of scripts:</b> ${low.map(({s, a}) => {
    const t = TASKS.find(x => open(x) && x.client === s.name);
    return `${esc(s.name)} <span class="red">${a.wScripted.toFixed(1)} wk</span>${t ? ` <span class="faint">(task for ${esc(t.owner)})</span>` : ''}`;
  }).join(' · ')}</div>`;
}

function aiFor(name){ return (AI?.result?.clientes || []).find(c => c && c.cliente && (norm(c.cliente) === norm(name) || norm(name).includes(norm(c.cliente)) || norm(c.cliente).includes(norm(name)))); }
const LEVEL_LABEL = {ok:'On track', atencao:'Attention', critico:'Critical'};

// ── Visão geral ─────────────────────────────────────────────
const expanded = new Set();
function miniStrip(key){
  const rows = ROWS.filter(r => r._key === key && r._date && Math.abs(daysFromToday(r._date)) <= 21);
  const W = 300, X = d => 6 + (daysFromToday(d) + 21) / 42 * (W - 12);
  const per = {}; let h = `<line x1="${X(TODAY)}" x2="${X(TODAY)}" y1="1" y2="25" stroke="currentColor" opacity=".35"/><line x1="4" x2="${W-4}" y1="18" y2="18" stroke="currentColor" opacity=".08"/>`;
  rows.sort(byDate).forEach(r => {
    const i = per[dkey(r._date)] = (per[dkey(r._date)] || 0) + 1; if (i > 3) return;
    const st = STAGE[r._ns] || STAGE.none;
    h += `<circle cx="${X(r._date)}" cy="${18 - (i-1)*7}" r="3.4" fill="${st.c==='none'?'var(--bg2)':st.c}" stroke="${isLate(r)?'var(--red)':st.s}" stroke-width="${isLate(r)?1.8:1.2}"/>`;
  });
  return `<svg class="mini" viewBox="0 0 ${W} 26" preserveAspectRatio="xMidYMid meet" aria-label="3 weeks before and after today">${h}</svg>`;
}
function buildOverview(){
  renderAI();
  const act = SOURCES.filter(shown);
  const head = `<div class="crow head"><span>Client</span><span>Status</span><span>Current cycle</span><span class="n">Late</span><span class="n">7 days</span><span class="n">Payment</span><span>${tip('Scripts ahead', 'Weeks of videos with a script, at the contract pace. Bar up to 4 weeks: light = planned, middle = with script, dark = ready; the mark is 2 weeks.')}</span><span>3 weeks before · today · 3 weeks after</span><span></span></div>`;
  const aheadList = act.filter(s => STATE[s.key].rows?.length).map(s => ({s, a: contentAhead(s)}));
  const aheadOf = Object.fromEntries(aheadList.map(x => [x.s.key, x.a]));
  $('ahead-box').innerHTML = aheadStrip(aheadList);
  const closing = closingList(act); $('close-box').innerHTML = closeStrip(closing);
  if (act.every(s => STATE[s.key].state !== 'loading')) { ensureAheadTasks(aheadList); ensureCloseTasks(closing); }
  $('clist').innerHTML = head + act.map(s => {
    const st = STATE[s.key];
    if (!st.rows?.length) return `<div class="crow" style="cursor:default"><span><span class="nm">${esc(s.name)}</span></span><span class="${st.state==='err'?'red':'muted'}" style="grid-column:2/-1;font-size:12px">${st.state==='err'?esc(st.error):'Loading…'}</span></div>`;
    const c = clientStats(s), ai = aiFor(s.name);
    const lvl = ai?.situacao && LEVEL_LABEL[norm(ai.situacao)] ? norm(ai.situacao) : c.level;
    const tipTxt = ai ? [ai.t || ai.diagnostico, ai.d || ai.proxima_acao].filter(Boolean).join(' · ') : c.why;
    const cyc = c.cy ? `<div class="mbar"><span class="muted">#${c.cy.cur.k}</span><div class="bar"><i style="width:${c.cy.cur.rows.length/c.cy.n*100}%"></i>${c.expected!=null?`<b style="left:${Math.min(100,c.expected/c.cy.n*100)}%"></b>`:''}</div><b>${c.cy.cur.rows.length}/${c.cy.n}</b></div>`
      : `<span class="muted" style="font-size:12px">${c.postedMonth} this month</span>`;
    const open = expanded.has(s.key);
    return `<button class="crow" data-row="${esc(s.key)}" aria-expanded="${open}">
      <span><span class="nm">${esc(s.name)}</span> <span class="am">${esc(s.am)}</span>${contractTag(s)}</span>
      <span>${tip(`<span class="st ${lvl}">${LEVEL_LABEL[lvl]}</span>`, tipTxt)}</span>
      <span class="c-cycle">${cyc}</span>
      <span class="n c-late ${c.overdue.length?'red':'faint'}">${c.overdue.length}</span>
      <span class="n c-next ${c.next7.length?'':'orange'}">${c.next7.length}</span>
      <span class="n c-pay ${c.payDelay>0?'orange':'faint'}">${c.payDelay==null?'—':c.payDelay>0?'+'+c.payDelay+'d':'on time'}</span>
      <span class="c-ahead">${aheadCell(aheadOf[s.key])}</span>
      <span class="c-strip">${miniStrip(s.key)}</span>
      <span class="chev">›</span></button>
      ${open ? `<div class="cexp">${timelineCard(s, 'ov')}</div>` : ''}`;
  }).join('');
  $('clist').querySelectorAll('.tl').forEach(f => { drawTimeline(f); ro.observe(f); });
}
