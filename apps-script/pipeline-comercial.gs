/**
 * Pipeline comercial → Google Sheets (portal cliente de cgchile.com, sección Comercial)
 *
 * El portal y la planilla son DOS FORMAS DE EDITAR LOS MISMOS DATOS:
 * el portal lee y escribe directamente en las hojas del Excel "Pipeline Comercial"
 * (Pipeline, Bitacora, RACI y Parametros). Lo que se cambia en uno se ve en el otro.
 *
 * Instalación (una vez, desde la cuenta Google dueña de la planilla):
 *  1. Sube el Excel del pipeline a Drive y guárdalo como Hoja de cálculo de Google.
 *  2. Extensiones → Apps Script. Borra lo que aparezca, pega este código, cambia CLAVE y guarda.
 *  3. Implementar → Nueva implementación → tipo "Aplicación web".
 *     Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario.
 *  4. Copia la URL que termina en /exec y agrégala al portal (COMERCIAL en docs/cliente/index.html).
 *  5. Comparte la planilla (botón Compartir) como Editor con quienes prefieran trabajar en ella.
 *
 * Seguridad (versión 3): la URL es pública, pero cada llamada exige una sesión.
 *  - La clave comercial (equipo) o de administrador se usa una sola vez, al entrar. El portal recibe a cambio
 *    una sesión firmada que vence a las 12 horas y no guarda la clave.
 *  - Con 10 intentos fallidos en 15 minutos el acceso con clave se bloquea. Quien ya entró sigue trabajando.
 *  - Los ingresos, los fallos y los cambios de permisos quedan en la hoja oculta "Accesos".
 *  - Las claves viven solo en tu Google. Lo más seguro es dejarlas en Configuración del proyecto →
 *    Propiedades del script, con los nombres CLAVE y CLAVE_ADMIN; también sirve escribirlas aquí abajo.
 * Al cambiar una clave se cierran todas las sesiones abiertas.
 * Para actualizar el código: pega, guarda y "Administrar implementaciones → Editar → Nueva versión".
 *
 * Estado de resultados (opcional): vive en OTRA planilla, privada. Para mostrarlo en el portal agrega la
 *    propiedad del script EERR_ID con el id de esa planilla (lo que va entre /d/ y /edit en su dirección).
 *    Lo ven el equipo y el administrador; solo el administrador puede corregir montos. El botón Planilla sale
 *    para ambos, pero la planilla solo abre a quien la tenga compartida en Google.
 *
 * Plan de desarrollo (opcional): también vive en otra planilla privada. Agrega la propiedad del script PLAN_ID
 *    con su id. Solo se entrega a quien entra con la clave de administrador.
 *
 * Reglas para no romper el vínculo:
 *  - El N° de una oportunidad es su fila en la hoja Pipeline (fórmula). No ordenes ni borres filas
 *    de Pipeline: para sacar una oportunidad usa la etapa Perdido/Desestimado o elimínala desde el portal.
 *  - Las columnas grises son fórmulas: no escribir en ellas.
 */
const CLAVE_ = '__CLAVE__';
const CLAVE_ADMIN_ = '__CLAVE_ADMIN__';
const SESION_HORAS = 12, MAX_FALLOS = 10, BLOQUEO_MIN = 15;

/* ------------------------------------------------------------------ acceso */
function clave_(k, dflt) {
  const v = PropertiesService.getScriptProperties().getProperty(k) || dflt;
  return v.indexOf('__') === 0 || v.length < 8 ? '' : v;     // sin configurar o muy corta: no abre
}
function hmac_(msg, key) {
  return Utilities.computeHmacSha256Signature(msg, key).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function firma_(msg) {
  const P = PropertiesService.getScriptProperties(); let s = P.getProperty('LLAVE_SESION');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); P.setProperty('LLAVE_SESION', s); }
  // Las claves son parte de la firma: si cambian, las sesiones anteriores dejan de valer
  return hmac_(msg + '|' + clave_('CLAVE', CLAVE_) + '|' + clave_('CLAVE_ADMIN', CLAVE_ADMIN_), s);
}
// Compara sin revelar, por el tiempo que tarda, cuántos caracteres coinciden
function igual_(a, b) {
  a = String(a || ''); b = String(b || ''); let d = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) d |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i);
  return d === 0 && b.length > 0;
}
function sesion_(role) { const p = role + '.' + (Date.now() + SESION_HORAS * 3600e3); return p + '.' + firma_(p); }
function rolSesion_(t) {
  const x = String(t || '').split('.');
  return x.length === 3 && igual_(x[2], firma_(x[0] + '.' + x[1])) && Number(x[1]) > Date.now() && (x[0] === 'admin' || x[0] === 'equipo') ? x[0] : '';
}
function rolClave_(c) { return igual_(c, clave_('CLAVE_ADMIN', CLAVE_ADMIN_)) ? 'admin' : igual_(c, clave_('CLAVE', CLAVE_)) ? 'equipo' : ''; }
function anotar_(que, who, role) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(); let sh = ss.getSheetByName('Accesos');
    if (!sh) { sh = ss.insertSheet('Accesos'); sh.appendRow(['Fecha', 'Qué', 'Nombre', 'Rol']); sh.setFrozenRows(1); sh.hideSheet(); }
    sh.appendRow([new Date(), que, txt_(who || '', 80), role || '']);
    if (sh.getLastRow() > 1500) sh.deleteRows(2, 500);
  } catch (e) { /* el registro nunca interrumpe el trabajo */ }
}

const PIPE = 'Pipeline', BIT = 'Bitacora', RACI = 'RACI', PAR = 'Parametros';

// Encabezados del Excel → campos del portal (se buscan por texto: agregar columnas no rompe nada).
const PIPE_COLS = {
  'N°': 'n', 'Fecha creación': 'fecha', 'Oportunidad': 'op', 'Unidad de negocio': 'unidad', 'Tipo de cliente': 'tipo',
  'Sector': 'sector', 'Cliente / institución': 'cliente', 'Contacto clave (nombre y cargo)': 'contacto',
  'Teléfono / correo': 'datos', 'Responsable (R)': 'resp', 'Aprobador (A)': 'aprob', 'Etapa': 'etapa', 'Estado': 'estado',
  'Prob. según etapa': 'pet', 'Prob. ajustada (opcional)': 'paj', 'Prob. usada': 'prob',
  'Monto mensual estimado ($)': 'mmes', 'Duración (meses)': 'dur', 'Monto total ($)': 'total', 'Margen directo (%)': 'mg',
  'Margen total ($)': 'mgp', 'Pipeline ponderado ($)': 'pond', 'Segmento': 'seg', 'Inversión requerida ($)': 'inv',
  'Fecha estimada de cierre': 'cierre', 'Inicio facturación': 'fact', 'Competencia': 'comp', 'Próxima acción': 'accion',
  'Fecha próxima acción': 'faccion', 'Última actualización': 'ult', 'Días sin movimiento': 'dias', 'Alerta': 'alerta',
  'Motivo pérdida / desestimación': 'motivo', 'Comentarios': 'coment',
  'Actualizado (sistema)': 'updatedAt', 'Actualizado por (sistema)': 'updatedBy', 'Creado (sistema)': 'creado'
};
const META = ['Actualizado (sistema)', 'Actualizado por (sistema)', 'Creado (sistema)'];
// Campos que escribe el portal (lo demás son fórmulas del Excel y no se tocan).
const PIPE_INPUT = ['fecha', 'op', 'unidad', 'tipo', 'cliente', 'contacto', 'datos', 'resp', 'aprob', 'etapa', 'paj',
  'mmes', 'dur', 'mg', 'inv', 'cierre', 'fact', 'comp', 'accion', 'faccion', 'motivo', 'coment', 'updatedAt', 'updatedBy', 'creado'];
const DATES = { fecha: 1, cierre: 1, fact: 1, faccion: 1, fprox: 1 };
const NUMS = { paj: 1, mmes: 1, dur: 1, mg: 1, inv: 1 };

const BIT_COLS = { 'Fecha': 'fecha', 'N° oportunidad': 'n', 'Registrado por': 'quien', 'Qué pasó': 'que',
  'Próximo paso': 'prox', 'Fecha próximo paso': 'fprox', 'Registrado el (sistema)': 'creado' };
const RACI_COLS = { 'N° oportunidad': 'n', 'Persona': 'persona', 'Rol (R/A/C/I)': 'rol', 'Notas': 'notas' };

/* ------------------------------------------------------------------ utilidades */
const ss_ = function () { return SpreadsheetApp.getActiveSpreadsheet(); };
const tz_ = function () { return ss_().getSpreadsheetTimeZone(); };
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('falta la hoja ' + name);
  return sh;
}
// Texto como texto: el apóstrofo solo cuando Sheets podría leerlo como fórmula, número o fecha
// (con apóstrofo las listas desplegables rechazan el valor).
const txt_ = function (v, max) {
  const s = String(v).slice(0, max || 5000);
  return /^[=+\-@]/.test(s) || /^[\d\s.,:\/%$-]+$/.test(s) ? "'" + s : s;
};
function toCell_(k, v) {
  if (v === null || v === undefined || v === '') return '';
  if (DATES[k]) {
    const s = String(v).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? Utilities.parseDate(s, tz_(), 'yyyy-MM-dd') : '';
  }
  if (NUMS[k]) { const n = Number(v); return isFinite(n) ? n : ''; }
  if (k === 'updatedAt' || k === 'creado') return "'" + String(v);   // marcas de tiempo: siempre texto
  return txt_(v);
}
function fromCell_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd');
  if (typeof v === 'string') return v.trim();
  return v;
}
const clean_ = function (o) { const c = {}; Object.keys(o).forEach(function (k) { if (k.charAt(0) !== '_') c[k] = o[k]; }); return c; };
function hash_(s) {
  let h = 5381; s = String(s || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// Ubica la fila de encabezados (busca el texto clave en las primeras 15 filas) y arma el mapa de columnas.
function layout_(sh, cols, needle) {
  const top = sh.getRange(1, 1, Math.min(15, sh.getMaxRows()), sh.getMaxColumns()).getValues();
  for (let r = 0; r < top.length; r++) {
    if (top[r].map(function (x) { return String(x).trim(); }).indexOf(needle) < 0) continue;
    const map = {};
    top[r].forEach(function (h, c) { const k = cols[String(h).trim()]; if (k && !map[k]) map[k] = c + 1; });
    return { hr: r + 1, first: r + 2, map: map, width: sh.getLastColumn() };
  }
  throw new Error('no encuentro los encabezados de la hoja ' + sh.getName());
}
// Agrega columnas de control (ocultas) al final de una hoja, una sola vez.
function ensureMeta_(sh, L, names, needle, cols) {
  if (names.every(function (h) { return L.map[cols[h]]; })) return L;
  const c0 = sh.getLastColumn() + 1;
  if (sh.getMaxColumns() < c0 + names.length - 1) sh.insertColumnsAfter(sh.getMaxColumns(), c0 + names.length - 1 - sh.getMaxColumns());
  sh.getRange(L.hr, c0, 1, names.length).setValues([names]).setFontWeight('bold').setFontColor('#999999');
  sh.hideColumns(c0, names.length);
  return layout_(sh, cols, needle);
}

function readTable_(sh, L, keyCol) {
  const last = sh.getLastRow();
  if (last < L.first) return [];
  const vals = sh.getRange(L.first, 1, last - L.first + 1, L.width).getValues();
  const out = [];
  vals.forEach(function (row, i) {
    const o = { _row: L.first + i };
    Object.keys(L.map).forEach(function (k) {
      const x = fromCell_(row[L.map[k] - 1]);
      if (x !== '' && x !== null) o[k] = x;
    });
    if (o[keyCol] !== undefined) out.push(o);
  });
  return out;
}
// Primera fila con esas columnas vacías, desde el inicio de la tabla.
function freeRow_(sh, L, keys) {
  const last = Math.max(sh.getLastRow(), L.first);
  const vals = sh.getRange(L.first, 1, last - L.first + 1, L.width).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (keys.every(function (k) { return !L.map[k] || vals[i][L.map[k] - 1] === ''; })) return L.first + i;
  }
  return last + 1;
}
// Si la fila no tiene las fórmulas del Excel (más allá de las filas preparadas), las copia de la de arriba.
function ensureFormulas_(sh, row, width, probeCol) {
  if (row <= 1 || sh.getRange(row, probeCol).getFormula()) return;
  const src = sh.getRange(row - 1, 1, 1, width), dst = sh.getRange(row, 1, 1, width);
  [SpreadsheetApp.CopyPasteType.PASTE_FORMULA, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION]
    .forEach(function (t) { src.copyTo(dst, t, false); });
}

// Las columnas de personas pasan de "rechazar" a "advertir": quien no está en la lista igual puede registrar.
function relax_(sh, L, key) {
  const c = L.map[key];
  if (!c) return;
  const rg = sh.getRange(L.first, c, Math.max(1, sh.getMaxRows() - L.first + 1), 1), rule = rg.getCell(1, 1).getDataValidation();
  if (rule && !rule.getAllowInvalid()) rg.setDataValidation(rule.copy().setAllowInvalid(true).build());
}
function setup_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('setup') === '2') return;
  const P = pipe_(), B = bit_(), R = ss_().getSheetByName(RACI);
  relax_(P.sh, P.L, 'resp'); relax_(P.sh, P.L, 'aprob'); relax_(B.sh, B.L, 'quien');
  if (R) relax_(R, layout_(R, RACI_COLS, 'Persona'), 'persona');
  props.setProperty('setup', '2');
}

/* ------------------------------------------------------------------ oportunidades (hoja Pipeline) */
function pipe_() {
  const sh = sheet_(PIPE);
  return { sh: sh, L: ensureMeta_(sh, layout_(sh, PIPE_COLS, 'Oportunidad'), META, 'Oportunidad', PIPE_COLS) };
}
function readOps_() {
  const P = pipe_();
  const ops = readTable_(P.sh, P.L, 'op').filter(function (o) { return o.n !== undefined && o.n !== ''; });
  const raci = readRaci_();
  ops.forEach(function (o) {
    const mine = raci.filter(function (x) { return Number(x.n) === Number(o.n); });
    ['C', 'I'].forEach(function (rol) {
      const s = mine.filter(function (x) { return String(x.rol).toUpperCase() === rol; }).map(function (x) { return x.persona; }).join(', ');
      if (s) o[rol === 'C' ? 'cons' : 'info'] = s;
    });
  });
  return { P: P, ops: ops };
}
// Escribe la fila completa de una vez: celdas de ingreso con el dato nuevo, fórmulas intactas.
function writeOpRow_(P, row, o) {
  const sh = P.sh, L = P.L;
  ensureFormulas_(sh, row, L.width, L.map.n);
  const rg = sh.getRange(row, 1, 1, L.width);
  const vals = rg.getValues()[0], fx = rg.getFormulas()[0];
  const byCol = {};
  PIPE_INPUT.forEach(function (k) { if (L.map[k]) byCol[L.map[k] - 1] = k; });
  const next = vals.map(function (v, i) {
    if (fx[i]) return fx[i];
    if (byCol[i] !== undefined) return toCell_(byCol[i], o[byCol[i]]);
    return typeof v === 'string' && v !== '' ? txt_(v) : v;   // columnas propias del Excel que el portal no usa
  });
  rg.setValues([next]);
}

/* ------------------------------------------------------------------ RACI (Consultados / Informados) */
function readRaci_(sh, L) {
  sh = sh || ss_().getSheetByName(RACI);
  if (!sh) return [];
  L = L || layout_(sh, RACI_COLS, 'Persona');
  return readTable_(sh, L, 'persona').filter(function (x) { return x.n !== undefined && x.rol; });
}
function saveRaci_(n, cons, info) {
  const sh = ss_().getSheetByName(RACI);
  if (!sh) return;
  const L = layout_(sh, RACI_COLS, 'Persona'), all = readRaci_(sh, L);
  [['C', cons], ['I', info]].forEach(function (pair) {
    const want = String(pair[1] || '').split(',').map(function (s) { return s.trim(); }).filter(String);
    const have = all.filter(function (x) { return Number(x.n) === Number(n) && String(x.rol).toUpperCase() === pair[0]; });
    have.forEach(function (x) {
      if (want.indexOf(x.persona) < 0) ['n', 'persona', 'rol', 'notas'].forEach(function (k) { if (L.map[k]) sh.getRange(x._row, L.map[k]).clearContent(); });
    });
    want.forEach(function (p) {
      if (have.some(function (x) { return x.persona === p; })) return;
      const row = freeRow_(sh, L, ['n', 'persona', 'rol']);
      ensureFormulas_(sh, row, L.width, 2);
      sh.getRange(row, L.map.n).setValue(Number(n));
      sh.getRange(row, L.map.persona).setValue(txt_(p, 200));
      sh.getRange(row, L.map.rol).setValue(pair[0]);
    });
  });
}

/* ------------------------------------------------------------------ bitácora (hoja Bitacora) */
function bit_() {
  const sh = sheet_(BIT);
  return { sh: sh, L: ensureMeta_(sh, layout_(sh, BIT_COLS, 'Qué pasó'), ['Registrado el (sistema)'], 'Qué pasó', BIT_COLS) };
}
const logId_ = function (row, x) { return row + '-' + hash_(x.n + '|' + String(x.que).trim()); };
function readLog_(B) {
  B = B || bit_();
  return readTable_(B.sh, B.L, 'que').filter(function (x) { return x.n !== undefined && x.n !== ''; })
    .map(function (x) { x.id = logId_(x._row, x); return x; });
}
function clearRow_(sh, row, L) {
  Object.keys(L.map).forEach(function (k) { const c = sh.getRange(row, L.map[k]); if (!c.getFormula()) c.clearContent(); });
}

/* ------------------------------------------------------------------ parámetros (pestaña Ajustes del portal) */
function block_(name, a1, width) {
  const sh = sheet_(PAR);
  let r = null;
  try { r = ss_().getRangeByName(name); } catch (e) { r = null; }
  r = r || sh.getRange(a1);
  return sh.getRange(r.getRow(), r.getColumn(), r.getNumRows(), width);
}
function reglasRows_() {
  const sh = sheet_(PAR), a = sh.getRange(1, 1, Math.min(60, sh.getMaxRows()), 1).getValues();
  const find = function (t) { for (let i = 0; i < a.length; i++) if (String(a[i][0]).indexOf(t) === 0) return i + 1; return 0; };
  return { aM: find('Segmento A: monto'), aG: find('Segmento A: margen'), bM: find('Segmento B: monto'), bG: find('Segmento B: margen'), fria: find('Días sin movimiento') };
}
function config_() {
  const sh = sheet_(PAR), full = function (r) { return String(r[0]).trim() !== ''; };
  const et = block_('lst_etapas', 'A6:A13', 4).getValues().filter(full);
  const un = block_('lst_unidades', 'F6:F19', 2).getValues().filter(full);
  const ti = block_('lst_tipos', 'J6:J17', 2).getValues().filter(full);
  const eq = block_('lst_resp', 'N6:N20', 1).getValues().filter(full).map(function (r) { return String(r[0]).trim(); });
  const mo = block_('lst_motivos', 'P6:P14', 1).getValues().filter(full).map(function (r) { return String(r[0]).trim(); });
  const rr = reglasRows_(), reg = {};
  Object.keys(rr).forEach(function (k) { if (rr[k]) reg[k] = Number(sh.getRange(rr[k], 2).getValue()) || 0; });
  const sectores = ['Privado', 'Público', 'Derivadores', 'Interno'];
  ti.forEach(function (r) { const s = String(r[1]).trim(); if (s && sectores.indexOf(s) < 0) sectores.push(s); });
  return {
    etapas: et.map(function (r) { return { n: String(r[0]).trim(), p: Number(r[1]) || 0, activa: String(r[2]).trim() === 'Activa', d: String(r[3] || '') }; }),
    unidades: un.map(function (r) { return { n: String(r[0]).trim(), meta: r[1] === '' ? null : Number(r[1]) }; }),
    tipos: ti.map(function (r) { return { n: String(r[0]).trim(), s: String(r[1] || '').trim() }; }),
    sectores: sectores, equipo: eq, motivos: mo,
    reglas: { aM: reg.aM || 0, aG: reg.aG || 0, bM: reg.bM || 0, bG: reg.bG || 0, fria: reg.fria || 30 }
  };
}
function saveConfig_(c) {
  const sh = sheet_(PAR);
  const eqR = block_('lst_resp', 'N6:N20', 1), max = eqR.getNumRows(), eq = (c.equipo || []).slice(0, max);
  eqR.setValues(Array.from({ length: max }, function (_, i) { return [eq[i] ? txt_(eq[i], 80) : '']; }));
  const unR = block_('lst_unidades', 'F6:F19', 2);
  unR.getValues().forEach(function (r, i) {
    const u = (c.unidades || []).filter(function (x) { return x.n === String(r[0]).trim(); })[0];
    if (u) sh.getRange(unR.getRow() + i, unR.getColumn() + 1).setValue(u.meta == null || u.meta === '' ? '' : Number(u.meta));
  });
  const etR = block_('lst_etapas', 'A6:A13', 3);
  etR.getValues().forEach(function (r, i) {
    const e = (c.etapas || []).filter(function (x) { return x.n === String(r[0]).trim(); })[0];
    if (e && String(r[2]).trim() === 'Activa') sh.getRange(etR.getRow() + i, etR.getColumn() + 1).setValue(Number(e.p) || 0);
  });
  const rr = reglasRows_();
  Object.keys(rr).forEach(function (k) { if (rr[k] && c.reglas && c.reglas[k] != null) sh.getRange(rr[k], 2).setValue(Number(c.reglas[k]) || 0); });
  return (c.equipo || []).length > max ? max : 0;
}

/* ------------------------------------------------------------------ administración: equipo y acceso a la planilla */
function equipoSet_(list) {
  const eqR = block_('lst_resp', 'N6:N20', 1), max = eqR.getNumRows();
  if (list.length > max) return false;
  eqR.setValues(Array.from({ length: max }, function (_, i) { return [list[i] ? txt_(list[i], 80) : '']; }));
  return true;
}
function access_() {
  const ss = ss_();
  let owner = '';
  try { owner = ss.getOwner() ? ss.getOwner().getEmail() : ''; } catch (e) { owner = ''; }
  return { owner: owner, editors: ss.getEditors().map(function (u) { return u.getEmail(); }).filter(function (m) { return m && m !== owner; }) };
}
const isEmail_ = function (m) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(m || '')); };

/* ------------------------------------------------------------------ estado de resultados (otra planilla) */
const EERR_SEC = { ing: ['', 'TOTAL INGRESOS OPERACIONALES'], cos: ['COSTOS OPERACIONALES', 'TOTAL COSTOS OPERACIONALES DIRECTOS'], gav: ['GASTOS DE ADMINISTRACION Y VENTAS', 'TOTAL GASTOS DE ADM. Y VENTAS'] };
const EERR_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const eerrId_ = function () { return PropertiesService.getScriptProperties().getProperty('EERR_ID') || ''; };
// Lee la hoja Consolidado: meses por encabezado (cada "Totales AAAA" cierra su año) y cuentas por sección
function eerrLayout_() {
  const ss = SpreadsheetApp.openById(eerrId_()), sh = ss.getSheetByName('Consolidado');
  if (!sh) throw new Error('falta la hoja Consolidado');
  const rg = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()), v = rg.getValues(), fx = rg.getFormulas();
  const A = v.map(function (r) { return String(r[0]).trim(); }), hr = A.indexOf('Nombre Cuenta');
  if (hr < 0) throw new Error('no encuentro los encabezados del EERR');
  const months = []; let open = [], gc = -1;
  v[hr].forEach(function (h, c) {
    const t = String(h).trim().toLowerCase(), m = EERR_MES.indexOf(t), y = /^totales (\d{4})$/.exec(t);
    if (m >= 0) open.push({ m: m + 1, c: c });
    else if (y) { open.forEach(function (o) { o.y = Number(y[1]); months.push(o); }); open = []; }
    else if (t === 'grupo dashboard') gc = c;
  });
  const rows = [];
  Object.keys(EERR_SEC).forEach(function (sec) {
    const a = EERR_SEC[sec][0] ? A.indexOf(EERR_SEC[sec][0]) : hr, b = A.indexOf(EERR_SEC[sec][1]);
    if (a < 0 || b < 0) throw new Error('falta una sección del EERR');
    for (let r = a + 1; r < b; r++) if (A[r]) rows.push({ i: r, sec: sec, n: A[r], g: (gc >= 0 && String(v[r][gc]).trim()) || 'Sin grupo' });
  });
  return { ss: ss, sh: sh, v: v, fx: fx, months: months, rows: rows };
}
// 0: monto digitado · 1: fórmula · 2: estimación (la fórmula usa otro mes)
function eerrTipo_(f, c) {
  if (!f) return 0;
  let own = ''; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) own = String.fromCharCode(65 + (n - 1) % 26) + own;
  return (f.match(/\$?[A-Z]{1,2}\$?\d+/g) || []).some(function (x) { return x.replace(/[$\d]/g, '') !== own; }) ? 2 : 1;
}
function readEerr_() {
  const E = eerrLayout_(), M = E.ss.getSheetByName('Metas'), metas = {};
  if (M) M.getRange(1, 1, Math.max(1, M.getLastRow()), 2).getValues().forEach(function (r) {
    const k = { 'Ingresos del mes': 'ingresos', 'Margen operacional (%)': 'margen', 'Gastos adm. y ventas (%)': 'gav', 'Resultado operacional (%)': 'resultado' }[String(r[0]).trim()];
    if (k && typeof r[1] === 'number') metas[k] = r[1];
  });
  return {
    months: E.months.map(function (x) { return { y: x.y, m: x.m }; }), metas: metas, url: E.ss.getUrl(),
    rows: E.rows.map(function (r) {
      return { r: r.i + 1, sec: r.sec, n: r.n, g: r.g,
        v: E.months.map(function (x) { return Number(E.v[r.i][x.c]) || 0; }), f: E.months.map(function (x) { return eerrTipo_(E.fx[r.i][x.c], x.c); }) };
    })
  };
}
function saveEerr_(d) {
  const E = eerrLayout_(), row = E.rows.filter(function (r) { return r.i + 1 === Number(d.r) && r.n === String(d.n); })[0];
  const mo = E.months.filter(function (x) { return x.y === Number(d.y) && x.m === Number(d.m); })[0];
  if (!row || !mo) return { ok: false, error: 'conflict' };
  if (typeof d.v !== 'number' || !isFinite(d.v)) return { ok: false, error: 'bad' };
  if (E.fx[row.i][mo.c]) return { ok: false, error: 'formula' };
  if (Math.abs((Number(E.v[row.i][mo.c]) || 0) - Number(d.base)) > 0.5) return { ok: false, error: 'conflict' };
  E.sh.getRange(row.i + 1, mo.c + 1).setValue(d.v);
  return { ok: true };
}

/* ------------------------------------------------------------------ plan de desarrollo (otra planilla) */
const planId_ = function () { return PropertiesService.getScriptProperties().getProperty('PLAN_ID') || ''; };
// Cada hoja llega como lista de filas, con los encabezados de su primera fila como nombres
function readPlan_() {
  const ss = SpreadsheetApp.openById(planId_()), tz = ss.getSpreadsheetTimeZone(), hojas = {};
  ['Lectura', 'Metas', 'Deudas', 'Acuerdos', 'Alianzas', 'Acciones'].forEach(function (name) {
    const sh = ss.getSheetByName(name); hojas[name] = [];
    if (!sh || sh.getLastRow() < 2) return;
    const v = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues(), H = v[0].map(function (h) { return String(h).trim(); });
    v.slice(1).forEach(function (row) {
      if (String(row[0]).trim() === '') return;
      const o = {};
      H.forEach(function (h, c) { if (h && row[c] !== '') o[h] = row[c] instanceof Date ? Utilities.formatDate(row[c], tz, 'yyyy-MM-dd') : row[c]; });
      hojas[name].push(o);
    });
  });
  return { url: ss.getUrl(), hojas: hojas };
}

/* ------------------------------------------------------------------ ediciones hechas a mano en la planilla */
// Disparador simple: marca la fila de Pipeline como modificada cuando alguien la edita en la planilla,
// así el portal avisa si dos personas cambian la misma oportunidad al mismo tiempo.
function onEdit(e) {
  try {
    const sh = e.range.getSheet();
    if (sh.getName() !== PIPE) return;
    const L = layout_(sh, PIPE_COLS, 'Oportunidad');
    if (!L.map.updatedAt || e.range.getRow() < L.first) return;
    if (e.range.getColumn() >= L.map.updatedAt) return;
    const n = e.range.getNumRows(), now = new Date().toISOString();
    sh.getRange(e.range.getRow(), L.map.updatedAt, n, 1).setValues(Array.from({ length: n }, function () { return ["'" + now]; }));
    if (L.map.updatedBy) sh.getRange(e.range.getRow(), L.map.updatedBy, n, 1).setValues(Array.from({ length: n }, function () { return ["'Planilla"]; }));
  } catch (err) { /* nunca interrumpir la edición */ }
}

/* ------------------------------------------------------------------ web app */
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}

function doGet() {
  return out_({ ok: true, service: 'pipeline', version: 3 });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad' }); }
  if (!d) return out_({ ok: false, error: 'bad' });
  let role = rolSesion_(d.token);
  if (!role && d.token) return out_({ ok: false, error: 'sesion' });
  if (!role) {
    const cache = CacheService.getScriptCache(), fallos = Number(cache.get('fallos')) || 0;
    if (fallos >= MAX_FALLOS) { Utilities.sleep(800); return out_({ ok: false, error: 'bloqueado' }); }
    role = rolClave_(d.clave);
    if (!role) {
      cache.put('fallos', String(fallos + 1), BLOQUEO_MIN * 60);
      if (fallos === 0 || fallos + 1 === MAX_FALLOS) anotar_(fallos ? 'Bloqueo por intentos fallidos' : 'Clave incorrecta', d.who);
      Utilities.sleep(800); return out_({ ok: false, error: 'clave' });
    }
  }
  if (d.action === 'login') { anotar_('Ingreso', d.who, role); return out_({ ok: true, token: sesion_(role), role: role }); }
  const ADMIN_ONLY = { saveConfig: 1, addPerson: 1, removePerson: 1, addAccess: 1, removeAccess: 1, saveEerr: 1, plan: 1 };
  if (ADMIN_ONLY[d.action] && role !== 'admin') return out_({ ok: false, error: 'admin' });
  const who = String(d.who || '').slice(0, 80);
  if (ADMIN_ONLY[d.action] && d.action !== 'plan') anotar_({ saveConfig: 'Cambió metas o parámetros', addPerson: 'Agregó a ' + (d.nombre || ''), removePerson: 'Quitó a ' + (d.nombre || ''), addAccess: 'Dio acceso a ' + (d.email || ''), removeAccess: 'Quitó acceso a ' + (d.email || ''), saveEerr: 'Cambió EERR: ' + (d.n || '') + ' ' + (d.m || '') + '/' + (d.y || '') }[d.action], who, role);
  try {
    setup_();
    switch (d.action) {
      case 'load': {
        const r = { ok: true, role: role, ops: readOps_().ops.map(clean_), log: readLog_().map(clean_), config: config_(), sheetUrl: ss_().getUrl(), eerr: !!eerrId_(), plan: role === 'admin' && !!planId_() };
        if (role === 'admin') r.access = access_();
        return out_(r);
      }

      case 'eerr': return out_(eerrId_() ? { ok: true, eerr: readEerr_() } : { ok: false, error: 'sin' });
      case 'plan': return out_(planId_() ? { ok: true, plan: readPlan_() } : { ok: false, error: 'sin' });
      case 'saveEerr': return withLock_(function () { return out_(saveEerr_(d)); });

      case 'addPerson': return withLock_(function () {
        const name = String(d.nombre || '').trim().slice(0, 80), mail = String(d.email || '').trim().toLowerCase();
        if (!name) return out_({ ok: false, error: 'empty' });
        if (mail && !isEmail_(mail)) return out_({ ok: false, error: 'email' });
        const eq = config_().equipo;
        if (eq.indexOf(name) < 0) { eq.push(name); if (!equipoSet_(eq)) return out_({ ok: false, error: 'lleno' }); }
        if (mail) ss_().addEditor(mail);
        SpreadsheetApp.flush();
        return out_({ ok: true, config: config_(), access: access_() });
      });

      case 'removePerson': return withLock_(function () {
        equipoSet_(config_().equipo.filter(function (x) { return x !== String(d.nombre || '').trim(); }));
        SpreadsheetApp.flush();
        return out_({ ok: true, config: config_() });
      });

      case 'addAccess': return withLock_(function () {
        const mail = String(d.email || '').trim().toLowerCase();
        if (!isEmail_(mail)) return out_({ ok: false, error: 'email' });
        ss_().addEditor(mail);
        return out_({ ok: true, access: access_() });
      });

      case 'removeAccess': return withLock_(function () {
        const mail = String(d.email || '').trim().toLowerCase(), A = access_();
        if (mail && mail !== A.owner && A.editors.indexOf(mail) >= 0) ss_().removeEditor(mail);
        return out_({ ok: true, access: access_() });
      });

      case 'saveOp': return withLock_(function () {
        const R = readOps_(), o = d.op || {};
        if (!String(o.op || '').trim()) return out_({ ok: false, error: 'empty' });
        const now = new Date().toISOString();
        let cur = null, row;
        if (o.n) {
          cur = R.ops.filter(function (x) { return Number(x.n) === Number(o.n); })[0] || null;
          if (!cur) return out_({ ok: false, error: 'gone' });
          if (String(cur.updatedAt || '') !== String(d.base || '')) return out_({ ok: false, error: 'conflict', op: clean_(cur) });
          row = cur._row; o.creado = cur.creado || '';
        } else {
          row = R.ops.reduce(function (m, x) { return Math.max(m, x._row); }, R.P.L.first - 1) + 1;
          o.creado = now;
        }
        o.updatedAt = now; o.updatedBy = who;
        writeOpRow_(R.P, row, o);
        if (String(cur ? cur.cons || '' : '') !== String(o.cons || '') || String(cur ? cur.info || '' : '') !== String(o.info || '')) {
          SpreadsheetApp.flush();
          saveRaci_(R.P.sh.getRange(row, R.P.L.map.n).getValue(), o.cons, o.info);
        }
        SpreadsheetApp.flush();
        const fresh = readOps_().ops.filter(function (x) { return x._row === row; })[0];
        return fresh ? out_({ ok: true, op: clean_(fresh) }) : out_({ ok: false, error: 'server' });
      });

      case 'deleteOp': return withLock_(function () {
        const R = readOps_(), cur = R.ops.filter(function (x) { return Number(x.n) === Number(d.n); })[0];
        if (!cur) return out_({ ok: true });
        const B = bit_();
        readLog_(B).filter(function (x) { return Number(x.n) === Number(d.n); }).forEach(function (x) { clearRow_(B.sh, x._row, B.L); });
        saveRaci_(d.n, '', '');
        writeOpRow_(R.P, cur._row, {});   // vacía las celdas de ingreso; las fórmulas quedan
        return out_({ ok: true });
      });

      case 'addLog': return withLock_(function () {
        const B = bit_(), x = d.entry || {};
        if (!x.n || !String(x.que || '').trim()) return out_({ ok: false, error: 'empty' });
        x.quien = String(x.quien || who); x.que = String(x.que).trim(); x.creado = new Date().toISOString();
        const row = freeRow_(B.sh, B.L, ['fecha', 'n', 'que']);
        ensureFormulas_(B.sh, row, B.L.width, 3);
        const put = { fecha: toCell_('fecha', x.fecha), n: Number(x.n), quien: txt_(x.quien, 80), que: txt_(x.que, 2000),
          prox: x.prox ? txt_(x.prox, 500) : '', fprox: toCell_('fprox', x.fprox), creado: toCell_('creado', x.creado) };
        Object.keys(put).forEach(function (k) { if (B.L.map[k]) B.sh.getRange(row, B.L.map[k]).setValue(put[k]); });
        x.id = logId_(row, x);
        return out_({ ok: true, entry: x });
      });

      case 'deleteLog': return withLock_(function () {
        const B = bit_(), cur = readLog_(B).filter(function (x) { return x.id === d.id; })[0];
        if (!cur) return out_({ ok: false, error: 'gone' });
        clearRow_(B.sh, cur._row, B.L);
        return out_({ ok: true });
      });

      case 'saveConfig': return withLock_(function () {
        const c = d.config || {};
        if (!c.equipo) c.equipo = config_().equipo;   // el equipo se edita con addPerson / removePerson
        const cut = saveConfig_(c);
        SpreadsheetApp.flush();
        return out_({ ok: true, config: config_(), cut: cut });
      });
    }
    return out_({ ok: false, error: 'action' });
  } catch (err) {
    console.error(err);                                        // el detalle queda en tu registro, no se muestra hacia afuera
    return out_({ ok: false, error: 'server' });
  }
}
