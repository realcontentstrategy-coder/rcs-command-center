// ── Finance (roadmap D1, v2 with the views of the partners' finance report): admin only ──
// Read from the team's finance sheet ("Lançamentos" tab) on demand, by POST with the admin password.
// Kept only in memory: never in localStorage, cleared when admin is locked; the AI never receives it.
// Groups follow the sheet's "Tipo" column (Portuguese and English names both appear there).
// Tabs: Overview (flow of each CAD, result per client, month by month, table, not paid) and one tab per client
// (KPIs, contract planned × real, flow, month by month, entries). Every chart is drawn here as SVG.
const FIN = {data: null, loading: false, err: '', year: TODAY.getFullYear(), tab: 'overview', charts: null};
const COST_GROUPS = [
  ['Social media management', ['sm manager']],
  ['Video editing', ['video editing', 'edicao']],
  ['Recording & travel', ['gravacao', 'viagem', 'despesas gravacao', 'production expense', 'video shooting']],
  ['Tools & fixed costs', ['custo fixo', 'fixed costs']],
  ['Hiring', ['hiring']],
  ['Accounting & admin', ['contabilidade', 'burocratico']],
  ['Paid traffic', ['trafego']],
  ['Other services', ['servicos']],
];
const DRAW_TYPES = ['lucro', 'profit draw'];
const TAX_RATE = 0.13;                       // tax provision on revenue, as the partners' report counts it
const BELOW = ['Accounting & admin'];        // comes out after the operating result (report: "Corporation + Contabilidade")
const GROUP_COLOR = {'Tax provision': '#9333ea', 'Social media management': '#7c3aed', 'Video editing': '#f97316', 'Recording & travel': '#06b6d4',
  'Tools & fixed costs': '#64748b', 'Hiring': '#0d9488', 'Accounting & admin': '#0369a1', 'Paid traffic': '#e11d48', 'Other services': '#a16207', 'Other costs': '#94a3b8'};
const CLI_PALETTE = ['#2563eb', '#14b8a6', '#f59e0b', '#84cc16', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#a16207', '#0ea5e9'];
const OTHER = 'Other revenue';
function finKind(r){
  const c = norm(r.cls), t = norm(r.type);
  if (c === 'receita') return {k: 'rev'};
  if (DRAW_TYPES.includes(t)) return {k: 'draw'};
  if (c === 'despesa') { const g = COST_GROUPS.find(([, ts]) => ts.includes(t)); return {k: 'cost', g: g ? g[0] : 'Other costs'}; }
  return {k: 'adj'};   // offsets between accounts (Compensação) and rows without a classification
}
const money = n => n == null ? '—' : new Intl.NumberFormat('en-CA', {style: 'currency', currency: 'CAD', maximumFractionDigits: 0}).format(n);
const kNum = n => { const a = Math.abs(n); return (n < 0 ? '−' : '') + (a >= 1000 ? (a / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, '') + 'k' : Math.round(a)); };
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
function finClient(r){ const c = norm(r.client).replace(/[^a-z]/g, ''); if (!c) return ''; const s = SOURCES.find(x => c.includes(x.key)); return s ? s.name : r.client; }
const finSource = name => SOURCES.find(s => s.name === name);
async function loadFinance(){
  if (!APW || FIN.loading) return; FIN.loading = true; FIN.err = ''; renderFinance();
  try { FIN.data = (await api('finance')).finance; if (!FIN.data.rows.some(r => r.year === FIN.year)) FIN.year = Math.max(...FIN.data.rows.map(r => r.year || 0)) || FIN.year; }
  catch (err) { FIN.err = err.message || err.code; }
  FIN.loading = false; renderFinance();
}
function clearFinance(){ FIN.data = null; FIN.err = ''; FIN.charts = null; $('fin-body').innerHTML = ''; }

// ── the year's entries, each with its kind, cost group and client ──
function finRows(){
  return FIN.data.rows.filter(r => r.cad != null && r.year === FIN.year && r.month).map(r => {
    const k = finKind(r); return {...r, k: k.k, g: k.g, cli: finClient(r)};
  });
}
// one flow: sources of revenue → revenue → costs (tax provision included) → operating result → below-the-line → net
function finSpec(rows){
  const src = {}, g = {}, below = {}; let rev = 0;
  rows.forEach(r => {
    if (r.k === 'rev') { rev += r.cad; const c = r.cli || OTHER; src[c] = (src[c] || 0) + r.cad; }
    else if (r.k === 'cost') { const t = BELOW.includes(r.g) ? below : g; t[r.g] = (t[r.g] || 0) + r.cad; }
  });
  const costs = [{label: 'Tax provision', val: rev * TAX_RATE}, ...[...COST_GROUPS.map(x => x[0]), 'Other costs'].filter(x => !BELOW.includes(x)).map(x => ({label: x, val: g[x] || 0}))]
    .filter(c => c.val > 0).map(c => ({...c, col: GROUP_COLOR[c.label]}));
  const belowItems = BELOW.filter(x => below[x] > 0).map(x => ({label: x, val: below[x], col: GROUP_COLOR[x]}));
  const opCost = costs.reduce((a, c) => a + c.val, 0), cont = belowItems.reduce((a, c) => a + c.val, 0);
  const sources = Object.entries(src).sort((a, b) => b[1] - a[1]).map(([label, val]) => ({label, val, col: finColor(label)}));
  return {rev, sources, costs, belowItems, cont, opCost, op: rev - opCost, net: rev - opCost - cont};
}
let FIN_COLORS = {};
const finColor = c => c === OTHER || !c ? '#94a3b8' : FIN_COLORS[c] || '#94a3b8';

// ── chart helpers (SVG strings; tooltips through data-tip) ──
const svgT = (x, y, t, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 11.5}" font-weight="${o.w || 700}" fill="${o.fill || 'currentColor'}" ${o.op ? `opacity="${o.op}"` : ''} text-anchor="${o.anchor || 'start'}" dominant-baseline="middle"${o.halo ? ' class="fin-halo"' : ''}>${esc(t)}</text>`;
const svgBox = (x, y, w, h, col, tip) => `<rect x="${x}" y="${y}" width="${w}" height="${Math.max(h, 3)}" rx="3" fill="${col}"${tip ? ` data-tip="${esc(tip)}"` : ''}/>`;
const svgFlow = (x0, a0, a1, x1, b0, b1, col, tip) => { const mx = x0 + (x1 - x0) / 2;
  const d = ['M', x0, a0, 'C', mx, a0, mx, b0, x1, b0, 'L', x1, b1, 'C', mx, b1, mx, a1, x0, a1, 'Z'].join(' ');   // curved band
  return `<path class="fin-flow" d="${d}" fill="${col}" data-tip="${esc(tip)}"/>`; };
const svgWrap = (W, H, body) => `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="fin-svg">${body}</svg>`;
function finW(min, max){ const el = $('fin-pane'); return Math.max(Math.min(((el && el.clientWidth) || max) - 42, max), min); }

// where each CAD went (sankey)
function finSankey(sp, W){
  const PAD = 20, GAP = 8, NW = 14, XS = 190, XB = Math.round(W * .38), X1 = Math.round(W * .58), X2 = W - NW - 200;
  const {rev} = sp; if (!rev) return '<div class="faint">No revenue in this period.</div>';
  const lvl1 = sp.costs.map(c => ({...c}));
  if (sp.op > 0) lvl1.push({label: 'Operating result', val: sp.op, col: '#22c55e', res: true});
  let H = Math.max(340, Math.max(lvl1.length, sp.sources.length) * 42 + 70);
  const scale = (H - PAD * 2 - GAP * (lvl1.length - 1)) / Math.max(rev, sp.opCost);
  const tip = (l, v) => `${l}: ${money(v)} (${pct(v, rev)})`;
  let body = '', labels = '';
  const lab = (x, mid, h, l, v, anchor) => {
    if (h > 22) return svgT(x, mid - 7, l, {anchor}) + svgT(x, mid + 8, `${money(v)} · ${pct(v, rev)}`, {size: 10, w: 500, op: .6, anchor});
    return svgT(x, mid, `${l}  ${money(v)} · ${pct(v, rev)}`, {anchor, size: 11});
  };
  let sy = PAD, by = PAD;
  sp.sources.forEach(s => { s.h = s.val * scale; s.y0 = sy; sy += Math.max(s.h, 18) + GAP; s.b0 = by; by += s.h;
    body += svgFlow(XS + NW, s.y0, s.y0 + s.h, XB, s.b0, s.b0 + s.h, s.col, tip(s.label, s.val));
    labels += svgBox(XS, s.y0, NW, s.h, s.col, tip(s.label, s.val)) + lab(XS - 8, s.y0 + s.h / 2, s.h, s.label, s.val, 'end'); });
  let ay = PAD, ry = PAD;
  lvl1.forEach(s => { s.h = s.val * scale; s.a0 = ay; ay += s.h; s.y0 = ry; ry += Math.max(s.h, s.res ? 0 : 20) + GAP;
    body += svgFlow(XB + NW, s.a0, s.a0 + s.h, X1, s.y0, s.y0 + s.h, s.col, tip(s.label, s.val));
    labels += svgBox(X1, s.y0, NW, s.h, s.col, tip(s.label, s.val));
    labels += s.res ? svgT(X1 + NW + 8, s.y0 + 12, s.label, {halo: true}) + svgT(X1 + NW + 8, s.y0 + 27, `${money(s.val)} · ${pct(s.val, rev)}`, {size: 10, w: 600, op: .75, halo: true})
      : lab(X1 + NW + 8, s.y0 + s.h / 2, s.h, s.label, s.val); });
  let bottom = Math.max(sy, ry);
  const res = lvl1.find(s => s.res);
  if (res && sp.cont > 0) {
    const kids = sp.belowItems.map(k => ({...k})); if (sp.net > 0) kids.push({label: 'Net result', val: sp.net, col: '#16a34a'});
    let s0 = res.y0, ky = res.y0;
    kids.forEach(k => { const sh = res.h * (k.val / (sp.net < 0 ? sp.cont : res.val)); k.h = k.val * scale; k.y0 = ky; ky += Math.max(k.h, 20) + GAP;
      body += svgFlow(X1 + NW, s0, s0 + sh, X2, k.y0, k.y0 + k.h, k.col, tip(k.label, k.val)); s0 += sh;
      labels += svgBox(X2, k.y0, NW, k.h, k.col, tip(k.label, k.val)) + lab(X2 + NW + 8, k.y0 + k.h / 2, k.h, k.label, k.val); });
    bottom = Math.max(bottom, ky);
  }
  if (sp.net < 0) { const yy = bottom + 4, x = res && sp.cont > 0 ? X2 : X1;
    labels += svgBox(x, yy, NW, 6, '#dc2626') + svgT(x + NW + 8, yy + 3, 'Net result', {fill: '#dc2626'}) + svgT(x + NW + 8, yy + 18, money(sp.net), {size: 10, fill: '#dc2626'}); bottom = yy + 30; }
  const baseH = rev * scale;
  labels += svgBox(XB, PAD, NW, baseH, '#334155') + svgT(XB + NW / 2, PAD + baseH + 14, money(rev), {anchor: 'middle', size: 13, w: 800})
    + svgT(XB + NW / 2, PAD + baseH + 29, 'Revenue', {anchor: 'middle', size: 10, w: 500, op: .6});
  H = Math.max(H, bottom + PAD, PAD + baseH + 40);
  return svgWrap(W, H, body + labels);
}
// horizontal bars; wf = waterfall (each bar starts where the previous ended)
function finHBars(items, W){
  const RH = 34, LW = 200, PR = 120, H = items.length * RH + 16; let acc = 0; const vals = [];
  items.forEach(it => { if (it.wf) { it.a = acc; acc += it.v; it.b = acc; } else { it.a = 0; it.b = it.v; } vals.push(it.a, it.b); });
  const mn = Math.min(0, ...vals), mx = Math.max(1, ...vals), x = v => LW + (v - mn) / (mx - mn) * (W - LW - PR);
  let h = `<line x1="${x(0)}" x2="${x(0)}" y1="4" y2="${H - 4}" stroke="currentColor" opacity=".25"/>`;
  items.forEach((it, i) => { const yy = 8 + i * RH, x0 = x(Math.min(it.a, it.b)), x1 = x(Math.max(it.a, it.b));
    h += `<rect x="${x0}" y="${yy}" width="${Math.max(x1 - x0, 2)}" height="${RH - 12}" rx="4" fill="${it.v < 0 && !it.bold ? '#ef4444' : it.col || '#22c55e'}" data-tip="${esc(it.label + ': ' + money(it.v) + (it.tip ? ' · ' + it.tip : ''))}"/>`;
    h += svgT(LW - 10, yy + (RH - 12) / 2, it.label, {anchor: 'end', size: 12, w: it.bold ? 800 : 600});
    h += svgT(x1 + 8, yy + (RH - 12) / 2, money(it.v), {size: 11.5, fill: it.v < 0 ? 'var(--red)' : undefined}); });
  return svgWrap(W, H, h);
}
// month by month: revenue stacked by client (bars) and result of the month (line)
function finMonthBars(data, clis, W, lineLabel){
  const H = 260, PL = 50, PR = 40, PT = 22, PB = 34;
  let max = Math.max(1000, ...data.map(d => d.rev)); max = Math.ceil(max / 1000) * 1000;
  let min = Math.min(0, ...data.map(d => d.line)); min = Math.floor(min / 500) * 500;
  const y = v => PT + (max - v) / (max - min) * (H - PT - PB), cw = (W - PL - PR) / Math.max(data.length, 1), bw = Math.min(50, cw * .5);
  const step = (max - min) > 16000 ? 4000 : (max - min) > 8000 ? 2000 : (max - min) > 4000 ? 1000 : 500;
  let h = '';
  for (let g = Math.ceil(min / step) * step; g <= max; g += step) h += `<line x1="${PL}" x2="${W - PR}" y1="${y(g)}" y2="${y(g)}" stroke="currentColor" opacity="${g === 0 ? .35 : .07}"/>` + svgT(PL - 8, y(g), kNum(g), {anchor: 'end', size: 10, w: 500, op: .5});
  const pts = [];
  data.forEach((d, i) => { const cx = PL + cw * i + cw / 2; let acc = 0;
    clis.forEach(c => { const v = d.by[c] || 0; if (v <= 0) return;
      h += `<rect x="${cx - bw / 2}" y="${y(acc + v) + 1}" width="${bw}" height="${Math.max(y(acc) - y(acc + v) - 2, 1)}" rx="3" fill="${finColor(c)}" data-tip="${esc(d.name + ' · ' + c + ': ' + money(v))}"/>`; acc += v; });
    if (d.rev > 0) h += svgT(cx, y(d.rev) - 9, kNum(d.rev), {anchor: 'middle', size: 10.5});
    h += svgT(cx, H - PB + 15, d.short, {anchor: 'middle', size: 11, w: 600, op: .7});
    pts.push([cx, y(d.line), d]); });
  h += `<polyline points="${pts.map(p => p[0] + ',' + p[1]).join(' ')}" fill="none" stroke="#16a34a" stroke-width="2"/>`;
  pts.forEach(([px, py, d]) => { const neg = d.line < 0;
    h += `<circle cx="${px}" cy="${py}" r="4.5" fill="${neg ? '#dc2626' : '#16a34a'}" stroke="var(--bg2)" stroke-width="2" data-tip="${esc(d.name + ' · ' + lineLabel + ': ' + money(d.line))}"/>`;
    if (d.rev > 0 || d.line) h += svgT(px + bw / 2 + 4, py, kNum(d.line), {size: 10, fill: neg ? '#dc2626' : '#16a34a', halo: true}); });
  return svgWrap(W, H, h);
}
// contract: posts planned × real (cumulative) and payments planned → now (uses contractModel from visao-geral.js)
function finContract(key, col, W){
  const m = contractModel(key); if (m.monthly) return '';
  const H = 400, PL = 70, PR = 24, TOP = 70, BOT = 118, n = m.n, d = t => (t - m.d0) / DAY;
  const lastPay = m.pay[m.pay.length - 1], x0 = -4, x1 = Math.max(d(lastPay.proj), d(lastPay.plan), d(TODAY)) + 8;
  const ymax = Math.ceil(Math.max(m.posted.length + m.pend.length + 2, (m.pay.length - 1) * n) / 5) * 5;
  const X = t => PL + (d(t) - x0) / (x1 - x0) * (W - PL - PR), Y = v => TOP + (1 - v / ymax) * (H - TOP - BOT), GREY = '#94a3b8', AM = '#f59e0b';
  let h = '';
  const MES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (let t = new Date(m.d0.getFullYear(), m.d0.getMonth() + 1, 1); d(t) <= x1; t = new Date(t.getFullYear(), t.getMonth() + 1, 1))
    h += `<line x1="${X(t)}" x2="${X(t)}" y1="${TOP - 6}" y2="${H - BOT}" stroke="currentColor" opacity=".07"/>` + svgT(X(t) + 3, H - BOT + 12, MES[t.getMonth()], {size: 10, w: 600, op: .5});
  for (let v = 0; v <= ymax; v += n) h += `<line x1="${PL}" x2="${W - PR}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity="${v ? .06 : .2}"/>` + svgT(PL - 6, Y(v), String(v), {anchor: 'end', size: 10, op: .5});
  h += svgT(PL, TOP - 8, 'videos posted (cumulative)', {size: 10, w: 600, op: .55});
  // plan band: prep, then one batch per cycle; real band: until the first post, then the real batches
  const bar = (a, b, yy, fill, op, tip) => { const xa = X(a), xb = X(b); return xb > xa ? `<rect x="${xa}" y="${yy}" width="${Math.max(xb - xa - 1, 1)}" height="10" rx="3" fill="${fill}" opacity="${op}" data-tip="${esc(tip)}"/>` : ''; };
  h += bar(m.d0, addDays(m.d0, m.prep), TOP - 50, GREY, .35, 'Plan: research, scripts, approval, recording');
  m.pay.slice(1).forEach((p, i) => { h += bar(i ? m.pay[i].plan : addDays(m.d0, m.prep), p.plan, TOP - 50, GREY, .6, `Plan: batch ${i + 1}`); });
  h += svgT(PL - 8, TOP - 45, 'plan', {anchor: 'end', size: 10, op: .6});
  if (m.first) { h += bar(m.d0, m.first, TOP - 34, col, .3, 'Real: until the first post');
    const lots = [m.first, ...m.pay.slice(1).map(p => p.proj)];
    for (let i = 0; i < lots.length - 1; i++) h += bar(lots[i], lots[i + 1], TOP - 34, col, lots[i] <= TODAY ? .85 : .4, `Real: batch ${i + 1}`); }
  h += svgT(PL - 8, TOP - 29, 'real', {anchor: 'end', size: 10, fill: col});
  // planned line (dashed)
  const planPts = [m.d0, addDays(m.d0, m.prep), ...m.pay.slice(1).map(p => p.plan)].map(t => [t, m.planAt(t)]);
  h += `<path d="${planPts.map((p, i) => (i ? 'L' : 'M') + X(p[0]) + ',' + Y(p[1])).join(' ')}" fill="none" stroke="${GREY}" stroke-width="2" stroke-dasharray="6 4"/>`;
  // real steps, then the forecast from the calendar
  if (m.posted.length) {
    let p = `M${X(m.d0)},${Y(0)} L${X(m.posted[0]._date)},${Y(0)}`;
    m.posted.forEach((r, i) => { p += ` L${X(r._date)},${Y(i)} L${X(r._date)},${Y(i + 1)}`; }); p += ` L${X(TODAY)},${Y(m.posted.length)}`;
    h += `<path d="${p}" fill="none" stroke="${col}" stroke-width="2.6"/>`;
    m.posted.forEach((r, i) => { h += `<circle cx="${X(r._date)}" cy="${Y(i + 1)}" r="3.2" fill="${col}" data-tip="${esc(fmtDate(r._date) + ' · ' + (r.title || 'posted'))}"/>`; });
  }
  let cnt = m.posted.length, fp = `M${X(TODAY)},${Y(cnt)}`;
  m.pend.filter(r => r._date >= TODAY && d(r._date) <= x1).forEach(r => { fp += ` L${X(r._date)},${Y(cnt)} L${X(r._date)},${Y(cnt + 1)}`; cnt++; });
  if (cnt > m.posted.length) h += `<path d="${fp}" fill="none" stroke="${col}" stroke-width="2.2" stroke-dasharray="2 4" opacity=".8"/>`;
  h += `<line x1="${X(TODAY)}" x2="${X(TODAY)}" y1="${TOP - 54}" y2="${H - BOT + 4}" stroke="currentColor" stroke-width="1.2" opacity=".45"/>` + svgT(X(TODAY) + 4, Y(ymax) + 10, 'today ' + fmtDate(TODAY), {size: 10, op: .7});
  // payments: planned (hollow) → now (filled)
  const py = H - BOT + 34; h += svgT(PL - 8, py, 'payments', {anchor: 'end', size: 10, op: .6});
  m.pay.forEach((p, i) => { const xp = X(p.plan), xr = X(p.proj), yy = py + i * 18;
    h += `<line x1="${xp}" x2="${xp}" y1="${H - BOT}" y2="${yy}" stroke="${AM}" stroke-dasharray="3 3" opacity=".6"/>`;
    if (xr - xp > 6) h += `<line x1="${xp + 6}" x2="${xr - 7}" y1="${yy}" y2="${yy}" stroke="${AM}" stroke-width="1.6"/><path d="M${xr - 7},${yy - 4} L${xr - 1},${yy} L${xr - 7},${yy + 4}Z" fill="${AM}"/>`;
    h += `<path d="M${xp},${yy - 6} l6,6 l-6,6 l-6,-6Z" fill="var(--bg2)" stroke="${AM}" stroke-width="1.6"/>`;
    if (xr - xp > 6 || p.paid) h += `<path d="M${xr},${yy - 6} l6,6 l-6,6 l-6,-6Z" fill="${AM}"/>`;
    const l = `${ord(p.i)} ${p.paid ? 'paid ' + fmtDate(p.proj) : fmtDate(p.plan) + ' → ' + fmtDate(p.proj)}`, xe = Math.max(xr, xp);
    h += xe > W - PR - 140 ? svgT(Math.min(xr, xp) - 10, yy, l, {anchor: 'end', size: 10}) : svgT(xe + 10, yy, l, {size: 10}); });
  return svgWrap(W, Math.max(H, py + m.pay.length * 18 + 4), h);
}
function finContractCard(name, key){
  if (!key || !CONTRACTS[key] || typeof contractModel !== 'function') return '';
  const m = contractModel(key); if (m.monthly || !m.d0) return '';
  const late1 = m.first ? Math.round((m.first - addDays(m.d0, m.prep)) / DAY) : null, planToday = Math.round(m.planAt(TODAY));
  const next = m.pay.find(p => !p.paid), late2 = next ? Math.round((next.proj - next.plan) / DAY) : 0;
  const lateN = m.pay.filter(p => !p.paid && p.proj > p.plan).length;
  return `<section class="fin-card"><div class="fin-ct">Contract: planned × real</div>
    <div class="fin-cs">${m.n} videos per ${m.cyc} days · day 0 = ${fmtDate(m.d0)} · the next payment is due when the batch before it is done</div>
    ${finKpis([['First post', late1 == null ? '—' : late1 > 0 ? '+' + late1 + ' days' : 'on time', `planned ${fmtDate(addDays(m.d0, m.prep))}${m.first ? ' · real ' + fmtDate(m.first) : ''}`, late1 > 0 ? 'orange' : ''],
      ['Posted until today', `${m.posted.length} of ${planToday}`, 'planned until today', m.posted.length < planToday ? 'orange' : ''],
      [next ? ord(next.i) + ' payment' : 'Payments', next ? (late2 > 0 ? '+' + late2 + ' days' : 'on time') : 'all paid', next ? `planned ${fmtDate(next.plan)} · now ${fmtDate(next.proj)}` : '', late2 > 0 ? 'orange' : ''],
      ['Payments running late', String(lateN), 'of the ones still to receive', lateN ? 'orange' : '']])}
    <div class="fin-legend"><span><b style="background:#94a3b8"></b>Planned (contract)</span><span><b style="background:${finColor(name)}"></b>Posted</span><span><b style="background:${finColor(name)};opacity:.45"></b>Forecast from the calendar</span><span><b style="background:#f59e0b"></b>Payment: planned ◇ → now ◆</span></div>
    <div class="fin-sk" data-chart="contract" data-key="${esc(key)}"></div>
    <div class="fin-scroll"><table class="fin-table fin-list"><thead><tr><th>Payment</th><th>Planned</th><th>Now</th><th>Delay</th></tr></thead><tbody>
    ${m.pay.map(p => { const dl = Math.round((p.proj - p.plan) / DAY); return `<tr><th>${ord(p.i)}</th><td>${fmtDate(p.plan)}</td><td>${fmtDate(p.proj)}${p.paid ? ' · paid' : ''}</td><td class="${dl > 0 ? 'orange' : ''}">${dl > 0 ? '+' + dl + ' days' : '—'}</td></tr>`; }).join('')}
    </tbody></table></div></section>`;
}
const finKpis = list => `<div class="fin-kpis">${list.map(([l, v, s, cls]) => `<div class="fin-kpi"><span>${esc(l)}</span><b class="${cls || ''}">${esc(v)}</b>${s ? `<small>${esc(s)}</small>` : ''}</div>`).join('')}</div>`;
const finCard = (title, sub, inner) => `<section class="fin-card"><div class="fin-ct">${esc(title)}</div>${sub ? `<div class="fin-cs">${sub}</div>` : ''}${inner}</section>`;

// ── screens ──
function renderFinance(){
  const box = $('fin-body');
  $('fin-reload').disabled = FIN.loading;
  if (!FIN.data) { box.innerHTML = `<div class="empty-state">${FIN.loading ? 'Reading the finance sheet…' : FIN.err ? "Couldn't read: " + esc(FIN.err) : ''}</div>`; return; }
  const all = FIN.data.rows, years = [...new Set(all.map(r => r.year).filter(Boolean))].sort();
  $('fin-year').innerHTML = years.map(y => `<option ${y === FIN.year ? 'selected' : ''}>${y}</option>`).join('');
  $('fin-sheet').href = FIN.data.url || '#';
  const rows = finRows();
  // client colours by revenue, so the biggest client always gets the first colour
  const revBy = {}; rows.filter(r => r.k === 'rev' && r.cli).forEach(r => { revBy[r.cli] = (revBy[r.cli] || 0) + r.cad; });
  const clients = Object.keys(revBy).sort((a, b) => revBy[b] - revBy[a]);
  FIN_COLORS = Object.fromEntries(clients.map((c, i) => [c, CLI_PALETTE[i % CLI_PALETTE.length]]));
  if (FIN.tab !== 'overview' && !clients.includes(FIN.tab)) FIN.tab = 'overview';
  const tabs = `<div class="fin-tabs">${[['overview', 'Overview', '']].concat(clients.map(c => [c, c, finColor(c)])).map(([k, l, col]) =>
    `<button class="fin-tab${FIN.tab === k ? ' on' : ''}" type="button" data-fin-tab="${esc(k)}">${col ? `<i style="background:${col}"></i>` : ''}${esc(l)}</button>`).join('')}</div>`;
  box.innerHTML = tabs + `<div id="fin-pane">${FIN.tab === 'overview' ? finOverview(rows, clients, all) : finClientPane(rows, FIN.tab)}</div>`;
  finDraw();
}
const finMonths = rows => [...new Set(rows.map(r => r.month))].sort((a, b) => a - b);
const mShort = m => new Date(FIN.year, m - 1, 1).toLocaleString('en-US', {month: 'short'});
const mLong = m => new Date(FIN.year, m - 1, 1).toLocaleString('en-US', {month: 'long'});
function finOverview(rows, clients, all){
  const sp = finSpec(rows), shared = rows.filter(r => r.k === 'cost' && !r.cli).reduce((a, r) => a + r.cad, 0);
  const draws = rows.filter(r => r.k === 'draw').reduce((a, r) => a + r.cad, 0);
  const open = all.filter(r => r.cad != null && norm(r.status) !== 'pago').sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const months = finMonths(rows), other = rows.filter(r => r.k === 'rev' && !r.cli).reduce((a, r) => a + r.cad, 0);
  const legend = [...clients, ...(other ? [OTHER] : [])];
  FIN.charts = {
    sankey: () => finSankey(sp, finW(700, 980)),
    waterfall: () => { const items = clients.map(c => { const s = finClientResult(rows, c); return {label: c, v: s.res, col: finColor(c), wf: true, tip: `revenue ${money(s.rev)} − tax ${money(s.tax)} − direct costs ${money(s.cost)}`}; });
      if (other) items.push({label: OTHER, v: other * (1 - TAX_RATE), col: '#94a3b8', wf: true, tip: 'revenue not tagged with a client, after the tax provision'});
      items.push({label: 'Agency costs', v: -shared, wf: true, tip: 'costs not tagged with one client (tools, management, traffic, accounting…)'});
      items.push({label: 'Net result', v: items.reduce((a, i) => a + i.v, 0), col: '#16a34a', bold: true});
      return finHBars(items, finW(560, 980)); },
    months: () => finMonthBars(months.map(m => { const mr = rows.filter(r => r.month === m), s = finSpec(mr), by = {};
      mr.filter(r => r.k === 'rev').forEach(r => { const c = r.cli || OTHER; by[c] = (by[c] || 0) + r.cad; });
      return {name: mLong(m), short: mShort(m), by, rev: s.rev, line: s.net}; }), legend, finW(620, 980), 'net result'),
  };
  return finKpis([['Revenue', money(sp.rev), `${clients.length} clients · ${FIN.year}`],
      ['Operating result', money(sp.op), `${pct(sp.op, sp.rev)} of revenue · after the ${Math.round(TAX_RATE * 100)}% tax provision`, sp.op < 0 ? 'red' : 'green'],
      [BELOW.join(' + '), money(sp.cont), 'comes out after the operating result'],
      ['Net result', money(sp.net), `margin ${pct(sp.net, sp.rev)}`, sp.net < 0 ? 'red' : 'green'],
      ['Partner draws', money(draws), 'not a cost'],
      ['Not paid yet', String(open.length), `${money(open.filter(r => finKind(r).k === 'rev').reduce((a, r) => a + r.cad, 0))} to receive`]])
    + finCard('Where each CAD went', 'Clients → revenue → costs → operating result → accounting & admin → net result. Hover for details.', '<div class="fin-sk" data-chart="sankey"></div>')
    + finCard('What each client left as result', `Revenue − ${Math.round(TAX_RATE * 100)}% tax provision − the client's direct costs. Then the agency costs that aren't one client's (tools, management, traffic, accounting).`, '<div class="fin-sk" data-chart="waterfall"></div>')
    + finCard('Month by month', 'Revenue by client (bars) and net result of the month (line)',
      `<div class="fin-legend">${legend.map(c => `<span><b style="background:${finColor(c)}"></b>${esc(c)}</span>`).join('')}<span><b style="background:#16a34a;border-radius:50%"></b>Net result</span></div><div class="fin-sk" data-chart="months"></div>`)
    + finTable(rows, months) + finOpen(open)
    + `<p class="faint fin-note">${all.length} entries read ${FIN.data.at ? 'at ' + new Date(FIN.data.at).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}) : ''}. ${all.filter(r => r.cad != null && (!r.year || !r.month)).length || 'No'} entries without month or year are left out of the months. Offsets between accounts (Compensação) and partner draws are not costs. The tax is a ${Math.round(TAX_RATE * 100)}% provision on revenue, as in the partners' report. Cash and the partner settlement come in the next version.</p>`;
}
function finClientResult(rows, c){
  const mine = rows.filter(r => r.cli === c), rev = mine.filter(r => r.k === 'rev').reduce((a, r) => a + r.cad, 0);
  const cost = mine.filter(r => r.k === 'cost').reduce((a, r) => a + r.cad, 0), tax = rev * TAX_RATE;
  return {rev, cost, tax, res: rev - tax - cost, mine};
}
function finClientPane(rows, c){
  const r0 = finClientResult(rows, c), sp = finSpec(r0.mine), src = finSource(c), months = finMonths(rows);
  FIN.charts = {
    sankey: () => finSankey(sp, finW(700, 980)),
    months: () => finMonthBars(months.map(m => { const s = finSpec(r0.mine.filter(r => r.month === m));
      return {name: mLong(m), short: mShort(m), by: {[c]: s.rev}, rev: s.rev, line: s.net}; }), [c], finW(620, 980), 'client margin'),
    contract: el => finContract(el.dataset.key, finColor(c), finW(640, 980)),
  };
  const ent = r0.mine.slice().sort((a, b) => a.month - b.month || (a.k === 'rev' ? -1 : 1));
  return finKpis([['Revenue', money(r0.rev), String(FIN.year)], ['Tax provision', money(r0.tax), Math.round(TAX_RATE * 100) + '% of revenue'],
      ['Direct costs', money(r0.cost), 'entries tagged with this client'], ['Client margin', money(r0.res), `${pct(r0.res, r0.rev)} of revenue · before agency costs`, r0.res < 0 ? 'red' : 'green']])
    + finContractCard(c, src && src.key)
    + finCard(`Where ${c}'s revenue went`, 'Before the agency costs shared by every client', '<div class="fin-sk" data-chart="sankey"></div>')
    + finCard('Month by month', 'Revenue (bar) and client margin of the month (line)', '<div class="fin-sk" data-chart="months"></div>')
    + finCard('Entries', '', `<div class="fin-scroll"><table class="fin-table fin-list"><thead><tr><th>Month</th><th>Entry</th><th>Category</th><th>Status</th><th>CAD</th></tr></thead><tbody>
      ${ent.map(r => `<tr><td>${mShort(r.month)}</td><th>${esc(r.desc)}</th><td class="faint">${esc(r.k === 'rev' ? 'Revenue' : r.k === 'cost' ? r.g : r.k === 'draw' ? 'Partner draw' : r.type || 'Offset')}</td><td class="faint">${esc(r.status || '')}</td><td class="${r.k === 'rev' ? 'green' : ''}">${r.k === 'rev' ? '' : '−'}${money(r.cad)}</td></tr>`).join('') || '<tr><td colspan="5" class="faint">No entries tagged with this client</td></tr>'}
      </tbody></table></div>`);
}
function finTable(rows, months){
  const blank = () => ({rev: 0, cost: 0, draw: 0, g: {}}), M = Object.fromEntries(months.map(m => [m, blank()])), T = blank();
  rows.forEach(r => [M[r.month], T].forEach(x => { if (r.k === 'cost') { x.cost += r.cad; x.g[r.g] = (x.g[r.g] || 0) + r.cad; } else if (r.k in x) x[r.k] += r.cad; }));
  const groups = [...COST_GROUPS.map(g => g[0]), 'Other costs'].filter(g => T.g[g]);
  const net = x => x.rev * (1 - TAX_RATE) - x.cost;
  const line = (label, f, cls = '') => `<tr class="${cls}"><th>${label}</th>${months.map(m => `<td>${f(M[m])}</td>`).join('')}<td class="fin-tot">${f(T)}</td></tr>`;
  return finCard('Month by month, in numbers', 'By the month of the entry, in CAD equivalent', `<div class="fin-scroll"><table class="fin-table"><thead><tr><th></th>${months.map(m => `<th>${mShort(m)}</th>`).join('')}<th class="fin-tot">${FIN.year}</th></tr></thead><tbody>
    ${line('Revenue', x => money(x.rev), 'fin-rev')}
    ${line('Tax provision ' + Math.round(TAX_RATE * 100) + '%', x => money(x.rev * TAX_RATE), 'fin-g')}
    ${groups.map(g => line(esc(g), x => x.g[g] ? money(x.g[g]) : '<span class="faint">—</span>', 'fin-g')).join('')}
    ${line('Net result', x => `<span class="${net(x) < 0 ? 'red' : ''}">${money(net(x))}</span>`, 'fin-sum')}
    ${line('Margin', x => pct(net(x), x.rev), 'fin-g')}
    ${line('Partner draws', x => x.draw ? money(x.draw) : '<span class="faint">—</span>', 'fin-g')}
    </tbody></table></div>`);
}
function finOpen(open){
  return finCard(`Not paid yet · ${open.length}`, '', `<div class="fin-scroll"><table class="fin-table fin-list"><thead><tr><th>Due</th><th>Entry</th><th>Type</th><th>Amount</th></tr></thead><tbody>
    ${open.map(r => `<tr><td>${r.due ? fmtDate(parseDate(r.due)) : '—'}</td><th>${esc(r.desc)}</th><td>${esc(r.cls || '—')}</td><td>${money(r.cad)}</td></tr>`).join('') || '<tr><td colspan="4" class="faint">Everything is paid</td></tr>'}
    </tbody></table></div>`);
}
// charts are drawn after the HTML is in place (they need the width) and again when the width changes
function finDraw(){ document.querySelectorAll('#fin-pane .fin-sk[data-chart]').forEach(el => { const f = FIN.charts && FIN.charts[el.dataset.chart]; if (f) el.innerHTML = f(el); }); }
let finW0 = 0;
new ResizeObserver(() => { const w = $('fin-body').clientWidth; if (w && Math.abs(w - finW0) > 40 && FIN.data) { finW0 = w; finDraw(); } }).observe($('fin-body'));
// tooltip
const finTip = document.createElement('div'); finTip.className = 'fin-tip'; document.body.appendChild(finTip);
$('fin-body').addEventListener('mousemove', e => { const t = e.target.closest('[data-tip]');
  if (!t) { finTip.style.opacity = 0; return; } finTip.textContent = t.dataset.tip; finTip.style.opacity = 1;
  finTip.style.left = Math.min(e.clientX + 14, innerWidth - finTip.offsetWidth - 8) + 'px'; finTip.style.top = (e.clientY - 34) + 'px'; });
$('fin-body').addEventListener('mouseleave', () => { finTip.style.opacity = 0; });
$('fin-body').addEventListener('click', e => { const t = e.target.closest('[data-fin-tab]'); if (!t) return; FIN.tab = t.dataset.finTab; renderFinance(); });
$('fin-reload').addEventListener('click', loadFinance);
$('fin-year').addEventListener('change', e => { FIN.year = Number(e.target.value); renderFinance(); });
