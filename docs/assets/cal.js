/* Calendario de contenidos compartido: lo usan el organizador (tú) y el portal (clientes).
   Estilo iCloud Calendar: vistas Mes y Semana, "Hoy", flechas, píldoras de color. */
(function (global) {
  const TYPES = [
    { id: 'reel',     name: 'Reel',     color: '#1E7A57' },
    { id: 'carrusel', name: 'Carrusel', color: '#C98A1B' },
    { id: 'post',     name: 'Post',     color: '#4A72B8' },
    { id: 'historia', name: 'Historia', color: '#B8512B' },
    { id: 'otro',     name: 'Otro',     color: '#7A776F' },
  ];
  const PSTATUS = [
    { id: 'idea',       name: 'Idea',          color: '#B5B1A6' },
    { id: 'redaccion',  name: 'Redacción',     color: '#D9B44A' },
    { id: 'diseno',     name: 'Diseño',        color: '#8C6BB1' },
    { id: 'aprobacion', name: 'Para aprobar',  color: '#D9702B' },
    { id: 'aprobado',   name: 'Aprobado',      color: '#58A67F' },
    { id: 'publicado',  name: 'Publicado',     color: '#1B1B1B' },
  ];
  // Indicador de estado: punto de color (sin emojis)
  PSTATUS.forEach(s => { s.icon = `<span class="sdot" style="background:${s.color}"></span>`; });
  const typeOf = id => TYPES.find(t => t.id === id) || TYPES[4];
  const statusOf = id => PSTATUS.find(s => s.id === id) || PSTATUS[0];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Un color solo puede ser un color: evita que un dato mal formado inyecte estilos o HTML
  const color = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#7A776F';
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const startOfWeek = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return addDays(x, -((x.getDay() + 6) % 7)); };
  const DOW = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

  // Píldora suave con el color del formato (como un evento de iCloud)
  const tint = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  const darken = hex => { const n = parseInt(hex.slice(1), 16); const f = v => Math.round(v * 0.62); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
  const sortPosts = (a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')) || String(a.code).localeCompare(String(b.code));

  function chip(p, opts) {
    const t = typeOf(p.type), s = statusOf(p.status);
    const border = opts.clientColor ? `box-shadow:inset 3px 0 0 ${color(opts.clientColor(p.client))};` : '';
    return `<div class="chip" data-post="${esc(p.id)}" title="${esc(t.name)} · ${esc(p.title)} · ${esc(s.name)}"
      style="background:${tint(t.color, .16)};color:${darken(t.color)};${border}">
      ${p.time ? `<span class="tm">${esc(p.time)}</span>` : ''}
      <span class="tt">${p.code ? `<b>${esc(p.code)}</b> ` : ''}${esc(p.title)}</span>
      <span class="ok">${s.icon}</span></div>`;
  }

  function monthHTML(posts, cursor, opts = {}) {
    const today = iso(new Date());
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const start = startOfWeek(first);
    const last = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
    const weeks = Math.ceil((((last - start) / 864e5) + 1) / 7);
    const byDay = {};
    posts.slice().sort(sortPosts).forEach(p => (byDay[p.date] ||= []).push(p));
    const max = opts.maxPerDay || 4;
    let html = DOW.map(d => `<div class="dow">${d}</div>`).join('');
    for (let i = 0; i < weeks * 7; i++) {
      const d = addDays(start, i), k = iso(d), list = byDay[k] || [];
      const out = d.getMonth() !== cursor.getMonth(), we = i % 7 >= 5;
      const label = d.getDate() === 1 ? `<span class="first">${d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}</span>` : d.getDate();
      const shown = list.slice(0, max);
      html += `<div class="day ${out ? 'out' : ''} ${we ? 'we' : ''} ${k === today ? 'today' : ''}" data-date="${k}">
        <div class="n" data-day="${k}" style="${d.getDate() === 1 ? 'width:auto;padding:0 6px;border-radius:12px' : ''}">${label}</div>
        ${shown.map(p => chip(p, opts)).join('')}
        ${list.length > max ? `<div class="more" data-week="${k}">${list.length - max} más</div>` : ''}
      </div>`;
    }
    return `<div class="cal">${html}</div>`;
  }

  function weekHTML(posts, cursor, opts = {}) {
    const today = iso(new Date());
    const start = startOfWeek(cursor);
    let html = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i), k = iso(d);
      const list = posts.filter(p => p.date === k).sort(sortPosts);
      html += `<div class="wcol ${k === today ? 'today' : ''}">
        <div class="whead">${DOW[i]} <b>${d.getDate()}</b></div>
        <div class="wbody" data-date="${k}">
          ${list.map(p => { const t = typeOf(p.type), s = statusOf(p.status);
            return `<div class="wcard" data-post="${esc(p.id)}" style="background:${tint(t.color, .13)};border-color:${opts.clientColor ? color(opts.clientColor(p.client)) : t.color}">
              <div class="k"><span>${p.time ? esc(p.time) + ' · ' : ''}${esc(t.name)}${p.code ? ' · ' + esc(p.code) : ''}</span><span title="${esc(s.name)}">${s.icon}</span></div>
              <div class="t">${esc(p.title)}</div>
              ${p.tag ? `<div class="k">${esc(p.tag)}</div>` : ''}
              ${p.copy ? `<div class="c">${esc(p.copy)}</div>` : ''}
            </div>`; }).join('')}
        </div></div>`;
    }
    return `<div class="week">${html}</div>`;
  }

  function title(cursor, mode) {
    if (mode === 'week') {
      const s = startOfWeek(cursor), e = addDays(s, 6);
      const m = s.toLocaleDateString('es-CL', { month: 'long' });
      return s.getMonth() === e.getMonth()
        ? `${m[0].toUpperCase() + m.slice(1)} <span>${s.getFullYear()}</span>`
        : `${s.toLocaleDateString('es-CL', { month: 'short' })} – ${e.toLocaleDateString('es-CL', { month: 'short' })} <span>${e.getFullYear()}</span>`;
    }
    const m = cursor.toLocaleDateString('es-CL', { month: 'long' });
    return `${m[0].toUpperCase() + m.slice(1)} <span>${cursor.getFullYear()}</span>`;
  }

  function move(cursor, mode, dir) {
    if (dir === 0) return new Date();
    if (mode === 'week') return addDays(cursor, 7 * dir);
    return new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1);
  }

  const legendHTML = () => TYPES.map(t => `<span><span class="dot" style="background:${t.color}"></span>${t.name}</span>`).join('')
    + PSTATUS.map((s, i) => `<span${i ? '' : ' style="margin-left:12px"'}>${s.icon}${s.name}</span>`).join('');

  /* ---- Cifrado del portal: AES-GCM 256 con clave derivada de la contraseña (PBKDF2-SHA256) ---- */
  const ITER = 600000;   // recomendación OWASP para PBKDF2-SHA256; los portales ya publicados siguen abriendo con su valor anterior
  const toB64 = bytes => { let s = ''; bytes.forEach(b => s += String.fromCharCode(b)); return btoa(s); };
  const fromB64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  async function deriveKey(password, salt, iter) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encrypt(password, obj) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, ITER);
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
    return { v: 1, iter: ITER, salt: toB64(salt), iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
  }
  async function decrypt(password, box) {
    const key = await deriveKey(password, fromB64(box.salt), box.iter);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  /* ---- Plan de contenidos: texto simple con **negrita**, ## títulos y - listas ---- */
  function md(text) {
    const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
    let html = '', list = false;
    for (const raw of String(text || '').split('\n')) {
      const line = raw.trim();
      const li = /^[-•]\s+(.*)/.exec(line);
      if (li) { if (!list) { html += '<ul>'; list = true; } html += `<li>${inline(li[1])}</li>`; continue; }
      if (list) { html += '</ul>'; list = false; }
      if (!line) continue;
      const h = /^#{1,3}\s+(.*)/.exec(line);
      html += h ? `<h5>${inline(h[1])}</h5>` : `<p>${inline(line)}</p>`;
    }
    return html + (list ? '</ul>' : '');
  }
  const monthKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const monthName = key => { const [y, m] = key.split('-').map(Number); const s = new Date(y, m - 1, 1).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' }); return s[0].toUpperCase() + s.slice(1); };
  const nextMonthKey = d => monthKey(new Date(d.getFullYear(), d.getMonth() + 1, 1));

  // Firma HMAC-SHA256 en hex (la misma que calcula el script de Google Sheets)
  async function hmacHex(secret, msg) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg)));
    return Array.from(sig, b => b.toString(16).padStart(2, '0')).join('');
  }

  global.Cal = { TYPES, PSTATUS, typeOf, statusOf, color, monthHTML, weekHTML, title, move, legendHTML, iso, esc, encrypt, decrypt,
                 md, monthKey, monthName, nextMonthKey, hmacHex };
})(window);
