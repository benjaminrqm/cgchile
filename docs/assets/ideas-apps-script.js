/**
 * Ideas de clientes → Google Sheets (cgchile.com)
 * Pega este código en: tu Google Sheet → Extensiones → Apps Script.
 * El organizador reemplaza __SECRET__ por tu clave privada al copiar el código.
 *
 * Seguridad:
 *  - Cada cliente recibe una llave propia (HMAC del nombre del portal) dentro de su portal cifrado.
 *    Sin esa llave no se puede enviar ni leer ideas.
 *  - Solo el organizador (con la llave de administrador) puede leer las ideas de todos.
 */
const SECRET = '__SECRET__';
const SHEET_NAME = 'Ideas';

function sign_(msg) {
  return Utilities.computeHmacSha256Signature(msg, SECRET)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(['Fecha', 'Cliente', 'Para el mes', 'Nombre', 'Idea', 'ID']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Evita que un texto que empieza con = + - @ se ejecute como fórmula en la planilla
function safe_(s, max) {
  s = String(s || '').slice(0, max).trim();
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (!d.client || d.key !== sign_('client:' + d.client)) return out_({ ok: false, error: 'forbidden' });
    const idea = safe_(d.idea, 2000);
    if (!idea) return out_({ ok: false, error: 'empty' });
    const id = Utilities.getUuid();
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet_().appendRow([new Date(), d.client, safe_(d.month, 7), safe_(d.name, 80), idea, id]);
    } finally { lock.releaseLock(); }
    return out_({ ok: true, id: id });
  } catch (err) {
    return out_({ ok: false, error: 'server' });
  }
}

function doGet(e) {
  const p = e.parameter || {};
  const rows = sheet_().getDataRange().getValues().slice(1).map(function (r) {
    return { date: r[0], client: r[1], month: r[2], name: r[3], idea: r[4], id: r[5] };
  });
  if (p.admin && p.admin === sign_('admin')) return out_({ ok: true, ideas: rows });
  if (p.client && p.key === sign_('client:' + p.client)) {
    return out_({ ok: true, ideas: rows.filter(function (r) { return r.client === p.client; }) });
  }
  return out_({ ok: false, error: 'forbidden' });
}
