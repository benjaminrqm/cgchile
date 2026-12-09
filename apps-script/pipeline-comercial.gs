/**
 * Pipeline comercial → Google Sheets (portal cliente de cgchile.com, sección Comercial)
 *
 * Instalación (una vez, desde la cuenta Google dueña de la planilla):
 *  1. Crea una planilla nueva (sheets.new) llamada "Pipeline Comercial <cliente>".
 *  2. Extensiones → Apps Script. Borra lo que aparezca, pega este código y guarda.
 *  3. Implementar → Nueva implementación → tipo "Aplicación web".
 *     Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.
 *  4. Copia la URL que termina en /exec y agrégala al portal (COMERCIAL en docs/cliente/index.html).
 *
 * Seguridad: la URL es pública, pero cada llamada exige la CLAVE comercial.
 * La CLAVE vive solo aquí (en tu Google), nunca en el repositorio público.
 * Para cambiarla: edita CLAVE, guarda y "Gestionar implementaciones → Editar → Nueva versión".
 */
const CLAVE = '__CLAVE__';
const SEED = [];   // oportunidades iniciales: se cargan solo la primera vez que se crea la hoja

const OPS_SHEET = 'Oportunidades', LOG_SHEET = 'Bitacora', CFG_SHEET = 'Config';
const OP_FIELDS = [
  ['n', 'N°'], ['fecha', 'Fecha creación'], ['op', 'Oportunidad'], ['unidad', 'Unidad de negocio'],
  ['tipo', 'Tipo de cliente'], ['sector', 'Sector'], ['cliente', 'Cliente / institución'],
  ['contacto', 'Contacto clave'], ['datos', 'Teléfono / correo'], ['resp', 'Responsable (R)'],
  ['aprob', 'Aprobador (A)'], ['cons', 'Consultados (C)'], ['info', 'Informados (I)'], ['etapa', 'Etapa'],
  ['paj', 'Prob. ajustada'], ['prob', 'Prob. usada'], ['mmes', 'Monto mensual ($)'], ['dur', 'Duración (meses)'],
  ['total', 'Monto total ($)'], ['mg', 'Margen (%)'], ['pond', 'Ponderado ($)'], ['seg', 'Segmento'],
  ['inv', 'Inversión ($)'], ['cierre', 'Fecha estimada cierre'], ['fact', 'Inicio facturación'],
  ['comp', 'Competencia'], ['accion', 'Próxima acción'], ['faccion', 'Fecha próxima acción'],
  ['motivo', 'Motivo pérdida'], ['coment', 'Comentarios'], ['creado', 'Creado'],
  ['updatedAt', 'Actualizado'], ['updatedBy', 'Actualizado por']
];
const LOG_FIELDS = [
  ['id', 'ID'], ['fecha', 'Fecha'], ['n', 'N° oportunidad'], ['quien', 'Registrado por'],
  ['que', 'Qué pasó'], ['prox', 'Próximo paso'], ['fprox', 'Fecha próximo paso'], ['creado', 'Registrado el']
];

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Texto siempre como texto (evita que Sheets convierta fechas o ejecute fórmulas); números como números.
function cell_(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') return isFinite(v) ? v : '';
  if (typeof v === 'boolean') return v ? 'Sí' : '';
  return "'" + String(v).slice(0, 5000);
}
function val_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return v;
}

function sheet_(name, fields, seed) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(fields.map(function (f) { return f[1]; }));
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, fields.length).setFontWeight('bold');
    (seed || []).forEach(function (o, i) {
      o.n = i + 1;
      o.creado = o.updatedAt = new Date().toISOString();
      o.updatedBy = 'Carga inicial';
      sh.appendRow(fields.map(function (f) { return cell_(o[f[0]]); }));
    });
  }
  return sh;
}
const opsSheet_ = function () { return sheet_(OPS_SHEET, OP_FIELDS, SEED); };
const logSheet_ = function () { return sheet_(LOG_SHEET, LOG_FIELDS); };

function rows_(sh, fields) {
  const v = sh.getDataRange().getValues().slice(1);
  return v.map(function (r, i) {
    const o = { _row: i + 2 };
    fields.forEach(function (f, j) { const x = val_(r[j]); if (x !== '' && x !== null) o[f[0]] = x; });
    return o;
  }).filter(function (o) { return o.n !== undefined && o.n !== ''; });
}
const clean_ = function (o) { const c = {}; Object.keys(o).forEach(function (k) { if (k !== '_row') c[k] = o[k]; }); return c; };

function config_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CFG_SHEET);
  if (!sh) return null;
  try { return JSON.parse(sh.getRange(1, 1).getValue()); } catch (e) { return null; }
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function doGet() {
  return out_({ ok: true, service: 'pipeline' });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad' }); }
  if (!d || d.clave !== CLAVE) { Utilities.sleep(800); return out_({ ok: false, error: 'clave' }); }
  const who = String(d.who || '').slice(0, 80);
  try {
    switch (d.action) {
      case 'load':
        return out_({ ok: true, ops: rows_(opsSheet_(), OP_FIELDS).map(clean_), log: rows_(logSheet_(), LOG_FIELDS).map(clean_), config: config_() });

      case 'saveOp': return withLock_(function () {
        const sh = opsSheet_(), all = rows_(sh, OP_FIELDS), o = d.op || {};
        if (!String(o.op || '').trim()) return out_({ ok: false, error: 'empty' });
        const now = new Date().toISOString();
        let cur = null;
        if (o.n) cur = all.filter(function (x) { return Number(x.n) === Number(o.n); })[0] || null;
        if (o.n && !cur) return out_({ ok: false, error: 'gone' });
        if (cur && d.base && String(cur.updatedAt || '') !== String(d.base)) return out_({ ok: false, error: 'conflict', op: clean_(cur) });
        if (!cur) {
          o.n = all.reduce(function (m, x) { return Math.max(m, Number(x.n) || 0); }, 0) + 1;
          o.creado = now;
        } else o.creado = cur.creado;
        o.updatedAt = now; o.updatedBy = who;
        const row = OP_FIELDS.map(function (f) { return cell_(o[f[0]]); });
        if (cur) sh.getRange(cur._row, 1, 1, row.length).setValues([row]); else sh.appendRow(row);
        return out_({ ok: true, op: o });
      });

      case 'deleteOp': return withLock_(function () {
        const sh = opsSheet_(), cur = rows_(sh, OP_FIELDS).filter(function (x) { return Number(x.n) === Number(d.n); })[0];
        if (cur) sh.deleteRow(cur._row);
        return out_({ ok: true });
      });

      case 'addLog': return withLock_(function () {
        const sh = logSheet_(), x = d.entry || {};
        if (!x.n || !String(x.que || '').trim()) return out_({ ok: false, error: 'empty' });
        x.id = Utilities.getUuid(); x.creado = new Date().toISOString(); x.quien = x.quien || who;
        sh.appendRow(LOG_FIELDS.map(function (f) { return cell_(x[f[0]]); }));
        return out_({ ok: true, entry: x });
      });

      case 'deleteLog': return withLock_(function () {
        const sh = logSheet_(), cur = rows_(sh, LOG_FIELDS).filter(function (x) { return x.id === d.id; })[0];
        if (cur) sh.deleteRow(cur._row);
        return out_({ ok: true });
      });

      case 'saveConfig': return withLock_(function () {
        const ss = SpreadsheetApp.getActiveSpreadsheet();
        const sh = ss.getSheetByName(CFG_SHEET) || ss.insertSheet(CFG_SHEET);
        sh.getRange(1, 1).setValue("'" + JSON.stringify(d.config || {}));
        sh.getRange(2, 1).setValue('Configuración del portal (no editar a mano). Última edición: ' + who + ' · ' + new Date().toISOString());
        return out_({ ok: true });
      });
    }
    return out_({ ok: false, error: 'action' });
  } catch (err) {
    return out_({ ok: false, error: 'server' });
  }
}
