// ── Configuração ─────────────────────────────────────────────
const DRIVE = 'Google Drive', TOOL = 'download_file_content';
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const TEAM = ['Let','Leo','Mony','Flávia'];
const SOURCES = [
  {key:'lakehouse', name:'Lakehouse',    id:'1gQwguAaoWHvysL45ADFpQHA8HOrQKJPDKZI5zEM-Vgw', am:'Flávia', target:12, gids:{'Content Calendar':662547125}},
  {key:'miguel',    name:'Agent Miguel', id:'1eXdX3R5JIUSeSHKSTHndcmPc_ZkyoZ0xaQRdVRlpwc0', am:'Flávia', target:10, gids:{'Content Calendar':662547125}},
  {key:'onpod',     name:'OnPod',        id:'1SKFYWUTu0Nfb_UjbLkeZECe4f9RY6fEfCk5clwm1Bwo', am:'Flávia', target:20, gids:{'Content Calendar':662547125}},
  {key:'wewrapit',  name:'We Wrap It',   id:'18l_NrviZr5pYhxmBrDRpHwybiLl8zinbhvCeblHvJuQ', am:'Mony',   target:20, gids:{'Content Calendar':1620537073}},
  {key:'mbtax',     name:'MB Tax',       id:'1I9xdCfxnUId7vKHYd9g20v1WB2w7VSgEtAXromoXb-I', am:'Mony',   target:20, gids:{'Content Calendar':1022550211,'Testes':317999945}},
  {key:'dzap',      name:'DZAP',         id:'1YCDYq4UiXwUdc8uDaYNzr6uBEZ8mJYEegdG81Rhz56Y', am:'Mony',   target:0,  gids:{'Criação de conteúdo':662547125,'Testes':317999945}},
  {key:'pritcf',    name:'Pri TCF',      id:'1RJ6za9NRHmjwsFF7RNRVO7mjuAmOAFSG2oGrNTrXrik', am:'Mony',   target:0,  gids:{'Criação de conteúdo':1997315328,'Testes':317999945}},
  {key:'rcs',       name:'RCS',          id:'1v9J5Gk_606DWr4u_NvEMRd-TSh17rZ_I9QQJQY2dNxY', am:'Let',    target:0,  gids:{}},
  {key:'luielts',   name:'Lu IELTS',     id:'1jiGkY24wmwKKqmM4b8NCAFjvEA_X4sWcj8KycRi6VMU', am:'',       target:0,  gids:{'Criação de conteúdo':662547125}, off:true},
];
SOURCES.forEach(s => s.color = '#57606a');
SOURCES.push({key:'leticia', name:'Leticia', am:'Let', target:0, gids:{}, off:true});
const OTHER_CLIENTS = ['Hacene','LeticiainOttawa','Leticiaamsantos','Geral'];
// filled by setContracts (js/contratos.js) from the "Contratos" tab: {key: {d0, n, monthly, paid, prep, cyc, cycles, ...}}
const CONTRACTS = {};

// etapas de produção: uma escala única para todos os clientes
const STAGES = [
  // same colours as the dropdown chips in the team's sheets (green = posted, the good end)
  {k:'idea',      l:'Idea',           c:'#e8eaed', s:'#80868b', g:'Pre-production'},
  {k:'script',    l:'Script',         c:'#ffe5a0', s:'#b38600', g:'Pre-production'},
  {k:'torecord',  l:'To record',      c:'#c6dbe1', s:'#215a6c', g:'Pre-production'},
  {k:'recorded',  l:'Recorded',       c:'#0a53a8', s:'#0a53a8', g:'Production'},
  {k:'editing',   l:'Editing',        c:'#7be04f', s:'#2e7d18', g:'Production'},
  {k:'edited',    l:'Internal review',c:'#e6cff2', s:'#5a3286', g:'Approval'},
  {k:'client',    l:'With the client',c:'#bfe1f6', s:'#0a53a8', g:'Approval'},
  {k:'approved',  l:'Approved',       c:'#d4edbc', s:'#11734b', g:'Approval'},
  {k:'scheduled', l:'Scheduled',      c:'#215a6c', s:'#215a6c', g:'Publishing'},
  {k:'posted',    l:'Posted',         c:'#11734b', s:'#11734b', g:'Publishing'},
];
const STAGE = Object.fromEntries(STAGES.map((x,i) => [x.k, {...x, i}]));
STAGE.none = {k:'none', l:'Planned', c:'none', s:'#8c959f', i:-1};

const TODAY = new Date(); TODAY.setHours(0,0,0,0);
const ls = {
  get(k,d){ try{ const v=localStorage.getItem(k); return v==null?d:JSON.parse(v);}catch{return d;} },
  set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch{} }
};
const ymd = d => d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const defaultSince = () => ymd(new Date(TODAY.getFullYear(), TODAY.getMonth()-1, 1));
let enabled = ls.get('rcs_cc_enabled', null) || Object.fromEntries(SOURCES.map(s=>[s.key,!s.off]));
let since = ls.get('rcs_cc_since', defaultSince());
const STATE = {}; SOURCES.forEach(s => STATE[s.key] = {state:'idle', rows:[]});
// "View as" (admin only, js/admin.js): role = 'all' | 'manager' | 'editor' | 'client', who = name or client key.
// Only a preview of what each profile will see; the shared team password still opens everything.
let VIEW = {role:'all', who:''};
const inView = s => VIEW.role === 'manager' ? s.am === VIEW.who : VIEW.role === 'client' ? s.key === VIEW.who : true;
const shown = s => enabled[s.key] && inView(s);

// ── Utilidades ───────────────────────────────────────────────
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => { const s=String(u||'').trim(); return /^https:\/\//i.test(s) ? s : ''; };
const norm = s => String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/\s+/g,' ').trim();
const $ = id => document.getElementById(id);
const DAY = 86400000;
function parseDate(val){
  if (!val && val !== 0) return null;
  if (val instanceof Date) { const d=new Date(val.getFullYear(),val.getMonth(),val.getDate()); return isNaN(d)?null:d; }
  const s = String(val).trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return new Date(y, +m[2]-1, +m[1]); }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2]-1, +m[3]);
  if (/^\d{5}(\.\d+)?$/.test(s)) { const d=new Date(Math.round((parseFloat(s)-25569)*DAY)); return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()); }
  return null;
}
const fmtDate = d => d ? d.toLocaleDateString('en-US',{month:'short',day:'numeric'}) : '—';
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({1:'st',2:'nd',3:'rd'}[n % 10] || 'th'));
const daysFromToday = d => d ? Math.round((d - TODAY) / DAY) : null;
const addDays = (d,n) => new Date(d.getFullYear(), d.getMonth(), d.getDate()+n);
const dkey = d => Math.round(d.getTime()/DAY);

function normalizeStatus(raw){
  const s = norm(raw);
  if (!s) return 'none';
  if (/cancel/.test(s)) return 'canceled';
  if (/post(ado|ed)|publica|publish|no ar/.test(s)) return 'posted';
  if (/agend|schedul/.test(s)) return 'scheduled';
  if (/aprovad|approved/.test(s)) return 'approved';
  if (/change|ajuste|alterac|revis|refaz|reprova/.test(s)) return 'editing';
  if (/edited|editado|pronto|ready|entregue|delivered/.test(s)) return 'edited';
  if (/editing|editando|em edic|in progress|andamento/.test(s)) return 'editing';
  if (/to edit|a editar|recorded|gravad|bruto/.test(s)) return 'recorded';
  if (/roteiro|script|pre[- ]?prod|to record|gravar|escrev/.test(s)) return 'script';
  return 'none';
}
const isDone = r => r._ns === 'posted' || r._ns === 'scheduled';
// "Canceled - sold" (roadmap step 5): canceled but the client pays for it, so it counts in the cycle like a post
const isSold = r => r._ns === 'canceled' && statusEn(r.status) === 'Canceled - sold';
const inCycle = r => r._ns === 'posted' || isSold(r);
const hasRaw = r => { const v = norm(r.raw); return !!(r.rawLink || (v && !['nao','no','❌','-'].includes(v))); };
const isBlocked = r => !isDone(r) && ['idea','script','torecord','none'].includes(r._ns) && !hasRaw(r) && !!r._date && daysFromToday(r._date) <= 10;
const noEditor = r => ['recorded','editing'].includes(r._ns) && !String(r.editor||'').trim();
const isLate = r => !isDone(r) && r._date && r._date < TODAY;
function urgencyOf(r){
  if (isDone(r)) return 'posted';
  if (!r._date) return 'no-date';
  const diff = daysFromToday(r._date);
  return diff < 0 ? 'overdue' : diff <= 2 ? 'crit' : diff <= 5 ? 'soon' : 'ok';
}
const urgencyClass = u => ({overdue:'urg-overdue',crit:'urg-crit',soon:'urg-soon'}[u] || '');
function urgencyBadge(r){
  if (isDone(r)) return '';
  if (!r._date) return `<span class="badge b-gray">Backlog</span>`;
  const diff = daysFromToday(r._date);
  if (diff < 0) return `<span class="badge b-red">${Math.abs(diff)}d late</span>`;
  if (diff === 0) return `<span class="badge b-orange">Today</span>`;
  if (diff === 1) return `<span class="badge b-orange">Tomorrow</span>`;
  return `<span class="badge ${diff<=2?'b-orange':diff<=5?'b-yellow':'b-gray'}">${diff}d</span>`;
}
function stageDot(ns, dashed){
  const st = STAGE[ns] || STAGE.none;
  return `<span class="dot" style="background:${dashed||st.c==='none'?'transparent':st.c};border-color:${st.s};${dashed?'border-style:dashed':''}"></span>`;
}
// Sheet status in the dashboard's English list (same rules as statusEn on the server). Editor-named statuses fall into the generic one.
const STATUS_EN = ['Idea','Need to create script','Script - for approval','To record','Recorded','To edit','Edited','Approved - RCS','Change','Approved','Scheduled','Posted','Posted Trials','Not posted','Canceled','Canceled - sold','Canceled - lost','Not approved - Re make'];
const STATUS_RULES = [[/^nao aprovado/,'Not approved - Re make'],[/^nao postado/,'Not posted'],[/^postado trials/,'Posted Trials'],[/^postado/,'Posted'],[/^agendado/,'Scheduled'],
  [/^cancelado - vendido/,'Canceled - sold'],[/^cancelado - perdido/,'Canceled - lost'],[/^cancelado/,'Canceled'],[/alteracao/,'Change'],[/^aprovado - rcs/,'Approved - RCS'],[/^aprovado - a gravar/,'To record'],[/editado e aprovado/,'Approved'],[/^aprovado$/,'Approved'],
  [/roteiro - a aprovar|script\/post pronto/,'Script - for approval'],[/^precisa criar|^blog criado/,'Need to create script'],[/^ideia/,'Idea'],[/editou|editado/,'Edited'],[/editar|em edicao/,'To edit'],[/gravado/,'Recorded'],
  [/^ajuste/,'Change'],[/^a gravar/,'To record'],[/enviado ao cliente/,'Approved - RCS'],[/aprovado pelo cliente/,'Approved']];
function statusEn(raw){
  const s = norm(raw); if (!s) return '';
  const same = STATUS_EN.find(x => x.toLowerCase() === s); if (same) return same;
  const hit = STATUS_RULES.find(([re]) => re.test(s)); return hit ? hit[1] : String(raw).trim();
}
const statusBadge = r => { const en = statusEn(r.status); return `<span class="badge b-gray" title="${esc(r.status && r.status !== en ? 'In the sheet: ' + r.status : r.status)}">${stageDot(r._ns, !r._date && !isDone(r))}${esc(en || STAGE[r._ns]?.l || '—')}</span>`; };
const byDate = (a,b) => (a._date||new Date(2099,0,1)) - (b._date||new Date(2099,0,1));
const srcOf = key => SOURCES.find(s => s.key === key);
const clientLabel = c => c === 'Geral' ? 'General' : c;   // stored value stays 'Geral'
const pill = name => `<span class="c-pill">${esc(clientLabel(name))}</span>`;
const clientPill = r => pill(r._client);
const titleOf = r => String(r.title || r.category || (r.script ? String(r.script).slice(0,70)+'…' : '(untitled)'));
function rowUrl(r){
  const s = srcOf(r._key); if (!s) return '';
  const gid = s.gid;
  return `https://docs.google.com/spreadsheets/d/${s.id}/edit` + (gid != null ? `#gid=${gid}&range=A${r._row}` : '');
}
const titleCell = r => `<a class="row-link" href="${esc(rowUrl(r))}" target="_blank" rel="noopener" title="Open in the sheet">${esc(titleOf(r))}</a>`;
const linkCell = (u, label='Open') => { const s=safeUrl(u); return s ? `<a href="${esc(s)}" target="_blank" rel="noopener">${label}</a>` : '<span class="faint">—</span>'; };
// ── Pendências por etapa e conferência da planilha ─────────
// Editor só responde pelo que está em Gravado/Em edição. Depois disso o vídeo já foi entregue.
const EDIT_STAGES = ['recorded','editing'];
const AFTER_EDIT = ['edited','client','approved','scheduled','posted'];
const hasEditor = r => !!String(r.editor||'').trim();
const editorDue = r => r._deliv || r._date;
const editorLate = r => EDIT_STAGES.includes(r._ns) && !!editorDue(r) && editorDue(r) < TODAY;
const editorSoon = r => EDIT_STAGES.includes(r._ns) && !!editorDue(r) && daysFromToday(editorDue(r)) >= 0 && daysFromToday(editorDue(r)) <= 2;
// O painel só aponta o que a planilha diz (ou deixa de dizer); não adivinha.
function rowIssues(r){
  const out = [];
  // só onde a equipe já usa a coluna, e só no que é recente (não cobra histórico antigo)
  const recent = r._ns !== 'posted' || (r._date && daysFromToday(r._date) >= -30);
  if (srcOf(r._key)?.usesDelivered && recent && hasEditor(r) && AFTER_EDIT.includes(r._ns) && !r._delivered)
    out.push({k:'delivered', who: who(r.editor), t:`Fill in "Date it was delivered" (${String(r.editor).trim()})`});
  if (r._ns === 'posted' && r._date && r._date > TODAY) out.push({k:'posted-future', t:'Marked as posted, but the posting date is in the future'});
  return out;
}
// prazo do editor: data de entrega (ou postagem, se não houver)
function editorBadge(r){
  const d = editorDue(r); if (!d) return `<span class="badge b-gray">No deadline</span>`;
  const diff = daysFromToday(d);
  if (diff < 0) return `<span class="badge b-red">${Math.abs(diff)}d late</span>`;
  if (diff === 0) return `<span class="badge b-orange">Today</span>`;
  return `<span class="badge ${diff<=2?'b-orange':diff<=5?'b-yellow':'b-gray'}">${diff}d</span>`;
}
const fillBadge = () => `<span class="badge b-yellow">Fill in date</span>`;
const issueBadge = r => { const i = rowIssues(r); return i.length ? `<span class="badge b-yellow tip" tabindex="0" data-tip="${esc(i.map(x => x.t).join(' · '))}">Check the sheet</span>` : ''; };
// Roteiros escritos nos documentos da pasta "Script Docs" que ainda não aparecem na planilha
const DOC_FILL = '#fef3c7', DOC_STROKE = '#a16207';
const STOPW = new Set('the and for you your with that this what how why are from into have has not was were will can our out about when who does more most than then they them their its e o a os as de da do das dos em um uma para por com que como mais seu sua seus suas nao sim'.split(' '));
function titleTokens(t){
  const s = norm(String(t||'').replace(/^\s*s\s*\d+\s*[_\-:.)]+\s*/i, '')).replace(/[^a-z0-9]+/g, ' ');
  return new Set(s.split(' ').filter(w => (w.length > 2 || /\d/.test(w)) && !STOPW.has(w)));
}
const sheetNumber = t => { const m = String(t||'').match(/^\s*s\s*(\d+)\s*[_\-:.)]/i); return m ? +m[1] : null; };
// A planilha numera os vídeos como o documento numera os roteiros (S6_… = Script 6). O número decide;
// sem número na planilha, compara as palavras do título.
function sameScript(rowTitle, sc){
  const sn = sheetNumber(rowTitle); if (sn != null) return sn === sc.n;
  const A = titleTokens(rowTitle), B = titleTokens(sc.title); if (!A.size || !B.size) return false;
  const numA = [...A].filter(w => /^\d+$/.test(w)).sort().join(), numB = [...B].filter(w => /^\d+$/.test(w)).sort().join();
  if (numA && numB && numA !== numB) return false;            // "parte 1" × "parte 2"
  let common = 0; A.forEach(w => { if (B.has(w)) common++; });
  const overlap = common / Math.min(A.size, B.size);
  return overlap >= .75;
}
function scriptsOutOfSheet(key){
  const s = srcOf(key); const sd = s?.scripts; if (!sd?.docs?.length) return [];
  const titles = ALL.filter(r => r._key === key).map(r => [r.title, r.category, r.raw].filter(Boolean).join(' '));
  const out = [];
  sd.docs.forEach(doc => (doc.scripts || []).forEach(sc => { if (!titles.some(t => sameScript(t, sc))) out.push({...sc, doc}); }));
  return out;
}
const tip = (text, detail, cls='') => detail ? `<span class="tip ${cls}" tabindex="0" data-tip="${esc(detail)}">${text}</span>` : text;
