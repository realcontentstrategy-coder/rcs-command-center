
// ── Editor payout ──
// A video goes into the next payout when it has an editor, a "Date it was delivered" and an empty "Editor Paym.",
// whatever month it belongs to. Marking as paid writes the payout date in "Editor Paym.". Counts only, never amounts.
const AFTER_EDIT_EN = ["Edited", "Approved - RCS", "Change", "Approved", "Scheduled", "Posted", "Posted Trials"];
function payoutData(refresh) {
  const cache = CacheService.getScriptCache();
  if (!refresh) { const hit = cache.get("payout1"); if (hit) return JSON.parse(hit); }
  const items = [], skipped = [];
  CLIENTS.forEach(client => {
    let ctx; try { ctx = calContext(client.key); } catch (e) { skipped.push({ key: client.key, why: String(e.message || e) }); return; }
    const need = ["editor", "delivered", "paid"].filter(k => ctx.idx[k] < 0);
    if (need.length) { skipped.push({ key: client.key, why: "no " + need.map(k => CAL_COLS.find(c => c.k === k).label).join(", ") + " column" }); return; }
    ctx.body.forEach((r, j) => {
      const v = calRowValues(ctx, r);
      if (!v.editor || v.status === "Canceled") return;
      const recent = [v.posting, v.delivered, v.paid].some(d => /^\d{4}-/.test(d || "") && d >= "2026-08-01") || (!v.posting && !v.delivered);
      if (!recent) return;
      const state = v.paid ? "paid" : v.delivered ? "topay" : AFTER_EDIT_EN.indexOf(v.status) >= 0 ? "nodate" : "";
      if (!state) return;
      items.push({ key: client.key, row: ctx.first + j, state, editor: v.editor, title: (v.type || v.category || v.script || "").slice(0, 120),
        posting: v.posting || "", delivered: v.delivered || "", paid: v.paid || "", status: v.status || "" });
    });
  });
  const out = { items, skipped, at: Date.now() };
  try { const txt = JSON.stringify(out); if (txt.length < 95000) cache.put("payout1", txt, 300); } catch (e) {}
  return out;
}
// Marks videos as paid on `date`. Each item carries what the panel saw (editor, delivered); a row that changed is skipped.
function payoutMark(items, date, dry) {
  const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) throw new Error("Invalid payout date");
  const when = new Date(+m[1], +m[2] - 1, +m[3]);
  return withLock(() => {
    const done = [], skipped = [], byKey = {};
    (items || []).forEach(it => { (byKey[it.key] = byKey[it.key] || []).push(it); });
    Object.keys(byKey).forEach(key => {
      const ctx = calContext(key);
      byKey[key].forEach(it => {
        const j = Number(it.row) - ctx.first; const r = ctx.body[j];
        if (!r) { skipped.push({ ...it, why: "row not found" }); return; }
        const v = calRowValues(ctx, r);
        if (v.paid) { skipped.push({ ...it, why: "already paid on " + v.paid }); return; }
        if (v.editor !== it.editor || v.delivered !== it.delivered) { skipped.push({ ...it, why: "row changed in the sheet" }); return; }
        if (!dry) ctx.sheet.getRange(Number(it.row), ctx.idx.paid + 1).setValue(when);
        done.push({ key, row: Number(it.row) });
      });
    });
    if (!dry) { SpreadsheetApp.flush(); CacheService.getScriptCache().removeAll(["payout1"].concat(Object.keys(byKey).map(k => "cal2_" + k))); }
    return { dry: !!dry, done, skipped };
  });
}

