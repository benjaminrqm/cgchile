/* Seguridad del portal en el navegador.
   - Ninguna clave se guarda en texto plano: se cifran con una llave AES-GCM propia de este dispositivo,
     creada como "no extraíble" (ni este código puede leerla) y guardada en IndexedDB.
   - Todo lo guardado vence: la sesión del cliente a los 30 días, la del founder a los 30 minutos sin uso.
   - La bóveda del founder guarda el token de GitHub cifrado con SU contraseña (PBKDF2 600.000 + AES-GCM). */
(function (global) {
  // Nadie puede mostrar el portal dentro de otra página (GitHub Pages no permite el encabezado que lo bloquea)
  if (global.top !== global.self) { document.documentElement.innerHTML = ''; throw new Error('embebido'); }

  const ITER = 600000, P = 'cgs:';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  /* ---- Llave del dispositivo ---- */
  const idb = () => new Promise((ok, no) => { const r = indexedDB.open('cg-secure', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async (mode, fn) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction('k', mode), q = fn(t.objectStore('k')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = () => { d.close(); no(t.error); }; }); };
  let keyP = null;
  const deviceKey = () => keyP ||= (async () => {
    const old = await tx('readonly', s => s.get('dev')); if (old) return old;
    const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await tx('readwrite', s => s.add(k, 'dev')).catch(() => {});       // otra pestaña pudo crearla primero
    return (await tx('readonly', s => s.get('dev'))) || k;
  })();
  async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))))) };
  }
  const open = async (key, box) => JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(box.iv) }, key, un64(box.ct))));

  /* ---- Guardado cifrado con vencimiento ---- */
  async function put(name, value, { ttl = 0, session = false } = {}) {
    const box = await seal(await deviceKey(), { v: value, exp: ttl ? Date.now() + ttl : 0 });
    (session ? localStorage : sessionStorage).removeItem(P + name);
    (session ? sessionStorage : localStorage).setItem(P + name, JSON.stringify(box));
  }
  async function get(name) {
    const raw = sessionStorage.getItem(P + name) || localStorage.getItem(P + name); if (!raw) return null;
    try {
      const o = await open(await deviceKey(), JSON.parse(raw));
      if (o.exp && o.exp < Date.now()) { del(name); return null; }
      return o.v;
    } catch { del(name); return null; }
  }
  const del = name => { sessionStorage.removeItem(P + name); localStorage.removeItem(P + name); };
  const has = name => !!(sessionStorage.getItem(P + name) || localStorage.getItem(P + name));
  // Pasa al formato cifrado lo que versiones anteriores dejaron en texto plano y borra el original
  async function migrate(oldKey, name, opts) {
    const v = localStorage.getItem(oldKey); if (v == null) return;
    if (!has(name)) await put(name, v, opts);
    localStorage.removeItem(oldKey);
  }

  /* ---- Bóveda del founder ---- */
  async function passKey(pass, salt, iter) {
    const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const VK = 'cg-vault', IDLE = 30 * 60e3;
  const vault = {
    exists: () => !!localStorage.getItem(VK),
    async create(pass, data) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const box = await seal(await passKey(pass, salt, ITER), data);
      localStorage.setItem(VK, JSON.stringify({ v: 1, iter: ITER, salt: b64(salt), ...box }));
      await put('founder', data, { ttl: IDLE, session: true });
    },
    async unlock(pass) {
      const b = JSON.parse(localStorage.getItem(VK));
      const data = await open(await passKey(pass, un64(b.salt), b.iter), b);   // falla si la contraseña no es correcta
      await put('founder', data, { ttl: IDLE, session: true });
      return data;
    },
    session: () => get('founder'),
    lock: () => del('founder'),
    async destroy() { localStorage.removeItem(VK); del('founder'); del('org-cache'); localStorage.removeItem('cg-organizador-v1'); }
  };
  // Mientras hay uso la sesión se renueva; sin uso se cierra sola
  function keepAlive(onLock) {
    let last = Date.now(), renewed = Date.now();
    ['pointerdown', 'keydown', 'scroll'].forEach(e => addEventListener(e, () => { last = Date.now(); }, { passive: true, capture: true }));
    setInterval(async () => {
      if (Date.now() - last > IDLE) { vault.lock(); return onLock(); }
      if (last > renewed) { const s = await vault.session(); if (!s) return onLock(); renewed = Date.now(); await put('founder', s, { ttl: IDLE, session: true }); }
    }, 60e3);
  }

  /* ---- Freno a los intentos repetidos ---- */
  const throttle = name => {
    const K = 'cg-try-' + name, read = () => { try { return JSON.parse(localStorage.getItem(K)) || { n: 0, until: 0 }; } catch { return { n: 0, until: 0 }; } };
    return {
      wait: () => Math.max(0, Math.ceil((read().until - Date.now()) / 1000)),
      fail() { const t = read(); t.n++; if (t.n >= 5) t.until = Date.now() + Math.min(15 * 60e3, 30e3 * 2 ** (t.n - 5)); localStorage.setItem(K, JSON.stringify(t)); return this.wait(); },
      ok: () => localStorage.removeItem(K)
    };
  };

  /* ---- Claves fuertes ---- */
  const WORDS = 'alerce,ancla,andes,arena,arrayan,bahia,barco,boldo,bosque,brisa,bruma,campo,canelo,canto,cerro,chilco,cielo,cobre,coigue,colina,copihue,coral,costa,cumbre,duna,espiga,estero,faro,fogata,fuente,garza,greda,halcon,hielo,hoguera,huella,isla,jardin,lago,laurel,lenga,lino,litre,llano,lluvia,loica,luna,madera,maiten,manzano,marea,mimbre,molino,monte,musgo,nieve,noche,nogal,olivo,orilla,palma,parron,pehuen,peumo,piedra,pino,playa,prado,puerto,quillay,quebrada,rama,raulí,ribera,rio,roble,rocio,salar,sauce,semilla,sendero,sierra,sol,surco,tejado,temu,tierra,tilo,torre,trigo,ulmo,valle,vela,verano,viento,vina,volcan,zorzal'.split(',').map(w => w.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const rnd = n => { const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
  const passphrase = () => [...Array(6)].map(() => WORDS[rnd(WORDS.length)]).join('-') + '-' + (10 + rnd(90));
  // Bits aproximados: suficiente para distinguir una clave débil de una buena
  function strength(p) {
    p = String(p || '');
    const pool = (/[a-z]/.test(p) ? 26 : 0) + (/[A-Z]/.test(p) ? 26 : 0) + (/\d/.test(p) ? 10 : 0) + (/[^A-Za-z0-9]/.test(p) ? 20 : 0);
    const parts = p.toLowerCase().split(/[-\s_.]+/).filter(Boolean), words = new Set(parts.filter(w => w.length > 2)).size;
    if (parts.length > 2 && new Set(parts).size <= parts.length / 2) return { bits: 0, level: 0 };      // la misma palabra repetida
    const bits = Math.min(p.length, new Set(p).size * 1.6) * Math.log2(pool || 1);
    // Una frase vale por sus palabras distintas; una clave corta, por sus caracteres
    const level = p.length < 10 ? 0 : words >= 5 ? 2 : words === 4 ? 1 : bits < 38 ? 0 : bits < 55 ? 1 : 2;
    return { bits: Math.round(bits), level };
  }

  global.Secure = { put, get, del, has, migrate, vault, keepAlive, throttle, passphrase, strength };
})(window);
