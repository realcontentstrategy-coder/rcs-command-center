# Jornada do cliente na RCS — base para o Command Center

Tudo o que se sabe até 08/12/2026 sobre como um cliente entra, é atendido e renova na RCS (Real Content Strategy). Serve para desenhar o Command Center como produto: cada etapa abaixo é um lugar onde o painel pode mostrar, cobrar ou automatizar algo.

> Este repositório é público. Aqui **não** entram preços, valores de contrato, quanto cada editor ganha nem finanças da empresa. Quando um desses dados for necessário, pergunte ao Leo e guarde fora do repositório.

## Visão geral em uma linha
Captação → proposta e contrato (dia zero) → onboarding (formulário) → pesquisa de marca e Content Bible → roteiros → gravação → calendário → edição → aprovação interna → aprovação do cliente → agendamento e postagem → distribuição (DM, e-mail, anúncios) → fim do ciclo (relatório + cobrança) → renovação.

## 1. Captação
- Hoje os clientes chegam quase todos por **indicação**.
- Funil pago (anúncio com formulário instantâneo → ligação → proposta) gerou leads qualificados e ligações, mas ainda não fechou contrato sozinho.
- Ímã de leads em construção: **RCS Growth System**, a metodologia de marketing e funil dada de graça; a implementação é o serviço pago. Haverá versão em inglês para clientes canadenses.
- Canais da marca: site realcontentstrategy.com (migrando para GoHighLevel), domínio rcsagency.ca (site GHL), LinkedIn do Leo (posicionamento como especialista em tráfego, funil e CRM).
- Plano de dezembro/2026: redefinir o cliente ideal (tendência: negócios tradicionais com pouca presença em redes), subir o valor percebido do site e só então religar os anúncios.
- CRM: GoHighLevel (WeSales).

## 2. Proposta e contrato
- Serviços vendidos: pacote de vídeos por mês, gestão de anúncios (Meta), acompanhamento e melhoria de CRM, pacote extra de gravação com videomaker (termo aditivo ao contrato).
- O contrato em PDF fica na pasta **Confidencial** do cliente no Drive e é a fonte oficial do volume contratado (quantos conteúdos por ciclo).
- **Dia zero = assinatura do contrato.** Toda a linha do tempo planejada nasce dele.
- Modelo atual: preparação de ~28 dias, depois ciclos (lotes) de postagem a cada ~30 dias; pagamento atrelado à entrega do lote (vídeos postados). We Wrap It é mensal, com pagamento todo mês.
- Decisões da reunião de 07/12/2026:
  - Vender a **pesquisa de marca / Content Bible como produto de entrada**, separado, antes do pacote de vídeos (é a parte mais demorada e hoje sai de graça).
  - Avaliar **contrato mínimo de 6 meses**. Conteúdo leva mais de 3 meses para provar resultado, e clientes de 3 meses (ex.: Lakehouse) correm risco de sair antes.

## 3. Onboarding
- Cliente preenche um **Google Form de onboarding**.
- Um Apps Script transforma a resposta num rascunho da Bible ("DRAFT") na pasta do cliente. Um especialista revisa; tirar "DRAFT" do nome do arquivo = aprovado. Bibles aprovadas alimentam os próximos rascunhos.
- Estrutura no Drive compartilhado (hello@realcontentstrategy.com), uma pasta por cliente:
  - planilha do cliente (Content Calendar)
  - `Documentos/` → formulário de onboarding, Content Bible, `Scripts Docs/`
  - `Confidencial/` → contrato (não aparece para o time)
  - pastas de vídeo bruto ("To edit") e editado (ex.: `Edited_S15_OnPod`)

## 4. Pesquisa de marca e Content Bible
- Content Bible = documento técnico de estratégia e plano de conteúdo; é a base dos roteiros. Clientes com Bible: Agent Miguel, Lakehouse Immigration, MB Tax, Worryless Academy.
- Inclui pesquisa de concorrentes e referências. A IA da Meta foi citada como boa para buscar perfis e referências.
- Falta uma **Video Editing Bible por cliente** (zoom, cortes, fonte, posição, transições, estilo de animação, referências). É o que destrava a edição por IA.
- Exemplo de padrão de marca já definido: carrosséis da MB Tax (capa de impacto + páginas limpas, fotos reais, CTA "Comente MB").

## 5. Roteiros
- Escritos em lotes mensais em Google Docs na pasta `Scripts Docs` (ex.: `RCS_Scripts_OnPod_October_2026_EN`). Cada roteiro é uma linha `Script N: título` com marcas ✅ ☑️ ➡️.
- Na planilha, o conteúdo se chama `S<N>_<Cliente>_<título>` (`S15_OnPod_...` = `Script 15`).
- Roteiro escrito e fora do calendário = backlog. O painel já mostra isso como bolinha amarela tracejada.
- O cliente aprova os roteiros ("Script - for approval").

## 6. Gravação
- Sessão presencial de gravação é a **âncora de datas**: tudo precisa estar pronto até esse dia.
- Depois vem a transferência e organização dos arquivos da câmera nas pastas do cliente.
- Pacote opcional de videomaker; a ideia é juntar gravações de vários clientes para viabilizar.

## 7. Calendário (planilha "Content Calendar")
Colunas do padrão em inglês (Lakehouse, Miguel, OnPod, We Wrap It):
- **Datas:** Posting Date, Delivery Date (prazo do editor), Expected, Date it was delivered.
- **Conteúdo:** Type of post (título `S#_...`), Script (hook), Captions.
- **Andamento:** Status, Editor, Strategy, Freebie/Link.
- **Links:** raw, edited, Instagram.
- **Pagamento ao editor:** Editor Paym., data em que foi pago.

Lista de status: Idea, Need to create script, Script - for approval, To record, Recorded, To edit, Edited, Approved - RCS, Change, Approved, Scheduled, Posted, Posted Trials, Not posted, Canceled, Not approved - Re make.

DZAP, Pri TCF, RCS, Lu IELTS e Leticia usam planilhas em português e com outro formato.

## 8. Edição
- Editores freelancers, pagos por vídeo (valor não entra aqui). Nomes nas planilhas: Leticia Lima, Marques Daniel, Ane Caroline, Alan Chaves, Marcelle, Gabs.
- O editor responde pelas etapas Recorded/To edit, com prazo = Delivery Date (ou Posting Date, se não houver).
- Payout: no fim do mês, contar os vídeos entregues e ainda não pagos por editor, depois marcar como pagos. Já existe no painel; o Leo quer isso **visível só para o administrador**.
- **Edição com IA (Edvid)** em teste. Precisa de vídeo bruto, roteiro, guideline e referências do cliente. Nasce um papel novo: **operador de edição**, mais artístico que técnico. A IA também pode gerar a legenda do Instagram.

## 9. Aprovação
- **Interna:** vídeo de editor mais novo passa por alguém sênior da RCS ("Approved - RCS").
- **Do cliente:** o cliente aprova tudo o que é postado ("Approved", ou "Change" para pedir ajuste). Visão futura: portal do cliente com prévias para aprovar e ver entregas.

## 10. Agendamento, postagem e distribuição
- Scheduled → Posted no Instagram. O link do post volta para a planilha.
- **Freebies e DMs:** automação no Gaio (não ManyChat). O comentário com palavra-chave entrega o material.
- **E-mail marketing:** sequências de nutrição (ex.: MB Tax, por interesse: pessoa física/jurídica × Brasil/Canadá) escritas a partir dos roteiros e validadas pelo time antes de entrar. Existe uma automação de e-mail que lê as planilhas; entender onde roda e quais colunas lê antes de mudar a fonte de dados (etapa 3).
- **Anúncios:** gestão de Meta Ads para alguns clientes.

## 11. Fim do ciclo
- Quando o número de posts do lote bate o contratado, deveria disparar:
  - o **relatório de métricas** para o cliente (ex.: análises de Instagram com Windsor.ai: Reels como melhor formato, dias de postagem em massa derrubando a média);
  - a **invoice** do lote.
- O painel já compara o planejado (contrato) com o real (postagens) e mostra o atraso em dias.

## 12. Renovação e expansão
- Risco principal: cliente de contrato curto sair antes do conteúdo dar resultado.
- Expansão: anúncios, CRM, pacote de gravação, consultoria de processo comercial.

## Clientes (dez/2026)
| Cliente | Gestão de conta | Formato |
|---|---|---|
| Lakehouse Immigration | Flávia | contrato por lotes de 12, início 01/09/2026 |
| The Agent Miguel | Flávia | lotes de 10, início 02/09/2026 |
| OnPod | Flávia (desde meados de nov.) | lotes de 20, início 26/09/2026 |
| We Wrap It | Mony | mensal, 20 por mês, início 05/10/2026 |
| MB Tax | Mony | lotes de 20 (ciclo 10+) |
| DZAP (Do Zero à Proficiência) | Mony | empresa do grupo |
| Pri TCF | Mony | |
| Lu IELTS, Leticia, RCS (própria marca) | | |

## Papéis (nomes futuros combinados em 07/12)
- **Administrador:** vê tudo, inclusive contratos, pagamentos e payout.
- **Gestor de conta:** dono do relacionamento e do cronograma do cliente.
- **Gestor de conteúdo:** roteiros, calendário, legendas.
- **Operador de edição:** edita com IA a partir de referências e guidelines.
- **Editor:** só a sua fila e os seus prazos.
- **Cliente:** portal com entregas, aprovações e marcos de pagamento.

## Dores de hoje
- Processo manual: tarefas da reunião semanal reescritas num documento confuso; planilhas desatualizadas (status faltando, linhas ocultas, canceladas no meio).
- Roteiros fora da pasta padrão.
- Ninguém vê de forma rápida que um cliente está ficando sem conteúdo à frente.
- Fim do mês: payout dos editores calculado à mão.

## Direção
- Curto prazo: o painel como ferramenta de gestão, lendo as planilhas.
- Médio prazo: os dados passam a morar na plataforma e as planilhas viram backup (etapa 3, back-end com o Neri).
- Depois: edição por IA ligada ao fluxo de aprovação; portal do cliente; relatório e cobrança disparados no fim do ciclo.
- Medir horas economizadas (ex.: 4 h para organizar uma planilha × clientes × mês) para mostrar o valor da plataforma.

## Perguntas em aberto (confirmar com o Leo)
- Onde roda a automação de e-mail e quais colunas ou status ela lê?
- Formato exato do relatório de fim de ciclo e quem envia.
- Quais etapas o cliente deve ver no portal.
- Regras de lote e pagamento de MB Tax, DZAP e dos demais clientes sem contrato no `CONTRACTS`.
