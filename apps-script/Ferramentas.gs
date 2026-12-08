// ============================================================
// ESTRUTURA DAS PLANILHAS (só leitura): cabeçalhos, listas de opções e volume por cliente.
// Base para replicar o calendário de conteúdo dentro do painel. Não devolve valores das células.
// ============================================================
function sheetSchema(onlyKey) {
  const since = new Date(2026, 7, 1);
  return CLIENTS.filter(c => !onlyKey || c.key === onlyKey).map(client => {
    try {
      const ss = SpreadsheetApp.openById(client.spreadsheetId);
      const sheet = findContentCalendarSheet(ss, client.tabHints);
      if (!sheet) return { key: client.key, error: "aba não encontrada", tabs: ss.getSheets().map(s => s.getName()) };
      const lastRow = sheet.getLastRow(), lastCol = sheet.getLastColumn();
      const top = sheet.getRange(1, 1, Math.min(6, lastRow), lastCol).getValues();
      let h = top.findIndex(r => r.some(c => String(c).toLowerCase().trim() === "status")); if (h < 0) h = 0;
      const headers = top[h].map(String);
      const first = h + 2, n = Math.max(0, lastRow - h - 1);
      const body = n ? sheet.getRange(first, 1, n, lastCol) : null;
      const vals = body ? body.getValues() : [];
      const dv = n ? sheet.getRange(first, 1, Math.min(n, 60), lastCol).getDataValidations() : [];
      const fm = n ? sheet.getRange(first, 1, Math.min(n, 60), lastCol).getFormulas() : [];
      const head = headers.map(x => x.toLowerCase());
      const dateCol = head.findIndex(x => /(posting|post|publish).*date|data.*(postagem|publica)|^data$/.test(x));
      const filled = vals.filter(r => r.some(c => c !== "" && c !== false)).length;
      const recent = dateCol < 0 ? null : vals.filter(r => r[dateCol] instanceof Date && r[dateCol] >= since).length;
      const cols = headers.map((name, i) => {
        const rules = dv.map(r => r[i]).filter(Boolean);
        let kind = "", options = [];
        if (rules.length) {
          const r = rules[0], t = r.getCriteriaType(), args = r.getCriteriaValues();
          kind = String(t);
          if (t === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) options = (args[0] || []).slice(0, 40).map(String);
          if (t === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) options = ["(intervalo) " + args[0].getA1Notation()];
        }
        const types = {}; vals.slice(0, 200).forEach(r => { const v = r[i]; if (v === "" ) return; const k = v instanceof Date ? "data" : typeof v; types[k] = (types[k] || 0) + 1; });
        return { i, name, hidden: sheet.isColumnHiddenByUser(i + 1), width: sheet.getColumnWidth(i + 1), kind, options,
          formula: fm.some(r => r[i]), types, links: n ? 0 : 0 };
      });
      return { key: client.key, name: client.name, tab: sheet.getName(), headerRow: h + 1, frozen: sheet.getFrozenRows(), rows: filled,
        sinceAug: recent, cols, cf: sheet.getConditionalFormatRules().length, otherTabs: ss.getSheets().map(s => s.getName()).filter(x => x !== sheet.getName()) };
    } catch (e) { return { key: client.key, error: String(e.message || e) }; }
  });
}

// ============================================================
// ANÁLISE DA IA (prompt montado pelo painel)
// ============================================================
function latestAI() {
  const sh = getDataSpreadsheet().getSheetByName("IA"); const last = sh.getLastRow(); if (last < 2) return null;
  const r = sh.getRange(last, 1, 1, 2).getValues()[0];
  try { return { at: Number(r[0]), result: JSON.parse(r[1]) }; } catch (e) { return null; }
}
function callClaude(model, prompt, maxTokens) {
  const key = PropertiesService.getScriptProperties().getProperty("ANTHROPIC_API_KEY");
  if (!key) throw new Error("Set ANTHROPIC_API_KEY in the script properties.");
  const res = UrlFetchApp.fetch("https://api.anthropic.com/v1/messages", {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    payload: JSON.stringify({ model: model, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] })
  });
  if (res.getResponseCode() !== 200) throw new Error("AI answered " + res.getResponseCode() + ": " + res.getContentText().slice(0, 200));
  return JSON.parse(res.getContentText()).content.map(c => c.text || "").join("");
}
function extractJson(text) {
  const t = String(text).replace(/```(json)?/g, "");
  return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
}
function runAnalysis(prompt) {
  if (!prompt || prompt.length > 200000) throw new Error("Invalid prompt");
  const text = callClaude(AI_MODEL_ANALYSIS, prompt + "\n\nIMPORTANTE: responda com JSON válido, sem comentários, sem texto fora do JSON, aspas duplas escapadas dentro dos textos.", 8000);
  let result;
  try { result = extractJson(text); }
  catch (e) {
    // conserta o JSON com uma segunda chamada curta
    const fixed = callClaude(AI_MODEL, "Corrija este conteúdo para ser um JSON válido, mantendo o mesmo texto e estrutura. Responda só com o JSON corrigido.\n\n" + text, 8000);
    result = extractJson(fixed);
  }
  const at = Date.now();
  getDataSpreadsheet().getSheetByName("IA").appendRow([at, JSON.stringify(result)]);
  return { at, result };
}

// Rodar uma vez no editor depois de colar esta versão: cria a planilha de dados e testa a leitura
function setupV3() {
  const ss = getDataSpreadsheet();
  const d = getDataV3(true);
  Logger.log("Planilha de dados: " + ss.getUrl());
  Logger.log("Clientes lidos: " + d.clients.map(c => c.name + "=" + c.rows.length + (c.error ? " (" + c.error + ")" : "")).join(", "));
}


