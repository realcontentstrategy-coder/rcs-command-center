// ── Montagem ─────────────────────────────────────────────────
let ALL = [], ROWS = [], buildTimer = 0;
const scheduleBuild = () => { clearTimeout(buildTimer); buildTimer = setTimeout(buildAll, 60); };
function buildAll(){
  ALL = [];
  SOURCES.forEach(s => {
    if (!shown(s)) return;
    (STATE[s.key].rows || []).forEach(r => {
      let ns = r.cat ? (CAT_TO_STAGE[r.cat] || normalizeStatus(r.status)) : normalizeStatus(r.status); if (ns === 'canceled') return;
      const row = {...r, _client:s.name, _key:s.key, _date:parseDate(r.postingDate), _deliv:parseDate(r.deliveryDate), _delivered:parseDate(r.deliveredDate)};
      if (ns === 'none' && hasRaw(row)) ns = 'recorded';
      row._ns = ns; ALL.push(row);
    });
  });
  const sinceD = parseDate(since) || new Date(2000,0,1);
  ROWS = ALL.filter(r => r._date ? r._date >= sinceD : !isDone(r));
  buildSync(); buildAlerts(); buildLegends(); buildOverview(); buildTimelines(); buildFilters(); renderQueue(); buildEditors(); buildSourceList(); fillTaskSelects();
  if (openEditor) openEditorQueue(openEditor);
  if (document.body.classList.contains('is-admin') && typeof fillViewAs === 'function') fillViewAs();   // editors appear as the sheets load
  const act = SOURCES.filter(shown);
  if (wantAI && act.length && act.every(s => STATE[s.key].state !== 'loading')) { wantAI = false; runAI(); }
}
function buildSync(){
  const act = SOURCES.filter(shown);
  const loading = act.filter(s => STATE[s.key].state === 'loading').length;
  const errs = act.filter(s => STATE[s.key].state === 'err').length;
  const times = act.map(s => STATE[s.key].storedAt).filter(Boolean);
  const when = times.length ? new Date(Math.min(...times)).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : '';
  let cls = 'ok', txt = `Data from ${when}`;
  if (loading) { cls = 'spin'; txt = `Loading ${loading} sheet${loading>1?'s':''}…`; }
  else if (errs) { cls = errs === act.length ? 'err' : 'warn'; txt = `${errs} with errors` + (when ? ` · ${when}` : ''); }
  $('sync-dot').className = 'sync-dot ' + cls; $('sync-text').textContent = txt;
}
function buildAlerts(){
  const act = SOURCES.filter(shown); const errSrc = act.filter(s => STATE[s.key].state === 'err');
  const strip = $('alert-strip');
  if (!errSrc.length) { strip.hidden = true; strip.innerHTML = ''; return; }
  const permit = errSrc.some(s => STATE[s.key].code === 'approval_required') ? '<button class="btn-sm btn-primary" data-act="permit">Allow access</button>' : '';
  strip.hidden = false;
  strip.innerHTML = `<div class="alert-item"><span><b>Didn't load:</b> ${errSrc.map(s => esc(s.name)+' ('+esc(STATE[s.key].error)+')').join(' · ')}</span>${permit}</div>`;
}
function buildLegends(){
  const sw = (fill, stroke, dash) => `<span class="sw" style="background:${fill};border-color:${stroke};${dash?'border-style:dashed':''}"></span>`;
  const groups = [...new Set(STAGES.map(x => x.g))];
  const html = `<span>${sw('transparent','#8c959f',true)}Backlog</span><span>${sw(DOC_FILL, DOC_STROKE, true)}Script in Drive, not in the sheet</span><span>${sw('transparent','#8c959f')}Planned</span>`
    + groups.map(g => `<span class="lg-group"><b>${g}</b>${STAGES.filter(x => x.g === g).map(x => `<span>${sw(x.c, x.s)}${x.l}</span>`).join('')}</span>`).join('')
    + `<span>${sw('transparent','var(--red)')}Late</span>`;
  $('legend-ov').innerHTML = html; $('legend-tl').innerHTML = html;
}
