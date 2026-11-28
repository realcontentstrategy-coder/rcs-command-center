/**
 * RCS Command Center - Google Apps Script Web App (v2 com IA)
 * Lê as planilhas dos clientes, classifica os status pelo "Mapa de Status"
 * (status novos são classificados pela IA) e devolve JSON para o painel.
 * Chave da IA: Configurações do projeto > Propriedades do script > ANTHROPIC_API_KEY
 */

const CLIENTS = [
  {
    name: "RCS",
    handle: "@RealContentStrategy",
    spreadsheetId: "1v9J5Gk_606DWr4u_NvEMRd-TSh17rZ_I9QQJQY2dNxY",
    tabHints: ["@RealContentStrategy", "CC", "Content Calendar", "Criação"]
  },
  {
    name: "DZAP",
    handle: "@dzapoficial",
    spreadsheetId: "1YCDYq4UiXwUdc8uDaYNzr6uBEZ8mJYEegdG81Rhz56Y",
    tabHints: ["@DZAP", "DZAP", "Criação", "CC", "Content Calendar"]
  },
  {
    name: "WeWrapIt",
    handle: "@wewrapit",
    spreadsheetId: "18l_NrviZr5pYhxmBrDRpHwybiLl8zinbhvCeblHvJuQ",
    tabHints: ["@WeWrapIt", "WeWrapIt", "Criação", "CC", "Content Calendar"]
  },
  {
    name: "MB Tax",
    handle: "@mbtax",
    spreadsheetId: "1I9xdCfxnUId7vKHYd9g20v1WB2w7VSgEtAXromoXb-I",
    tabHints: ["@MB", "MB Tax", "Criação", "CC", "Content Calendar"]
  },
  {
    name: "Lu IELTS",
    handle: "@luielts",
    spreadsheetId: "1jiGkY24wmwKKqmM4b8NCAFjvEA_X4sWcj8KycRi6VMU",
    tabHints: ["@Lu", "IELTS", "Criação", "CC", "Content Calendar"]
  },
  {
    name: "Pri TCF",
    handle: "@pritcf",
    spreadsheetId: "1RJ6za9NRHmjwsFF7RNRVO7mjuAmOAFSG2oGrNTrXrik",
    tabHints: ["@Pri", "TCF", "Criação", "CC", "Content Calendar"]
  },
  {
    name: "Theagentmiguel",
    handle: "@theagentmiguel",
    spreadsheetId: "1eXdX3R5JIUSeSHKSTHndcmPc_ZkyoZ0xaQRdVRlpwc0",
    tabHints: ["@theagentmiguel", "agent", "Criação", "CC", "Content Calendar"]
  },
  {
    name: "Leticia",
    handle: "@leticia",
    spreadsheetId: "1q6lhuyw-PAVR2PR6_DmLH5Dvo1wKww8k_EcFYptIQgs",
    tabHints: ["@Leticia", "Leticia", "Criação", "CC", "Content Calendar"]
  }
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

const AI_MODEL = "claude-haiku-5-5";
const MAP_SHEET_NAME = "Mapa de Status";

// ============================================================
// FUNÇÃO PRINCIPAL - chamada pelo painel via fetch()
// ============================================================
function doGet(e) {
  let result;
  try {
    result = getAllClientsData();
  } catch (error) {
    result = { success: false, error: error.message, timestamp: new Date().toISOString() };
  }
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

// ============================================================
// LEITURA DE TODAS AS PLANILHAS
// ============================================================
function getAllClientsData() {
  const timestamp = new Date().toISOString();
  const errors = [];
  const raws = [];

  // 1ª passada: lê as linhas cruas de todas as planilhas
  for (const client of CLIENTS) {
    try {
      raws.push({ client, raw: readClientSheet(client) });
    } catch (error) {
      errors.push({ client: client.name, error: error.message });
      raws.push({ client, error: error.message });
    }
  }

  // 2ª: status nunca vistos -> IA (ou regras) -> grava no Mapa de Status
  const statusMap = loadStatusMap();
  const unknown = {};
  for (const r of raws) {
    if (!r.raw) continue;
    for (const p of r.raw.posts) {
      const key = statusKey(p.statusRaw);
      if (statusMap[key] || unknown[key]) {
        if (unknown[key] && unknown[key].examples.length < 3 && p.title) unknown[key].examples.push(p.title.slice(0, 80));
        continue;
      }
      unknown[key] = { status: p.statusRaw, client: r.client.name, examples: p.title ? [p.title.slice(0, 80)] : [] };
    }
  }
  let aiInfo = null;
  if (Object.keys(unknown).length) {
    aiInfo = registerNewStatuses(Object.values(unknown), statusMap);
  }

  // 3ª: classifica e calcula métricas
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const clientsData = raws.map(r => {
    if (!r.raw) return createEmptyClientData(r.client, r.error);
    const posts = r.raw.posts.map(p => {
      const entry = statusMap[statusKey(p.statusRaw)];
      p.status = entry ? entry.categoria : ruleCategory(p.statusRaw);
      return p;
    });
    const metrics = calculateMetrics(posts, today);
    return {
      name: r.client.name,
      handle: r.client.handle,
      spreadsheetId: r.client.spreadsheetId,
      sheetName: r.raw.sheetName,
      totalRows: posts.length,
      metrics: metrics,
      recentPosts: getRecentPosts(posts, today, 7),
      statusBreakdown: posts.reduce((acc, p) => { const k = p.statusRaw + " → " + p.status; acc[k] = (acc[k] || 0) + 1; return acc; }, {}),
      pendingPosts: posts.filter(p => p.status !== "postado").map(p => ({ row: p.row, date: p.date, statusRaw: p.statusRaw, status: p.status, title: p.title, editor: p.editor })),
      hasData: posts.length > 0,
      error: null
    };
  });

  return {
    success: true,
    timestamp: timestamp,
    categories: CATEGORIES,
    statusMapUrl: getMapSpreadsheet().getUrl(),
    ai: aiInfo,
    clients: clientsData,
    errors: errors.length > 0 ? errors : null
  };
}

// ============================================================
// LEITURA DE UMA PLANILHA DE CLIENTE (linhas cruas)
// ============================================================
function readClientSheet(client) {
  const ss = SpreadsheetApp.openById(client.spreadsheetId);
  const tz = ss.getSpreadsheetTimeZone();
  const sheet = findContentCalendarSheet(ss, client.tabHints);
  if (!sheet) {
    throw new Error(`Aba do calendário de conteúdo não encontrada. Abas disponíveis: ${ss.getSheets().map(s => s.getName()).join(', ')}`);
  }
  const sheetName = sheet.getName();
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) return { sheetName, posts: [] };

  const { headerRow, dateCol, statusCol, titleCols, editorCol } = detectColumns(data);
  if (statusCol === -1) throw new Error(`Coluna 'Status' não encontrada na aba '${sheetName}'`);

  const posts = [];
  for (let i = headerRow + 1; i < data.length; i++) {
    const row = data[i];
    const statusRaw = String(row[statusCol] || "").trim();
    if (!statusRaw) continue;

    let postDateStr = null;
    if (dateCol !== -1 && row[dateCol]) {
      const postDate = parseDate(row[dateCol]);
      if (postDate) postDateStr = formatDate(postDate, tz);
    }
    let title = "";
    for (const c of titleCols) {
      const t = String(row[c] || "").trim();
      if (t) { title = t; break; }
    }
    posts.push({
      row: i + 1,
      date: postDateStr,
      statusRaw: statusRaw,
      title: title,
      editor: editorCol !== -1 ? String(row[editorCol] || "").trim() : ""
    });
  }
  return { sheetName, posts };
}

// ============================================================
// MAPA DE STATUS (planilha editável) + IA
// ============================================================
function statusKey(s) {
  return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
}

function getMapSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty("STATUS_MAP_ID");
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) {}
  }
  const ss = SpreadsheetApp.create("RCS Painel – Mapa de Status");
  const sh = ss.getSheets()[0];
  sh.setName(MAP_SHEET_NAME);
  sh.getRange(1, 1, 1, 6).setValues([["Status (como está na planilha)", "Categoria", "Origem", "Cliente", "Visto pela 1ª vez", "Motivo"]])
    .setFontWeight("bold").setBackground("#fde68a");
  sh.setFrozenRows(1);
  sh.setColumnWidth(1, 260); sh.setColumnWidth(2, 170); sh.setColumnWidth(6, 420);
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(CATEGORIES), true).build();
  sh.getRange("B2:B1000").setDataValidation(rule);

  const leg = ss.insertSheet("Categorias");
  leg.getRange(1, 1, 1, 2).setValues([["Categoria", "Significado"]]).setFontWeight("bold").setBackground("#fde68a");
  leg.getRange(2, 1, Object.keys(CATEGORIES).length, 2).setValues(Object.entries(CATEGORIES));
  leg.setColumnWidth(1, 170); leg.setColumnWidth(2, 600);
  leg.getRange(Object.keys(CATEGORIES).length + 3, 1).setValue(
    "Para corrigir uma classificação, mude a coluna Categoria na aba 'Mapa de Status' e escreva 'manual' em Origem. O painel usa este mapa na próxima atualização.");

  props.setProperty("STATUS_MAP_ID", ss.getId());
  return ss;
}

function loadStatusMap() {
  const sh = getMapSpreadsheet().getSheetByName(MAP_SHEET_NAME);
  const map = {};
  const last = sh.getLastRow();
  if (last < 2) return map;
  const rows = sh.getRange(2, 1, last - 1, 2).getValues();
  for (const [status, cat] of rows) {
    const c = String(cat || "").trim();
    if (status && CATEGORIES[c]) map[statusKey(status)] = { categoria: c };
  }
  return map;
}

function registerNewStatuses(items, statusMap) {
  let ai = {};
  let info = { used: false, count: items.length };
  try {
    ai = classifyWithAI(items);
    info.used = Object.keys(ai).length > 0;
  } catch (e) {
    info.error = e.message;
  }
  const now = Utilities.formatDate(new Date(), "America/Sao_Paulo", "dd/MM/yyyy HH:mm");
  const rows = items.map(it => {
    const r = ai[it.status];
    const fromAI = r && CATEGORIES[r.categoria];
    const cat = fromAI ? r.categoria : ruleCategory(it.status);
    statusMap[statusKey(it.status)] = { categoria: cat };
    return [it.status, cat, fromAI ? "IA" : "regra (sem IA)", it.client, now, fromAI ? (r.motivo || "") : ""];
  });
  const lock = LockService.getScriptLock();
  if (lock.tryLock(15000)) {
    try {
      const sh = getMapSpreadsheet().getSheetByName(MAP_SHEET_NAME);
      const existing = loadStatusMap();
      const fresh = rows.filter(r => !existing[statusKey(r[0])]);
      if (fresh.length) sh.getRange(sh.getLastRow() + 1, 1, fresh.length, 6).setValues(fresh);
    } finally {
      lock.releaseLock();
    }
  }
  return info;
}

function classifyWithAI(items) {
  const key = PropertiesService.getScriptProperties().getProperty("ANTHROPIC_API_KEY");
  if (!key) return {};

  const prompt =
`Você classifica status de planilhas de produção de vídeos de uma agência de conteúdo (RCS).
Cada cliente tem uma planilha própria, com status escritos de formas diferentes (português e inglês).

Fluxo da agência: ideia → roteiro (escrito e aprovado) → gravação → edição → revisão interna da RCS
(quando o vídeo foi feito por alguém mais novo, um gestor aprova antes) → envio ao cliente → aprovação do
cliente → agendamento → postagem. "Aprovado - RCS" / "Approved - RCS" significa aprovado internamente e
aguardando o cliente. "Aprovado"/"Approved" sem RCS significa aprovado pelo cliente. Pedidos de
alteração ("Change", "Ajustes") voltam para edição.

Categorias possíveis:
${Object.entries(CATEGORIES).map(([k, v]) => `- ${k}: ${v}`).join("\n")}

Status para classificar (com cliente e exemplos de títulos):
${items.map(it => `- "${it.status}" (cliente: ${it.client}${it.examples.length ? "; ex.: " + it.examples.join(" | ") : ""})`).join("\n")}

Responda SOMENTE com um JSON no formato:
{"<status exatamente como recebido>": {"categoria": "<uma das categorias>", "motivo": "<frase curta>"}}`;

  const res = UrlFetchApp.fetch("https://api.anthropic.com/v1/messages", {
    method: "post",
    contentType: "application/json",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    payload: JSON.stringify({ model: AI_MODEL, max_tokens: 4000, messages: [{ role: "user", content: prompt }] }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error("IA respondeu " + res.getResponseCode() + ": " + res.getContentText().slice(0, 200));
  const text = JSON.parse(res.getContentText()).content.map(c => c.text || "").join("");
  return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
}

// Reenvia para a IA tudo que foi classificado só por regra (rodar após configurar a chave)
function reclassificarComIA() {
  const sh = getMapSpreadsheet().getSheetByName(MAP_SHEET_NAME);
  const last = sh.getLastRow();
  if (last < 2) return "Mapa vazio";
  const values = sh.getRange(2, 1, last - 1, 6).getValues();
  const items = values.filter(r => String(r[2]).indexOf("regra") === 0)
    .map(r => ({ status: String(r[0]), client: String(r[3]), examples: [] }));
  if (!items.length) return "Nada para reclassificar";
  const ai = classifyWithAI(items);
  let n = 0;
  values.forEach((r, i) => {
    const a = ai[String(r[0])];
    if (String(r[2]).indexOf("regra") === 0 && a && CATEGORIES[a.categoria]) {
      sh.getRange(i + 2, 2, 1, 1).setValue(a.categoria);
      sh.getRange(i + 2, 3, 1, 1).setValue("IA");
      sh.getRange(i + 2, 6, 1, 1).setValue(a.motivo || "");
      n++;
    }
  });
  return n + " status reclassificados pela IA";
}

// Rodar uma vez no editor: cria o Mapa de Status e autoriza os acessos
function setup() {
  const r = getAllClientsData();
  Logger.log("Mapa de Status: " + r.statusMapUrl);
  Logger.log("IA: " + JSON.stringify(r.ai));
  return r.statusMapUrl;
}

// Classificação por regras (usada quando não há IA ou como reserva)
function ruleCategory(statusRaw) {
  const s = statusKey(statusRaw);
  const has = (...w) => w.some(x => s.includes(x));
  if (has("postado", "posted", "publicado")) return "postado";
  if (has("agendado", "scheduled")) return "agendado";
  if (has("aprovado", "approved") && has("rcs", "interno")) return "aguardando_cliente";
  if (has("enviado", "sent to client", "aguardando cliente")) return "aguardando_cliente";
  if (has("aprovado", "approved") && has("gravar", "record")) return "a_gravar";
  if (has("a gravar", "to record")) return "a_gravar";
  if (has("roteiro", "script")) return "roteiro";
  if (has("a aprovar", "to approve", "review", "revis")) return "revisao_interna";
  if (has("aprovado", "approved")) return "aprovado";
  if (s === "editado" || s === "edited") return "revisao_interna";
  if (has("edi", "edit", "change", "ajuste", "altera")) return "em_edicao";
  if (has("gravado", "filmado", "recorded", "filmed")) return "filmado";
  if (has("ideia", "idea")) return "ideia";
  return "outros";
}

// ============================================================
// ENCONTRAR ABA DO CALENDÁRIO DE CONTEÚDO
// ============================================================
function findContentCalendarSheet(ss, hints) {
  const isOld = (n) => /antigo|old|copy of|c[oó]pia|backup/i.test(n);
  const sheets = ss.getSheets().filter(s => !isOld(s.getName()));

  for (const hint of hints) {
    for (const sheet of sheets) {
      if (sheet.getName().trim().toLowerCase() === hint.toLowerCase() && hasStatusColumn(sheet)) return sheet;
    }
  }
  for (const hint of hints) {
    for (const sheet of sheets) {
      if (sheet.getName().toLowerCase().includes(hint.toLowerCase()) && hasStatusColumn(sheet)) return sheet;
    }
  }
  for (const sheet of sheets) {
    const name = sheet.getName();
    if (/Settings|Tracker|Goals|Pilares|Infos|Monthly|Anual|Testes/.test(name)) continue;
    if (hasStatusColumn(sheet)) return sheet;
  }
  return null;
}

function hasStatusColumn(sheet) {
  try {
    const firstRows = sheet.getRange(1, 1, Math.min(5, sheet.getLastRow()), sheet.getLastColumn()).getValues();
    for (const row of firstRows) for (const cell of row) if (String(cell).toLowerCase().trim() === "status") return true;
  } catch (e) {}
  return false;
}

// ============================================================
// DETECTAR COLUNAS DA PLANILHA
// ============================================================
function detectColumns(data) {
  let headerRow = -1, dateCol = -1, statusCol = -1, editorCol = -1;
  let titleCands = [];
  const titlePriority = ["conteúdo/ script", "conteúdo/script", "conteudo/script", "script", "roteiro", "título", "titulo", "title", "content", "conteúdo", "tipo de post", "type of post"];

  for (let i = 0; i < Math.min(5, data.length); i++) {
    const row = data[i];
    if (!row.some(c => String(c).toLowerCase().trim() === "status")) continue;
    headerRow = i;
    for (let j = 0; j < row.length; j++) {
      const cell = String(row[j]).toLowerCase().trim();
      if (cell === "status" && statusCol === -1) statusCol = j;
      else if (["posting date", "data de postagem", "data de publicação", "data"].includes(cell) && dateCol === -1) dateCol = j;
      else if (cell === "editor" && editorCol === -1) editorCol = j;
      const p = titlePriority.indexOf(cell);
      if (p !== -1) titleCands.push({ j, p });
    }
    break;
  }
  const titleCols = titleCands.sort((a, b) => a.p - b.p).map(x => x.j);
  return { headerRow, dateCol, statusCol, titleCols, editorCol };
}

// ============================================================
// MÉTRICAS
// ============================================================
function calculateMetrics(posts, today) {
  const thisMonth = today.getMonth();
  const thisYear = today.getFullYear();
  const metrics = { total: posts.length, thisMonth: { total: 0, postado: 0 } };
  for (const k of Object.keys(CATEGORIES)) metrics[k] = 0;

  for (const post of posts) {
    const cat = CATEGORIES[post.status] ? post.status : "outros";
    metrics[cat]++;
    if (post.date) {
      const parts = post.date.split('/');
      if (parseInt(parts[1]) - 1 === thisMonth && parseInt(parts[2]) === thisYear) {
        metrics.thisMonth.total++;
        if (cat === "postado") metrics.thisMonth.postado++;
      }
    }
  }
  metrics.percentPostado = metrics.total > 0 ? Math.round((metrics.postado / metrics.total) * 100) : 0;
  metrics.filaEdicao = metrics.em_edicao + metrics.filmado;
  return metrics;
}

// ============================================================
// HELPERS
// ============================================================
function parseDate(value) {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  const parts = String(value).trim().split('/');
  if (parts.length === 3) {
    const d = parseInt(parts[0]), m = parseInt(parts[1]) - 1, y = parseInt(parts[2]);
    if (!isNaN(d) && !isNaN(m) && !isNaN(y)) return new Date(y, m, d, 12);
  }
  const parsed = new Date(String(value));
  return isNaN(parsed.getTime()) ? null : parsed;
}

function formatDate(date, tz) {
  if (!date) return null;
  return Utilities.formatDate(date, tz || Session.getScriptTimeZone(), "dd/MM/yyyy");
}

function getRecentPosts(posts, today, days) {
  const startDate = new Date(today); startDate.setDate(startDate.getDate() - days);
  const endDate = new Date(today); endDate.setDate(endDate.getDate() + days);
  return posts.filter(p => {
    if (!p.date) return false;
    const pt = p.date.split('/');
    const d = new Date(parseInt(pt[2]), parseInt(pt[1]) - 1, parseInt(pt[0]));
    return d >= startDate && d <= endDate;
  }).map(p => ({ row: p.row, date: p.date, status: p.status, statusRaw: p.statusRaw, title: p.title, editor: p.editor }));
}

function createEmptyClientData(client, errorMsg) {
  const metrics = { total: 0, thisMonth: { total: 0, postado: 0 }, percentPostado: 0, filaEdicao: 0 };
  for (const k of Object.keys(CATEGORIES)) metrics[k] = 0;
  return {
    name: client.name, handle: client.handle, spreadsheetId: client.spreadsheetId,
    sheetName: null, totalRows: 0, metrics, recentPosts: [], statusBreakdown: {}, pendingPosts: [],
    hasData: false, error: errorMsg
  };
}
