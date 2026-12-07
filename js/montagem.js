// ── Montagem ─────────────────────────────────────────────────
let ALL = [], ROWS = [], buildTimer = 0;
const scheduleBuild = () => { clearTimeout(buildTimer); buildTimer = setTimeout(buildAll, 60); };
function buildAll(){
  ALL = [];
  SOURCES.forEach(s => {
    if (!enabled[s.key]) return;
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
  const act = SOURCES.filter(s => enabled[s.key]);
  if (wantAI && act.length && act.every(s => STATE[s.key].state !== 'loading')) { wantAI = false; runAI(); }
}
function buildSync(){
  const act = SOURCES.filter(s => enabled[s.key]);
  const loading = act.filter(s => STATE[s.key].state === 'loading').length;
  const errs = act.filter(s => STATE[s.key].state === 'err').length;
  const times = act.map(s => STATE[s.key].storedAt).filter(Boolean);
  const when = times.length ? new Date(Math.min(...times)).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : '';
  let cls = 'ok', txt = `Dados de ${when}`;
  if (loading) { cls = 'spin'; txt = `Baixando ${loading} planilha${loading>1?'s':''}…`; }
  else if (errs) { cls = errs === act.length ? 'err' : 'warn'; txt = `${errs} com erro` + (when ? ` · ${when}` : ''); }
  $('sync-dot').className = 'sync-dot ' + cls; $('sync-text').textContent = txt;
}
function buildAlerts(){
  const act = SOURCES.filter(s => enabled[s.key]); const errSrc = act.filter(s => STATE[s.key].state === 'err');
  const strip = $('alert-strip');
  if (!errSrc.length) { strip.hidden = true; strip.innerHTML = ''; return; }
  const permit = errSrc.some(s => STATE[s.key].code === 'approval_required') ? '<button class="btn-sm btn-primary" data-act="permit">Permitir leitura</button>' : '';
  strip.hidden = false;
  strip.innerHTML = `<div class="alert-item"><span><b>Não carregou:</b> ${errSrc.map(s => esc(s.name)+' ('+esc(STATE[s.key].error)+')').join(' · ')}</span>${permit}</div>`;
}
function buildLegends(){
  const sw = (fill, stroke, dash) => `<span class="sw" style="background:${fill};border-color:${stroke};${dash?'border-style:dashed':''}"></span>`;
  const groups = [...new Set(STAGES.map(x => x.g))];
  const html = `<span>${sw('transparent','#8c959f',true)}Backlog</span><span>${sw(DOC_FILL, DOC_STROKE, true)}Roteiro no Drive, fora da planilha</span><span>${sw('transparent','#8c959f')}Planejado</span>`
    + groups.map(g => `<span class="lg-group"><b>${g}</b>${STAGES.filter(x => x.g === g).map(x => `<span>${sw(x.c, x.s)}${x.l}</span>`).join('')}</span>`).join('')
    + `<span>${sw('transparent','var(--red)')}Atrasado</span>`;
  $('legend-ov').innerHTML = html; $('legend-tl').innerHTML = html;
}
