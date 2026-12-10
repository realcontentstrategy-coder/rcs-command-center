// ── Upload of recorded material (video or audio) straight to Google Drive ──
// Used by the client area (client / shooter link) and the panel (team). The server opens a resumable upload in the
// client's "Raw uploads" folder (apps-script/Upload.gs); the browser sends the file in 8 MB pieces, then tells the
// server it's done so the file is logged and tied to the content. start(file) and done(fileId) are the two calls.
const UP_CHUNK = 8 * 1024 * 1024;   // multiple of 256 KB, as Drive asks
async function uploadFile(file, start, done, progress){
  const s = await start({name: file.name, type: file.type, size: file.size});
  let sent = 0, tries = 0, last;
  while (sent < file.size) {
    const end = Math.min(sent + UP_CHUNK, file.size);
    try {
      last = await new Promise((ok, bad) => {
        const x = new XMLHttpRequest(); x.open('PUT', s.upload);
        x.setRequestHeader('Content-Range', `bytes ${sent}-${end - 1}/${file.size}`);
        x.upload.onprogress = e => progress && progress((sent + e.loaded) / file.size);
        x.onload = () => ok(x); x.onerror = () => bad(new Error('Connection lost'));
        x.send(file.slice(sent, end));
      });
      if (last.status === 308 || last.status === 200 || last.status === 201) { sent = end; tries = 0; }
      else if (last.status >= 500 && tries < 4) { tries++; await new Promise(r => setTimeout(r, 1500 * tries)); }
      else throw new Error('Drive answered ' + last.status);
    } catch (err) { if (++tries > 4) throw err; await new Promise(r => setTimeout(r, 2000 * tries)); }
  }
  let meta = {}; try { meta = JSON.parse(last.responseText); } catch {}
  if (!meta.id) throw new Error("The file was sent but Drive didn't confirm it.");
  progress && progress(1);
  return done(meta.id);
}
const fmtSize = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? Math.round(n / 1e6) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
