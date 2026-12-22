/**
 * Marketing Meta: Instagram, Facebook y anuncios → Google Sheets → portal de Creator Growth (cgchile.com)
 *
 * El panel founder (Conexiones) entrega este código con tu llave ya puesta. Pasos:
 *  1. Planilla nueva → Extensiones → Apps Script → pega este código y guarda.
 *  2. Configuración del proyecto → Propiedades del script → META_TOKEN = token del usuario del sistema de Meta.
 *  3. Ejecuta "preparar": crea las hojas, lista las cuentas que ve el token y deja la actualización diaria.
 *  4. En la hoja Cuentas, columna Marca, escribe el nombre corto de la marca (ej: clinica-sol-oriente). Ejecuta "actualizar".
 *  5. Implementar → Aplicación web → Ejecutar como: Yo · Acceso: Cualquier usuario. Pega la URL en el panel founder.
 *
 * Seguridad:
 *  - El token vive solo en las propiedades de este script. Viaja en un encabezado, nunca en una dirección ni en la planilla.
 *  - Cada marca tiene su propia llave (HMAC de su nombre) dentro de su portal cifrado: con ella solo puede leer lo suyo.
 */
const SECRET = '__SECRET__';
const API = 'https://graph.facebook.com/v26.0/';
const DIAS_PUBLICACIONES = 120;   // cuánto hacia atrás se vuelven a leer las publicaciones (sus números siguen subiendo)
const MESES_ANUNCIOS = 13;

const HOJAS = {
  Cuentas: ['Marca', 'Tipo', 'Nombre', 'ID', 'Moneda'],
  Publicaciones: ['Marca', 'ID', 'Fecha', 'Hora', 'Formato', 'Texto', 'Enlace', 'Visualizaciones', 'De Facebook', 'Alcance', 'Interacciones', 'Me gusta', 'Comentarios', 'Compartidos', 'Guardados', 'Seguidores'],
  Anuncios: ['Marca', 'Mes', 'Campaña', 'Inversión', 'Impresiones', 'Clics', 'Conversaciones', 'Contactos', 'Moneda'],
  Seguidores: ['Marca', 'Fecha', 'Seguidores'],
  Registro: ['Fecha', 'Marca', 'Resultado']
};

/* ------------------------------------------------------------------ utilidades */
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function sign_(msg) {
  return Utilities.computeHmacSha256Signature(msg, SECRET).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
// Compara sin revelar, por el tiempo que tarda, cuántos caracteres coinciden
function same_(a, b) {
  a = String(a || ''); b = String(b || ''); let d = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) d |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i);
  return d === 0;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function txt_(s, max) { s = String(s == null ? '' : s).slice(0, max); return /^[=+\-@\t]/.test(s) ? "'" + s : s; }
function num_(v) { return v === '' || v == null || isNaN(Number(v)) ? null : Number(v); }
function hoja_(n) {
  const ss = SpreadsheetApp.getActiveSpreadsheet(); let sh = ss.getSheetByName(n);
  if (!sh) { sh = ss.insertSheet(n); sh.getRange(1, 1, 1, HOJAS[n].length).setValues([HOJAS[n]]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function filas_(n) { const sh = hoja_(n), l = sh.getLastRow(); return l < 2 ? [] : sh.getRange(2, 1, l - 1, HOJAS[n].length).getValues(); }
function guardar_(n, rows) {
  const sh = hoja_(n), w = HOJAS[n].length, l = sh.getLastRow();
  if (rows.length) sh.getRange(2, 1, rows.length, w).setValues(rows);
  if (l - 1 > rows.length) sh.getRange(rows.length + 2, 1, l - 1 - rows.length, w).clearContent();
}
function tz_() { return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); }
function dia_(d, f) { return Utilities.formatDate(d, tz_(), f || 'yyyy-MM-dd'); }
function comoDia_(v) { return v instanceof Date ? dia_(v) : String(v); }

/* ------------------------------------------------------------------ Meta */
function peticion_(path, params) {
  const q = Object.keys(params || {}).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
  return { url: API + path + (q ? '?' + q : ''), method: 'get', headers: { Authorization: 'Bearer ' + prop_('META_TOKEN') }, muteHttpExceptions: true };
}
function leer_(res) {
  let j; try { j = JSON.parse(res.getContentText()); } catch (e) { throw new Error('Meta no respondió bien (' + res.getResponseCode() + ')'); }
  if (j.error) throw new Error('Meta: ' + j.error.message + ' (código ' + j.error.code + ')');
  return j;
}
function get_(path, params) { const p = peticion_(path, params), url = p.url; delete p.url; return leer_(UrlFetchApp.fetch(url, p)); }
// Recorre todas las páginas de una lista. "parar" corta cuando ya se llegó a lo que no interesa.
function lista_(path, params, parar) {
  const out = []; let after = '';
  for (let i = 0; i < 40; i++) {
    const p = {}; Object.keys(params).forEach(function (k) { p[k] = params[k]; }); if (after) p.after = after;
    const j = get_(path, p), data = j.data || [];
    for (let n = 0; n < data.length; n++) { if (parar && parar(data[n])) return out; out.push(data[n]); }
    after = j.paging && j.paging.next && j.paging.cursors ? j.paging.cursors.after : ''; if (!after) return out;
  }
  return out;
}

function onOpen() { SpreadsheetApp.getUi().createMenu('Creator Growth').addItem('Actualizar ahora', 'actualizar').addItem('Volver a listar las cuentas', 'preparar').addToUi(); }

/** Crea las hojas, lista las cuentas visibles y programa la actualización de cada mañana. Se puede repetir sin perder nada. */
function preparar() {
  if (!prop_('META_TOKEN')) throw new Error('Falta META_TOKEN en Configuración del proyecto → Propiedades del script.');
  Object.keys(HOJAS).forEach(hoja_);
  const antes = {}; filas_('Cuentas').forEach(function (r) { antes[String(r[3])] = r[0]; });
  const rows = [];
  lista_('me/accounts', { fields: 'name,instagram_business_account{id,username}', limit: 100 }).forEach(function (p) {
    const ig = p.instagram_business_account; if (ig) rows.push([antes[ig.id] || '', 'Instagram', '@' + ig.username + ' (' + p.name + ')', "'" + ig.id, '']);
  });
  lista_('me/adaccounts', { fields: 'name,account_id,currency', limit: 100 }).forEach(function (a) {
    rows.push([antes['act_' + a.account_id] || '', 'Anuncios', txt_(a.name, 120), 'act_' + a.account_id, a.currency]);
  });
  if (!rows.length) throw new Error('El token no ve ninguna cuenta. Asígnale las páginas y cuentas publicitarias al usuario del sistema.');
  guardar_('Cuentas', rows);
  if (!ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'actualizar'; }))
    ScriptApp.newTrigger('actualizar').timeBased().everyDays(1).atHour(6).create();
}

/** Trae los números de todas las marcas asignadas. Si una falla, las demás siguen. */
function actualizar() {
  const lock = LockService.getScriptLock(); if (!lock.tryLock(1000)) return;
  try {
    const reg = [];
    filas_('Cuentas').forEach(function (r) {
      const marca = String(r[0]).trim(), id = String(r[3]).replace(/^'/, ''); if (!marca) return;
      try { const n = r[1] === 'Instagram' ? instagram_(marca, id) : anuncios_(marca, id, r[4]); reg.push([new Date(), marca, 'Bien: ' + n]); }
      catch (e) { reg.push([new Date(), marca, 'Error: ' + txt_(e.message, 300)]); }
    });
    guardar_('Registro', reg.concat(filas_('Registro')).slice(0, 200));
    PropertiesService.getScriptProperties().setProperty('ACTUALIZADO', new Date().toISOString());
  } finally { lock.releaseLock(); }
}

function instagram_(marca, ig) {
  const cuenta = get_(ig, { fields: 'followers_count' }), hoy = dia_(new Date());
  guardar_('Seguidores', filas_('Seguidores').filter(function (r) { return !(r[0] === marca && comoDia_(r[1]) === hoy); }).concat([[marca, hoy, cuenta.followers_count]]));
  const desde = Date.now() - DIAS_PUBLICACIONES * 864e5;
  const media = lista_(ig + '/media', { fields: 'id,caption,media_type,media_product_type,timestamp,permalink,like_count,comments_count', limit: 50 }, function (m) { return new Date(m.timestamp).getTime() < desde; });
  const nuevas = {};
  for (let i = 0; i < media.length; i += 25) {
    const lote = media.slice(i, i + 25), pet = [];
    lote.forEach(function (m) {
      const reel = m.media_product_type === 'REELS';
      // Meta no entrega los seguidores que trae un reel: esa celda queda vacía, no en cero
      pet.push(peticion_(m.id + '/insights', { metric: 'views,reach,likes,comments,shares,saved,total_interactions' + (reel ? '' : ',follows') }));
      pet.push(peticion_(m.id + '/insights', { metric: 'facebook_views' }));   // da error si la pieza no se compartió en Facebook
    });
    const res = UrlFetchApp.fetchAll(pet);
    lote.forEach(function (m, n) {
      const v = {}; let fb = 0;
      try { leer_(res[n * 2]).data.forEach(function (x) { v[x.name] = x.values ? x.values[0].value : x.total_value && x.total_value.value; }); } catch (e) { return; }
      try { fb = leer_(res[n * 2 + 1]).data[0].values[0].value || 0; } catch (e) { fb = 0; }
      const d = new Date(m.timestamp), f = m.media_product_type === 'REELS' ? 'reel' : m.media_type === 'CAROUSEL_ALBUM' ? 'carrusel' : 'post', val = function (k) { return v[k] == null ? '' : v[k]; };
      nuevas[m.id] = [marca, "'" + m.id, dia_(d), "'" + dia_(d, 'HH:mm'), f, txt_(m.caption, 2200), m.permalink, (v.views || 0) + fb, fb, val('reach'), val('total_interactions'), val('likes'), val('comments'), val('shares'), val('saved'), val('follows')];
    });
  }
  const viejas = filas_('Publicaciones').filter(function (r) { return !nuevas[String(r[1]).replace(/^'/, '')]; }).map(function (r) { r[1] = "'" + String(r[1]).replace(/^'/, ''); r[3] = "'" + (r[3] instanceof Date ? dia_(r[3], 'HH:mm') : String(r[3]).replace(/^'/, '')); r[5] = txt_(r[5], 2200); return r; });
  guardar_('Publicaciones', viejas.concat(Object.keys(nuevas).map(function (k) { return nuevas[k]; })));
  return Object.keys(nuevas).length + ' publicaciones';
}

function accion_(list, types) {
  for (let i = 0; i < types.length; i++) { const a = (list || []).filter(function (x) { return x.action_type === types[i]; })[0]; if (a) return Number(a.value) || 0; }
  return 0;
}
function anuncios_(marca, act, moneda) {
  const n = new Date(), desde = dia_(new Date(n.getFullYear(), n.getMonth() - MESES_ANUNCIOS + 1, 1, 12));
  const rows = lista_(act + '/insights', { level: 'campaign', fields: 'campaign_name,spend,impressions,inline_link_clicks,actions', time_increment: 'monthly', time_range: JSON.stringify({ since: desde, until: dia_(n) }), limit: 200 }).map(function (x) {
    return [marca, "'" + x.date_start.slice(0, 7), txt_(x.campaign_name, 200), Number(x.spend) || 0, Number(x.impressions) || 0, Number(x.inline_link_clicks) || 0,
      accion_(x.actions, ['onsite_conversion.messaging_conversation_started_7d']), accion_(x.actions, ['lead', 'onsite_conversion.lead_grouped']), moneda];
  });
  const otras = filas_('Anuncios').map(function (r) { r[1] = "'" + mes_(r[1]); r[2] = txt_(r[2], 200); return r; }).filter(function (r) { return r[0] !== marca || r[8] !== moneda || r[1].slice(1) < desde.slice(0, 7); });
  guardar_('Anuncios', otras.concat(rows));
  return rows.length + ' campañas por mes';
}
function mes_(v) { return v instanceof Date ? dia_(v, 'yyyy-MM') : String(v).replace(/^'/, '').slice(0, 7); }

/* ------------------------------------------------------------------ aplicación web */
function doGet() { return out_({ ok: true, service: 'meta', version: 1 }); }
function doPost(e) {
  let d; try { d = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'bad' }); }
  const slug = String(d && d.slug || '').slice(0, 80);
  if (SECRET.indexOf('__') === 0 || !slug || !same_(d.key, sign_('meta:' + slug))) { Utilities.sleep(600); return out_({ ok: false, error: 'forbidden' }); }
  try {
    const suyo = function (r) { return r[0] === slug; }, ads = filas_('Anuncios').filter(suyo), tiene = filas_('Cuentas').filter(suyo);
    if (!tiene.length) return out_({ ok: false, error: 'sin cuenta' });
    return out_({
      ok: true, updatedAt: prop_('ACTUALIZADO'), currency: ads.length ? ads[0][8] : 'CLP',
      media: filas_('Publicaciones').filter(suyo).map(function (r) {
        return { id: String(r[1]).replace(/^'/, ''), date: comoDia_(r[2]), time: r[3] instanceof Date ? dia_(r[3], 'HH:mm') : String(r[3]).replace(/^'/, ''), type: r[4], caption: String(r[5]).replace(/^'/, ''), link: r[6],
          metrics: { platform: num_(r[8]) ? 'FB+IG' : 'IG', views: num_(r[7]), reach: num_(r[9]), interactions: num_(r[10]), likes: num_(r[11]), comments: num_(r[12]), shares: num_(r[13]), saves: num_(r[14]), follows: num_(r[15]) } };
      }),
      ads: tiene.some(function (r) { return r[1] === 'Anuncios'; }) ? ads.map(function (r) { return { month: mes_(r[1]), campaign: String(r[2]).replace(/^'/, ''), spend: num_(r[3]), impressions: num_(r[4]), clicks: num_(r[5]), chats: num_(r[6]), leads: num_(r[7]) }; }) : null,
      followers: filas_('Seguidores').filter(suyo).map(function (r) { return { date: comoDia_(r[1]), n: num_(r[2]) }; })
    });
  } catch (x) { return out_({ ok: false, error: 'server' }); }
}
