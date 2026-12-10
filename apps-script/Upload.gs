// ============================================================
// UPLOADS of recorded material (decision of 2026-12-09): video or audio, sent by the client (client link), a video
// shooter (shooter link) or the team (panel). The file goes straight from the browser to Google Drive (resumable
// upload: the server only opens the session), into the client's folder › Videos… › "Raw uploads", named
// CODE_date_who_n.ext. Each file is logged in tab "Arquivos" and tied to the content (client + row); when the
// content's Raw cell is empty, it gets the first file's link. Needs the Drive write permission (autorizarEscritaNoDrive).
// ============================================================
const UP_COLS = ["key", "row", "title", "file_id", "name", "url", "mime", "size", "by", "at"];
const UP_ORIGINS = ["https://realcontentstrategy-coder.github.io", "http://127.0.0.1:8765", "http://localhost:8765"];
const UP_MAX = 20 * 1024 * 1024 * 1024;   // 20 GB
function upSheet() {
  const ss = getDataSpreadsheet(); let sh = ss.getSheetByName("Arquivos");
  if (!sh) { sh = ss.insertSheet("Arquivos"); sh.getRange(1, 1, 1, UP_COLS.length).setValues([UP_COLS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function upFiles(key) {
  const sh = upSheet(), last = sh.getLastRow(); if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, UP_COLS.length).getDisplayValues().filter(x => !key || x[0] === key)
    .map(x => ({ key: x[0], row: Number(x[1]), title: x[2], id: x[3], name: x[4], url: x[5], mime: x[6], size: Number(x[7]) || 0, by: x[8], at: x[9] }));
}
// the client's "Raw uploads" folder (created the first time)
function rawFolder(key) {
  const c = CLIENTS.find(x => x.key === key); if (!c) throw new Error("Unknown client");
  const props = PropertiesService.getScriptProperties(), pk = "RAW_FOLDER_" + key, known = props.getProperty(pk);
  if (known) { try { const f = DriveApp.getFolderById(known); if (!f.isTrashed()) return f; } catch (e) {} }
  const root = brandFolder(c.spreadsheetId); if (!root) throw new Error("The client's folder wasn't found in Clients | Shared.");
  let videos = null; const it = root.getFolders();
  while (it.hasNext()) { const f = it.next(); if (/^videos/i.test(f.getName().trim())) { videos = f; break; } }
  const parent = videos || root; let raw = null; const it2 = parent.getFoldersByName("Raw uploads");
  raw = it2.hasNext() ? it2.next() : parent.createFolder("Raw uploads");
  props.setProperty(pk, raw.getId());
  return raw;
}
// checks that this content can get files and opens the upload; who = "client" | shooter's code | team code
function uploadStart(key, row, title, file, who, origin) {
  if (UP_ORIGINS.indexOf(origin) < 0) throw new Error("Upload not allowed from this page.");
  const mime = String(file && file.type || ""), size = Number(file && file.size) || 0, name = String(file && file.name || "");
  const ext = (name.match(/\.([a-z0-9]{2,5})$/i) || [])[1] || "";
  if (!/^(video|audio)\//.test(mime) && !/^(mov|mp4|m4v|avi|mkv|wav|mp3|m4a|aac|aif|aiff|flac|ogg|webm)$/i.test(ext)) throw new Error("Only video or audio files.");
  if (!size || size > UP_MAX) throw new Error("File too big (limit 20 GB).");
  const ctx = calContext(key), j = Number(row) - ctx.first;
  if (!(j >= 0 && j < ctx.body.length)) throw new Error("This video isn't in the calendar anymore.");
  const cur = calRowValues(ctx, ctx.body[j]);
  if (portalTitle(cur) !== String(title || "").trim()) throw new Error("This video changed in the calendar. Reload the page.");
  const folder = rawFolder(key), code = (portalTitle(cur).match(/^[A-Za-z]{0,3}\d{1,4}/) || [])[0] || portalTitle(cur).slice(0, 30);
  const n = upFiles(key).filter(f => f.row === Number(row)).length + 1;
  const date = Utilities.formatDate(new Date(), ctx.tz || "America/Sao_Paulo", "yyyy-MM-dd");
  const fname = [code, date, who, n].map(s => String(s).replace(/[\\/:*?"<>|]+/g, " ").trim()).join("_") + (ext ? "." + ext.toLowerCase() : "");
  const res = UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,webViewLink,mimeType,size", {
    method: "post", contentType: "application/json; charset=UTF-8", muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken(), "X-Upload-Content-Type": mime || "application/octet-stream", "X-Upload-Content-Length": String(size), Origin: origin },
    payload: JSON.stringify({ name: fname, parents: [folder.getId()] })
  });
  if (res.getResponseCode() !== 200) throw new Error("Drive refused the upload (" + res.getResponseCode() + ").");
  const h = res.getAllHeaders(), url = h.Location || h.location;
  if (!url) throw new Error("Drive didn't open the upload.");
  return { upload: url, name: fname };
}
// after the browser finished sending: confirm the file is in the client's Raw uploads folder, log it, fill Raw if empty
function uploadDone(key, row, title, fileId, who) {
  const folder = rawFolder(key), f = DriveApp.getFileById(String(fileId || ""));
  let inside = false; const ps = f.getParents(); while (ps.hasNext()) if (ps.next().getId() === folder.getId()) inside = true;
  if (!inside) throw new Error("File not found in the client's uploads.");
  const rec = [key, String(row), String(title || "").slice(0, 200), f.getId(), f.getName(), f.getUrl(), f.getMimeType(), String(f.getSize()), String(who).slice(0, 40), new Date().toISOString()];
  withLock(() => { const sh = upSheet(); sh.getRange(sh.getLastRow() + 1, 1, 1, UP_COLS.length).setNumberFormat("@").setValues([rec]); });
  try {
    const ctx = calContext(key), j = Number(row) - ctx.first, cur = calRowValues(ctx, ctx.body[j]);
    if (ctx.idx.raw >= 0 && !String(cur.raw || "").trim() && portalTitle(cur) === String(title || "").trim()) calUpdate(key, row, { raw: f.getUrl() }, { raw: "" });
  } catch (e) { /* the file is logged; the Raw cell is a convenience */ }
  return { file: { id: f.getId(), name: f.getName(), url: f.getUrl(), size: f.getSize(), mime: f.getMimeType(), by: who, at: rec[9] } };
}
// run once in the Apps Script editor after the manifest asks for Drive write access (Leo clicks "Allow")
function autorizarEscritaNoDrive() {
  const f = rawFolder(CLIENTS.find(c => c.key === "rcs").key);
  Logger.log("Drive write OK. RCS uploads folder: " + f.getName() + " · " + f.getUrl());
}
