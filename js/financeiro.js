// ── Finance (roadmap D1): admin only ─────────────────────────
// Read from the team's finance sheet ("Lançamentos" tab) on demand, by POST with the admin password.
// Kept only in memory: never in localStorage, cleared when admin is locked; the AI never receives it.
// Groups follow the sheet's "Tipo" column (Portuguese and English names both appear there).
const FIN = {data: null, loading: false, err: '', year: TODAY.getFullYear()};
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
function finKind(r){
  const c = norm(r.cls), t = norm(r.type);
  if (c === 'receita') return {k: 'rev'};
  if (DRAW_TYPES.includes(t)) return {k: 'draw'};
  if (c === 'despesa') { const g = COST_GROUPS.find(([, ts]) => ts.includes(t)); return {k: 'cost', g: g ? g[0] : 'Other costs'}; }
  return {k: 'adj'};   // offsets between accounts (Compensação) and rows without a classification
}
const money = n => n == null ? '—' : new Intl.NumberFormat('en-CA', {style: 'currency', currency: 'CAD', maximumFractionDigits: 0}).format(n);
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
function finClient(r){ const c = norm(r.client).replace(/[^a-z]/g, ''); if (!c) return ''; const s = SOURCES.find(x => c.includes(x.key)); return s ? s.name : r.client; }
async function loadFinance(){
  if (!APW || FIN.loading) return; FIN.loading = true; FIN.err = ''; renderFinance();
  try { FIN.data = (await api('finance')).finance; if (!FIN.data.rows.some(r => r.year === FIN.year)) FIN.year = Math.max(...FIN.data.rows.map(r => r.year || 0)) || FIN.year; }
  catch (err) { FIN.err = err.message || err.code; }
  FIN.loading = false; renderFinance();
}
function clearFinance(){ FIN.data = null; FIN.err = ''; $('fin-body').innerHTML = ''; }
function renderFinance(){
  const box = $('fin-body');
  $('fin-reload').disabled = FIN.loading;
  if (!FIN.data) { box.innerHTML = `<div class="empty-state">${FIN.loading ? 'Reading the finance sheet…' : FIN.err ? "Couldn't read: " + esc(FIN.err) : ''}</div>`; return; }
  const all = FIN.data.rows, years = [...new Set(all.map(r => r.year).filter(Boolean))].sort();
  $('fin-year').innerHTML = years.map(y => `<option ${y === FIN.year ? 'selected' : ''}>${y}</option>`).join('');
  $('fin-sheet').href = FIN.data.url || '#';
  const rows = all.filter(r => r.cad != null && r.year === FIN.year && r.month);
  const noMonth = all.filter(r => r.cad != null && (!r.year || !r.month)).length;
  const months = [...new Set(rows.map(r => r.month))].sort((a, b) => a - b);
  const blank = () => ({rev: 0, cost: 0, draw: 0, adj: 0, g: {}});
  const M = Object.fromEntries(months.map(m => [m, blank()])), T = blank();
  rows.forEach(r => { const k = finKind(r); [M[r.month], T].forEach(x => { if (k.k === 'cost') { x.cost += r.cad; x.g[k.g] = (x.g[k.g] || 0) + r.cad; } else x[k.k] += r.cad; }); });
  const groups = [...COST_GROUPS.map(g => g[0]), 'Other costs'].filter(g => T.g[g]);
  const res = x => x.rev - x.cost;
  const mName = m => new Date(FIN.year, m - 1, 1).toLocaleString('en-US', {month: 'short'});
  const line = (label, f, cls = '') => `<tr class="${cls}"><th>${label}</th>${months.map(m => `<td>${f(M[m])}</td>`).join('')}<td class="fin-tot">${f(T)}</td></tr>`;
  const open = all.filter(r => r.cad != null && norm(r.status) !== 'pago').sort((a, b) => (a.due || '9') .localeCompare(b.due || '9'));
  const byClient = {};
  rows.forEach(r => { const c = finClient(r); if (!c) return; const k = finKind(r); const x = byClient[c] || (byClient[c] = {rev: 0, cost: 0});
    if (k.k === 'rev') x.rev += r.cad; else if (k.k === 'cost') x.cost += r.cad; });
  const clients = Object.entries(byClient).sort((a, b) => res(b[1]) - res(a[1]));
  box.innerHTML = `
    <div class="fin-kpis">
      <div class="fin-kpi"><span>Revenue</span><b>${money(T.rev)}</b></div>
      <div class="fin-kpi"><span>Operating costs</span><b>${money(T.cost)}</b></div>
      <div class="fin-kpi"><span>Operating result</span><b class="${res(T) < 0 ? 'red' : ''}">${money(res(T))}</b><small>margin ${pct(res(T), T.rev)}</small></div>
      <div class="fin-kpi"><span>Partner draws</span><b>${money(T.draw)}</b></div>
      <div class="fin-kpi"><span>Not paid yet</span><b>${open.length}</b><small>${money(open.filter(r => finKind(r).k === 'rev').reduce((a, r) => a + r.cad, 0))} to receive · ${money(open.filter(r => finKind(r).k !== 'rev').reduce((a, r) => a + r.cad, 0))} to pay</small></div>
    </div>
    <h3 class="fin-h">Month by month <span class="faint">(by the month of the entry, in CAD equivalent)</span></h3>
    <div class="fin-scroll"><table class="fin-table"><thead><tr><th></th>${months.map(m => `<th>${mName(m)}</th>`).join('')}<th class="fin-tot">${FIN.year}</th></tr></thead><tbody>
      ${line('Revenue', x => money(x.rev), 'fin-rev')}
      ${groups.map(g => line(esc(g), x => x.g[g] ? money(x.g[g]) : '<span class="faint">—</span>', 'fin-g')).join('')}
      ${line('Operating costs', x => money(x.cost), 'fin-sum')}
      ${line('Operating result', x => `<span class="${res(x) < 0 ? 'red' : ''}">${money(res(x))}</span>`, 'fin-sum')}
      ${line('Margin', x => pct(res(x), x.rev), 'fin-g')}
      ${line('Partner draws', x => x.draw ? money(x.draw) : '<span class="faint">—</span>', 'fin-g')}
    </tbody></table></div>
    <div class="fin-cols">
      <div><h3 class="fin-h">By client <span class="faint">(entries tagged with the client; shared costs not split)</span></h3>
        <table class="fin-table fin-list"><thead><tr><th>Client</th><th>Revenue</th><th>Direct costs</th><th>Result</th><th>Margin</th></tr></thead><tbody>
        ${clients.map(([c, x]) => `<tr><th>${esc(c)}</th><td>${money(x.rev)}</td><td>${money(x.cost)}</td><td class="${res(x) < 0 ? 'red' : ''}">${money(res(x))}</td><td>${pct(res(x), x.rev)}</td></tr>`).join('') || '<tr><td colspan="5" class="faint">No entries tagged with a client</td></tr>'}
        </tbody></table></div>
      <div><h3 class="fin-h">Not paid yet <span class="count">${open.length}</span></h3>
        <table class="fin-table fin-list"><thead><tr><th>Due</th><th>Entry</th><th>Type</th><th>Amount</th></tr></thead><tbody>
        ${open.map(r => `<tr><td>${r.due ? fmtDate(parseDate(r.due)) : '—'}</td><th>${esc(r.desc)}</th><td>${esc(r.cls || '—')}</td><td>${money(r.cad)}</td></tr>`).join('') || '<tr><td colspan="4" class="faint">Everything is paid</td></tr>'}
        </tbody></table></div>
    </div>
    <p class="faint fin-note">${all.length} entries read ${FIN.data.at ? 'at ' + new Date(FIN.data.at).toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'}) : ''}.
      ${noMonth ? `${noMonth} without month or year are left out of the months.` : ''} Offsets between accounts (Compensação) and partner draws are not operating costs. Tax and the partner settlement come in the next version.</p>`;
}
$('fin-reload').addEventListener('click', loadFinance);
$('fin-year').addEventListener('change', e => { FIN.year = Number(e.target.value); renderFinance(); });
