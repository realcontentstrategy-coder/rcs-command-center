// ── IA ──────────────────────────────────────────────────────
let aiBusy = false, aiMsg = '';
function aiInput(){
  const lines = [];
  SOURCES.filter(s => enabled[s.key] && STATE[s.key].rows?.length).forEach(s => {
    const c = clientStats(s);
    const ex = (arr, n=5) => arr.slice(0,n).map(r => `${r._date ? fmtDate(r._date) : 'sem data'} "${titleOf(r).slice(0,50)}" status=${r.status||'-'} editor=${r.editor||'-'}`).join('; ');
    lines.push(`## ${s.name} (AM: ${s.am||'-'})
- ${c.cy ? `ciclo atual ${c.cy.cur.k}: ${c.cy.cur.rows.length} de ${c.cy.n} vídeos postados${c.expected!=null ? `; o plano previa ${c.expected} até hoje` : ''}` : `sem meta de vídeos; ${c.postedMonth} postados no mês`}
- atrasados (${c.overdue.length}): ${ex(c.overdue)}
- próximos 7 dias: ${c.next7.length}; backlog sem data: ${c.backlog.length}; em revisão interna: ${c.toApprove.length}; com o cliente para aprovar: ${c.withClient.length}
- sem bruto (${c.blocked.length}): ${ex(c.blocked,3)}; sem editor: ${c.noEd.length}${c.payDelay!=null ? `\n- próximo pagamento: ${c.payDelay>0 ? c.payDelay+' dias depois do previsto' : 'em dia'}` : ''}`);
  });
  const ed = {}; ROWS.filter(r => EDIT_STAGES.includes(r._ns)).forEach(r => { const n = String(r.editor||'').trim() || '(sem editor)'; ed[n] = (ed[n]||0)+1; });
  const issues = ROWS.flatMap(r => rowIssues(r).map(x => `- ${r._client}: "${titleOf(r).slice(0,50)}" → ${x.t}`)).slice(0, 15).join('\n');
  const tasks = TASKS.filter(t => t.status !== 'done').map(t => `- ${t.kind === 'melhoria' ? '[melhoria de processo, decidir com o time] ' : ''}[${t.owner}] ${t.client}: ${t.text}${t.due ? ' (prazo '+t.due+')' : ''}`).join('\n');
  return `Você é o gestor de operações da RCS, agência de vídeos curtos para redes sociais. Hoje é ${TODAY.toLocaleDateString('pt-BR')}.
Equipe: Let (sócia: estratégia, aprova vídeos, grava), Leo (sócio: tráfego, funil, comercial), Mony (AM de DZAP, MB Tax, We Wrap It, Pri TCF), Flávia (AM de Agent Miguel, Lakehouse, OnPod). Editores: Gabi, Daniel, Marcelle, Leticia Lima.
Fluxo: ideia → roteiro → a gravar → gravado → edição → revisão interna da RCS → com o cliente → aprovado → agendado → postado. O cliente paga o próximo ciclo quando o ciclo atual de vídeos é postado.

${lines.join('\n')}

Fila por editor (só gravado/em edição; vídeo já entregue não é pendência do editor): ${Object.entries(ed).map(([k,v]) => k+'='+v).join(', ')}

Conferir na planilha (erro de preenchimento, não atraso):
${issues || '(nada)'}

Atividades abertas:
${tasks || '(nenhuma)'}

Diga o que cada pessoa deve fazer agora, priorizando o que trava prazo do cliente e o fechamento de ciclo. Nunca mencione valores em dinheiro. Português do Brasil, sem travessão.
Cada item tem "t" (título curtíssimo, até 6 palavras) e "d" (1 a 2 frases concretas, com cliente, conteúdo e data).
Responda só com JSON:
{"resumo":"1 frase curta",
 "pessoas":[{"pessoa":"Let","itens":[{"t":"","d":""}]},{"pessoa":"Leo","itens":[]},{"pessoa":"Mony","itens":[]},{"pessoa":"Flávia","itens":[]}],
 "clientes":[{"cliente":"nome igual ao de cima","situacao":"ok|atencao|critico","t":"","d":""}],
 "alertas":[{"t":"","d":""}]}
No máximo 3 itens por pessoa e 3 alertas.`;
}
async function runAI(){
  if (aiBusy) return;
  if (!ALL.length) { aiMsg = 'Espere as planilhas carregarem.'; renderAI(); return; }
  aiBusy = true; aiMsg = 'Analisando…'; renderAI();
  try {
    const j = await api('ai', {prompt: aiInput()}, true);
    AI = j.ai; aiMsg = '';
  } catch (e) {
    aiMsg = 'Não foi possível gerar a análise: ' + (e?.message || 'erro');
  }
  aiBusy = false; buildOverview();
}
const asItem = x => typeof x === 'string' ? {t: x, d: ''} : (x || {});
function renderAI(){
  const r = AI?.result;
  const when = AI ? new Date(AI.at).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}) : '';
  const meta = `<div class="ai-meta">${aiMsg ? esc(aiMsg) : when ? 'IA · ' + when : 'Clique em Atualizar para a IA ler as planilhas.'}
    ${PW ? `<button class="btn-sm" data-act="ai" ${aiBusy?'disabled':''} style="min-height:26px;padding:2px 10px">Gerar agora</button>` : ''}</div>`;
  const alerts = (Array.isArray(r?.alertas) ? r.alertas : []).map(asItem).filter(a => a.t).slice(0,3)
    .map(a => `<li class="alert">${tip(esc(a.t), a.d)}</li>`).join('');
  const first = `<div class="ai-cell"><h3>Resumo</h3><div class="ai-sum">${r?.resumo ? esc(r.resumo) : '<span class="muted">Sem análise ainda.</span>'}</div>${alerts ? `<ul style="margin-top:8px">${alerts}</ul>` : ''}${meta}</div>`;
  const people = TEAM.map((name, i) => {
    const p = (Array.isArray(r?.pessoas) ? r.pessoas : []).find(x => norm(x?.pessoa) === norm(name));
    const items = (p ? (p.itens || p.prioridades || []) : []).map(asItem).filter(x => x.t).slice(0,3);
    const open = TASKS.filter(t => t.status !== 'done' && t.owner === name).length;
    return `<div class="ai-cell"><h3>${esc(name)} <span class="count" title="atividades abertas">${open}</span></h3><ul>${items.map(x => `<li>${tip(esc(x.t), x.d, i >= 2 ? 'r' : '')}</li>`).join('') || '<li class="faint">—</li>'}</ul></div>`;
  }).join('');
  $('ai-box').innerHTML = first + people;
}
