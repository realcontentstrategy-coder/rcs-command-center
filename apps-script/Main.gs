/**
 * RCS Command Center - Google Apps Script Web App (v3)
 * - Lê as planilhas dos clientes e classifica os status pelo "Mapa de Status" (IA para status novos)
 * - v3: dados completos por linha, atividades da equipe e análise da IA, protegidos por senha
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   ANTHROPIC_API_KEY  chave da API da Anthropic
 *   TEAM_PASSWORD      senha única da equipe para o painel
 */

const CLIENTS = [
  { key: "lakehouse", name: "Lakehouse", handle: "@lakehouse", spreadsheetId: "1gQwguAaoWHvysL45ADFpQHA8HOrQKJPDKZI5zEM-Vgw", tabHints: ["Content Calendar"] },
  { key: "miguel", name: "Theagentmiguel", handle: "@theagentmiguel", spreadsheetId: "1eXdX3R5JIUSeSHKSTHndcmPc_ZkyoZ0xaQRdVRlpwc0", tabHints: ["Content Calendar", "@theagentmiguel", "agent", "Criação", "CC"] },
  { key: "onpod", name: "OnPod", handle: "@onpod", spreadsheetId: "1SKFYWUTu0Nfb_UjbLkeZECe4f9RY6fEfCk5clwm1Bwo", tabHints: ["Content Calendar"] },
  { key: "wewrapit", name: "WeWrapIt", handle: "@wewrapit", spreadsheetId: "18l_NrviZr5pYhxmBrDRpHwybiLl8zinbhvCeblHvJuQ", tabHints: ["Content Calendar", "@WeWrapIt", "WeWrapIt", "Criação", "CC"] },
  { key: "mbtax", name: "MB Tax", handle: "@mbtax", spreadsheetId: "1I9xdCfxnUId7vKHYd9g20v1WB2w7VSgEtAXromoXb-I", tabHints: ["Content Calendar", "@MB", "MB Tax", "Criação", "CC"] },
  { key: "dzap", name: "DZAP", handle: "@dzapoficial", spreadsheetId: "1YCDYq4UiXwUdc8uDaYNzr6uBEZ8mJYEegdG81Rhz56Y", tabHints: ["Criação de conteúdo", "@DZAP", "DZAP", "Criação", "CC", "Content Calendar"] },
  { key: "pritcf", name: "Pri TCF", handle: "@pritcf", spreadsheetId: "1RJ6za9NRHmjwsFF7RNRVO7mjuAmOAFSG2oGrNTrXrik", tabHints: ["Criação de conteúdo", "@Pri", "TCF", "Criação", "CC", "Content Calendar"] },
  { key: "rcs", name: "RCS", handle: "@RealContentStrategy", spreadsheetId: "1v9J5Gk_606DWr4u_NvEMRd-TSh17rZ_I9QQJQY2dNxY", tabHints: ["@RealContentStrategy", "CC", "Content Calendar", "Criação"] },
  { key: "luielts", name: "Lu IELTS", handle: "@luielts", spreadsheetId: "1jiGkY24wmwKKqmM4b8NCAFjvEA_X4sWcj8KycRi6VMU", tabHints: ["Criação de conteúdo", "@Lu", "IELTS", "Criação", "CC", "Content Calendar"] },
  { key: "leticia", name: "Leticia", handle: "@leticia", spreadsheetId: "1q6lhuyw-PAVR2PR6_DmLH5Dvo1wKww8k_EcFYptIQgs", tabHints: ["@Leticia", "Leticia", "Criação", "CC", "Content Calendar"] }
];

// ============================================================
// ETAPAS DO FLUXO DE PRODUÇÃO (categorias do painel)
// ============================================================
const CATEGORIES = {
  ideia:              "Ideia / banco de ideias, ainda sem roteiro",
  roteiro:            "Roteiro sendo escrito ou aguardando aprovação do roteiro",
  a_gravar:           "Roteiro aprovado, aguardando gravação",
  filmado:            "Vídeo gravado, aguardando o editor começar",
  em_edicao:          "Em edição, a editar ou voltou para ajustes/alterações",
  revisao_interna:    "Editado, aguardando aprovação interna da RCS (gestor revisa o trabalho de alguém mais novo)",
  aguardando_cliente: "Aprovado internamente pela RCS e enviado; aguardando aprovação do cliente",
  aprovado:           "Aprovado pelo cliente, pronto para agendar/postar",
  agendado:           "Agendado para publicação",
  postado:            "Publicado",
  outros:             "Não é etapa de vídeo (blog, arquivado, cancelado, referência etc.)"
};



const AI_MODEL = "claude-haiku-5-5";          // classificação de status
const AI_MODEL_ANALYSIS = "claude-sonnet-5-5"; // análise da semana
const MAP_SHEET_NAME = "Mapa de Status";
const CACHE_MINUTES = 15;

// ============================================================
// ROTEADOR
// ============================================================
function doGet(e) {
  const p = (e && e.parameter) || {};
  // the old no-action address returned every client's rows without a password: closed on 2026-12-09
  if (!p.action) return json({ ok: false, code: "no_action", error: "Missing action." });
  if (ADMIN_ACTIONS.indexOf(p.action) >= 0 || PUBLIC_ACTIONS.indexOf(p.action) >= 0) return json({ ok: false, code: "post_only", error: "Only by POST." });
  return json(handle(p.action, p, p.pw));
}
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents || "{}"); } catch (err) { return json({ ok: false, error: "invalid body" }); }
  if (PUBLIC_ACTIONS.indexOf(body.action) >= 0) return json(handlePublic(body.action, body));
  return json(handle(body.action, body, body.pw));
}
function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function legacyData() {
  try { return getAllClientsData(); }
  catch (error) { return { success: false, error: error.message, timestamp: new Date().toISOString() }; }
}
// Admin area (roadmap step 2): payout now, contracts and finance later. Needs ADMIN_PASSWORD in the script
// properties (set by Leo/Letícia) on top of the team password; the panel sends it only by POST, never in the URL.
const ADMIN_ACTIONS = ["admin_ping", "payout", "payout_mark", "finance", "finance_config", "people_admin", "person_save", "contracts_admin", "contract_save", "status_plan", "status_test", "status_apply", "cycle_invoice", "onb_link", "onb_link_get", "onb_answers_admin", "onb_question_save", "onb_questions_admin", "brand_admin", "bible_generate", "script_rcs_approve", "shooter_link", "shooter_link_get", "shooter_links"];
// the client's onboarding page: no team password, only the secret token of that client (Onboarding.gs)
const PUBLIC_ACTIONS = ["form_get", "form_save", "portal_get", "portal_mark", "portal_review", "shooter_get", "shooter_mark", "upload_start", "upload_done", "shooter_upload_start", "shooter_upload_done"];
function adminCheck(apw) {
  const expected = PropertiesService.getScriptProperties().getProperty("ADMIN_PASSWORD");
  if (!expected) return { ok: false, code: "no_admin_password", error: "Set ADMIN_PASSWORD in the script properties." };
  const cache = CacheService.getScriptCache(), fails = Number(cache.get("admin_fail") || 0);
  if (fails >= 10) return { ok: false, code: "admin_locked", error: "Too many wrong admin passwords. Try again in 15 minutes." };
  if (String(apw || "") !== expected) { cache.put("admin_fail", String(fails + 1), 900); return { ok: false, code: "admin_required", error: "Admin password required." }; }
  return null;
}
function handle(action, p, pw) {
  const expected = PropertiesService.getScriptProperties().getProperty("TEAM_PASSWORD");
  if (!expected) return { ok: false, code: "no_password", error: "Set TEAM_PASSWORD in the script properties." };
  if (String(pw || "") !== expected) return { ok: false, code: "bad_password", error: "Wrong password." };
  if (ADMIN_ACTIONS.indexOf(action) >= 0) { const denied = adminCheck(p.apw); if (denied) return denied; }
  try {
    switch (action) {
      case "ping": return { ok: true };
      case "admin_ping": return { ok: true, admin: true };
      case "finance": return { ok: true, finance: financeData() };
      case "finance_config": return { ok: true, ...financeConfig(p.sheetId) };
      case "data": return { ok: true, data: getDataV3(p.refresh === "1" || p.refresh === true), tasks: listTasks(), ai: latestAI(), people: listPeople(false), contracts: listContracts(false), cycles: listCycles() };
      case "people_admin": return { ok: true, people: listPeople(true) };
      case "person_save": return { ok: true, person: savePerson(p.person || {}) };
      case "status_plan": return { ok: true, plan: statusPlan(p.keys || []) };
      case "status_test": return { ok: true, ...statusTest(p.client || "", !!p.noop) };
      case "status_apply": return { ok: true, result: statusApply(p.keys || [], p.confirm) };
      case "cycle_report": return { ok: true, cycle: markCycle(p.key, p.cycle, "report", p.date) };
      case "cycle_invoice": return { ok: true, cycle: markCycle(p.key, p.cycle, "invoice", p.date) };
      case "brand": return { ok: true, brand: brandProfile(p.key, false, p.refresh === "1" || p.refresh === true) };
      case "brand_admin": return { ok: true, brand: brandProfile(p.key, true, p.refresh === "1" || p.refresh === true) };
      case "files": return { ok: true, files: upFiles(p.key || "") };
      case "upload_start_team": return { ok: true, ...uploadStart(p.key, p.row, p.title, p.file, String(p.who || "team").slice(0, 20), p.origin) };
      case "upload_done_team": return { ok: true, ...uploadDone(p.key, p.row, p.title, p.fileId, String(p.who || "team").slice(0, 20)) };
      case "shooter_links": return { ok: true, links: shooterLinks() };
      case "shooter_link": return { ok: true, ...shooterLink(p.person, p.mode) };
      case "shooter_link_get": return { ok: true, link: shooterLinkToken(p.person) };
      case "client_feedback": return { ok: true, feedback: feedbackRows("", 45), rcs: rcsApprovalList() };
      case "script_rcs_approve": return { ok: true, ...scriptRcsApprove(p.key, p.row, p.title, p.text, !!p.undo) };
      case "script_history": return { ok: true, versions: scriptVersions(p.key, p.row, p.title) };
      case "script_log": return { ok: true, versions: scriptLog(p.key, p.row, p.title, p.text, p.prev) };
      case "bible": return { ok: true, ...bibleGet(p.key) };
      case "bible_save": return { ok: true, ...bibleSave(p.key, p.text, p.status) };
      case "bible_generate": return { ok: true, ...bibleGenerate(p.key, p.lang, p.dry) };
      case "onb_overview": return { ok: true, onb: onbOverview() };
      case "onb_answers": return { ok: true, ...onbAnswers(p.key, false) };
      case "onb_check": return { ok: true, check: onbCheck(p.key, p.item, p.date, p.link, p.note) };
      case "onb_answers_admin": return { ok: true, ...onbAnswers(p.key, true) };
      case "onb_questions_admin": return { ok: true, questions: onbQuestions(true) };
      case "onb_question_save": return { ok: true, question: onbQuestionSave(p.question || {}) };
      case "onb_link": return { ok: true, ...onbLink(p.key, p.name, p.mode) };
      case "onb_link_get": return { ok: true, link: onbLinkToken(p.key) };
      case "contracts_admin": return { ok: true, contracts: listContracts(true) };
      case "contract_save": return { ok: true, contract: saveContract(p.contract || {}) };
      case "tasks": return { ok: true, tasks: listTasks(), ai: latestAI() };
      case "task_add": return { ok: true, task: addTask(p.task || {}) };
      case "task_ensure": return { ok: true, ...ensureTask(p.task || {}, p.match, p.quietDays) };
      case "task_update": return { ok: true, task: updateTask(p.id, p.patch || {}) };
      case "task_delete": deleteTask(p.id); return { ok: true };
      case "calendar": return { ok: true, calendar: readCalendar(p.client || "", p.refresh === true || p.refresh === "1") };
      case "cal_update": return { ok: true, ...calUpdate(p.client || "", p.row, p.patch || {}, p.expect || {}, !!p.dry) };
      case "cal_insert": return { ok: true, ...calInsert(p.client || "", p.row, p.where, p.expect || {}, !!p.dry) };
      case "cal_move": return { ok: true, ...calMove(p.client || "", p.row, p.dir, p.expect || {}, !!p.dry) };
      case "cal_add": return { ok: true, ...calAdd(p.client || "", p.values || {}, !!p.dry) };
      case "payout": return { ok: true, payout: payoutData(p.refresh === true || p.refresh === "1") };
      case "payout_mark": return { ok: true, ...payoutMark(p.items || [], p.date || "", !!p.dry) };
      case "sheet_schema": return { ok: true, schema: sheetSchema(p.client || "") };
      case "task_reorder": return { ok: true, count: reorderTasks(p.ids || [], p.moved || "", p.patch || null) };
      case "tasks_import": return { ok: true, count: importTasks(p.tasks || []) };
      case "ai": return { ok: true, ai: runAnalysis(String(p.prompt || "")) };
      default: return { ok: false, error: "unknown action" };
    }
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
