// ── Editor payout ────────────────────────────────────────────
// A video enters the next payout when it has an editor, "Date it was delivered" and an empty "Editor Paym.",
// whatever month it belongs to. "Mark as paid" writes the payout date in "Editor Paym." (counts only, never amounts).
const PAYOUT = {data: null, loading: false, open: null, sel: new Set()};
const pkey = it => it.key + ':' + it.row;
const srcName = key => SOURCES.find(s => s.key === key)?.name || key;
const sheetRowUrl = it => { const s = SOURCES.find(x => x.key === it.key); return s ? `https://docs.google.com/spreadsheets/d/${s.id}/edit#gid=${s.gid ?? ''}&range=A${it.row}` : ''; };
async function loadPayout(refresh){
  if (!PW || PAYOUT.loading) return; PAYOUT.loading = true; renderPayout();
  try { PAYOUT.data = (await api('payout', refresh ? {refresh: '1'} : {})).payout; }
  catch (err) { PAYOUT.err = err.message || err.code; }
  PAYOUT.loading = false; renderPayout();
}
function payoutByEditor(){
  const by = {};
  (PAYOUT.data?.items || []).forEach(it => { const ek = who(it.editor), e = by[ek] || (by[ek] = {topay: [], nodate: [], paid: []}); e[it.state].push(it); });
  return by;
}
function lastPayout(paid){
  const dates = {}; paid.forEach(it => { dates[it.paid] = (dates[it.paid] || 0) + 1; });
  return Object.entries(dates).sort((a, b) => b[0].localeCompare(a[0]));
}
function renderPayout(){
  const box = $('payout-section'); if (box.hidden) return;
  if (!PAYOUT.data) { box.innerHTML = `<div class="empty-state">${PAYOUT.loading ? 'Reading the sheets…' : PAYOUT.err ? "Couldn't read: " + esc(PAYOUT.err) : ''}</div>`; return; }
  const by = payoutByEditor();
  if (PAYOUT.open && by[PAYOUT.open]) return renderPayoutEditor(PAYOUT.open, by[PAYOUT.open]);
  const names = Object.keys(by).sort((a, b) => by[b].topay.length - by[a].topay.length || a.localeCompare(b));
  const skipped = PAYOUT.data.skipped || [];
  box.innerHTML = `<div class="section-head"><h2>Payout</h2><span class="muted" style="font-size:11px">Delivered videos not paid yet, from any month. Counts only.</span>
      <button class="btn-sm" id="payout-reload" style="margin-left:auto" ${PAYOUT.loading ? 'disabled' : ''}>${PAYOUT.loading ? 'Reading…' : 'Reload'}</button></div>
    <div class="editor-grid">${names.map(n => { const e = by[n], last = lastPayout(e.paid)[0];
      return `<button class="editor-card" data-payout="${esc(n)}"><div class="e-name">${esc(n)}</div><div class="editor-stat-row">
        <div><div class="e-num" style="color:${e.topay.length ? 'var(--accent)' : 'var(--fg3)'}">${e.topay.length}</div><div class="e-lbl">To pay</div></div>
        <div><div class="e-num" style="color:${e.nodate.length ? 'var(--orange)' : 'var(--fg3)'}">${e.nodate.length}</div><div class="e-lbl">No delivery date</div></div>
        <div><div class="e-num" style="font-size:15px">${last ? fmtDate(parseDate(last[0])) : '—'}</div><div class="e-lbl">Last payout${last ? ` (${last[1]})` : ''}</div></div></div></button>`; }).join('') || '<div class="empty-state">No edited videos since Aug 1</div>'}</div>
    ${skipped.length ? `<p class="faint" style="font-size:11px;margin-top:10px">Not in the payout: ${skipped.map(s => `${esc(srcName(s.key))} (${esc(s.why)})`).join(' · ')}</p>` : ''}`;
}
function renderPayoutEditor(name, e){
  const box = $('payout-section');
  if (!PAYOUT.selFor || PAYOUT.selFor !== name) { PAYOUT.sel = new Set(e.topay.map(pkey)); PAYOUT.selFor = name; }
  const row = (it, check) => `<tr>${check ? `<td><input type="checkbox" data-pk="${esc(pkey(it))}" ${PAYOUT.sel.has(pkey(it)) ? 'checked' : ''} aria-label="Include"></td>` : ''}
    <td>${pill(srcName(it.key))}</td><td><a class="row-link" href="${esc(sheetRowUrl(it))}" target="_blank" rel="noopener">${esc(it.title || '(untitled)')}</a> <span class="faint">row ${it.row}</span></td>
    <td style="white-space:nowrap">${it.posting ? fmtDate(parseDate(it.posting)) : '—'}</td><td style="white-space:nowrap">${it.delivered ? fmtDate(parseDate(it.delivered)) : '—'}</td><td>${esc(it.status)}</td></tr>`;
  const table = (rows, check) => `<div class="tbl-wrap"><table><thead><tr>${check ? '<th></th>' : ''}<th>Client</th><th>Content</th><th>Posting</th><th>Delivered</th><th>Status</th></tr></thead><tbody>${rows.map(it => row(it, check)).join('')}</tbody></table></div>`;
  const topay = e.topay.slice().sort((a, b) => (a.delivered || '').localeCompare(b.delivered || ''));
  const byClient = {}; topay.filter(it => PAYOUT.sel.has(pkey(it))).forEach(it => { byClient[srcName(it.key)] = (byClient[srcName(it.key)] || 0) + 1; });
  const n = PAYOUT.sel.size;
  const hist = lastPayout(e.paid);
  box.innerHTML = `<div class="section-head"><h2>Payout · ${esc(name)}</h2><button class="btn-sm" id="payout-back" style="margin-left:auto">← All editors</button></div>
    ${PAYOUT.msg ? `<div class="payout-done">${esc(PAYOUT.msg)}</div>` : ''}
    <h3 class="eq-h">To pay <span class="count">${topay.length}</span></h3>
    <p class="faint eq-sub">Delivered, "Editor Paym." empty. Check against the contract, then mark as paid.</p>
    ${topay.length ? table(topay, true) + `<div class="payout-bar">
      <span><b>${n}</b> selected${Object.keys(byClient).length ? ' · ' + Object.entries(byClient).map(([c, k]) => `${esc(c)} ${k}`).join(' · ') : ''}</span>
      <label class="muted" style="font-size:12px">Payout date <input class="inp" type="date" id="payout-date" value="${ymd(TODAY)}"></label>
      <button class="btn-sm btn-primary" id="payout-mark" ${n ? '' : 'disabled'}>Mark ${n} as paid</button></div><div class="muted" id="payout-msg" style="font-size:12px;min-height:16px"></div>` : '<div class="empty-state">Nothing to pay</div>'}
    ${e.nodate.length ? `<h3 class="eq-h">No delivery date <span class="count">${e.nodate.length}</span></h3><p class="faint eq-sub">Past editing but "Date it was delivered" is empty. They enter the payout once the date is filled in.</p>${table(e.nodate, false)}` : ''}
    <h3 class="eq-h">History</h3>${hist.length ? `<ul class="payout-hist">${hist.map(([d, k]) => `<li><b>${fmtDate(parseDate(d))}</b> · ${k} video${k > 1 ? 's' : ''}</li>`).join('')}</ul>` : '<p class="faint">No payouts since Aug 1.</p>'}`;
}
async function markPaid(){
  const name = PAYOUT.open, e = payoutByEditor()[name]; if (!e) return;
  const items = e.topay.filter(it => PAYOUT.sel.has(pkey(it))).map(it => ({key: it.key, row: it.row, editor: it.editor, delivered: it.delivered}));
  const date = $('payout-date').value; const b = $('payout-mark');
  if (!items.length || !date) return;
  if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = `Confirm: write ${fmtDate(parseDate(date))} on ${items.length} rows`; return; }
  b.disabled = true; $('payout-msg').textContent = 'Writing in the sheets…';
  try {
    const j = await api('payout_mark', {items, date}, true);
    PAYOUT.selFor = null; await loadPayout(true);
    const msg = `Marked ${j.done.length} as paid on ${fmtDate(parseDate(date))}.` + (j.skipped.length ? ` Skipped ${j.skipped.length}: ` + j.skipped.map(s => `${srcName(s.key)} row ${s.row} (${s.why})`).join('; ') : '');
    PAYOUT.msg = msg; renderPayout();
  } catch (err) { $('payout-msg').textContent = "Couldn't mark as paid: " + (err.message || err.code); b.disabled = false; }
}
$('payout-section').addEventListener('click', e => {
  const c = e.target.closest('[data-payout]'); if (c) { PAYOUT.open = c.dataset.payout; PAYOUT.msg = ''; renderPayout(); return; }
  if (e.target.closest('#payout-back')) { PAYOUT.open = null; PAYOUT.selFor = null; PAYOUT.msg = ''; renderPayout(); return; }
  if (e.target.closest('#payout-reload')) { loadPayout(true); return; }
  if (e.target.closest('#payout-mark')) { markPaid(); return; }
});
$('payout-section').addEventListener('change', e => {
  const pk = e.target.dataset?.pk; if (!pk) return;
  e.target.checked ? PAYOUT.sel.add(pk) : PAYOUT.sel.delete(pk); renderPayout();
});
$('ed-mode').addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  $('ed-mode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  const pay = b.dataset.m === 'payout';
  $('payout-section').hidden = !pay; $('editor-grid-section').hidden = pay || !!openEditor; $('editor-queue-section').hidden = pay || !openEditor;
  if (pay) { renderPayout(); if (!PAYOUT.data) loadPayout(false); }
});
