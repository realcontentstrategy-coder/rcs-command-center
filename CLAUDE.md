# RCS Command Center

Painel de gestão da agência RCS (Real Content Strategy) para a equipe: visão por cliente, linha do tempo dos contratos, quadro de atividades e leitura da IA. Dono: Leo Bonotto. Fale sempre em português do Brasil.

## Onde paramos (atualize a cada entrega)
- 2026-12-07: Calendar etapa 2 (edição na planilha) e Payout no ar. Servidor dividido em arquivos (ver mapa abaixo).
- 2026-12-08: Calendar com o visual da planilha (faixa verde "Content Calendar", cabeçalho amarelo, grade, datas dd/mm/aaaa, status e listas como chips do Google Sheets, Posting Date fixa na rolagem lateral, faixa azul-petróleo entre meses; cores em `STATUS_CHIP`/`EDITOR_CHIP` no `calendar.js`). Cores das etapas no painel todo = cores da planilha (Posted verde).
- 2026-12-08: backlog do DZAP caiu de 633 para 67 (caixas de seleção vazias + linhas ocultas). Canceled já ficava fora. "Não postado" ainda conta como postado (melhoria aberta para o time decidir).
- 2026-12-08 (2): aba **Board** junta Tasks, Production e Timeline (Gantt). Tarefas no visual do Production, com `area` (Production, Clients, Process & tech, Sales & marketing, Admin & finance; melhorias antigas = Process & tech) e `start`; a seção separada de melhorias saiu. Chave "Production" por pessoa mostra os cartões de produção dela (`PROD_OWNER` em `producao.js`, confirmado pelo Leo em 2026-12-08: gerente de contas em Idea, Need script, Approved RCS, Approved, Scheduled; Let em Script approval, To record, Edited; editor em Recorded, To edit, Change). Janela do conteúdo (`js/cartao.js`) abre pelo cartão do Production, pelo losango do Gantt e pelo número da linha no Calendar; tem inserir linha acima/abaixo e mover para cima/baixo (`cal_insert`, `cal_move`).
- 2026-12-08: aba **Production** (`js/producao.js`): kanban do conteúdo, pedido na reunião de 07/12 (`docs/reuniao-2026-12-07.md`). Próximos itens dessa reunião: tirar Canceled da linha do tempo/backlog; investigar backlog enorme do DZAP; conferir a pasta padrão Documentos › Scripts Docs.
- 2026-12-09: **Novo papel: video shooter** (Leo). Funcionário da RCS que vai até o cliente gravar: precisa ver os roteiros dos clientes designados a ele, usar o teleprompter para orientar a gravação, marcar o que foi gravado e subir os arquivos. Quem sobe o material gravado pode ser o cliente, o shooter ou a equipe; nem sempre é vídeo, às vezes é só áudio.
- 2026-12-09: **Aprovação de roteiros pelo cliente** — na área do cliente (`client.html`), seção "Scripts to approve" com os conteúdos em "Script - for approval": "Approve" → status To record (entra na lista de gravação); "Ask for changes" com comentário obrigatório → status Need to create script. Registro na aba "Comentários" (`portalReview`, `feedbackRows` em `Portal.gs`). No painel, `client_feedback` (últimos 45 dias) mostra "Client asked for changes" no cartão do Board e na janela do conteúdo, e o histórico de comentários no editor de roteiro. **Decisão do Leo:** o roteiro precisa ser aprovado por um admin da RCS antes do cliente. "Script - for approval" = revisão interna; no editor de roteiro o admin clica "Approve for the client" e só então o cliente vê (aba "Aprovações RCS", `scriptRcsApprove`). A aprovação vale para aquele texto exato (SHA-256): mudou o texto, volta a "Waiting for RCS approval". Board mostra "Waiting for RCS approval" / "With the client". Fica nos dados do painel, não como status da planilha (dropdowns não mudam por código).
- 2026-12-09: **Área do cliente v0** — `client.html#t=TOKEN` (`js/client.js`, `css/client.css`, `apps-script/Portal.gs`), mesmo link secreto do onboarding (aba Onboarding › "Copy recording link"). O cliente vê só os conteúdos em "To record" (título, roteiro, data de postagem; nenhuma outra coluna), abre o teleprompter (rolagem automática, velocidade, tamanho da letra, espelhar, contagem 3-2-1, tela acesa, espaço/setas/Esc no teclado) e marca "I recorded this": status vira Recorded na planilha (com `expect`; confere título). Pode desfazer em até 2 dias. Registro na aba "Gravações". Próximo: upload do vídeo gravado ligado ao conteúdo (precisa armazenamento) e aprovação de roteiros pelo cliente.
- 2026-12-09: **Roteiros no painel (1º passo da internalização)** — editor de roteiro (`js/roteiro.js`, `apps-script/Roteiros.gs`), aberto pelo botão "Script editor" do cartão do conteúdo. Texto grande, contagem de palavras e duração falada (150 palavras/min), histórico de versões e "Save and send for approval" (muda o status para a opção de aprovação de roteiro da própria planilha). Salvar grava a coluna Script da planilha do cliente (cópia viva que a equipe ainda lê, com `expect`) e uma versão na aba "Roteiros" da planilha de dados. Edição feita direto na planilha aparece no editor e vira versão "from the sheet" antes da próxima. Ligação conteúdo↔roteiro: cliente + linha, com o título de reserva. Próximo: área do cliente com teleprompter e "gravei" (link secreto, como o onboarding).
- 2026-12-09: **Direção do Leo: internalizar os documentos.** Bible, roteiros e demais documentos passam a viver na plataforma (fonte única), com o Drive só como backup/exportação, para uma mudança (ex.: cliente revisa um roteiro, muda o cliente ideal na Bible) seguir a cadeia toda sem se perder em arquivo solto. O cliente acessa na plataforma (visual caprichado): lê o roteiro, teleprompter com rolagem automática, marca o que gravou (muda o status do conteúdo) e sobe os arquivos ligados àquele conteúdo. Upload é a parte difícil (precisa de armazenamento: Drive por trás ou back-end). Novas funções devem nascer com o texto dentro do painel, não em Google Docs.
- 2026-12-09: **D5 feito (v1)** — rascunho da Bible por IA, **só para clientes novos** que enviaram o formulário pelo link do painel (`apps-script/Bible.gs`, seção "Content Bible" na aba Onboarding). Decisão do Leo: clientes existentes já têm Bible no Drive e nunca são gerados. Segue as seções da Bible da RCS (Social Media Strategy 1–6 + Content Plan: pilares, tópicos, jornada); só a estrutura está no código, nada de conteúdo de cliente. Respostas "admin only" (dinheiro) não entram no prompt. Gerar = só admin (gasta API, Sonnet, intervalo mínimo de 10 min); editar, aprovar e "Copy for Google Docs" = equipe. Aba "Bibles" na planilha de dados, uma linha por versão. Pontos [to confirm with the client: …] ficam destacados. Ainda não cria o Google Doc sozinho (precisaria de permissão de escrita no Drive).
- 2026-12-09: **D2 feito** — perfil da marca na aba Onboarding (`apps-script/Marca.gs`, bloco "Brand profile" em `js/onboarding.js`). Acha a pasta do cliente subindo da planilha até "Clients | Shared" e compara com "0. New Client (Template)": logos, identidade visual (pega link do Canva do nome da pasta), estilo de edição, fotos, freebies, Bible, Content Strategy, formulário, Script Docs, analytics antes/depois, relatórios, `_edvid`, e contrato (só admin; a equipe não recebe nada de "Confidential"). Pasta que existe vazia = "exists but is empty". Lista nomes de pastas diferentes do template, sem renomear nada. Só leitura; cache de 6 h ("Rescan" força). Pasta, Bible e Script Docs encontrados marcam a checklist do onboarding sozinhos.
- 2026-12-09: **passos 9 e 10 (métricas e postagem pelo GoHighLevel) adiados pelo Leo.** Ainda indefinido por onde postar e ler métricas: hoje um cliente posta pelo GHL próprio dele, os outros pela MLabs; a RCS tem só uma sub-conta GHL via WeSales (conta de agência ainda não compensa). Em teste: postar Instagram/Facebook direto pelo Meta Business Suite (qualidade melhor que CRM/MLabs) e usar uma ferramenta só para TikTok, LinkedIn e YouTube. Não construir integração com GHL, MLabs ou Meta até essa decisão.
- 2026-12-09: **passo 8 feito** — onboarding (`js/onboarding.js`, `apps-script/Onboarding.gs`, perguntas iniciais em `OnboardingSeed.gs`, só as perguntas do Google Forms, sem respostas). Abas na planilha de dados: "Onb perguntas" (admin edita na aba Onboarding › Edit questions), "Onb respostas", "Onb links", "Onb checklist". O cliente responde em `form.html#t=TOKEN`: link secreto por cliente (admin cria, copia, desliga ou troca; o token fica no `#`, não vai ao GitHub). `form_get`/`form_save` não usam a senha da equipe, só o token (`PUBLIC_ACTIONS`, só POST, limite de 120 pedidos por minuto). Perguntas marcadas "admin only" (preços, faturamento, valor médio, vendas: 24, 56, 57, 58) não chegam à equipe. Checklist: contrato assinado e "quem posta" vêm de Contracts; formulário respondido vem do link; o resto se marca com data/link. Até o login individual (passo 11). Depois: criar pasta pelo template (precisa escopo de Drive) e Bible a partir das respostas (D5).
- 2026-12-09: **passo 7 feito** — checklist de fim de ciclo na Overview (`js/ciclos.js`, `apps-script/Ciclos.gs`, aba "Ciclos" na planilha de dados). Ciclo completo = vídeos postados (cyclesOf); relatório enviado (qualquer um marca, `cycle_report`) e invoice emitida (admin, `cycle_invoice`) ficam na aba Ciclos; pago = data no contrato (pagamento k+1 paga o ciclo k; admin). Mostra ciclos fechados nos últimos 60 dias com etapa pendente. Relatório pendente 2 dias após fechar vira tarefa da gestora (só ciclos fechados a partir de 09/12). Mensal: só relatório.
- 2026-12-09: **passo 6 feito** — fila de aprovações no topo da aba Queue (`js/aprovacoes.js`, `apps-script/Espera.gs`). As planilhas não guardam quando o status mudou: a cada leitura nova dos dados o servidor anota na aba "Espera" (planilha de dados) o dia em que viu cada vídeo em Edited, Approved - RCS, Change ou Not approved - Re make, e esquece quando sai. Na 1ª vez, Edited/Approved - RCS com "Date it was delivered" começam dessa data (marcados "≥"). Colunas: Internal review (Let, limite 2 dias), With the client (gestora, 3 dias), Changes with the editor (prazo `CHANGE_DAYS` = 2 dias). Regras de status do servidor alinhadas com as do painel (ajuste, enviado ao cliente…).
- 2026-12-09: **passo 5 (status novos)** — o painel já entende "Canceled - sold" / "Cancelado - vendido" (conta no ciclo, `inCycle` em config.js) e "Canceled - lost" / "Cancelado - perdido" (não conta). **Não gravar dropdowns por código**: testado em cópias da Lakehouse, qualquer regra escrita pelo Apps Script ou pela API do Sheets apaga as cores dos chips da coluna Status inteira. **Decisão do Leo (09/12): as planilhas não serão alteradas** (vão cair em desuso); os status "vendido/perdido" entram no banco de dados interno (passo 13). `status_apply` fica desativado.
- 2026-12-09: **passo 4 feito** — cadastro de contratos (`js/contratos.js`, `apps-script/Contratos.gs`, aba "Contratos" na planilha de dados, criada com os 4 contratos que estavam no código + MB Tax, Pri TCF "ending" e DZAP "ended"). Aba "Contracts" só admin: status, dia zero, lote ou mensal, vídeos por ciclo, dias de preparação e de ciclo, número de ciclos, fase de pesquisa paga, quem posta, datas de pagamento recebido (em ordem, a 1ª é a da assinatura), encerramento; motivo e notas só admin. Nunca valores. O contrato atual de cada cliente define `s.target` e o `CONTRACTS`; "ended" zera a meta; "Ending"/"Contract ended"/"Paused" aparecem ao lado do nome na Overview. Conferido: com os mesmos dados, plano, pagamentos projetados e próximo pagamento ficaram idênticos aos de antes.
- 2026-12-09: **passo 3 feito** — cadastro de pessoas (`js/pessoas.js`, `apps-script/Pessoas.gs`, aba "Pessoas" na planilha de dados do painel, criada com Leo, Letícia, Mony e Flávia). Aba "People" só para admin: papel, código nas Tasks, clientes, apelidos ("Also written as"), e-mail e notas (só admin; nunca remuneração). Lista "Names in the sheets without a person" junta grafias diferentes numa pessoa. `who(nome)` aplica os apelidos em Queue, Editors, Payout, Production, "view as" e IA; as planilhas não mudam. Os clientes das gestoras no cadastro substituem o `am` do config.js. Ações: `people` vem junto com `data`; `people_admin` e `person_save` são admin.
- 2026-12-09: **D1 painel financeiro v1** — aba "Finance" só para admin (`js/financeiro.js`, `apps-script/Financeiro.gs`). Lê a aba "Lançamentos" da planilha financeira pelo servidor (ações `finance` e `finance_config`, admin + POST). O id da planilha fica só na propriedade `FINANCE_SHEET_ID` (nunca no repositório). Mostra receita, custos operacionais por grupo (pela coluna Tipo), resultado e margem por mês, retiradas dos sócios à parte, resultado por cliente (só lançamentos marcados com o cliente) e o que não foi pago. Dados só em memória (nada no localStorage, apagados ao travar o admin), nunca vão para a IA. Fica para a v2: impostos, câmbio e acerto entre sócios (abas Alíquotas, FC, Dívidas).
- 2026-12-09: endereço antigo sem `action` (devolvia os dados de todos os clientes sem senha, `legacyData`) fechado; agora responde `no_action`.
- 2026-12-09: **passo 2 feito** — área do administrador (`js/admin.js`). Botão "Admin" pede a senha de administrador (propriedade `ADMIN_PASSWORD` no Apps Script, colocada pelo Leo/Letícia); fica só no `sessionStorage` da aba e vai só nas ações de `ADMIN_ACTIONS` (api.js e Main.gs: `admin_ping`, `payout`, `payout_mark`), sempre por POST (GET recusa). 10 senhas erradas = bloqueio de 15 min. Payout só aparece para admin. Seletor "View as" (só admin): gestora (só os clientes dela), editor (só a fila dele), cliente (Production daquele cliente, prévia do portal) — é prévia, não segurança. `api.sh` lê `~/.rcs-admin-pw` para as ações de admin. Próximo: D1 painel financeiro.
- 2026-12-08 (4): **passo 1 feito** — coluna "Scripts ahead" na Overview (`contentAhead` em `visao-geral.js`): semanas de vídeo com data de hoje em diante = vídeos ÷ ritmo (meta do contrato por 30 dias; sem meta, postados nas últimas 4 semanas), em três níveis (planejado, com roteiro, pronto). Abaixo de 2 semanas com roteiro: faixa vermelha e tarefa automática para a gestora (`task_ensure` no servidor: não duplica se houver uma aberta ou fechada há menos de 3 dias; só clientes com meta). `addTask` agora grava `area`/`start` (antes perdia). Próximo: passo 2.
- 2026-12-08 (3): plano do centro de comando aprovado (seção "Roadmap" abaixo; página local `docs/command-center-plano.html`, **não commitar**: o Pages publicaria). Próximo: passo 1.
- Automação de e-mail marketing está fora de uso (newsletter a partir dos roteiros = backlog do portal); etapa 3 não está mais bloqueada por ela.
- Aguardando OK do Leo: histórico de adiamentos, botões +1 dia/+1 semana e backlog de ideias nas Atividades.

## Economia de tokens (como trabalhar aqui)
- Não leia arquivos inteiros: use o mapa abaixo + `grep -n` e leia só o trecho (`sed -n 'A,Bp'`).
- Testar o servidor real: `sh scripts/api.sh <ação> '<json>'` (resumo curto; `--full` para tudo). Gravações vão como simulação (`dry:true`) a menos que `--write`. Não usar o Chrome para isso.
- Testar a tela: servidor local + mock; conferir com texto da página / JS curto. Captura de tela só quando o assunto é visual.
- Publicar: `sh scripts/publicar.sh "mensagem"` (sobe o ?v=, clasp push/deploy se mudou o servidor, commit e push).
- Uma sessão por etapa/funcionalidade; atualizar "Onde paramos" antes de encerrar.

## Regras que não podem ser quebradas
- **Nunca mostrar preços, valores de contrato ou mensalidades no painel.** A equipe não tem acesso a esses números. Pagamentos aparecem só como marcos (data prevista × data real), nunca com valor.
- A IA do painel também não pode citar dinheiro (o prompt em `aiInput()` já diz isso — manter).
- Nunca digitar senhas ou chaves de API em campos nem criá-las pelo Leo. `TEAM_PASSWORD` e `ANTHROPIC_API_KEY` ficam nas Propriedades do script e são colocadas por ele.
- Faça você mesmo as mudanças e a publicação (commit, push, `clasp push/deploy`). Não devolva listas de passos para o Leo executar, exceto o que exige login dele.
- Fórmulas de planilha usam `;` como separador (locale pt-BR).
- Ao criar ou redesenhar páginas, usar as skills Hallmark (nova página) e Impeccable (crítica/polimento), se estiverem instaladas.

## Arquitetura
```
GitHub Pages (index.html)  ──fetch──>  Google Apps Script web app (apps-script/*.gs)
  login com senha da equipe              lê as planilhas dos clientes (Drive)
  polling de tarefas a cada 60 s         planilha de dados do painel (tarefas + IA)
                                          Mapa de Status (classificação dos status)
                                          API da Anthropic (análise da IA)
```
- Site público: GitHub Pages do repo `realcontentstrategy-coder/rcs-command-center`, branch `main`: `index.html` + `css/` + `js/`. `antigo-index.html` e `producao.html` são versões antigas — não editar.
- Backend: `apps-script/*.gs` (o Apps Script junta todos os arquivos num só escopo global; `Main.gs` sobe primeiro).
  - Projeto Apps Script: `1xyTQOVhE4udSW71qxo7w49l6f-BrT781UH-0nTQ3us_svG0YkZ_ZU7lp`
  - Implantação (URL fixa usada pelo site): `AKfycbwoiQpw0B0yMp-wPyxPj2SE9kSrDq8vBDlofYQMuzqsE_baQYhTw4PRslmnORXoehJzAQ`
  - `API_URL` em `index.html` aponta para `.../macros/s/<implantação>/exec`. Sempre reimplantar **na mesma implantação** para a URL não mudar.
- Propriedades do script: `PANEL_DATA_ID` (planilha de tarefas/IA `1qBjX30hrteCKYzINMMkrtKqFqK7-et4LIGv4Bbq91gE`), `STATUS_MAP_ID`, `TEAM_PASSWORD`, `ANTHROPIC_API_KEY`.
- Requisições POST usam `Content-Type: text/plain` para evitar preflight CORS.

## Backend (apps-script/)
Mapa dos arquivos:
| Arquivo | Conteúdo |
|---|---|
| `Main.gs` | `CLIENTS`, `CATEGORIES`, modelos de IA, `doGet`/`doPost`, `handle` (roteador de ações) |
| `Dados.gs` | `getDataV3`, `readClientRowsV3`, `readScriptDocs`, `autorizarLeituraDoDrive` |
| `Tarefas.gs` | `TASK_COLS`, planilha de dados, `withLock`, add/update/delete/reorder/import de tarefas |
| `Calendario.gs` | `CAL_COLS`, `STATUS_EN`, `statusEn`, `calContext`, `readCalendar`, `calCellValue`, `calUpdate`, `calAdd` |
| `Payout.gs` | `payoutData`, `payoutMark` |
| `Ferramentas.gs` | `sheetSchema`, `latestAI`, `callClaude`, `extractJson`, `runAnalysis`, `setupV3` |
| `Legado.gs` | leitura v2, Mapa de Status, classificação por IA, `detectColumns`, `parseDate`, utilidades de data |

- `handle(action, p, pw)`: confere senha (`no_password` / `bad_password`) e roteia `ping`, `data`, `tasks`, `task_add`, `task_update`, `task_delete`, `tasks_import`, `ai`.
- `readCalendar(key, refresh)` (ação `calendar`): calendário do cliente desde 01/08/2026 + backlog aberto sem data, nas colunas do padrão em inglês (`CAL_COLS`, cabeçalhos em português mapeados), status convertido para a lista em inglês (`STATUS_EN`, `statusEn`); status com nome de editor caem no genérico. Colunas de e-mail marketing e extras só em português ficam fora. Cache de 5 min.
- `sheetSchema(key?)` (ação `sheet_schema`, só leitura): aba, cabeçalhos, listas de opções, tipos e volume desde 01/08/2026 de cada planilha. Não devolve valores das células.
- `getDataV3(refresh)`: cache em blocos no CacheService (15 min). Sem cache leva ~40 s para ler os 10 clientes.
- `CLIENTS`: lakehouse, miguel, onpod, wewrapit, mbtax, dzap, pritcf, rcs, luielts, leticia (com `spreadsheetId` e `tabHints`). A aba principal é a que casa com /calend|criac|conteudo/.
- Cada linha vira `{row, date, delivery, delivered, statusRaw, title, category, editor, raw, rawLink, editedLink, igLink}` + `gid` (o título abre a linha na planilha).
  - `delivery` = prazo de entrega do editor ("Delivery Date"); `delivered` = data em que entregou de fato ("Date it was delivered"). `hasDelivered` diz se a planilha tem essa coluna.
- `readScriptDocs`: pasta cujo nome tem "script" **na mesma pasta da planilha do cliente** (ex.: "Script Docs"); lê até 20 Google Docs e devolve as linhas `Script N: título` com as marcas (✅ ☑️ ➡️) como estão, sem interpretar. Vai em `clients[].scripts`; erro de leitura não derruba os dados.
  - Os documentos são lotes do mês com vários roteiros (ex.: `RCS_Scripts_OnPod_October_2026_EN`). Em 06/12/2026 só Lakehouse (vazia), Miguel e OnPod tinham a pasta ao lado da planilha.
- Linhas sem data que o time ocultou na planilha ficam fora do backlog, do Calendar e do Production (`hiddenRowsOf`, serviço avançado **Sheets v4** no `appsscript.json`: uma chamada por planilha; `isRowHiddenByUser` linha a linha levava minutos). Células de caixa de seleção (true/false) não contam como conteúdo (a coluna de título do DZAP é uma caixa).
- Escopos explícitos no `appsscript.json`: planilhas, chamadas externas e **Drive só leitura**. Escopo novo exige o Leo rodar `autorizarLeituraDoDrive` no editor antes do `clasp deploy` (a implantação fica na versão antiga até lá). `clasp push --force` quando o manifesto muda.
- Status → categoria pelo **Mapa de Status**; status novo é classificado por `claude-haiku-5-5`. Categorias: ideia, roteiro, a_gravar, filmado, em_edicao, revisao_interna, aguardando_cliente, aprovado, agendado, postado, outros.
- Aba de tarefas: `id, text, owner, client, due, status, created, meeting, done_at, updated, kind, desc, prio, area, start` (colunas novas no fim; `taskSheet()` reescreve o cabeçalho).
- `runAnalysis`: `claude-sonnet-5-5`, max 8000 tokens; `extractJson` + chamada de reparo com Haiku se o JSON vier quebrado; salva na aba `IA`.

## Frontend (index.html + css/ + js/)
- `index.html` só tem o HTML; estilos em `css/painel.css`; scripts comuns (sem módulos, sem build), carregados nesta ordem e compartilhando as mesmas variáveis globais:
  `js/config.js` (SOURCES, CONTRACTS, STAGES, utilidades) → `api.js` (servidor e login) → `montagem.js` (buildAll) → `visao-geral.js` (ciclos, contrato, métricas) → `linha-do-tempo.js` → `fila-editores.js` → `atividades.js` → `ia.js` (aiInput, runAI) → `app.js` (Fontes, eventos, início).
  - A ordem importa: código que roda na carga só pode usar o que veio antes. Funções chamadas depois (cliques, `buildAll`) podem estar em qualquer arquivo.
  - **Cache:** todo `?v=N` no `index.html` tem o mesmo número; aumente em todos quando mudar algo em `css/` ou `js/`. O pre-commit bloqueia se esquecer.
- Abas: Overview, Timeline, Calendar, Board (Tasks / Production / Timeline), Queue, Editors.
- **Idioma:** o painel inteiro é em inglês (decisão de 2026-12-06). Colunas e status seguem o padrão das planilhas em inglês (Lakehouse, Miguel, OnPod, We Wrap It).
- Calendar (`js/calendar.js`): etapa 2 de 3. Clicar na célula edita e grava na planilha do cliente (`cal_update`), "+ New row" acrescenta linha depois da última com conteúdo (`cal_add`). Toda gravação leva os valores que o painel viu (`expect`); se a linha mudou na planilha, nada é gravado e a linha recarrega. Status volta nas palavras da própria planilha (`calCellValue`); se houver mais de uma opção equivalente com nome de editor e não der para decidir, recusa. Célula de texto longo com link fora do texto não é editável (perderia o link). Etapa 3 = base do painel vira a fonte e a planilha vira backup.
- Production (`js/producao.js`, carregado depois do `calendar.js`): um cartão por linha do calendário, uma coluna por status (`PROD_COLS`, cores de `STATUS_CHIP`). Usa os mesmos dados do Calendar (`CAL.data`, ação `calendar`); "All clients" carrega todos em paralelo. Arrastar o cartão para outra coluna grava o status na planilha via `saveCell(row, 'status', valor, key)` (mesma regra de `expect`); recusa se a planilha não tem aquela opção. Prazo do cartão: data de entrega nas colunas de edição (Recorded, To edit, Change), senão data de postagem. Posted mostra só os últimos 14 dias. Filtros: cliente, pessoa (clientes da gerente de contas ou editor), busca. Clicar abre a linha no Calendar.
- Payout (`js/payout.js`, aba Editors → Payout): vídeo entra no pagamento com editor + "Date it was delivered" + "Editor Paym." vazio, de qualquer mês (desde 01/08). "Mark as paid" grava a data em "Editor Paym." (`payout_mark`, confere editor e data de entrega antes). Só quantidades, nunca valores. Clientes sem as colunas Editor/Delivered/Editor Paym. ficam fora (Pri TCF, RCS, Lu IELTS, Leticia).
- Ações aceitam `dry:true` para testar contra a planilha real sem gravar.
- Atividades têm `kind`: vazio = atividade comum; `melhoria` = ponto de gestão/tec (processo, padrão de planilha) para decidir com o time. Melhorias aparecem numa seção própria acima do quadro e entram no resumo da IA. Problemas de dados que o painel encontra viram melhoria, não correção silenciosa.
- Cartões: clicar abre o cartão (título, descrição `desc`, tipo, situação, pessoa, cliente, prazo). Arrastar define a ordem manual (`prio`, menor = mais acima) via `task_reorder {ids, moved, patch}`; soltar em outra coluna troca a pessoa ou o cliente conforme o agrupamento. Melhorias só se reordenam entre si. Sem `prio`, vale a ordem antiga (em andamento, prazo, criação).
- Etapas (`STAGES`) com as cores dos chips das planilhas (Posted verde-escuro, Edited lilás, Recorded azul-escuro etc.; decisão de 2026-12-08: verde = positivo). `outros` = cancelado, fica fora. Itens sem data aparecem vazados e tracejados na área de backlog.
- Ciclos: posts postados ordenados por data e agrupados pelo tamanho do lote (Lakehouse 12, Miguel 10, OnPod 20, We Wrap It 20, MB Tax 20). Seletor de ciclo por cliente (ex.: MB Tax ciclo 4 = 20/20).
- `CONTRACTS` é preenchido pelo cadastro de contratos (aba "Contratos", `js/contratos.js`): d0, dias de preparação (28), dias por ciclo (30), número de ciclos, pagamentos projetados. Pagamento recebido = data na aba Contracts do painel (admin), sem valores.
- Linha do tempo: SVG com rolagem lateral, zoom (`ZOOM`, px/dia), foco no ciclo selecionado, anel azul no ponto clicado, popovers em pontos e pagamentos.
- **De quem é a pendência:** editor só responde por Gravado/Em edição (`EDIT_STAGES`), com prazo = data de entrega ou, sem ela, a de postagem (`editorLate`, `editorBadge`). Vídeo já entregue não é atraso do editor.
- **Conferir planilha** (`rowIssues`): o painel aponta erro de preenchimento sem adivinhar. Hoje: falta "data em que foi entregue" depois da edição (só em clientes que já usam a coluna e só em vídeos não postados ou postados nos últimos 30 dias) e postado com data futura. "Postado sem data" foi testado e tirado: virava centenas de alertas do histórico antigo do DZAP. Aparece como selo "Conferir planilha", filtro na Fila, "A preencher" no card do editor e vai para a IA.
- **Backlog lateral** sempre visível (mostra 0). Bolinhas tracejadas = conteúdos da planilha sem data; amarelas tracejadas = roteiros do Drive que não casam com nenhuma linha da planilha (`scriptsOutOfSheet`, casamento pelo número: `S6_…` na planilha = `Script 6` no documento; sem S## na planilha, compara as palavras do título). Clicar em "Backlog N" lista os documentos considerados.
- IA: `aiInput()` pede JSON `{resumo, pessoas:[{pessoa, itens:[{t,d}]}], clientes:[{cliente, situacao, t, d}], alertas:[{t,d}]}`. Texto curto, detalhes no hover.

## Equipe
- Administradores: Leo e Letícia (uma senha de administrador compartilhada, que eles colocam).
- Gerente de contas e de conteúdo Mony: MB Tax (mensal), We Wrap It, Pri TCF (reta final, encerrando), DZAP (não continua: sai do painel).
- Gerente de contas e de conteúdo Flávia: The Agent Miguel, Lakehouse, OnPod.
- Hoje fixo no código (`CLIENTS`/`SOURCES`); vira cadastro dinâmico no passo 3.

## Roadmap do centro de comando (aprovado em 2026-12-08)
Uma sessão por passo, publicado e testado. Base: `docs/jornada-do-cliente.md`, `docs/reuniao-2026-12-07.md`.
Linha de transição com o GoHighLevel: **contrato assinado**. Antes (anúncios/Meta, funil, contrato, invoice, contratação de staff, acesso às redes) = GHL; depois (produção, ciclos) = painel. Eventos GHL→painel: contrato assinado, pagamento recebido (só data), pessoa contratada. Painel→GHL: ciclo concluído, marcos.
Fase A (planilhas + painel):
1. Conteúdo à frente por cliente: semanas planejadas/com roteiro/prontas na Overview; alerta < 2 semanas + tarefa para a gestora do cliente.
2. Área do administrador: senha própria (Leo e Letícia) que libera payout e contratos no servidor; seletor "ver como" gestora / editor / cliente.
3. Cadastro de pessoas: papel, clientes de cada uma, apelidos nas planilhas (junta "Daniel"/"Marques Daniel"). Nunca remuneração fora do admin.
4. Cadastro de contratos (admin, sem valores): dia zero, lote ou mensal, tamanho do ciclo, duração, quem posta (RCS direto, cliente, GHL), encerramento.
5. ~~Status novos nos dropdowns das planilhas~~ — painel já entende "Canceled - sold"/"- lost"; as planilhas não mudam (vão cair em desuso), os status entram no banco interno (passo 13). "Not posted"/"Cancelled" antigos ficam sinalizados para reclassificar (tarefa da Mony para a MB Tax já criada).
6. Fila de aprovações com dias parado (Edited, Approved - RCS; Change ganha prazo).
7. Checklist de fim de ciclo: lote completo → relatório enviado → invoice emitida → pago (só datas).
8. Onboarding: pasta padrão, formulário, acesso às redes (GHL), quem posta, Bible, Scripts Docs.
Fase B: 9. relatório de fim de ciclo automático com métricas do GHL; 10. eventos GHL (contrato assinado, ciclo concluído), prioridade baixa.
Fase C (com o Neri): 11. login individual e telas por papel; 12. portal do cliente v1 = linha do tempo de produção (+ aprovações, relatório; newsletter depois); 13. etapa 3 (dados no painel, planilhas viram backup).
Futuro a avaliar: acesso direto ao Meta Business do cliente (postar com mais qualidade que pelo GHL, métricas diretas); talvez pedir já no onboarding.
Decisões de 2026-12-09 (plataforma própria):
- A planilha financeira segue como fonte até a fase com desenvolvedor (que garante a segurança); o painel só lê.
- Onboarding fica **no nosso sistema** (o cliente já se acostuma com o espaço dele). Perguntas fixas iniciais, mas **editáveis pelo admin**; partem das perguntas atuais dos Google Forms. As respostas viram a fonte dos prompts da pesquisa inicial e dos documentos do cliente (Bible, estratégia).
- Contrato novo: uma **fase de pesquisa paga no primeiro mês** (valor fica fora do repositório), depois ciclos ligados às postagens.
- Pastas dos clientes: padronizar a partir de "0. New Client (Template)" no drive compartilhado "Clients | Shared", cada vez mais em inglês (Brand Assets, Videos & Content, Commercial (Sales), Documents, Analytics, Reports). Renomear só com aprovação, cliente a cliente.
Perguntas ainda abertas (só GHL, podem esperar): pipelines/estágios, aviso de pagamento, eventos para a Meta, dados de staff, tipo de login.

## Como publicar
- Normal: `sh scripts/publicar.sh "mensagem"` faz tudo abaixo.
- Site: `git commit` + `git push` em `main` (GitHub Pages atualiza em ~1 min).
- Backend:
  ```
  clasp push
  clasp deploy -i AKfycbwoiQpw0B0yMp-wPyxPj2SE9kSrDq8vBDlofYQMuzqsE_baQYhTw4PRslmnORXoehJzAQ -d "descrição"
  ```
  `clasp` precisa de `clasp login` feito uma vez pelo Leo. Configuração inicial feita em 06/12/2026: `appsscript.json` real está em `apps-script/` e o código publicado conferia com o repo.
- Depois de publicar, teste: `curl -sL "<API_URL>?action=ping"` deve responder `bad_password` (servidor no ar, senha configurada). `no_password` significa que `TEAM_PASSWORD` sumiu das propriedades.
- O `clasp clone` baixa os arquivos como `.js`; no repo ficam como `.gs` (o clasp envia os dois do mesmo jeito).

## Testar antes de publicar
- Rode `python3 scripts/servidor-local.py` na pasta do repo (ou `painel-local` do `.claude/launch.json`). Não use `python3 -m http.server`: a fila de 5 conexões faz o macOS recusar parte dos `js/` e abra `http://127.0.0.1:8765/index.html`.
- Em `localhost` o painel carrega `dev/mock.js` e usa **dados falsos**: mesmas ações e formatos do servidor, entra sem senha, atividades e IA ficam no `localStorage`, faixa laranja "MODO DE TESTE" embaixo. Nada vai para o servidor real.
  - `?mock=0` usa o servidor real · `?seed=7` sorteia outros dados · `?lento=1` simula espera longa · `RCS_MOCK.reset()` no console zera atividades e IA falsas.
  - Ao mudar o formato de uma resposta no servidor, atualize o `dev/mock.js` junto.
- Confira no navegador: visão geral, linha do tempo (zoom, rolagem, ciclo), atividades, IA e a largura de celular.
- `scripts/checar-precos.sh` roda sozinho antes de cada commit (`core.hooksPath=.githooks`) e bloqueia preço, valor ou mensalidade em `index.html`, `css/`, `js/` e `dev/`.

## Pendências conhecidas
- Subdomínio `painel.rcsagency.ca` (DNS na GoDaddy) apontando para o GitHub Pages — aguarda o Leo autorizar.
- Pagamento de dezembro da We Wrap It: registrar quando o Leo informar a data.
- Futuro: ligar a edição de vídeo (skill Edvid) ao painel para atualizar status automaticamente.
