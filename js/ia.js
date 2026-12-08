// ── IA ──────────────────────────────────────────────────────
let aiBusy = false, aiMsg = '';
function aiInput(){
  const lines = [];
  SOURCES.filter(s => enabled[s.key] && STATE[s.key].rows?.length).forEach(s => {
    const c = clientStats(s);
    const ex = (arr, n=5) => arr.slice(0,n).map(r => `${r._date ? fmtDate(r._date) : 'no date'} "${titleOf(r).slice(0,50)}" status=${statusEn(r.status)||'-'} editor=${r.editor||'-'}`).join('; ');
    lines.push(`## ${s.name} (AM: ${s.am||'-'})
- ${c.cy ? `current cycle ${c.cy.cur.k}: ${c.cy.cur.rows.length} of ${c.cy.n} videos posted${c.expected!=null ? `; the plan expected ${c.expected} by today` : ''}` : `no video target; ${c.postedMonth} posted this month`}
- late (${c.overdue.length}): ${ex(c.overdue)}
- next 7 days: ${c.next7.length}; undated backlog: ${c.backlog.length}; in internal review: ${c.toApprove.length}; with the client for approval: ${c.withClient.length}
- no raw footage (${c.blocked.length}): ${ex(c.blocked,3)}; no editor: ${c.noEd.length}${c.payDelay!=null ? `\n- next payment: ${c.payDelay>0 ? c.payDelay+' days later than planned' : 'on time'}` : ''}`);
  });
  const ed = {}; ROWS.filter(r => EDIT_STAGES.includes(r._ns)).forEach(r => { const n = String(r.editor||'').trim() || '(no editor)'; ed[n] = (ed[n]||0)+1; });
  const issues = ROWS.flatMap(r => rowIssues(r).map(x => `- ${r._client}: "${titleOf(r).slice(0,50)}" → ${x.t}`)).slice(0, 15).join('\n');
  const tasks = TASKS.filter(t => t.status !== 'done').map(t => `- ${areaOf(t) === 'process' ? '[process & tech, decide with the team] ' : areaOf(t) ? '[' + AREA[areaOf(t)].l + '] ' : ''}[${t.owner}] ${clientLabel(t.client)}: ${t.text}${t.due ? ' (due '+t.due+')' : ''}`).join('\n');
  return `You are the operations manager of RCS, a short-form video agency for social media. Today is ${TODAY.toLocaleDateString('en-US', {weekday:'long', month:'long', day:'numeric', year:'numeric'})}.
Team: Let (partner: strategy, approves videos, records), Leo (partner: paid traffic, funnel, sales), Mony (AM for DZAP, MB Tax, We Wrap It, Pri TCF), Flávia (AM for Agent Miguel, Lakehouse, OnPod). Editors: Gabi, Daniel, Marcelle, Leticia Lima.
Flow: idea → script → to record → recorded → editing → RCS internal review → with the client → approved → scheduled → posted. The client pays for the next cycle when the current cycle of videos is posted.

${lines.join('\n')}

Queue per editor (only recorded/editing; a delivered video is not pending on the editor): ${Object.entries(ed).map(([k,v]) => k+'='+v).join(', ')}

Check on the sheet (data entry errors, not delays):
${issues || '(none)'}

Open tasks:
${tasks || '(none)'}

Say what each person should do now, prioritizing what blocks client deadlines and cycle closing. Never mention money amounts. Write in English, no em dashes.
Each item has "t" (very short title, up to 6 words) and "d" (1 to 2 concrete sentences, with client, content and date).
Answer with JSON only (keep these keys exactly):
{"resumo":"1 short sentence",
 "pessoas":[{"pessoa":"Let","itens":[{"t":"","d":""}]},{"pessoa":"Leo","itens":[]},{"pessoa":"Mony","itens":[]},{"pessoa":"Flávia","itens":[]}],
 "clientes":[{"cliente":"same name as above","situacao":"ok|atencao|critico","t":"","d":""}],
 "alertas":[{"t":"","d":""}]}
At most 3 items per person and 3 alerts.`;
}
async function runAI(){
  if (aiBusy) return;
  if (!ALL.length) { aiMsg = 'Wait for the sheets to load.'; renderAI(); return; }
  aiBusy = true; aiMsg = 'Analyzing…'; renderAI();
  try {
    const j = await api('ai', {prompt: aiInput()}, true);
    AI = j.ai; aiMsg = '';
  } catch (e) {
    aiMsg = "Couldn't run the analysis: " + (e?.message || 'error');
  }
  aiBusy = false; buildOverview();
}
const asItem = x => typeof x === 'string' ? {t: x, d: ''} : (x || {});
function renderAI(){
  const r = AI?.result;
  const when = AI ? new Date(AI.at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) : '';
  const meta = `<div class="ai-meta">${aiMsg ? esc(aiMsg) : when ? 'AI · ' + when : 'Click Refresh so the AI reads the sheets.'}
    ${PW ? `<button class="btn-sm" data-act="ai" ${aiBusy?'disabled':''} style="min-height:26px;padding:2px 10px">Run now</button>` : ''}</div>`;
  const alerts = (Array.isArray(r?.alertas) ? r.alertas : []).map(asItem).filter(a => a.t).slice(0,3)
    .map(a => `<li class="alert">${tip(esc(a.t), a.d)}</li>`).join('');
  const first = `<div class="ai-cell"><h3>Summary</h3><div class="ai-sum">${r?.resumo ? esc(r.resumo) : '<span class="muted">No analysis yet.</span>'}</div>${alerts ? `<ul style="margin-top:8px">${alerts}</ul>` : ''}${meta}</div>`;
  const people = TEAM.map((name, i) => {
    const p = (Array.isArray(r?.pessoas) ? r.pessoas : []).find(x => norm(x?.pessoa) === norm(name));
    const items = (p ? (p.itens || p.prioridades || []) : []).map(asItem).filter(x => x.t).slice(0,3);
    const open = TASKS.filter(t => t.status !== 'done' && t.owner === name).length;
    return `<div class="ai-cell"><h3>${esc(name)} <span class="count" title="open tasks">${open}</span></h3><ul>${items.map(x => `<li>${tip(esc(x.t), x.d, i >= 2 ? 'r' : '')}</li>`).join('') || '<li class="faint">—</li>'}</ul></div>`;
  }).join('');
  $('ai-box').innerHTML = first + people;
}
