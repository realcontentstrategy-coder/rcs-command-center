// ── Linha do tempo ──────────────────────────────────────────
const openLists = new Set();
function timelineCard(s, ctx){
  const c = clientStats(s);
  const fact = (l, v, cls='') => `<span>${l} <b class="${cls}">${v}</b></span>`;
  const cyc = c.cy ? `<select class="sel cyc" data-cyc="${esc(s.key)}" aria-label="Cycle">${c.cy.list.map(x => `<option value="${x.k}" ${x===c.cy.sel?'selected':''}>${ord(x.k)} cycle${x===c.cy.cur?' (current)':''}</option>`).join('')}</select> <b>${c.cy.sel.rows.length}/${c.cy.n}</b>${!c.cy.isCur && c.cy.sel.rows.length ? ` <span class="faint">${fmtDate(c.cy.sel.rows[0]._date)}–${fmtDate(c.cy.sel.rows[c.cy.sel.rows.length-1]._date)}</span>` : ''}` : fact('This month', c.postedMonth);
  const lateFirst = c.cm?.first ? Math.round((c.cm.first - addDays(c.cm.d0, c.cm.prep))/DAY) : null;
  const facts = [
    cyc,
    fact('Late', c.overdue.length, c.overdue.length?'red':''),
    fact('Backlog', c.backlog.length + (c.scriptsOut.length ? ` + ${c.scriptsOut.length} scripts` : '')),
    c.toApprove.length ? fact('Internal review', c.toApprove.length) : '',
    c.withClient.length ? fact('With the client', c.withClient.length) : '',
    c.cm && !c.cm.monthly ? fact('1st post', lateFirst>0?'+'+lateFirst+'d':'on time', lateFirst>0?'orange':'') : '',
    c.cm ? fact(ord(c.nextPay.i)+' payment', c.payDelay>0?'+'+c.payDelay+'d':'on time', c.payDelay>0?'orange':'') : '',
  ].filter(Boolean).join('');
  const key = esc(s.key), lid = ctx + '-' + s.key;
  let list = '';
  if (openLists.has(lid)) {
    const rows = c.cy && !c.cy.isCur ? c.cy.sel.rows.slice() : c.rows.slice();
    list = `<div class="tc-list">${rows.length ? fullTable(rows.sort(byDate), false) : '<div class="empty-state">No content</div>'}</div>`;
  }
  return `<div class="${ctx==='tl'?'card ':''}tcard">
    <div class="tc-head">${ctx==='tl' ? `<h3>${esc(s.name)}</h3><span class="muted" style="font-size:12px">${esc(s.am)}</span>` : ''}
      <div class="tc-facts">${facts}</div>
      <div class="tc-tools"><span class="zoom"><button class="btn-sm" data-zoom="-1" data-key="${key}" title="Zoom out">−</button><button class="btn-sm" data-zoom="fit" data-key="${key}" title="Fit all">Fit all</button><button class="btn-sm" data-zoom="1" data-key="${key}" title="Zoom in">+</button></span>
        <button class="btn-sm" data-list="${esc(lid)}">${openLists.has(lid)?'Close list':'List'}</button></div></div>
    <div class="tl" data-tl="${key}" data-ctx="${ctx}"><div class="tl-lab"><svg></svg></div><div class="tl-scroll"><svg class="tl-main"></svg></div><div class="tl-bl"><svg></svg></div></div>${list}</div>`;
}
function buildTimelines(){
  const act = SOURCES.filter(shown).sort((a,b) => (CONTRACTS[b.key]?1:0) - (CONTRACTS[a.key]?1:0) || (b.target?1:0) - (a.target?1:0));
  $('timelines').innerHTML = act.map(s => STATE[s.key].rows?.length ? timelineCard(s, 'tl')
    : `<div class="card tcard"><div class="tc-head"><h3>${esc(s.name)}</h3><span class="${STATE[s.key].state==='err'?'red':'muted'}">${STATE[s.key].state==='err'?esc(STATE[s.key].error):'Baixando…'}</span></div></div>`).join('');
  $('timelines').querySelectorAll('.tl').forEach(f => { drawTimeline(f); ro.observe(f); });
}
const ro = new ResizeObserver(entries => entries.forEach(e => { const b = e.target.closest('.tl'); if (b && Math.round(e.contentRect.width) !== +b.dataset.w) drawTimeline(b); }));
const TL = new WeakMap();
const ZOOM = {};          // px por dia, por cliente
const FOCUS = {};         // pedir reposicionamento da rolagem
const SCROLLPOS = {};
function tlRange(key){
  const s = srcOf(key), c = clientStats(s), m = c.cm;
  const dated = ALL.filter(r => r._key === key && r._date).sort(byDate);
  let start = dated[0]?._date || addDays(TODAY, -30), end = dated[dated.length-1]?._date || TODAY;
  if (m) { if (m.d0 < start) start = m.d0; const lp = m.pay[m.pay.length-1].proj; if (lp > end) end = lp; }
  if (addDays(TODAY, 21) > end) end = addDays(TODAY, 21);
  return {start: addDays(start, -6), end: addDays(end, 8), dated, c, m};
}
function drawTimeline(box){
  const key = box.dataset.tl; const s = srcOf(key); if (!s || !STATE[key]?.rows?.length) return;
  const sc = box.querySelector('.tl-scroll'); const W = Math.round(sc.clientWidth); if (W < 40) return;
  box.dataset.w = Math.round(box.clientWidth);
  const narrow = box.clientWidth < 560, GREY = '#8c959f', DARK = '#57606a', AM = '#d4a72c';
  const {start, end, dated, c, m} = tlRange(key);
  const backlog = c.backlog, docs = c.scriptsOut, blTotal = backlog.length + docs.length;
  const days = Math.max(1, dkey(end) - dkey(start));
  const fit = W / days;
  const ppd = ZOOM[key] ? Math.max(fit, ZOOM[key]) : Math.max(fit, 7);
  const IW = Math.max(W, Math.round(days * ppd));
  const X = d => 8 + (dkey(d) - dkey(start)) * (IW - 16) / days;
  // ciclo escolhido
  let inSel = null, selRange = null;
  if (c.cy && !c.cy.isCur) { inSel = new Set(c.cy.sel.rows); const r = c.cy.sel.rows; if (r.length) selRange = [r[0]._date, r[r.length-1]._date]; }
  else if (c.cy) { const prev = new Set(c.cy.posted.slice(0, (c.cy.cur.k-1)*c.cy.n)); inSel = {has: r => !prev.has(r)}; }
  const yPlan = 40, yReal = 62, yPosts = m ? 108 : 58, yPay = 150;
  const per = {}; dated.forEach(r => { const k = dkey(r._date); per[k] = (per[k]||0) + 1; });
  const maxStack = Math.max(1, ...Object.values(per));
  const stackH = Math.min(maxStack, 6) * 11;
  const BW = narrow ? 64 : 128;
  const bCols = Math.max(1, Math.floor((BW - 10) / 15)), bRows = Math.max(1, Math.ceil(blTotal / bCols));
  const H = Math.max((m ? 192 : 92) + Math.max(0, stackH - 33), 44 + bRows * 15);
  let h = '', lab = '';
  const txt = (x,y,t,o={}) => `<text x="${x}" y="${y}" font-size="${o.size||11}" font-weight="${o.w||500}" fill="${o.fill||'currentColor'}" opacity="${o.op??.7}" text-anchor="${o.anchor||'start'}" dominant-baseline="middle">${esc(t)}</text>`;
  // grade: meses (e semanas quando há espaço)
  const MES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  if (ppd >= 9) for (let t = addDays(start, (8 - start.getDay()) % 7); t <= end; t = addDays(t, 7)) {
    h += `<line x1="${X(t)}" x2="${X(t)}" y1="18" y2="${H-6}" stroke="currentColor" opacity=".04"/>`;
    h += txt(X(t)+3, 24, String(t.getDate()).padStart(2,'0'), {size:9, op:.4});
  }
  for (let t = new Date(start.getFullYear(), start.getMonth()+1, 1); t <= end; t = new Date(t.getFullYear(), t.getMonth()+1, 1)) {
    h += `<line x1="${X(t)}" x2="${X(t)}" y1="6" y2="${H-6}" stroke="currentColor" opacity=".1"/>`;
    h += txt(X(t)+4, 11, MES[t.getMonth()] + (t.getMonth()===0 ? '/'+String(t.getFullYear()).slice(2) : ''), {w:700, op:.55, size:10});
  }
  if (selRange) h += `<rect x="${X(selRange[0])-6}" y="${yPosts-stackH+2}" width="${X(selRange[1])-X(selRange[0])+12}" height="${stackH+12}" rx="8" fill="var(--accent)" opacity=".08"/>`;
  const seg = (a,b,y,fill,op,label) => {
    const xa = X(a), xb = X(b); if (xb <= xa) return;
    h += `<rect x="${xa}" y="${y-7}" width="${Math.max(xb-xa-2,1)}" height="14" rx="4" fill="${fill}" opacity="${op}"/>`;
    if (label && xb - xa > label.length*6 + 8) h += txt(xa+6, y, label, {size:10, w:700, fill: op > .5 ? '#fff' : 'currentColor', op: op > .5 ? .95 : .7});
  };
  const L = (y, t, short) => { lab += txt(2, y, narrow ? short : t, {w:600, op:.6, size:11}); };
  if (m && m.monthly) {
    L(yPlan, 'Plan', 'Plan'); m.pay.forEach((p,i) => seg(p.plan, addDays(p.plan, 30), yPlan, GREY, .65, 'month '+(i+1)));
    L(yPay, 'Payments', 'Pay.');
  } else if (m) {
    L(yPlan, 'Plan', 'Plan');
    seg(m.d0, addDays(m.d0, m.prep), yPlan, GREY, .3, 'prep');
    m.pay.slice(1).forEach((p, i) => seg(i ? m.pay[i].plan : addDays(m.d0, m.prep), p.plan, yPlan, GREY, .65, 'cycle '+(i+1)));
    L(yReal, 'Actual', 'Actual');
    const p2 = m.pay[1].proj;
    [[m.d0, m.first || TODAY, 'prep', .3], [m.first || TODAY, p2, 'cycle 1'], ...m.pay.slice(2).map((p, i) => [m.pay[i+1].proj, p.proj, 'cycle '+(i+2)])]
      .forEach(([a,b,l,op]) => seg(a, b, yReal, DARK, op ?? (a < TODAY ? .85 : .3), l));
    L(yPay, 'Payments', 'Pay.');
  }
  L(yPosts, 'Content', 'Posts');
  h += `<line x1="${X(TODAY)}" x2="${X(TODAY)}" y1="16" y2="${H-4}" stroke="var(--accent)" stroke-width="1.5" opacity=".7"/>`;
  h += txt(X(TODAY)+4, 25, 'today', {w:700, size:10, op:.9, fill:'var(--accent)'});
  const items = []; let hits = '', bl = '';
  const dot = (r, x, y, dashed, into) => {
    const st = STAGE[r._ns] || STAGE.none, late = isLate(r);
    const dim = inSel && !inSel.has(r) && !dashed ? .25 : 1;
    const fill = dashed || st.c === 'none' ? 'var(--bg2)' : st.c;
    items.push({r, x, y, into});
    const g = `<g opacity="${dim}"><circle cx="${x}" cy="${y}" r="5.2" fill="${fill}" stroke="${late ? 'var(--red)' : st.s}" stroke-width="${late ? 2.2 : 1.5}" ${dashed ? 'stroke-dasharray="2.2 1.8"' : ''}/></g>`;
    const hit = `<circle class="hit" data-i="${items.length-1}" cx="${x}" cy="${y}" r="7" fill="transparent"/>`;
    if (into === 'bl') bl += g + hit; else { h += g; hits += hit; }
  };
  const used = {};
  dated.forEach(r => { const k = dkey(r._date); const i = used[k] = (used[k] || 0) + 1; dot(r, X(r._date), yPosts - (Math.min(i,6)-1) * 11 + (m ? 0 : 8), false, 'main'); });
  bl += txt(4, 12, `Backlog ${blTotal}`, {w:700, size:10, op:.75});
  backlog.forEach((r, i) => dot(r, 10 + (i % bCols) * 15, 30 + Math.floor(i / bCols) * 15, true, 'bl'));
  docs.forEach((sc, j) => {   // roteiros escritos no Drive que ainda não estão na planilha
    const i = backlog.length + j, x = 10 + (i % bCols) * 15, y = 30 + Math.floor(i / bCols) * 15;
    items.push({sc, x, y, into:'bl'});
    bl += `<circle cx="${x}" cy="${y}" r="5.2" fill="${DOC_FILL}" stroke="${DOC_STROKE}" stroke-width="1.5" stroke-dasharray="2.2 1.8"/><circle class="hit" data-i="${items.length-1}" cx="${x}" cy="${y}" r="7" fill="transparent"/>`;
  });
  if (!blTotal) bl += txt(BW/2, 31, '—', {size:11, op:.35, anchor:'middle'});
  bl += `<rect class="hit" data-bl="1" x="0" y="0" width="${BW}" height="20" fill="transparent"/>`;
  const pays = [];
  if (m) m.pay.forEach((p,i) => {
    const xp = X(p.plan), xr = X(p.proj), yy = yPay + (m.monthly ? 0 : (i%2 ? 16 : 0));
    if (xr - xp > 8) h += `<line x1="${xp+6}" x2="${xr-6}" y1="${yy}" y2="${yy}" stroke="${AM}" stroke-width="1.8"/>`;
    h += `<path d="M${xp},${yy-6} l6,6 l-6,6 l-6,-6Z" fill="var(--bg2)" stroke="${AM}" stroke-width="1.8"/>`;
    if (xr - xp > 8 || p.paid) h += `<path d="M${xr},${yy-6} l6,6 l-6,6 l-6,-6Z" fill="${AM}"/>`;
    else if (m.monthly && p.plan < TODAY) h += `<path d="M${xp},${yy-6} l6,6 l-6,6 l-6,-6Z" fill="none" stroke="var(--red)" stroke-width="2"/>`;
    h += txt(Math.max(xr,xp)+10, yy, p.i+'º', {w:700, size:10, op:.8});
    pays.push(p);
    hits += `<rect class="hit" data-p="${i}" x="${Math.min(xp,xr)-8}" y="${yy-9}" width="${Math.abs(xr-xp)+16}" height="18" fill="transparent"/>`;
  });
  TL.set(box, {key, items, pays});
  const set = (sel, w, html) => { const v = box.querySelector(sel); v.setAttribute('viewBox', `0 0 ${w} ${H}`); v.setAttribute('width', w); v.setAttribute('height', H); v.innerHTML = html; };
  set('.tl-lab svg', narrow ? 50 : 86, lab);
  set('.tl-main', IW, h + hits);
  set('.tl-bl svg', BW, bl);
  // rolagem: centraliza o ciclo escolhido ou deixa "hoje" à vista
  const sid = box.dataset.ctx + '-' + key;
  if (!sc.dataset.bound) { sc.dataset.bound = '1'; sc.addEventListener('scroll', () => { SCROLLPOS[sid] = sc.scrollLeft; }, {passive:true}); }
  if (!FOCUS[key] && box.dataset.drawn !== '1' && SCROLLPOS[sid] != null) { sc.scrollLeft = SCROLLPOS[sid]; box.dataset.drawn = '1'; }
  if (FOCUS[key] || box.dataset.drawn !== '1') {
    const target = selRange ? (X(selRange[0]) + X(selRange[1])) / 2 - W / 2 : X(TODAY) - W * 0.65;
    sc.scrollLeft = Math.max(0, Math.min(IW - W, target));
    box.dataset.drawn = '1'; delete FOCUS[key];
  }
}
function zoomTimeline(key, dir){
  closePop();
  const box = document.querySelector(`.tl[data-tl="${CSS.escape(key)}"]`); if (!box) return;
  const sc = box.querySelector('.tl-scroll'); const {start, end} = tlRange(key);
  const days = Math.max(1, dkey(end) - dkey(start)), fit = sc.clientWidth / days;
  const cur = ZOOM[key] ? Math.max(fit, ZOOM[key]) : Math.max(fit, 7);
  const center = (sc.scrollLeft + sc.clientWidth / 2) / Math.max(1, sc.scrollWidth);
  ZOOM[key] = dir === 'fit' ? fit : Math.min(48, Math.max(fit, dir > 0 ? cur * 1.6 : cur / 1.6));
  document.querySelectorAll(`.tl[data-tl="${CSS.escape(key)}"]`).forEach(b => {
    drawTimeline(b); const s2 = b.querySelector('.tl-scroll'); s2.scrollLeft = center * s2.scrollWidth - s2.clientWidth / 2;
  });
}
function showPop(box, html, ev){
  closePop();
  const r = box.getBoundingClientRect();
  const pop = document.createElement('div'); pop.className = 'pop'; pop.innerHTML = `<button class="x" aria-label="Close">×</button>` + html;
  box.appendChild(pop);
  const pw = pop.offsetWidth;
  let x = ev.clientX - r.left + 14, y = ev.clientY - r.top + 14;
  if (x + pw > r.width) x = Math.max(0, ev.clientX - r.left - pw - 14);
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
}
function closePop(){ document.querySelectorAll('.pop, .selring').forEach(p => p.remove()); }
function markSelected(box, it){
  const svg = box.querySelector(it.into === 'bl' ? '.tl-bl svg' : '.tl-main'); if (!svg) return;
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'selring');
  g.innerHTML = `<circle cx="${it.x}" cy="${it.y}" r="10" fill="none" stroke="var(--accent)" stroke-width="2.5"/><circle cx="${it.x}" cy="${it.y}" r="13" fill="none" stroke="var(--accent)" stroke-width="1" opacity=".35"/>`;
  svg.insertBefore(g, svg.querySelector('.hit'));
}
function onTimelineClick(e){
  if (e.target.closest('.pop .x')) { closePop(); return true; }
  if (e.target.closest('.pop')) return true;
  const z = e.target.closest('[data-zoom]'); if (z) { zoomTimeline(z.dataset.key, z.dataset.zoom === 'fit' ? 'fit' : +z.dataset.zoom); return true; }
  const hit = e.target.closest('.tl .hit'); const box = e.target.closest('.tl');
  if (!hit || !box) { closePop(); return false; }
  const d = TL.get(box); if (!d) return true;
  if (hit.dataset.i != null) {
    const it = d.items[+hit.dataset.i]; if (!it) return true;
    if (it.sc) {
      const sc = it.sc, sd = srcOf(d.key)?.scripts;
      showPop(box, `<h4>${esc(sc.mark ? sc.mark + ' ' : '')}Script ${sc.n}: ${esc(sc.title)}</h4>
        <div class="muted">Written script, no row in the sheet yet.</div>
        <div class="rowl">Document: ${linkCell(sc.doc.url, esc(sc.doc.name))}</div>
        <div class="faint">Source: folder ${sd?.folder ? linkCell(sd.folder.url, esc(sd.folder.name)) : '—'}${sc.mark ? ' · marks as written in the document' : ''}</div>`, e);
      markSelected(box, it); return true;
    }
    const r = it.r;
    showPop(box, `<h4>${titleCell(r)}</h4>
      <div class="rowl">${statusBadge(r)} ${urgencyBadge(r)}</div>
      <div class="muted">${r._date ? 'Posting '+fmtDate(r._date) : 'No posting date'}${r._deliv ? ' · delivery due '+fmtDate(r._deliv) : ''}${r._delivered ? ' · delivered '+fmtDate(r._delivered) : ''}</div>
      ${rowIssues(r).map(x => `<div class="orange">⚠ ${esc(x.t)}</div>`).join('')}
      <div class="muted">Editor: ${r.editor ? esc(r.editor) : '—'} · raw: ${hasRaw(r) ? 'yes' : '<b class="red">missing</b>'}</div>
      <div class="rowl"><a href="${esc(rowUrl(r))}" target="_blank" rel="noopener">Open in the sheet</a>${safeUrl(r.editedLink)?` · ${linkCell(r.editedLink,'Edited')}`:''}${safeUrl(r.igLink)?` · ${linkCell(r.igLink,'Instagram')}`:''}</div>`, e);
    markSelected(box, it);
  } else if (hit.dataset.bl) {
    const sd = srcOf(d.key)?.scripts, c = clientStats(srcOf(d.key));
    const docsHtml = !sd ? 'Drive reading not available yet.'
      : sd.error ? `Couldn't read the scripts folder: ${esc(sd.error)}`
      : !sd.folder ? 'No "Script Docs" folder next to this client\'s sheet.'
      : `Folder ${linkCell(sd.folder.url, esc(sd.folder.name))}:<ul>${sd.docs.map(doc => `<li>${linkCell(doc.url, esc(doc.name))} <span class="faint">${doc.error ? esc(doc.error) : (doc.scripts.length + ' script(s); ' + c.scriptsOut.filter(x => x.doc.id === doc.id).length + ' not in the sheet')}</span></li>`).join('') || '<li class="faint">empty folder</li>'}</ul>`;
    showPop(box, `<h4>Backlog · ${c.backlog.length + c.scriptsOut.length}</h4>
      <div class="muted">${c.backlog.length} sheet item(s) without a posting date.</div>
      <div class="muted" style="margin-top:6px">${c.scriptsOut.length} script(s) written outside the sheet. Documents checked:</div><div>${docsHtml}</div>`, e);
  } else if (hit.dataset.p != null) {
    const p = d.pays[+hit.dataset.p]; const late = Math.round((p.proj - p.plan)/DAY);
    showPop(box, `<h4>${ord(p.i)} payment</h4>
      <div class="muted">${p.paid ? 'Paid on '+fmtDate(p.proj) : `Planned ${fmtDate(p.plan)} · ${p.proj > p.plan ? 'now '+fmtDate(p.proj) : 'open'}${late>0?` <b class="orange">+${late} days</b>`:''}`}</div>`, e);
  }
  return true;
}

function fullTable(rows, withClient, badge = urgencyBadge){
  const head = `<thead><tr><th>Deadline</th>${withClient?'<th>Client</th>':''}<th>Posting</th><th>Content</th><th>Editor</th><th>Status</th><th>Delivery</th><th>Raw</th><th>Edited</th><th>IG</th></tr></thead>`;
  const body = rows.map(r => `<tr class="${urgencyClass(urgencyOf(r))}">
    <td>${badge(r)}</td>${withClient?`<td>${clientPill(r)}</td>`:''}
    <td style="white-space:nowrap">${fmtDate(r._date)}</td>
    <td style="min-width:200px;max-width:320px">${titleCell(r)}</td>
    <td>${r.editor ? esc(r.editor) : '<span class="faint">—</span>'}</td>
    <td>${statusBadge(r)} ${issueBadge(r)}</td>
    <td style="white-space:nowrap">${fmtDate(r._deliv)}${r._delivered ? `<div class="faint">delivered ${fmtDate(r._delivered)}</div>` : ''}</td>
    <td>${hasRaw(r) ? (safeUrl(r.rawLink) ? linkCell(r.rawLink,'Yes') : 'Yes') : '<span class="faint">—</span>'}</td>
    <td>${linkCell(r.editedLink)}</td><td>${linkCell(r.igLink)}</td></tr>`).join('');
  return `<div class="tbl-wrap"><table>${head}<tbody>${body}</tbody></table></div>`;
}
