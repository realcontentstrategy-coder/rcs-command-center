// ============================================================
// BRAND PROFILE (roadmap D2) — reads each client's Drive folder (Clients | Shared › "NN - Client") and checks it
// against the template "0. New Client (Template)". Read only: nothing is created, moved or renamed here.
// The client folder is found from the client's planning sheet: the ancestor right below "Clients | Shared".
// "Confidential" (contracts, deals) is listed only for admin. Scans are cached for 6 hours ("Rescan" forces).
// ============================================================
const BRAND_ROOT_RE = /^clients \| shared$/i;
// folders whose files are listed (up to 3 levels); any other folder only shows that it exists and how many items it has
const BRAND_DEEP_RE = /^(brand assets|documents|analytics|reports|confidential|_edvid|commercial)/i;
// template items: where to look (top folder), what to match (folder or file name), who sees it
const BRAND_ITEMS = [
  { k: "logo", g: "Brand assets", l: "Logos", top: /^brand assets/i, re: /logo/i },
  { k: "identity", g: "Brand assets", l: "Visual identity / brand guidelines", top: /^brand assets/i, re: /visual identity|guideline|identidade visual|brand ?book/i },
  { k: "editing", g: "Brand assets", l: "Editing style", top: /^brand assets/i, re: /editing style|estilo de edi/i },
  { k: "photos", g: "Brand assets", l: "Professional photos", top: /^brand assets/i, re: /professional photo|fotos? profissiona/i },
  { k: "freebies", g: "Brand assets", l: "Freebies", top: /^brand assets/i, re: /freebie/i },
  { k: "bible", g: "Documents", l: "Social Media Content Bible", top: /^documents/i, re: /bible/i },
  { k: "strategy", g: "Documents", l: "MKT Content Strategy", top: /^documents/i, re: /content strategy/i },
  { k: "onboarding", g: "Documents", l: "Onboarding form", top: /^documents/i, re: /onboarding/i },
  { k: "scripts", g: "Documents", l: "Script Docs", top: /^(documents|videos)/i, re: /script/i, folder: true },
  { k: "an_before", g: "Analytics", l: "Analytics before RCS", top: /^analytics/i, re: /before|antes|^\d{1,2}\s*-|^[a-z]{3} \d{1,2}, \d{4}/i },
  { k: "an_after", g: "Analytics", l: "Analytics after (3, 6 months)", top: /^analytics/i, re: /after|later|depois|months/i },
  { k: "reports", g: "Reports", l: "Cycle reports", top: /^reports/i, re: /./, files: true },
  { k: "edvid", g: "Editing", l: "Video editing guide (_edvid)", top: /^_edvid/i, re: /estilo|style|readme/i },
  { k: "contract", g: "Confidential", l: "Signed contract", top: /^confidential/i, re: /contract|contrato/i, admin: true },
];
const BRAND_TOP = ["Brand Assets", "Videos & Content", "Commercial (Sales)", "Documents (Content bible, Strategy, etc)", "Analytics", "Reports", "Confidential"];

function brandFolder(spreadsheetId) {
  let cur = DriveApp.getFileById(spreadsheetId), child = null;
  for (let i = 0; i < 6; i++) {
    const ps = cur.getParents(); if (!ps.hasNext()) return null;
    const p = ps.next();
    if (BRAND_ROOT_RE.test(p.getName().trim())) return child || null;
    child = p; cur = p;
  }
  return null;
}
function brandScanFolder(folder, path, depth, out) {
  const fi = folder.getFiles();
  while (fi.hasNext() && out.length < 800) {
    const f = fi.next();
    out.push({ p: path, n: f.getName(), u: f.getUrl(), m: f.getMimeType().replace("application/vnd.google-apps.", "g:"), d: f.getLastUpdated().toISOString().slice(0, 10) });
  }
  const di = folder.getFolders();
  while (di.hasNext() && out.length < 800) {
    const d = di.next(), item = { p: path, n: d.getName(), u: d.getUrl(), dir: true, c: 0 };
    out.push(item);
    const top = path ? path.split("/")[0] : d.getName();
    if (depth < 3 && BRAND_DEEP_RE.test(top.trim())) {
      const before = out.length; brandScanFolder(d, path ? path + "/" + d.getName() : d.getName(), depth + 1, out);
      item.c = out.slice(before).filter(x => !x.dir).length;
    } else {
      let c = 0; const a = d.getFiles(), b = d.getFolders();
      while (a.hasNext() && c < 99) { a.next(); c++; } while (b.hasNext() && c < 99) { b.next(); c++; }
      item.c = c; item.shallow = true;
    }
  }
  return out;
}
function brandScan(key, refresh) {
  const c = CLIENTS.find(x => x.key === key); if (!c) throw new Error("Unknown client");
  const cache = CacheService.getScriptCache(), ck = "brand_v1_" + key;
  if (!refresh) { const hit = cache.get(ck); if (hit) return JSON.parse(hit); }
  const folder = brandFolder(c.spreadsheetId);
  const res = folder ? { at: new Date().toISOString(), folder: { name: folder.getName(), url: folder.getUrl() }, items: brandScanFolder(folder, "", 0, []) }
    : { at: new Date().toISOString(), folder: null, items: [] };
  try { cache.put(ck, JSON.stringify(res), 6 * 3600); } catch (e) { /* too big for the cache: next read scans again */ }
  return res;
}
// what the panel gets: each template item found or missing, the top folders against the template names, and the files
function brandProfile(key, admin, refresh) {
  const s = brandScan(key, refresh), canva = n => { const m = n.match(/https?:\s+(canva\.link)\s+(\w+)/i); return m ? "https://" + m[1] + "/" + m[2] : ""; };
  const visible = s.items.filter(x => admin || !/^confidential/i.test((x.p || x.n).split("/")[0].trim()));
  const checks = BRAND_ITEMS.filter(it => admin || !it.admin).map(it => {
    const inTop = visible.filter(x => it.top.test(((x.p ? x.p.split("/")[0] : x.n) || "").trim()) && (x.p || it.files));
    let hits = inTop.filter(x => (it.files ? !x.dir : it.re.test(x.n) || it.re.test(x.p.split("/").slice(1).join("/"))) && (!it.folder || x.dir));
    // a folder of the template that exists but is empty doesn't count as done
    const full = hits.filter(x => !x.dir || x.c > 0), best = full[0] || hits[0];
    return { k: it.k, group: it.g, label: it.l, admin: !!it.admin, state: full.length ? "ok" : hits.length ? "empty" : "missing",
      count: it.files ? full.length : full.reduce((a, x) => a + (x.dir ? x.c : 1), 0),
      link: best ? best.u : "", name: best ? best.n : "", canva: best ? canva(best.n) : "", updated: best && best.d || "" };
  });
  const tops = visible.filter(x => !x.p && x.dir).map(x => ({ name: x.n, url: x.u, count: x.c }));
  const naming = tops.map(t => { const want = BRAND_TOP.find(w => w.split(" ")[0].toLowerCase() === t.name.trim().split(" ")[0].toLowerCase());
    return want && want !== t.name ? { now: t.name, template: want } : null; }).filter(Boolean);
  const files = visible.filter(x => !x.dir && /^(brand assets|documents)/i.test((x.p || "").trim())).slice(0, 120)
    .map(x => ({ path: x.p, name: x.n, url: x.u, type: x.m, updated: x.d }));
  return { at: s.at, folder: s.folder, checks, tops, naming, files };
}
