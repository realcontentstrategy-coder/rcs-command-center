// ── Modo de teste local (dados falsos) ───────────────────────
// Carregado só em localhost (ver o <head> do index.html). Nunca roda no GitHub Pages.
// Responde às mesmas ações do servidor (apps-script/*.gs), no mesmo formato, sem tocar nas planilhas reais.
// A regra do painel vale aqui também: nada de dinheiro nos dados falsos.
// Opções na URL: ?mock=0 usa o servidor real · ?seed=7 muda os dados sorteados · ?lento=1 simula ~3 s de espera
(function () {
  const Q = new URLSearchParams(location.search);
  const SEED = Number(Q.get('seed')) || 1;
  const SLOW = Q.get('lento') === '1';
  const TASKS_KEY = 'rcs_mock_tasks_v1';

  // entra direto no painel (a senha do modo de teste não é a senha real da equipe)
  try { if (!JSON.parse(localStorage.getItem('rcs_cc_pw') || '""')) localStorage.setItem('rcs_cc_pw', '"teste-local"'); } catch {}

  // sorteio repetível: os mesmos dados a cada recarga, para comparar antes × depois
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

  // mesmas chaves e metas do SOURCES/CONTRACTS do index.html; o conteúdo das linhas é inventado
  const CLIENTS = [
    { key: 'lakehouse', name: 'Lakehouse', target: 12, d0: '2026-09-01' },
    { key: 'miguel', name: 'Theagentmiguel', target: 10, d0: '2026-09-02' },
    { key: 'onpod', name: 'OnPod', target: 20, d0: '2026-09-26' },
    { key: 'wewrapit', name: 'WeWrapIt', target: 20, d0: '2026-10-05' },
    { key: 'mbtax', name: 'MB Tax', target: 20 },
    { key: 'dzap', name: 'DZAP', target: 0 },
    { key: 'pritcf', name: 'Pri TCF', target: 0 },
    { key: 'rcs', name: 'RCS', target: 0 },
    { key: 'luielts', name: 'Lu IELTS', target: 0 },
    { key: 'leticia', name: 'Leticia', target: 0 },
  ];
  const STATUS_TEXT = {
    postado: ['Postado', 'Posted'], agendado: ['Agendado', 'Scheduled'], aprovado: ['Aprovado pelo cliente', 'Approved'],
    aguardando_cliente: ['Enviado ao cliente', 'Waiting client'], revisao_interna: ['Editado', 'Edited'], em_edicao: ['Em edição', 'Ajustes'],
    filmado: ['Gravado', 'To edit'], a_gravar: ['A gravar', 'To record'], roteiro: ['Roteiro', 'Script'], ideia: ['Ideia', 'Banco de ideias'],
    outros: ['Cancelado'],
  };
  const EDITORS = ['Editor Teste A', 'Editor Teste B', 'Editor Teste C', 'Teste A Sobrenome'];   // the last one is the same person as A written another way (People joins them)
  const TOPICS = ['3 erros comuns', 'Bastidores da semana', 'Pergunta do seguidor', 'Antes e depois', 'Mito ou verdade', 'Dica rápida',
    'Tour pelo espaço', 'Tendência do mês', 'Passo a passo', 'Depoimento (fictício)', 'Lista de checagem', 'Resposta a comentário'];
  const CATEGORIES = { ideia: '', roteiro: '', a_gravar: '', filmado: '', em_edicao: '', revisao_interna: '', aguardando_cliente: '', aprovado: '', agendado: '', postado: '', outros: '' };

  function clientRows(c, r) {
    const pick = a => a[Math.floor(r() * a.length)];
    const rows = []; let n = 0;
    const push = (cat, date, opts = {}) => {
      n++;
      const filmed = ['filmado', 'em_edicao', 'revisao_interna', 'aguardando_cliente', 'aprovado', 'agendado', 'postado'].includes(cat);
      rows.push({
        row: n + 1, date: date ? ymd(date) : '', delivery: date && !['postado', 'agendado'].includes(cat) ? ymd(add(date, -3)) : '',
        delivered: date && filmed && !['filmado', 'em_edicao'].includes(cat) && !opts.noDelivered ? ymd(add(date, -4)) : '',
        statusRaw: pick(STATUS_TEXT[cat]), status: cat,
        title: (n <= 3 ? `S${n}_` : '') + `[teste] ${pick(TOPICS)} #${String(n).padStart(2, '0')}`, category: pick(['Reels', 'Carrossel', 'Story']),
        editor: filmed && !opts.noEditor ? pick(EDITORS) : '',
        raw: filmed ? 'sim' : '', rawLink: filmed ? 'https://example.com/bruto/' + c.key + '-' + n : '',
        editedLink: ['revisao_interna', 'aguardando_cliente', 'aprovado', 'agendado', 'postado'].includes(cat) ? 'https://example.com/editado/' + c.key + '-' + n : '',
        igLink: cat === 'postado' ? 'https://example.com/post/' + c.key + '-' + n : '',
      });
    };
    // postados: um ciclo completo e o seguinte pela metade (para testar o seletor de ciclo)
    const nPosted = c.target ? c.target + Math.floor(c.target * (0.4 + r() * 0.4)) : 6 + Math.floor(r() * 6);
    const start = c.d0 ? add(new Date(c.d0 + 'T00:00'), 28) : add(today, -70);
    const span = Math.max(10, Math.round((add(today, -2) - start) / 86400000));
    for (let i = 0; i < nPosted; i++) push('postado', add(start, Math.round(i * span / nPosted)));
    // fila em andamento: etapas mais adiantadas com datas mais próximas, algumas já atrasadas
    const pipeline = [['agendado', 1, 4], ['aprovado', -1, 6], ['aguardando_cliente', -4, 8], ['revisao_interna', -3, 10], ['em_edicao', -6, 12],
      ['filmado', -2, 14], ['a_gravar', 2, 16], ['roteiro', 6, 22], ['ideia', 10, 28]];
    pipeline.forEach(([cat, from, to]) => {
      const k = 1 + Math.floor(r() * 2);
      for (let i = 0; i < k; i++) push(cat, add(today, from + Math.floor(r() * (to - from + 1))), { noEditor: cat === 'filmado' && i === 0, noDelivered: cat === 'aguardando_cliente' && i === 0 });
    });
    // backlog sem data e um cancelado (que o painel deve esconder)
    push('ideia', null); push('roteiro', null); push('outros', add(today, 3));
    return rows;
  }

  const SCRIPT_IDEAS = ['Como escolher o primeiro tema', 'O que ninguém conta sobre o processo', 'Rotina de uma semana real', 'Perguntas que chegam toda semana',
    'Comparando duas opções lado a lado', 'O erro que mais atrasa resultados'];
  function scripts(c, r) {
    if (c.key === 'dzap') return { folder: null, parent: 'Documents', docs: [] };            // cliente sem pasta de roteiros
    if (c.key === 'rcs') return { folder: null, docs: [], error: 'sem permissão (teste)' };  // erro de leitura
    const folder = { name: 'Script Docs (teste)', url: 'https://example.com/pasta/' + c.key };
    const n0 = 1 + Math.floor(r() * 3);
    const doc = (mes, list) => ({ id: c.key + mes, name: `RCS_Scripts_${c.name}_${mes}_2026 (teste)`, url: 'https://example.com/doc/' + c.key + mes, updated: new Date().toISOString(), scripts: list });
    const inSheet = TOPICS.slice(0, 4).map((t, i) => ({ n: i + 1, title: t, mark: '✅' }));
    const outSheet = SCRIPT_IDEAS.slice(0, n0 + 2).map((t, i) => ({ n: 20 + i, title: t, mark: i === 0 ? '➡️' : '' }));
    return { folder, docs: [doc('November', inSheet), doc('December', outSheet)] };
  }

  function data() {
    const clients = CLIENTS.map((c, i) => ({
      key: c.key, name: c.name, spreadsheetId: 'teste', sheetName: 'Content Calendar (teste)', gid: 0,
      hasDelivered: ['lakehouse', 'miguel', 'onpod'].includes(c.key),
      rows: clientRows(c, rng(SEED * 1000 + i)), scripts: scripts(c, rng(SEED * 7000 + i)), error: null,
    }));
    // same shape as Espera.gs: {key: {row: {status, since, est}}}; fake "since" = 0 to 9 days ago
    const waiting = {}, wr = rng(SEED * 31), day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
    clients.forEach(c => c.rows.forEach(r => { const st = typeof statusEn === 'function' ? statusEn(r.statusRaw) : r.statusRaw;
      if (['Edited', 'Approved - RCS', 'Change', 'Not approved - Re make'].includes(st)) (waiting[c.key] = waiting[c.key] || {})[r.row] = { status: st, since: day(Math.floor(wr() * 10)), est: wr() < .3 }; }));
    return { at: new Date().toISOString(), categories: CATEGORIES, statusMapUrl: 'https://example.com/mapa-de-status', clients, waiting };
  }

  // atividades: ficam no localStorage deste navegador, separadas das reais
  const TASK_COLS = ['id', 'text', 'owner', 'client', 'due', 'status', 'created', 'meeting', 'done_at', 'updated', 'kind', 'desc', 'prio', 'area', 'start'];
  function seedTasks() {
    const now = Date.now();
    const t = (i, text, owner, client, due, status) => ({ id: 'm' + i, text, owner, client, due: due == null ? '' : ymd(add(today, due)), status,
      created: String(now - i * 3600e3), meeting: '', done_at: status === 'done' ? String(now) : '', updated: String(now) });
    return [
      t(1, '[teste] Cobrar brutos da semana', 'Mony', 'MB Tax', -1, 'todo'),
      { ...t(2, '[teste] Revisar roteiros do próximo lote', 'Let', 'Lakehouse', 2, 'doing'), desc: '[teste] Conferir os roteiros S13 a S24.\nVer se os ganchos seguem o padrão novo.' },
      t(3, '[teste] Marcar gravação', 'Flávia', 'OnPod', 5, 'todo'),
      t(4, '[teste] Ajustar legenda dos agendados', 'Leo', 'We Wrap It', null, 'todo'),
      t(5, '[teste] Enviar vídeos para aprovação', 'Flávia', 'Agent Miguel', 0, 'done'),
      { ...t(6, '[teste] Definir com o time o que significa o status X', 'Leo', 'Geral', null, 'todo'), kind: 'melhoria', area: 'process' },
      { ...t(7, '[teste] Montar proposta da pesquisa de marca', 'Leo', 'Geral', 9, 'doing'), area: 'sales', start: ymd(add(today, -3)) },
      { ...t(8, '[teste] Organizar pastas Scripts Docs', 'Mony', 'Geral', 4, 'todo'), area: 'process', start: ymd(add(today, 1)) },
    ];
  }
  // fake people (same shape as Pessoas.gs); editors of the fake data are left out so the "names without a person" list has work
  const PEOPLE_KEY = 'rcs_mock_people_v1';
  const loadPeople = () => { try { const v = JSON.parse(localStorage.getItem(PEOPLE_KEY)); if (Array.isArray(v)) return v; } catch {}
    const p = (id, name, short, role, clients) => ({ id, name, short, role, clients, aliases: [], email: '', active: true, notes: '', updated: '' });
    return [p('p_leo','Leo','Leo','admin',[]), p('p_let','Letícia','Let','admin',['rcs']), p('p_mony','Mony','Mony','manager',['wewrapit','mbtax','dzap','pritcf']), p('p_flavia','Flávia','Flávia','manager',['lakehouse','miguel','onpod'])]; };
  // the upload goes to Drive with XMLHttpRequest: in test mode, "mock-upload://" addresses answer like Drive does
  const RealXHR = window.XMLHttpRequest;
  window.XMLHttpRequest = function () {
    const x = new RealXHR(); let fake = false, total = 0;
    const open = x.open.bind(x), send = x.send.bind(x), setH = x.setRequestHeader.bind(x);
    const ret = { upload: {}, status: 0, responseText: '' };
    ret.open = (m, url) => { fake = String(url).startsWith('mock-upload://'); if (!fake) open(m, url); };
    ret.setRequestHeader = (k, v) => { if (fake) { const m = /\/(\d+)$/.exec(v); if (k === 'Content-Range' && m) total = { range: v, size: +m[1] }; } else setH(k, v); };
    ret.send = body => {
      if (!fake) { x.upload.onprogress = e => ret.upload.onprogress && ret.upload.onprogress(e); x.onload = () => { ret.status = x.status; ret.responseText = x.responseText; ret.onload && ret.onload(); }; x.onerror = () => ret.onerror && ret.onerror(); send(body); return; }
      setTimeout(() => { ret.upload.onprogress && ret.upload.onprogress({ loaded: body.size }); const end = +/-(\d+)\//.exec(total.range)[1];
        ret.status = end + 1 >= total.size ? 200 : 308; ret.responseText = ret.status === 200 ? JSON.stringify({ id: 'mockfile' + Date.now() }) : ''; ret.onload && ret.onload(); }, 120);
    };
    return ret;
  };
  // fake onboarding (same shapes as Onboarding.gs): a few questions in three sections, one "admin only"
  const ONB_KEY = 'rcs_mock_onb_v1';
  const onbLoad = () => { try { const v = JSON.parse(localStorage.getItem(ONB_KEY)); if (v && v.questions) return v; } catch {}
    const q = (id, section, order, text, type, options, admin) => ({ id, section, order, text, type, options: options || [], admin: !!admin, active: true });
    return { questions: [q('q01','General Company Information',1,'Company name','short'), q('q02','General Company Information',2,'Main contact person','short'),
      q('q10','General Company Information',3,'Does your business operate locally, nationally, or internationally?','single',['Locally','Nationally','Internationally']),
      q('q16','Brand and Positioning',4,'How do you want your brand to be perceived?','multi',['Professional','Premium','Modern','Friendly']),
      q('q17','Brand and Positioning',5,'How would you describe your ideal tone of voice?','long'),
      q('q57','Marketing and Sales History',6,'(test) A question only admins see the answer to','long',[],true),
      q('q61','Marketing and Sales History',7,'What does your current sales process look like?','long')], answers: {}, links: [], checks: {} }; };
  const onbSave = o => localStorage.setItem(ONB_KEY, JSON.stringify(o));
  // fake cycle close dates (same shape as Ciclos.gs)
  const CYCLES_KEY = 'rcs_mock_cycles_v1';
  const loadCycles = () => { try { const v = JSON.parse(localStorage.getItem(CYCLES_KEY)); if (Array.isArray(v)) return v; } catch {} return []; };
  // fake contracts (same shape as Contratos.gs)
  const CONTRACTS_KEY = 'rcs_mock_contracts_v1';
  const loadContracts = () => { try { const v = JSON.parse(localStorage.getItem(CONTRACTS_KEY)); if (Array.isArray(v)) return v; } catch {}
    const c = (client, status, signed, model, size, paid) => ({ id: 'c_' + client, client, status, signed, model, size, prep_days: 28, cycle_days: 30, cycles: null, research: false, posts_by: '', paid: paid || [], end: '', end_reason: '', notes: '' });
    return [c('lakehouse','active','2026-09-01','batch',12), c('miguel','active','2026-09-02','batch',10), c('onpod','active','2026-09-26','batch',20),
      c('wewrapit','active','2026-10-05','monthly',20,['2026-10-05','2026-11-05']), c('mbtax','active','','batch',20), c('pritcf','ending','','batch',null), c('dzap','ended','','batch',null)]; };
  const loadTasks = () => { try { const v = JSON.parse(localStorage.getItem(TASKS_KEY)); if (Array.isArray(v)) return v; } catch {} const s = seedTasks(); saveTasks(s); return s; };
  const saveTasks = list => localStorage.setItem(TASKS_KEY, JSON.stringify(list));
  function clean(t) {
    const out = {};
    ['text', 'owner', 'client', 'due', 'status', 'meeting', 'kind', 'area', 'start'].forEach(k => { if (t[k] != null) out[k] = String(t[k]).slice(0, 400); });
    if (t.desc != null) out.desc = String(t.desc).slice(0, 5000);
    if (t.prio != null) out.prio = /^-?\d+(\.\d+)?$/.test(String(t.prio)) ? String(t.prio) : '';
    if (out.status && !['todo', 'doing', 'done'].includes(out.status)) out.status = 'todo';
    if (out.due && !/^\d{4}-\d{2}-\d{2}$/.test(out.due)) out.due = '';
    return out;
  }

  const AI_KEY = 'rcs_mock_ai_v1';
  let aiState = (() => { try { return JSON.parse(localStorage.getItem(AI_KEY)); } catch { return null; } })();
  function fakeAI() {
    const item = (t, d) => ({ t: '[teste] ' + t, d });
    return { at: Date.now(), result: {
      resumo: '[teste] Análise de exemplo gerada pelo modo local, sem IA de verdade.',
      pessoas: [
        { pessoa: 'Let', itens: [item('Aprovar revisões internas', 'Há vídeos parados em revisão interna em dois clientes.')] },
        { pessoa: 'Leo', itens: [item('Conferir agendados', 'Os agendados desta semana estão sem legenda final.')] },
        { pessoa: 'Mony', itens: [item('Cobrar brutos', 'MB Tax tem itens próximos sem bruto.'), item('Fechar ciclo', 'We Wrap It perto de completar o lote.')] },
        { pessoa: 'Flávia', itens: [item('Destravar aprovação', 'OnPod tem vídeos com o cliente há mais de 3 dias.')] },
      ],
      clientes: [
        { cliente: 'Lakehouse', situacao: 'ok', t: '[teste] Em dia', d: 'Ciclo dentro do previsto.' },
        { cliente: 'OnPod', situacao: 'atencao', t: '[teste] Aprovação lenta', d: 'Itens com o cliente acumulando.' },
        { cliente: 'MB Tax', situacao: 'critico', t: '[teste] Atrasos', d: 'Três itens atrasados nesta semana.' },
      ],
      alertas: [item('Editor sem fila definida', 'Um vídeo gravado está sem editor.')],
    } };
  }

  const CALS = {}; const calOf = key => CALS[key] || (CALS[key] = fakeCalendar(key));   // kept in memory so edits stick until reload
  // Fake content calendar for the Calendar tab (same shape as readCalendar on the server)
  function fakeCalendar(key) {
    const ST = ['Idea', 'Need to create script', 'Script - for approval', 'To record', 'Recorded', 'To edit', 'Edited', 'Approved - RCS', 'Change', 'Approved', 'Scheduled', 'Posted', 'Posted Trials', 'Not posted', 'Canceled', 'Not approved - Re make'];
    const cols = [['posting','Posting Date','date'],['category','Category','text'],['paid','Editor Paym.','date'],['delivery','Delivery Date','date'],['delivered','Date it was delivered','date'],
      ['type','Type of post','text'],['status','Status','status'],['editor','Editor','list'],['strategy','Strategy','list'],['script','Script','long'],['freebie','Freebie/Link','list'],
      ['captions','Captions','long'],['raw','Raw','link'],['edited','Edited','link'],['ig','IG Link','link'],['refs','References','long']].map(([k, label, type]) => ({ k, label, type }));
    const eds = ['Gabi', 'Marcelle', 'Daniel'];
    const rows = Array.from({ length: 28 }, (_, i) => {
      const st = i < 14 ? 'Posted' : ST[(i * 3) % 11];
      const post = i < 24 ? ymd(add(today, i * 3 - 42)) : '';
      const v = { posting: post, category: i % 4 ? 'Reels' : 'Carrossel', paid: i < 10 ? ymd(add(today, -20)) : '', delivery: post ? ymd(add(today, i * 3 - 45)) : '',
        delivered: i < 16 ? ymd(add(today, i * 3 - 46)) : '', type: `[test] S${i + 1}_ Example video ${i + 1}`, status: st, statusRaw: i === 20 ? 'Gabi Editar' : st,
        editor: eds[i % 3], strategy: 'Só engajar', script: `[test] Hook ${i + 1}: example script text.\nSecond line of the script.`, freebie: i % 5 ? '' : 'PDF',
        captions: i % 2 ? `[test] Caption ${i + 1} #example` : '', raw: i < 18 ? 'raw' : '', edited: i < 15 ? 'edit' : '', ig: i < 14 ? 'https://www.instagram.com/' : '', refs: '' };
      const l = {}; if (v.raw) l.raw = 'https://drive.google.com/'; if (v.edited) l.edited = 'https://drive.google.com/'; if (v.ig) l.ig = v.ig;
      return { row: i + 3, v, l };
    });
    return { key, tab: 'Content Calendar', gid: 0, url: '', since: '2026-08-01', cols, missing: ['Link freebie'], status: ST,
      options: { editor: eds, strategy: ['Só engajar'], freebie: ['PDF', 'Sites'] }, rows, at: Date.now() };
  }

  const wait = ms => new Promise(res => setTimeout(res, SLOW ? ms * 8 : ms));

  // answers go through JSON like the real server, so the panel never shares objects with the fake data
  async function handle(action, p) { const out = await handleRaw(action, p); return out && JSON.parse(JSON.stringify(out)); }
  async function handleRaw(action, p) {
    if (!p.pw && !['form_get', 'form_save', 'portal_get', 'portal_mark', 'portal_review', 'shooter_get', 'shooter_mark', 'upload_start', 'upload_done', 'shooter_upload_start', 'shooter_upload_done'].includes(action)) return { ok: false, code: 'no_password', error: 'Sem senha (modo de teste).' };
    if (p.pw === 'errada') return { ok: false, code: 'bad_password', error: 'Wrong password.' };
    if (['admin_ping', 'payout', 'payout_mark', 'finance', 'finance_config', 'people_admin', 'person_save', 'contracts_admin', 'contract_save', 'cycle_invoice', 'onb_link', 'onb_link_get', 'onb_answers_admin', 'onb_question_save', 'onb_questions_admin', 'brand_admin', 'bible_generate', 'script_rcs_approve', 'shooter_link', 'shooter_link_get', 'shooter_links'].includes(action) && p.apw !== 'admin') return { ok: false, code: 'admin_required', error: 'Admin password required (test mode: admin).' };
    switch (action) {
      case 'admin_ping': await wait(150); return { ok: true, admin: true };
      case 'finance_config': await wait(150); return { ok: true, name: 'Finance (fake)' };
      case 'finance': {
        // fake entries, same shape as Financeiro.gs (random amounts, nothing real)
        await wait(500); const rnd = rng(SEED + 99), rows = [], types = ['SM Manager','Video Editing','Gravação','Custo fixo','Contabilidade','Hiring','Lucro'];
        const cl = ['@mbtax_solutions','onpod','lakehouse','theagentmiguel','wewrapit'];
        for (let m = 4; m <= 12; m++) {
          cl.forEach((c, i) => { if ((m + i) % 3) rows.push({ row: rows.length + 2, desc: '[test] Invoice ' + c + ' ' + m, due: `2026-${String(m).padStart(2,'0')}-05`, cls: 'Receita', type: 'Faturamento mensal', client: c, account: 'Wise PJ', value: 0, cur: 'CAD', cad: 800 + rnd() * 1500 | 0, obs: '', paid: m < 12 ? `2026-${String(m).padStart(2,'0')}-06` : '', status: m < 12 ? 'Pago' : 'Não pago', month: m, year: 2026 }); });
          types.forEach((t, i) => rows.push({ row: rows.length + 2, desc: '[test] ' + t + ' ' + m, due: `2026-${String(m).padStart(2,'0')}-20`, cls: 'Despesa', type: t, client: i < 3 ? cl[(m + i) % 5] : '', account: 'Let PF CAN', value: 0, cur: 'CAD', cad: 50 + rnd() * 600 | 0, obs: '', paid: `2026-${String(m).padStart(2,'0')}-20`, status: 'Pago', month: m, year: 2026 }));
        }
        rows.push({ row: rows.length + 2, desc: '[test] Compensação', due: '', cls: '', type: 'Compensação', client: '', account: 'Balanço', value: 0, cur: 'BRL', cad: 300, obs: '', paid: '', status: '', month: null, year: null });
        return { ok: true, finance: { at: new Date().toISOString(), url: 'https://docs.google.com/spreadsheets/', rows, missing: [] } };
      }
      case 'ping': await wait(150); return { ok: true };
      case 'data': await wait(400); return { ok: true, data: data(), tasks: loadTasks(), ai: aiState, people: loadPeople().map(({email, notes, ...x}) => x), contracts: loadContracts().map(({notes, end_reason, ...x}) => x), cycles: loadCycles() };
      case 'cycle_report': case 'cycle_invoice': {
        await wait(200); const list = loadCycles(), step = action === 'cycle_report' ? 'report' : 'invoice';
        let c = list.find(x => x.key === p.key && x.cycle === Number(p.cycle)); if (!c) { c = { key: p.key, cycle: Number(p.cycle), report: '', invoice: '' }; list.push(c); }
        c[step] = p.date || ''; c.updated = new Date().toISOString(); localStorage.setItem(CYCLES_KEY, JSON.stringify(list)); return { ok: true, cycle: c };
      }
      // onboarding (same shapes as Onboarding.gs)
      case 'onb_overview': { await wait(150); const o = onbLoad(), keys = {};
        o.links.forEach(l => keys[l.key] = { key: l.key, name: l.name, link: { active: l.active, created: l.created, submitted: l.submitted, opened: l.opened } });
        Object.entries(o.answers).forEach(([k, a]) => { (keys[k] = keys[k] || { key: k }).answered = Object.values(a).filter(Boolean).length; });
        Object.entries(o.checks).forEach(([k, c]) => { (keys[k] = keys[k] || { key: k }).checks = c; });
        return { ok: true, onb: { questions: o.questions.filter(q => q.active).length, clients: Object.values(keys) } }; }
      case 'onb_answers': case 'onb_answers_admin': { await wait(150); const o = onbLoad(), adm = action === 'onb_answers_admin', a = o.answers[p.key] || {}, ans = {};
        o.questions.forEach(q => { if (a[q.id] && (adm || !q.admin)) ans[q.id] = { answer: a[q.id], updated: '', by: 'client' }; });
        return { ok: true, questions: o.questions.map(q => adm || !q.admin ? q : { ...q, hidden: true }), answers: ans }; }
      case 'onb_check': { await wait(150); const o = onbLoad(); (o.checks[p.key] = o.checks[p.key] || {})[p.item] = { date: p.date || '', link: p.link || '', note: p.note || '' }; onbSave(o); return { ok: true, check: { item: p.item, ...o.checks[p.key][p.item] } }; }
      case 'onb_questions_admin': await wait(150); return { ok: true, questions: onbLoad().questions };
      case 'onb_question_save': { await wait(150); const o = onbLoad(), q = p.question || {}; if (!String(q.text || '').trim()) return { ok: false, error: 'Question text is required' };
        const opts = (Array.isArray(q.options) ? q.options : String(q.options || '').split(/\n|\|/)).map(x => x.trim()).filter(Boolean);
        const i = o.questions.findIndex(x => x.id === q.id), id = i >= 0 ? q.id : 'q' + Date.now().toString(36);
        const nq = { id, section: q.section || '', order: Number(q.order) || (i >= 0 ? o.questions[i].order : o.questions.length + 1), text: q.text.trim(), type: q.type || 'long', options: opts, admin: !!q.admin, active: q.active !== false };
        if (i >= 0) o.questions[i] = nq; else o.questions.push(nq); o.questions.sort((a, b) => a.order - b.order); onbSave(o); return { ok: true, question: nq }; }
      case 'onb_link': { await wait(150); const o = onbLoad(); let l = o.links.find(x => x.key === p.key);
        const tok = () => Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
        if (!l) { l = { key: p.key, name: p.name || p.key, token: tok(), active: true, created: new Date().toISOString(), submitted: '', opened: '' }; o.links.push(l); }
        else { if (p.mode === 'new') { l.token = tok(); l.created = new Date().toISOString(); } l.active = p.mode !== 'off'; if (p.name) l.name = p.name; }
        onbSave(o); return { ok: true, key: l.key, token: l.token, active: l.active }; }
      case 'brand': case 'brand_admin': { await wait(600); const adm = action === 'brand_admin', u = 'https://drive.google.com/drive/folders/test';
        const c = (k, group, label, state, count, extra) => ({ k, group, label, state, count: count || 0, link: state === 'missing' ? '' : u, name: label, canva: '', updated: '2026-11-20', ...(extra || {}) });
        const checks = [c('logo','Brand assets','Logos','ok',5), c('identity','Brand assets','Visual identity / brand guidelines','ok',1,{canva:'https://canva.link/test'}), c('editing','Brand assets','Editing style','empty'),
          c('photos','Brand assets','Professional photos','missing'), c('freebies','Brand assets','Freebies','missing'), c('bible','Documents','Social Media Content Bible','ok',1),
          c('strategy','Documents','MKT Content Strategy','ok',1), c('onboarding','Documents','Onboarding form','missing'), c('scripts','Documents','Script Docs','empty'),
          c('an_before','Analytics','Analytics before RCS','ok',12), c('an_after','Analytics','Analytics after (3, 6 months)','missing'), c('reports','Reports','Cycle reports','ok',3),
          c('edvid','Editing','Video editing guide (_edvid)','missing'), ...(adm ? [c('contract','Confidential','Signed contract','ok',1,{admin:true})] : [])];
        return { ok: true, brand: { at: new Date().toISOString(), folder: { name: '09 - Test client (12/M)', url: u }, checks, tops: [],
          naming: [{ now: 'Videos (by month)', template: 'Videos & Content' }], files: [{ path: 'Brand Assets', name: 'LOGO_test.png', url: u, type: 'image/png', updated: '2026-10-01' }] } }; }
      // uploads: start/done/files are simulated; the fake "mock-upload://" address is answered by the XHR stub below
      case 'upload_start': case 'shooter_upload_start': case 'upload_start_team': await wait(200);
        if (!/^(video|audio)\//.test(p.file?.type || '')) return { ok: false, error: 'Only video or audio files.' };
        return { ok: true, upload: 'mock-upload://' + Date.now(), name: (p.title || 'video').split('_')[0] + '_test.' + (p.file.name.split('.').pop()) };
      case 'upload_done': case 'shooter_upload_done': case 'upload_done_team': { await wait(200); const o = onbLoad(); o.files = o.files || [];
        const f = { key: p.key || 'onpod', row: p.row, title: p.title, id: p.fileId, name: 'S' + p.row + '_test_' + (o.files.length + 1) + '.mp4', url: 'https://drive.google.com/file/d/test', mime: 'video/mp4', size: 12345678, by: action === 'upload_done' ? 'client' : action === 'upload_done_team' ? (p.who || 'team') : 'Test shooter', at: new Date().toISOString() };
        o.files.push(f); onbSave(o); return { ok: true, file: f }; }
      case 'files': await wait(150); return { ok: true, files: (onbLoad().files || []).filter(f => !p.key || f.key === p.key) };
      case 'shooter_links': await wait(100); return { ok: true, links: (onbLoad().slinks || []).map(({ token, ...l }) => l) };
      case 'shooter_link_get': { const l = (onbLoad().slinks || []).find(x => x.person === p.person); return { ok: true, link: l ? { token: l.token, active: l.active } : null }; }
      case 'shooter_link': { await wait(150); const o = onbLoad(); o.slinks = o.slinks || []; let l = o.slinks.find(x => x.person === p.person);
        const tok = () => Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
        if (!l) { l = { person: p.person, token: tok(), active: true, created: new Date().toISOString(), opened: '' }; o.slinks.push(l); }
        else { if (p.mode === 'new') l.token = tok(); l.active = p.mode !== 'off'; } onbSave(o); return { ok: true, person: l.person, token: l.token, active: l.active }; }
      case 'shooter_get': case 'shooter_mark': { await wait(300); const o = onbLoad(), l = (o.slinks || []).find(x => x.token === p.s && x.active);
        if (!l) return { ok: false, code: 'bad_link', error: "This link isn't valid anymore. Ask RCS for a new one." };
        o.sh = o.sh || { onpod: { scripts: [{ row: 31, title: 'S31_Studio tour', posting: '2026-12-16', script: 'Hook 1: This is where the magic happens.\n\nWalk through the studio and show each set.' }], recent: [] },
          lakehouse: { scripts: [{ row: 32, title: 'S32_Work permit question', posting: '2026-12-17', script: 'Hook 1: Is your work permit expiring?\n\nHere is what to do first.' }], recent: [] } };
        if (action === 'shooter_mark') { const c = o.sh[p.key]; if (!c) return { ok: false, error: "This client isn't assigned to you." };
          const from = p.done !== false ? c.scripts : c.recent, to = p.done !== false ? c.recent : c.scripts, i = from.findIndex(x => x.row === p.row); const [s] = from.splice(i, 1); to.push(s); onbSave(o); return { ok: true }; }
        onbSave(o); return { ok: true, name: 'Test shooter', clients: [{ key: 'onpod', name: 'OnPod', ...o.sh.onpod }, { key: 'lakehouse', name: 'Lakehouse', ...o.sh.lakehouse }] }; }
      case 'client_feedback': await wait(150); return { ok: true, feedback: (onbLoad().fb || []), rcs: (onbLoad().rcs || []) };
      case 'script_rcs_approve': { await wait(200); const o = onbLoad(); o.rcs = (o.rcs || []).filter(x => !(x.key === p.key && x.row === p.row));
        if (!p.undo) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(p.text || '').replace(/\r/g, '').trim()));
          o.rcs.push({ key: p.key, row: p.row, title: p.title, hash: [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), at: new Date().toISOString(), action: 'approve' }); }
        onbSave(o); return { ok: true, approved: !p.undo }; }
      case 'script_history': case 'script_log': { await wait(200); let all = []; try { all = JSON.parse(localStorage.getItem('rcs_mock_scripts_v1')) || []; } catch {}
        if (action === 'script_log') { const vs = all.filter(x => x.key === p.key && x.row === p.row), last = vs.length ? vs[vs.length - 1].text : null, now = Date.now();
          if (p.prev && p.prev !== last && p.prev !== p.text) all.push({ key: p.key, row: p.row, title: p.title, text: p.prev, source: 'sheet', at: new Date(now - 1000).toISOString() });
          all.push({ key: p.key, row: p.row, title: p.title, text: p.text, source: 'panel', at: new Date(now).toISOString() }); localStorage.setItem('rcs_mock_scripts_v1', JSON.stringify(all)); }
        return { ok: true, versions: all.filter(x => x.key === p.key && (x.row === p.row || x.title === p.title)).sort((a, b) => b.at.localeCompare(a.at)) }; }
      case 'bible': case 'bible_save': case 'bible_generate': { await wait(action === 'bible_generate' ? 1500 : 200); const o = onbLoad(); o.bibles = o.bibles || {};
        const l = o.links.find(x => x.key === p.key), out = () => ({ ok: true, eligible: !!(l && l.submitted), submitted: l ? l.submitted : '', versions: o.bibles[p.key] ? 1 : 0, bible: o.bibles[p.key] || null });
        if (action === 'bible_generate') { if (!l || !l.submitted) return { ok: false, error: 'Only for new clients who sent the onboarding form in the panel.' };
          const now = new Date().toISOString(), v = (o.bibles[p.key]?.v || 0) + 1;
          o.bibles[p.key] = { v, status: 'draft', lang: p.lang, by: 'AI', created: now, updated: now, text: '# Social Media Strategy\nTest draft made by the local test mode.\n## 1. Diagnosis\nThe business **sells** things. [to confirm with the client: years in business]\n- point one\n- point two\n## 2. Objectives\n### Objective 1: Leads\nKPIs:\n1. DMs\n2. Calls\n# Content Plan\n## Pillars\n### 1. Education\nText.' }; }
        if (action === 'bible_save') { if (!o.bibles[p.key]) return { ok: false, error: 'No draft yet' }; Object.assign(o.bibles[p.key], { text: p.text, status: p.status, by: 'team', updated: new Date().toISOString() }); }
        onbSave(o); return out(); }
      case 'onb_link_get': { await wait(100); const l = onbLoad().links.find(x => x.key === p.key); return { ok: true, link: l ? { token: l.token, active: l.active } : null }; }
      case 'portal_get': case 'portal_mark': case 'portal_review': { await wait(300); const o = onbLoad(), l = o.links.find(x => x.token === p.t && x.active);
        if (!l) return { ok: false, code: 'bad_link', error: "This link isn't valid anymore. Ask RCS for a new one." };
        o.portal = o.portal || { scripts: [
          { row: 11, title: 'S11_3 mistakes people make before moving', posting: '2026-12-15', script: 'Hook 1: Most people make this mistake before they even land.\n\nHook 2: If you are moving next year, watch this first.\n\nThe first mistake is waiting too long to plan your documents. Every month you wait is a month of stress later.\n\nThe second one is trusting advice from a stranger in a group chat.\n\nAnd the third: not asking a professional when your case is not simple.\n\nFollow for part two.' },
          { row: 12, title: 'S12_What nobody tells you about week one', posting: '2026-12-18', script: 'Hook 1: Nobody tells you this about your first week.\n\nBody of the script goes here, a few lines long, so the teleprompter has something to scroll.' },
          { row: 13, title: 'S13_Behind the scenes', posting: '', script: '' }], recent: [],
          approve: [{ row: 20, title: 'S20_Why your first job abroad matters', posting: '2026-12-22', last: null, script: 'Hook 1: Your first job abroad is not just a job.\n\nIt is the reference every future employer will ask about. Here is how to choose it well, in three steps.\n\nFirst, look at the company, not only the salary.\n\nSecond, ask who you will learn from.\n\nThird, think about the next two years, not the next two months.\n\nComment GUIDE and I send you the checklist.' },
            { row: 21, title: 'S21_The document everyone forgets', posting: '2026-12-24', last: { decision: 'changes', text: 'Please change the example to a student.', at: '2026-12-08T12:00:00Z' }, script: 'Hook 1: Everyone forgets this one document.\n\nShort script for the test.' }] };
        if (action === 'portal_review') { const P = o.portal, i = P.approve.findIndex(x => x.row === p.row); if (i < 0) return { ok: false, error: "This script isn't waiting for approval anymore." };
          const [s] = P.approve.splice(i, 1); if (p.decision === 'approve') P.scripts.push(s); o.fb = (o.fb || []).concat([{ key: l.key, row: s.row, title: s.title, decision: p.decision, text: p.comment || '', at: new Date().toISOString() }]); onbSave(o); return { ok: true, row: p.row }; }
        if (action === 'portal_mark') { const P = o.portal, from = p.done !== false ? P.scripts : P.recent, to = p.done !== false ? P.recent : P.scripts, i = from.findIndex(x => x.row === p.row);
          if (i < 0) return { ok: false, error: 'This video changed in the calendar. Reload the page.' }; const [s] = from.splice(i, 1); to.push({ ...s, at: new Date().toISOString() }); onbSave(o); return { ok: true, row: p.row }; }
        onbSave(o); return { ok: true, name: l.name, ...o.portal }; }
      case 'form_get': case 'form_save': { await wait(300); const o = onbLoad(), l = o.links.find(x => x.token === p.t && x.active);
        if (!l) return { ok: false, code: 'bad_link', error: "This link isn't valid anymore. Ask RCS for a new one." };
        if (action === 'form_get') { if (!l.opened) { l.opened = new Date().toISOString(); onbSave(o); }
          return { ok: true, name: l.name, submitted: l.submitted, questions: o.questions.filter(q => q.active).map(({ admin, active, ...q }) => q), answers: o.answers[l.key] || {} }; }
        const a = o.answers[l.key] = o.answers[l.key] || {}; Object.entries(p.answers || {}).forEach(([k, v]) => a[k] = Array.isArray(v) ? v.join(' | ') : String(v ?? ''));
        if (p.submit) l.submitted = new Date().toISOString(); onbSave(o); return { ok: true, saved: Object.keys(p.answers || {}).length, submitted: !!p.submit }; }
      case 'contracts_admin': await wait(150); return { ok: true, contracts: loadContracts() };
      case 'contract_save': {
        await wait(200); const q = p.contract || {}; if (!q.client) return { ok: false, error: 'Client is required' };
        const list = loadContracts(), num = v => v === '' || v == null ? null : Number(v);
        const o = { ...q, id: q.id && list.some(x => x.id === q.id) ? q.id : 'c' + Date.now(), size: num(q.size), prep_days: num(q.prep_days) ?? 28, cycle_days: num(q.cycle_days) || 30, cycles: num(q.cycles),
          paid: (Array.isArray(q.paid) ? q.paid : String(q.paid || '').split(/[;,\s]+/)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort(), research: !!q.research, updated: new Date().toISOString() };
        const i = list.findIndex(x => x.id === o.id); if (i >= 0) list[i] = o; else list.push(o);
        localStorage.setItem(CONTRACTS_KEY, JSON.stringify(list)); return { ok: true, contract: o };
      }
      case 'people_admin': await wait(150); return { ok: true, people: loadPeople() };
      case 'person_save': {
        await wait(200); const q = p.person || {}; if (!String(q.name || '').trim()) return { ok: false, error: 'Name is required' };
        const list = loadPeople(), arr = v => (Array.isArray(v) ? v : String(v || '').split(/[;,]/)).map(x => String(x).trim()).filter(Boolean);
        const o = { id: q.id && list.some(x => x.id === q.id) ? q.id : 'p' + Date.now(), name: q.name.trim(), short: String(q.short || '').trim(), role: q.role || 'other',
          clients: arr(q.clients), aliases: arr(q.aliases), email: String(q.email || ''), active: q.active !== false, notes: String(q.notes || ''), updated: new Date().toISOString() };
        const i = list.findIndex(x => x.id === o.id); if (i >= 0) list[i] = o; else list.push(o);
        localStorage.setItem(PEOPLE_KEY, JSON.stringify(list)); return { ok: true, person: o };
      }
      case 'tasks': await wait(150); return { ok: true, tasks: loadTasks(), ai: aiState };
      case 'task_add': {
        await wait(150); const c = clean(p.task || {}); if (!c.text) return { ok: false, error: 'Atividade sem texto' };
        const now = String(Date.now());
        const task = { id: 't' + now, text: c.text, owner: c.owner || '', client: c.client || '', due: c.due || '', status: c.status || 'todo', created: now, meeting: c.meeting || '', done_at: '', updated: now, kind: c.kind || '', desc: c.desc || '', prio: c.prio || '' };
        task.area = c.area || ''; task.start = c.start || '';
        const list = loadTasks(); list.push(task); saveTasks(list); return { ok: true, task };
      }
      case 'task_ensure': {
        await wait(150); const c = clean(p.task || {}), m = String(p.match || ''), since = Date.now() - (Number(p.quietDays) || 0) * 86400000;
        const hit = loadTasks().find(x => x.client === (c.client || '') && String(x.text).startsWith(m) && (x.status !== 'done' || Number(x.done_at) > since));
        if (hit) return { ok: true, task: hit, existed: true };
        const now = String(Date.now());
        const task = { id: 't' + now, text: c.text, owner: c.owner || '', client: c.client || '', due: c.due || '', status: 'todo', created: now, meeting: '', done_at: '', updated: now, kind: '', desc: c.desc || '', prio: '', area: c.area || '', start: c.start || '' };
        const list = loadTasks(); list.push(task); saveTasks(list); return { ok: true, task, existed: false };
      }
      case 'task_update': {
        await wait(150); const list = loadTasks(); const cur = list.find(t => t.id === String(p.id));
        if (!cur) return { ok: false, error: 'Atividade não encontrada' };
        const c = clean(p.patch || {}); Object.assign(cur, c);
        if (c.status === 'done' && !cur.done_at) cur.done_at = String(Date.now());
        if (c.status && c.status !== 'done') cur.done_at = '';
        cur.updated = String(Date.now()); saveTasks(list); return { ok: true, task: cur };
      }
      case 'calendar': await wait(500); return { ok: true, calendar: calOf(String(p.client || 'lakehouse')) };
      case 'cal_update': {
        await wait(300); const c = calOf(String(p.client)); const r = c.rows.find(x => x.row === Number(p.row));
        if (!r) return { ok: false, error: 'Row ' + p.row + ' not found' };
        const fields = Object.keys(p.expect || {}).filter(k => String(r.v[k] ?? '') !== String(p.expect[k] ?? ''));
        if (fields.length) return { ok: true, conflict: true, fields, row: { row: r.row, v: r.v } };
        if (p.dry) return { ok: true, dry: true, writes: Object.keys(p.patch || {}).map(k => ({ k, value: p.patch[k] })) };
        Object.assign(r.v, p.patch || {}); if (p.patch && p.patch.status != null) r.v.statusRaw = p.patch.status;
        return { ok: true, row: { row: r.row, v: r.v } };
      }
      case 'cal_add': {
        await wait(300); const c = calOf(String(p.client)); const row = Math.max(...c.rows.map(x => x.row)) + 1;
        const v = { ...(p.values || {}) }; v.statusRaw = v.status || ''; c.rows.push({ row, v, l: {} }); return { ok: true, row: { row, v } };
      }
      case 'cal_insert': {
        await wait(300); const c = calOf(String(p.client)); const r = c.rows.find(x => x.row === Number(p.row)); if (!r) return { ok: false, error: 'Row ' + p.row + ' not found' };
        const fields = Object.keys(p.expect || {}).filter(k => String(r.v[k] ?? '') !== String(p.expect[k] ?? ''));
        if (fields.length) return { ok: true, conflict: true, fields, row: { row: r.row, v: r.v } };
        const at = p.where === 'above' ? r.row : r.row + 1; if (p.dry) return { ok: true, dry: true, insertAt: at };
        c.rows.forEach(x => { if (x.row >= at) x.row++; }); c.rows.push({ row: at, v: { statusRaw: '' }, l: {} }); c.rows.sort((a, b) => a.row - b.row);
        return { ok: true, row: at };
      }
      case 'cal_move': {
        await wait(300); const c = calOf(String(p.client)); const r = c.rows.find(x => x.row === Number(p.row)); if (!r) return { ok: false, error: 'Row ' + p.row + ' not found' };
        const fields = Object.keys(p.expect || {}).filter(k => String(r.v[k] ?? '') !== String(p.expect[k] ?? ''));
        if (fields.length) return { ok: true, conflict: true, fields, row: { row: r.row, v: r.v } };
        const d = Number(p.dir) < 0 ? -1 : 1, to = r.row + d; if (to < 3) return { ok: false, error: 'Already the first row' };
        if (p.dry) return { ok: true, dry: true, from: r.row, to };
        const o = c.rows.find(x => x.row === to); if (o) o.row = r.row; r.row = to; c.rows.sort((a, b) => a.row - b.row);
        return { ok: true, row: to };
      }
      case 'payout': {
        await wait(400); const items = [];
        ['lakehouse', 'onpod'].forEach(k => calOf(k).rows.forEach(r => {
          const v = r.v; if (!v.editor) return;
          const state = v.paid ? 'paid' : v.delivered ? 'topay' : ['Edited', 'Approved - RCS', 'Approved', 'Scheduled', 'Posted'].includes(v.status) ? 'nodate' : '';
          if (state) items.push({ key: k, row: r.row, state, editor: v.editor, title: v.type, posting: v.posting, delivered: v.delivered, paid: v.paid, status: v.status });
        }));
        return { ok: true, payout: { items, skipped: [{ key: 'pritcf', why: '[test] no Editor column' }], at: Date.now() } };
      }
      case 'payout_mark': {
        await wait(400); const done = [], skipped = [];
        (p.items || []).forEach(it => { const r = calOf(it.key).rows.find(x => x.row === Number(it.row));
          if (!r) skipped.push({ ...it, why: 'row not found' }); else if (r.v.paid) skipped.push({ ...it, why: 'already paid on ' + r.v.paid });
          else { if (!p.dry) r.v.paid = p.date; done.push({ key: it.key, row: it.row }); } });
        return { ok: true, dry: !!p.dry, done, skipped };
      }
      case 'task_reorder': {
        await wait(150); const list = loadTasks(); const pos = {}; (p.ids || []).forEach((id, i) => { pos[String(id)] = i; });
        const c = p.patch ? clean(p.patch) : {};
        list.forEach(t => { if (pos[t.id] != null) t.prio = String(pos[t.id]);
          if (p.moved && t.id === String(p.moved)) { ['owner', 'client'].forEach(k => { if (c[k] != null) t[k] = c[k]; }); t.updated = String(Date.now()); } });
        saveTasks(list); return { ok: true, count: Object.keys(pos).length };
      }
      case 'task_delete': await wait(150); saveTasks(loadTasks().filter(t => t.id !== String(p.id))); return { ok: true };
      case 'tasks_import': {
        await wait(150); const list = loadTasks(); const ids = new Set(list.map(t => t.id));
        const add = (p.tasks || []).filter(t => t && t.id && !ids.has(String(t.id)));
        add.forEach(t => list.push(Object.fromEntries(TASK_COLS.map(k => [k, String(t[k] ?? '')])))); saveTasks(list); return { ok: true, count: add.length };
      }
      case 'ai': await wait(1200); aiState = fakeAI(); localStorage.setItem(AI_KEY, JSON.stringify(aiState)); return { ok: true, ai: aiState };
      default: return { ok: false, error: 'ação desconhecida' };
    }
  }

  window.RCS_MOCK = (action, params) => handle(action, params || {});
  window.RCS_MOCK.reset = () => { localStorage.removeItem(TASKS_KEY); localStorage.removeItem(AI_KEY); aiState = null; };
  // faixa fixa para ninguém confundir com o painel real
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('div');
    b.textContent = 'TEST MODE · fake data';
    b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:9999;background:#b45309;color:#fff;font:600 11px/1 Inter,system-ui,sans-serif;letter-spacing:.04em;padding:6px 10px;white-space:nowrap;border-radius:999px;pointer-events:none;opacity:.92';
    document.body.appendChild(b);
  });
  console.info('[RCS] Modo de teste local: dados falsos. Use ?mock=0 para o servidor real.');
})();
