// ============================================================
// VIDEO SHOOTER (decision of 2026-12-09) — RCS staff who go to the client to record. Role "shooter" in People,
// with the clients assigned to them. Each shooter gets a secret link (client.html#s=TOKEN, until individual logins)
// that shows, for their clients only: the scripts in "To record", the teleprompter and "recorded". No approvals,
// no other client, no panel. Tab "Links pessoas" in the panel's data spreadsheet.
// ============================================================
const PL_COLS = ["person", "token", "active", "created", "opened"];
function plSheet() {
  const ss = getDataSpreadsheet(); let sh = ss.getSheetByName("Links pessoas");
  if (!sh) { sh = ss.insertSheet("Links pessoas"); sh.getRange(1, 1, 1, PL_COLS.length).setValues([PL_COLS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function plRows() { return onbRows(plSheet(), PL_COLS); }
function shooterLink(personId, mode) {   // admin: "new" (creates or replaces), "on", "off"
  const p = listPeople(true).find(x => x.id === personId); if (!p) throw new Error("Unknown person");
  if (p.role !== "shooter") throw new Error("Only video shooters get this link.");
  return withLock(() => {
    const sh = plSheet(), hit = plRows().find(r => r.person === personId);
    const token = mode === "new" || !hit ? (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "") : hit.token;
    const row = [personId, token, mode === "off" ? "no" : "yes", mode === "new" || !hit ? new Date().toISOString() : hit.created, hit ? hit.opened : ""];
    (hit ? sh.getRange(hit._row, 1, 1, PL_COLS.length) : sh.getRange(sh.getLastRow() + 1, 1, 1, PL_COLS.length)).setNumberFormat("@").setValues([row]);
    return { person: personId, token, active: row[2] === "yes" };
  });
}
function shooterLinks() {   // for the People screen (admin): state of each shooter's link, never the token
  return plRows().map(r => ({ person: r.person, active: r.active === "yes", created: r.created, opened: r.opened }));
}
function shooterLinkToken(personId) { const r = plRows().find(x => x.person === personId); return r ? { token: r.token, active: r.active === "yes" } : null; }
function shooterByToken(t) {
  const tok = String(t || ""); if (!/^[a-f0-9]{64}$/.test(tok)) return null;
  const l = plRows().find(r => r.token === tok && r.active === "yes"); if (!l) return null;
  const p = listPeople(false).find(x => x.id === l.person && x.active && x.role === "shooter");
  return p ? { link: l, person: p } : null;
}
function handleShooter(action, p) {
  const s = shooterByToken(p.s);
  if (!s) return { ok: false, code: "bad_link", error: "This link isn't valid anymore. Ask RCS for a new one." };
  const keys = s.person.clients.filter(k => CLIENTS.some(c => c.key === k));
  try {
    if (action === "shooter_get") {
      if (!s.link.opened) plSheet().getRange(s.link._row, 5).setNumberFormat("@").setValue(new Date().toISOString());
      const clients = keys.map(k => {
        const c = CLIENTS.find(x => x.key === k), r = portalGet({ key: k, name: c.name });
        return { key: k, name: c.name, scripts: r.scripts, recent: r.recent };
      });
      return { ok: true, name: s.person.short || s.person.name, clients };
    }
    if (action === "shooter_upload_start" || action === "shooter_upload_done") {
      if (keys.indexOf(p.key) < 0) return { ok: false, error: "This client isn't assigned to you." };
      const who = s.person.short || s.person.name;
      return { ok: true, ...(action === "shooter_upload_start" ? uploadStart(p.key, p.row, p.title, p.file, who, p.origin) : uploadDone(p.key, p.row, p.title, p.fileId, who)) };
    }
    if (action === "shooter_mark") {
      if (keys.indexOf(p.key) < 0) return { ok: false, error: "This client isn't assigned to you." };
      return { ok: true, ...portalMark({ key: p.key }, p.row, p.title, p.done !== false) };
    }
    return { ok: false, error: "unknown action" };
  } catch (err) { return { ok: false, error: err.message }; }
}
