/* Portal cliente · sección Comercial: pipeline de oportunidades editable por el equipo.
   Los datos viven en una planilla de Google (Apps Script, ver apps-script/pipeline-comercial.gs).
   Con url "mock" guarda en este navegador (solo para pruebas).
   La clave comercial nunca queda en texto plano: si el script entrega una sesión temporal se guarda esa sesión,
   y si no, la clave se guarda cifrada con la llave de este dispositivo (ver secure.js). */
(function (global) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clp = n => n == null || n === '' || isNaN(n) ? '—' : '$' + Math.round(Number(n)).toLocaleString('es-CL');
  const clpShort = n => {
    if (n == null || isNaN(n)) return '—';
    const a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' mil M';
    if (a >= 1e6) return '$' + (n / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' M';
    return clp(n);
  };
  const pct = n => n == null || n === '' || isNaN(n) ? '—' : Math.round(Number(n) * 100) + '%';
  const num = v => v === '' || v == null || isNaN(Number(v)) ? null : Number(v);
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 864e5);
  const fdate = s => s ? new Date(String(s).slice(0, 10) + 'T00:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: '2-digit' }) : '—';

  const DEFAULT_CONFIG = {
    etapas: [
      { n: 'Identificado', p: 0.10, activa: true, d: 'Oportunidad detectada; aún no hay contacto con el decisor.' },
      { n: 'Contactado', p: 0.20, activa: true, d: 'Hubo contacto confirmado con el decisor (reunión, llamada o correo).' },
      { n: 'Evaluación', p: 0.35, activa: true, d: 'CSO revisa si puede cumplir: agenda, equipos, especialistas, margen.' },
      { n: 'Cotizado', p: 0.50, activa: true, d: 'Propuesta o cotización formal entregada (o postulación a licitación).' },
      { n: 'Negociación', p: 0.75, activa: true, d: 'El cliente respondió; se ajustan precio, volúmenes o condiciones.' },
      { n: 'Ganado', p: 1, activa: false, d: 'Convenio o contrato firmado / licitación adjudicada.' },
      { n: 'Perdido', p: 0, activa: false, d: 'El cliente eligió a otro o no siguió.' },
      { n: 'Desestimado', p: 0, activa: false, d: 'CSO decide no seguir (margen, capacidad, riesgo).' }
    ],
    unidades: ['Laboratorio', 'Cardiología', 'Pediatría', 'Kinesiología', 'Neurología infantil', 'Ecografía', 'Rayos',
      'Resonancias', 'Ginecología', 'Unidad Tratamiento del Dolor', 'CSO Deportes', 'Medicina General',
      'Alianzas nuevos centros', 'Procedimientos médicos y enfermería'].map(n => ({ n, meta: null })),
    tipos: [['Isapres', 'Privado'], ['Fonasa', 'Público'], ['Caja Los Andes', 'Privado'], ['Colegios', 'Privado'],
      ['Licitaciones Hospital', 'Público'], ['CESFAM', 'Público'], ['Mutuales', 'Privado'], ['Centros médicos', 'Privado'],
      ['Médicos derivadores', 'Derivadores'], ['Corporación / Municipio', 'Público'], ['Empresas', 'Privado'],
      ['Proyecto interno', 'Interno']].map(([n, s]) => ({ n, s })),
    sectores: ['Privado', 'Público', 'Derivadores', 'Interno'],
    equipo: [],
    motivos: ['Precio', 'Ganó la competencia', 'Sin capacidad (agenda / equipos)', 'Sin especialista disponible',
      'Margen insuficiente', 'Cliente postergó o canceló', 'Sin respuesta del cliente',
      'Requisitos técnicos / bases de licitación', 'Otro (detallar en comentarios)'],
    reglas: { aM: 10000000, aG: 0.40, bM: 5000000, bG: 0.25, fria: 30 }
  };
  const ALERTS = { 'Acción vencida': 'red', 'Fría': 'orange', 'Sin próxima acción': 'yellow', 'Al día': 'green' };
  const ALERT_RANK = { 'Acción vencida': 0, 'Fría': 1, 'Sin próxima acción': 2, 'Al día': 3, '': 4 };

  /* ---------------- API (Apps Script o mock local) ---------------- */
  function makeApi(url, slug) {
    if (url === 'mock') {
      const K = 'cg-mock-pipeline-' + slug, CL = 'demo';
      const db = () => JSON.parse(localStorage.getItem(K) || '{"ops":[],"log":[],"config":null}');
      const put = x => localStorage.setItem(K, JSON.stringify(x));
      return async (action, body) => {
        await new Promise(r => setTimeout(r, 150));
        if (body.clave !== CL && body.token !== 'sesion-demo') return { ok: false, error: 'clave' };
        if (action === 'login') return { ok: true, token: 'sesion-demo', role: 'admin' };
        const x = db(), now = new Date().toISOString();
        if (action === 'load') return { ok: true, role: 'admin', eerr: true, plan: true, ...x };
        if (action === 'eerr') return { ok: true, eerr: Eerr.demo() };
        if (action === 'saveEerr') return { ok: true };
        if (action === 'plan') return { ok: true, plan: Plan.demo() };
        if (action === 'saveOp') {
          const o = { ...body.op }; let i = x.ops.findIndex(z => z.n == o.n);
          if (o.n && i < 0) return { ok: false, error: 'gone' };
          if (i >= 0 && body.base && x.ops[i].updatedAt !== body.base) return { ok: false, error: 'conflict', op: x.ops[i] };
          if (i < 0) { o.n = x.ops.reduce((m, z) => Math.max(m, z.n), 0) + 1; o.creado = now; x.ops.push(o); i = x.ops.length - 1; }
          o.updatedAt = now; o.updatedBy = body.who; x.ops[i] = o; put(x); return { ok: true, op: o };
        }
        if (action === 'deleteOp') { x.ops = x.ops.filter(z => z.n != body.n); put(x); return { ok: true }; }
        if (action === 'addLog') { const e = { ...body.entry, id: String(Math.random()).slice(2), creado: now }; e.quien ||= body.who; x.log.push(e); put(x); return { ok: true, entry: e }; }
        if (action === 'deleteLog') { x.log = x.log.filter(z => z.id !== body.id); put(x); return { ok: true }; }
        if (action === 'saveConfig') { x.config = body.config; put(x); return { ok: true }; }
        return { ok: false, error: 'action' };
      };
    }
    return async (action, body) => {
      // text/plain evita la verificación CORS previa que Apps Script no responde
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, ...body }) });
      return res.json();
    };
  }

  /* ---------------- Cálculos (equivalentes al Excel) ---------------- */
  function calc(o, S) {
    const cfg = S.cfg, et = cfg.etapas.find(e => e.n === o.etapa);
    const activa = et ? et.activa : null;
    const estado = !o.etapa ? '' : activa ? 'Activa' : 'Cerrada';
    const prob = !et ? null : !activa ? et.p : num(o.paj) != null ? num(o.paj) : et.p;
    const total = num(o.mmes) != null && num(o.dur) != null ? num(o.mmes) * num(o.dur) : null;
    const mg = num(o.mg);
    const mgp = total != null && mg != null ? total * mg : null;
    const pond = total != null && prob != null ? total * prob : null;
    const r = cfg.reglas;
    const seg = total == null || mg == null ? '' : total >= r.aM && mg >= r.aG ? 'A' : total >= r.bM && mg >= r.bG ? 'B' : 'C';
    const tipo = cfg.tipos.find(t => t.n === o.tipo);
    const sector = tipo ? tipo.s : '';
    const logs = S.log.filter(l => Number(l.n) === Number(o.n));
    const ult = [o.fecha, ...logs.map(l => l.fecha)].filter(Boolean).map(s => String(s).slice(0, 10)).sort().pop() || '';
    const dias = ult ? dayDiff(ult, todayISO()) : null;
    let alerta = '';
    if (estado !== 'Cerrada') {
      if (o.faccion && String(o.faccion).slice(0, 10) < todayISO()) alerta = 'Acción vencida';
      else if (dias != null && dias > r.fria) alerta = 'Fría';
      else if (!o.faccion) alerta = 'Sin próxima acción';
      else alerta = 'Al día';
    }
    return { estado, prob, total, mgp, pond, seg, sector, ult, dias, alerta, logs };
  }

  /* ---------------- Montaje ---------------- */
  function mount(root, opts) {
    const api = makeApi(opts.url, opts.slug);
    const CK = 'cg-com-' + opts.slug, NK = 'cg-com-name-' + opts.slug;
    const S = { clave: '', tok: '', who: localStorage.getItem(NK) || '', ops: [], log: [], cfg: DEFAULT_CONFIG,
                tab: 'resumen', f: { q: '', etapa: 'activas', unidad: '', resp: '', alerta: false }, sort: { k: 'alerta', dir: 1 }, busy: false,
                eerr: null, ev: {}, plan: null };
    const auth = () => S.tok ? { token: S.tok } : { clave: S.clave }, DAY = 864e5;
    const call = async (action, body = {}) => {
      const j = await api(action, { ...auth(), who: S.who, ...body });
      if (!j.ok && (j.error === 'clave' || j.error === 'sesion')) { Secure.del(CK); const was = S.tok; S.clave = S.tok = ''; unlock(was ? 'Tu sesión venció. Entra de nuevo.' : 'La clave comercial cambió o no es correcta.'); throw new Error('clave'); }
      return j;
    };
    const C = o => calc(o, S);
    const toast = (msg, bad) => {
      let t = root.querySelector('.pl-toast'); if (!t) { t = document.createElement('div'); t.className = 'pl-toast'; root.appendChild(t); }
      t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 3200);
    };

    /* ---- Acceso comercial ---- */
    function unlock(err) {
      root.innerHTML = `<div class="gate"><form id="plGate">
        <a class="gate__back" href="#" id="plBack">${Ico('izq')}Volver</a>
        ${Ico('comercial', 'gate__ico')}
        <h1 class="g">Comercial</h1>
        <p>Oportunidades de ${esc(opts.clientName)}. Esta área tiene su propia clave, distinta a la del portal.</p>
        <label class="f"><span>Tu nombre</span><input name="who" autocomplete="name" value="${esc(S.who)}" required maxlength="80"></label>
        <label class="f"><span>Clave comercial o de administrador</span><input type="password" name="clave" autocomplete="current-password" required></label>
        <label class="chk"><input type="checkbox" name="remember"> Recordar en este dispositivo por 7 días</label>
        <div class="err" role="alert">${esc(err || '')}</div>
        <button class="btn" type="submit">Entrar a Comercial</button>
      </form></div>`;
      const f = root.querySelector('#plGate'), t = Secure.throttle('com-' + opts.slug);
      root.querySelector('#plBack').onclick = e => { e.preventDefault(); opts.onBack(); };
      (S.who ? f.elements.clave : f.elements.who).focus();
      f.onsubmit = async e => {
        e.preventDefault();
        const btn = f.querySelector('.btn'), errEl = f.querySelector('.err'), sec = t.wait();
        if (sec) { errEl.textContent = `Demasiados intentos. Prueba de nuevo en ${sec > 90 ? Math.ceil(sec / 60) + ' minutos' : sec + ' segundos'}.`; return; }
        btn.disabled = true; btn.textContent = 'Entrando…'; errEl.textContent = '';
        S.who = f.elements.who.value.trim(); S.clave = f.elements.clave.value.trim(); S.tok = '';
        try {
          const l = await api('login', { clave: S.clave, who: S.who });        // versión 3 del script: entrega una sesión que vence
          if (l.ok && l.token) { S.tok = l.token; S.clave = ''; }
          else if (l.error === 'clave' || l.error === 'bloqueado') throw new Error(l.error);
          const j = await api('load', { ...auth(), who: S.who });
          if (!j.ok) throw new Error(j.error);
          t.ok(); localStorage.setItem(NK, S.who);
          await Secure.put(CK, S.tok ? { tok: S.tok } : { clave: S.clave }, { ttl: f.elements.remember.checked ? 7 * DAY : DAY / 2, session: !f.elements.remember.checked });
          take(j); shell();
        } catch (ex) {
          if (ex.message === 'clave') t.fail();
          errEl.textContent = { clave: 'Clave comercial incorrecta.', bloqueado: 'El acceso se bloqueó por varios intentos fallidos. Prueba en 15 minutos.' }[ex.message] || 'No se pudo conectar. Revisa tu internet e intenta de nuevo.';
          btn.disabled = false; btn.textContent = 'Entrar a Comercial';
        }
      };
    }
    const sheetOf = () => S.tab === 'eerr' ? S.eerr?.url || '' : S.tab === 'plan' ? S.plan?.url || '' : S.sheetUrl;
    function take(j) {
      S.ops = j.ops || []; S.log = j.log || [];
      S.cfg = Object.assign({}, DEFAULT_CONFIG, j.config || {});
      S.sheetUrl = /^https:\/\/docs\.google\.com\//.test(j.sheetUrl || '') ? j.sheetUrl : '';
      S.role = j.role || 'equipo'; S.access = j.access || null; S.hasEerr = !!j.eerr; S.hasPlan = !!j.plan && S.role === 'admin';
      if ((S.tab === 'ajustes' && S.role !== 'admin') || (S.tab === 'eerr' && !S.hasEerr) || (S.tab === 'plan' && !S.hasPlan)) S.tab = 'resumen';
      S.loadedAt = new Date();
      const b = root.querySelector('#plSheetBtn'); if (b) { const u = sheetOf(); b.href = u || '#'; b.hidden = !u; }
    }
    async function reload(quiet) {
      try { const j = await call('load'); if (j.ok) { S.eerr = S.plan = null; take(j); render(); if (!quiet) toast('Datos actualizados'); } }
      catch (e) { if (e.message !== 'clave' && !quiet) toast('No se pudo actualizar', true); }
    }

    /* ---- Estructura ---- */
    function shell() {
      root.innerHTML = `<div class="app on">
        <header class="topbar"><img src="../assets/brand/creator-growth-negro.png" alt="Creator Growth"><b>${esc(opts.clientName)}</b></header>
        <aside class="rail">
          <a class="rail__brand" href="../"><img src="../assets/brand/creator-growth-negro.png" alt="Creator Growth"></a>
          <div class="rail__who"><b><span class="dot" style="background:${Cal.color(opts.color)}"></span>${esc(opts.clientName)}</b><small>Comercial, como ${esc(S.who)}</small></div>
          <nav id="plTabs" style="display:contents">
            <button class="nav" data-tab="resumen">${Ico('resultados')}Resumen</button><button class="nav" data-tab="ops">${Ico('comercial')}Oportunidades</button><button class="nav" data-tab="log">${Ico('contenido')}Bitácora</button>
            ${S.hasEerr ? `<button class="nav" data-tab="eerr">${Ico('resultados')}<span class="lg">Estado de resultados</span><span class="e-sm">EERR</span></button>` : ''}
            ${S.hasPlan ? `<button class="nav" data-tab="plan">${Ico('plan')}<span class="lg">Plan de desarrollo</span><span class="e-sm">Plan</span></button>` : ''}
            ${S.role === 'admin' ? `<button class="nav" data-tab="ajustes" id="plAdmin">${Ico('ajustes')}Equipo y metas</button>` : ''}
          </nav>
          <div class="rail__end"><button class="nav" id="plMkt">${Ico('marketing')}Marketing</button><button class="nav" id="plOut">${Ico('salir')}Salir</button></div>
        </aside>
        <div class="main">
          <div class="pl-bar"><h1 id="plTitle"></h1>
            <div class="pl-actions"><a class="pl-ghost" id="plSheetBtn" target="_blank" rel="noopener noreferrer" ${S.sheetUrl ? '' : 'hidden'} href="${esc(S.sheetUrl || '#')}" title="Los mismos datos, en la planilla de Google">${Ico('planilla')}Planilla</a><button class="pl-ghost" id="plReload" title="Traer los últimos cambios del equipo">${Ico('actualizar')}Actualizar</button><button class="btn sm" id="plNew">${Ico('mas')}Nueva oportunidad</button></div>
          </div>
          <div class="pl-main" id="plMain"></div>
        </div>
      </div>
      <div class="modal" id="plModal"><div class="sheet pl-sheet" id="plSheet"></div></div>`;
      root.querySelector('#plMkt').onclick = () => opts.onMarketing();
      root.querySelector('#plOut').onclick = () => { Secure.del(CK); opts.onLogout(); };
      root.querySelector('#plReload').onclick = () => reload();
      root.querySelector('#plNew').onclick = () => edit(null);
      root.querySelector('#plTabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { S.tab = b.dataset.tab; render(); } };
      root.querySelector('#plModal').addEventListener('mousedown', e => { if (e.target.id === 'plModal') close(); });
      render();
    }
    function render() {
      if (!root.querySelector('#plMain')) return;
      root.querySelectorAll('#plTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
      root.querySelector('#plTitle').textContent = { resumen: 'Pipeline comercial', ops: 'Oportunidades', log: 'Bitácora', eerr: 'Estado de resultados', plan: 'Plan de desarrollo 2027', ajustes: 'Equipo y metas' }[S.tab];
      root.querySelector('#plNew').hidden = S.tab === 'eerr' || S.tab === 'plan';
      const sb = root.querySelector('#plSheetBtn'), su = sheetOf(); sb.href = su || '#'; sb.hidden = !su;
      const m = root.querySelector('#plMain');
      if (S.tab === 'eerr') return estado(m);
      if (S.tab === 'plan') return plan(m);
      m.innerHTML = S.tab === 'resumen' ? resumen() : S.tab === 'ops' ? lista() : S.tab === 'log' ? bitacora() : ajustes();
      wire(m);
    }
    const close = () => root.querySelector('#plModal').classList.remove('open');

    /* ---- Estado de resultados (ver eerr.js) ---- */
    async function estado(m) {
      const paint = () => Eerr.mount(m, S.eerr, S.ev, { admin: S.role === 'admin', clientName: opts.clientName, toast, save: async x => {
        try {
          const j = await call('saveEerr', x); if (j.ok) return true;
          toast({ conflict: 'Ese monto cambió en la planilla. Actualiza y prueba de nuevo.', formula: 'Esa celda es una fórmula: cámbiala en la planilla.', admin: 'Necesitas la clave de administrador.' }[j.error] || 'No se pudo guardar', true);
        } catch (e) { if (e.message !== 'clave') toast('No se pudo guardar', true); }
        return false;
      } });
      m.onclick = null;
      if (S.eerr) return paint();
      m.innerHTML = '<div class="pl-empty">Cargando el estado de resultados…</div>';
      try {
        const j = await call('eerr'); if (!j.ok) throw new Error(j.error);
        S.eerr = j.eerr; if (!/^https:\/\/docs\.google\.com\//.test(S.eerr.url || '')) S.eerr.url = '';
        if (S.tab === 'eerr') render();
      } catch (e) {
        if (e.message === 'clave' || S.tab !== 'eerr') return;
        m.innerHTML = '<div class="pl-empty"><h2>No se pudo cargar</h2><p>Prueba con Actualizar en un momento.</p></div>';
      }
    }

    /* ---- Plan de desarrollo (ver plan.js) ---- */
    async function plan(m) {
      m.onclick = null;
      if (S.plan) return Plan.mount(m, S.plan, S.eerr);
      m.innerHTML = '<div class="pl-empty">Cargando el plan de desarrollo…</div>';
      const google = u => /^https:\/\/docs\.google\.com\//.test(u || '') ? u : '';
      try {
        const [j, e] = await Promise.all([call('plan'), S.hasEerr && !S.eerr ? call('eerr') : null]); if (!j.ok) throw new Error(j.error);
        if (e?.ok) { S.eerr = e.eerr; S.eerr.url = google(S.eerr.url); }
        S.plan = j.plan; S.plan.url = google(S.plan.url);
        if (S.tab === 'plan') render();
      } catch (e) {
        if (e.message === 'clave' || S.tab !== 'plan') return;
        m.innerHTML = '<div class="pl-empty"><h2>No se pudo cargar</h2><p>Prueba con Actualizar en un momento.</p></div>';
      }
    }

    /* ---- Resumen ---- */
    function resumen() {
      const rows = S.ops.map(o => ({ o, c: C(o) }));
      const act = rows.filter(r => r.c.estado === 'Activa');
      const sum = (arr, k) => arr.reduce((a, r) => a + (r.c[k] || 0), 0);
      const won = rows.filter(r => r.o.etapa === 'Ganado'), lost = rows.filter(r => r.o.etapa === 'Perdido');
      const meta = S.cfg.unidades.reduce((a, u) => a + (num(u.meta) || 0), 0);
      const alerts = rows.filter(r => r.c.alerta === 'Acción vencida' || r.c.alerta === 'Fría');
      const sinMonto = act.filter(r => r.c.total == null).length;
      const tile = (n, l, d) => `<div class="tile"><div class="n">${n}</div><div class="l">${l}</div>${d ? `<div class="d">${d}</div>` : ''}</div>`;
      const maxEt = Math.max(1, ...S.cfg.etapas.map(e => rows.filter(r => r.o.etapa === e.n).reduce((a, r) => a + (r.c.total || 0), 0)));
      const etRows = S.cfg.etapas.map(e => {
        const rs = rows.filter(r => r.o.etapa === e.n), tot = sum(rs, 'total');
        return `<tr><td><span class="pl-et ${e.activa ? '' : 'closed'}">${esc(e.n)}</span></td><td class="r">${rs.length}</td>
          <td class="pl-barcell"><i style="width:${tot / maxEt * 100}%"></i><span>${clp(tot)}</span></td><td class="r">${clp(sum(rs, 'pond'))}</td><td class="r muted2">${pct(e.p)}</td></tr>`;
      }).join('');
      const unRows = S.cfg.unidades.map(u => {
        const rs = rows.filter(r => r.o.unidad === u.n), a = rs.filter(r => r.c.estado === 'Activa'), w = rs.filter(r => r.o.etapa === 'Ganado');
        const g = sum(w, 'total'), mt = num(u.meta), av = mt ? g / mt : null;
        if (!rs.length && !mt) return '';
        return `<tr><td>${esc(u.n)}</td><td class="r">${a.length}</td><td class="r">${clp(sum(a, 'total'))}</td><td class="r">${clp(sum(a, 'pond'))}</td><td class="r">${clp(g)}</td><td class="r">${mt ? clp(mt) : '—'}</td>
          <td class="pl-prog">${av != null ? `<i style="width:${Math.min(100, av * 100)}%"></i><span>${pct(av)}</span>` : '<span class="muted2">sin meta</span>'}</td></tr>`;
      }).join('');
      const sinUnidad = rows.filter(r => !r.o.unidad).length;
      const secRows = S.cfg.sectores.map(s => {
        const rs = rows.filter(r => r.c.sector === s), a = rs.filter(r => r.c.estado === 'Activa');
        return `<tr><td>${esc(s)}</td><td class="r">${a.length}</td><td class="r">${clp(sum(a, 'total'))}</td><td class="r">${clp(sum(a, 'pond'))}</td><td class="r">${clp(sum(rs.filter(r => r.o.etapa === 'Ganado'), 'total'))}</td></tr>`;
      }).join('');
      const people = [...new Set([...S.cfg.equipo, ...S.ops.map(o => o.resp).filter(Boolean)])];
      const respRows = people.map(p => {
        const rs = rows.filter(r => r.o.resp === p), a = rs.filter(r => r.c.estado === 'Activa');
        return `<tr><td>${esc(p)}</td><td class="r">${a.length}</td><td class="r">${clp(sum(a, 'total'))}</td><td class="r">${rs.filter(r => r.c.alerta === 'Acción vencida' || r.c.alerta === 'Fría').length}</td><td class="r">${clp(sum(rs.filter(r => r.o.etapa === 'Ganado'), 'total'))}</td></tr>`;
      }).join('');
      const attention = rows.filter(r => r.c.alerta && r.c.alerta !== 'Al día').sort((a, b) => ALERT_RANK[a.c.alerta] - ALERT_RANK[b.c.alerta]);
      if (!S.ops.length) return `<div class="pl-empty"><h2>Todavía no hay oportunidades</h2><p>Agrega la primera con <b>Nueva oportunidad</b>.</p></div>`;
      const soon = act.filter(r => r.o.faccion && String(r.o.faccion).slice(0, 10) >= todayISO()).sort((a, b) => String(a.o.faccion).localeCompare(String(b.o.faccion)));
      const big = act.slice().sort((a, b) => (b.c.pond || 0) - (a.c.pond || 0))[0], late = rows.filter(r => r.c.alerta === 'Acción vencida').length;
      return `<div class="res pl-res">
        <section class="d-read"><div class="d-say">
          <p>Hay <b>${act.length} ${act.length === 1 ? 'oportunidad activa' : 'oportunidades activas'}</b> por ${clpShort(sum(act, 'total'))}. Según la etapa de cada una, lo probable es cerrar cerca de <b>${clpShort(sum(act, 'pond'))}</b>.</p>
          ${big?.c.pond ? `<p>La que más pesa es <b>${esc(big.o.op)}</b>, en ${esc(big.o.etapa.toLowerCase())}${big.o.resp ? `, a cargo de ${esc(big.o.resp)}` : ''}.</p>` : ''}
          ${meta ? `<p class="soft">Se han ganado ${clpShort(sum(won, 'total'))} de una meta de ${clpShort(meta)} (${pct(sum(won, 'total') / meta)}).</p>` : ''}</div>
          <div class="d-next"><h2>Qué conviene hacer</h2><ul>
          ${late ? `<li>${Ico('alerta')}<span><b>${late} ${late === 1 ? 'acción venció' : 'acciones vencieron'}</b>. ${late === 1 ? 'Hazla o ponle' : 'Hazlas o ponles'} nueva fecha.</span></li>` : ''}
          ${soon[0] ? `<li>${Ico('calendario')}<span>Lo próximo: <b>${esc(soon[0].o.accion || soon[0].o.op)}</b>, ${fdate(soon[0].o.faccion)}.</span></li>` : ''}
          ${sinMonto ? `<li>${Ico('inversion')}<span>${sinMonto} ${sinMonto === 1 ? 'oportunidad no tiene' : 'oportunidades no tienen'} monto estimado: todavía no se ${sinMonto === 1 ? 'cuenta' : 'cuentan'}.</span></li>` : ''}
          ${!late && !soon[0] && !sinMonto ? `<li>${Ico('listo')}<span>Todo al día.</span></li>` : ''}</ul></div></section>
        <div class="tiles">
          ${tile(act.length, 'Oportunidades activas', sinMonto ? `${sinMonto} sin monto estimado` : '')}
          ${tile(clpShort(sum(act, 'total')), 'Pipeline activo', 'Suma de montos totales')}
          ${tile(clpShort(sum(act, 'pond')), 'Pipeline ponderado', 'Monto × probabilidad de cierre')}
          ${tile(clpShort(sum(won, 'total')), 'Ganado', meta ? `${pct(sum(won, 'total') / meta)} de la meta ${clpShort(meta)}` : 'Meta 2027 sin definir (Admin)')}
          ${tile(won.length + lost.length ? pct(won.length / (won.length + lost.length)) : '—', 'Tasa de cierre', `${won.length} ganadas · ${lost.length} perdidas`)}
          ${tile(alerts.length, 'Alertas', 'Acciones vencidas u oportunidades frías')}
        </div>
        ${attention.length ? `<h4>Requieren atención</h4><div class="pl-attn">${attention.slice(0, 12).map(r => `<button class="pl-attn-it" data-op="${r.o.n}"><span class="pl-al ${ALERTS[r.c.alerta]}">${esc(r.c.alerta)}</span><b>${esc(r.o.op)}</b><small>${esc(r.o.resp || 'Sin responsable')}${r.o.accion ? ' · ' + esc(r.o.accion) : ''}${r.o.faccion ? ' · ' + fdate(r.o.faccion) : ''}</small></button>`).join('')}</div>` : ''}
        <h4>Embudo por etapa</h4>
        <div class="pl-tw"><table class="top"><tr><th>Etapa</th><th class="r">N°</th><th>Monto total</th><th class="r">Ponderado</th><th class="r">Prob.</th></tr>${etRows}</table></div>
        <h4>Por unidad de negocio</h4>
        <div class="pl-tw"><table class="top"><tr><th>Unidad</th><th class="r">Activas</th><th class="r">Monto activo</th><th class="r">Ponderado</th><th class="r">Ganado</th><th class="r">Meta 2027</th><th>Avance</th></tr>${unRows || '<tr><td colspan="7" class="muted2">Sin datos</td></tr>'}</table></div>
        ${sinUnidad ? `<p class="muted">${sinUnidad} oportunidad${sinUnidad > 1 ? 'es' : ''} sin unidad de negocio asignada.</p>` : ''}
        <div class="pl-two">
          <div><h4>Por sector</h4><div class="pl-tw"><table class="top"><tr><th>Sector</th><th class="r">Activas</th><th class="r">Monto activo</th><th class="r">Ponderado</th><th class="r">Ganado</th></tr>${secRows}</table></div>
          <p class="muted">Interno = proyectos propios de CSO; se muestran aparte para no inflar el pipeline comercial.</p></div>
          <div><h4>Por responsable</h4><div class="pl-tw"><table class="top"><tr><th>Responsable</th><th class="r">Activas</th><th class="r">Monto activo</th><th class="r">Alertas</th><th class="r">Ganado</th></tr>${respRows || '<tr><td colspan="5" class="muted2">Asigna responsables en cada oportunidad</td></tr>'}</table></div></div>
        </div>
      </div>`;
    }

    /* ---- Lista de oportunidades ---- */
    const COLS = [
      ['n', 'N°', r => r.o.n], ['op', 'Oportunidad', r => (r.o.op || '').toLowerCase()], ['unidad', 'Unidad', r => r.o.unidad || ''],
      ['etapa', 'Etapa', r => S.cfg.etapas.findIndex(e => e.n === r.o.etapa)], ['resp', 'Responsable', r => r.o.resp || ''],
      ['total', 'Monto total', r => r.c.total ?? -1], ['pond', 'Ponderado', r => r.c.pond ?? -1],
      ['faccion', 'Próxima acción', r => r.o.faccion || '9999'], ['alerta', 'Alerta', r => ALERT_RANK[r.c.alerta] * 1e13 - (r.c.pond || 0)]
    ];
    function filtered() {
      const f = S.f, q = f.q.trim().toLowerCase();
      let rows = S.ops.map(o => ({ o, c: C(o) }));
      if (f.etapa === 'activas') rows = rows.filter(r => r.c.estado === 'Activa');
      else if (f.etapa === 'cerradas') rows = rows.filter(r => r.c.estado === 'Cerrada');
      else if (f.etapa) rows = rows.filter(r => r.o.etapa === f.etapa);
      if (f.unidad) rows = rows.filter(r => (r.o.unidad || '') === (f.unidad === '—' ? '' : f.unidad));
      if (f.resp) rows = rows.filter(r => (r.o.resp || '') === (f.resp === '—' ? '' : f.resp));
      if (f.alerta) rows = rows.filter(r => r.c.alerta === 'Acción vencida' || r.c.alerta === 'Fría');
      if (q) rows = rows.filter(r => [r.o.op, r.o.cliente, r.o.contacto, r.o.comp, r.o.coment, r.o.unidad, r.o.tipo, r.o.resp].join(' ').toLowerCase().includes(q));
      const col = COLS.find(c => c[0] === S.sort.k) || COLS[8];
      rows.sort((a, b) => { const x = col[2](a), y = col[2](b); return (x < y ? -1 : x > y ? 1 : 0) * S.sort.dir; });
      return rows;
    }
    function lista() {
      const f = S.f, rows = filtered();
      const opt = (v, l, sel) => `<option value="${esc(v)}" ${sel === v ? 'selected' : ''}>${esc(l)}</option>`;
      const resps = [...new Set([...S.cfg.equipo, ...S.ops.map(o => o.resp).filter(Boolean)])];
      const tot = rows.reduce((a, r) => a + (r.c.total || 0), 0), pond = rows.reduce((a, r) => a + (r.c.pond || 0), 0);
      return `<div class="pl-filters">
          <input type="search" id="plQ" placeholder="Buscar oportunidad, cliente, contacto…" value="${esc(f.q)}">
          <select id="plFE">${opt('activas', 'Activas', f.etapa)}${opt('cerradas', 'Cerradas', f.etapa)}${opt('', 'Todas las etapas', f.etapa)}${S.cfg.etapas.map(e => opt(e.n, e.n, f.etapa)).join('')}</select>
          <select id="plFU">${opt('', 'Todas las unidades', f.unidad)}${S.cfg.unidades.map(u => opt(u.n, u.n, f.unidad)).join('')}${opt('—', 'Sin unidad', f.unidad)}</select>
          <select id="plFR">${opt('', 'Todos los responsables', f.resp)}${resps.map(p => opt(p, p, f.resp)).join('')}${opt('—', 'Sin responsable', f.resp)}</select>
          <label class="pl-chk"><input type="checkbox" id="plFA" ${f.alerta ? 'checked' : ''}> Solo alertas</label>
          <button class="pl-ghost" id="plCsv">${Ico('descargar')}Descargar</button>
        </div>
        <div class="pl-sum">${rows.length} oportunidad${rows.length === 1 ? '' : 'es'} · monto total ${clp(tot)} · ponderado ${clp(pond)}</div>
        <div class="pl-tw"><table class="top pl-table">
          <tr>${COLS.map(c => `<th class="${['total', 'pond'].includes(c[0]) ? 'r' : ''}" data-sort="${c[0]}">${c[1]}${S.sort.k === c[0] ? `<i class="pl-dir ${S.sort.dir > 0 ? 'up' : ''}">${Ico('abajo')}</i>` : ''}</th>`).join('')}</tr>
          ${rows.map(r => `<tr data-op="${r.o.n}">
            <td class="muted2">${r.o.n}</td>
            <td><b>${esc(r.o.op)}</b><small>${[r.o.cliente, r.o.tipo].filter(Boolean).map(esc).join(', ')}</small></td>
            <td>${esc(r.o.unidad || '—')}</td>
            <td><span class="pl-et ${r.c.estado === 'Cerrada' ? 'closed ' + (r.o.etapa === 'Ganado' ? 'won' : '') : ''}">${esc(r.o.etapa || '—')}</span></td>
            <td>${esc(r.o.resp || '—')}</td>
            <td class="r">${clp(r.c.total)}</td><td class="r">${clp(r.c.pond)}</td>
            <td>${r.o.accion ? `${esc(r.o.accion)}<small>${fdate(r.o.faccion)}</small>` : r.o.faccion ? fdate(r.o.faccion) : '<span class="muted2">—</span>'}</td>
            <td>${r.c.alerta ? `<span class="pl-al ${ALERTS[r.c.alerta]}">${esc(r.c.alerta)}</span>` : ''}</td></tr>`).join('')}
        </table>${rows.length ? '' : '<div class="pl-empty sm">No hay oportunidades con estos filtros.</div>'}</div>`;
    }

    /* ---- Bitácora ---- */
    function bitacora() {
      const byN = Object.fromEntries(S.ops.map(o => [o.n, o]));
      const items = S.log.slice().sort((a, b) => (b.fecha + b.creado).localeCompare(a.fecha + a.creado));
      return `<div class="pl-log">
        <p class="muted">Cada contacto o avance con un cliente queda registrado aquí. Para agregar uno, abre la oportunidad y usa <b>Registrar avance</b>.</p>
        ${items.length ? items.map(l => `<div class="pl-log-it" data-op="${l.n}">
            <div class="pl-log-d">${fdate(l.fecha)}</div>
            <div><b>${esc(byN[l.n]?.op || 'Oportunidad eliminada')}</b><div>${esc(l.que)}</div>
            ${l.prox ? `<small>Próximo paso: ${esc(l.prox)}${l.fprox ? ' · ' + fdate(l.fprox) : ''}</small>` : ''}<small>${esc(l.quien || '')}</small></div></div>`).join('')
          : '<div class="pl-empty sm">Aún no hay registros.</div>'}
      </div>`;
    }

    /* ---- Ajustes ---- */
    function ajustes() {
      const c = S.cfg, A = S.access || { owner: '', editors: [] };
      return `<div class="pl-aj pl-aj-top">
        <p class="muted">Solo se ve con la clave de administrador.</p>
        <h4>Equipo comercial</h4>
        <p class="muted">Aparecen como responsables, aprobadores y en el resumen. Si agregas un correo de Google, además queda como editor de la planilla.</p>
        <div class="pl-people">${c.equipo.map(n => `<span class="pl-chip">${esc(n)}<button type="button" data-rmp="${esc(n)}" title="Quitar del equipo" aria-label="Quitar del equipo">${Ico('cerrar')}</button></span>`).join('') || '<span class="muted">Sin personas todavía.</span>'}</div>
        <form class="pl-addp" id="plAddP">
          <input name="nombre" placeholder="Nombre y apellido" maxlength="80" required>
          <input name="email" type="email" placeholder="Correo Google (opcional)" maxlength="120">
          <button class="btn sm" type="submit">Agregar al equipo</button>
        </form>
        <h4>Acceso a la planilla</h4>
        <p class="muted">Personas que pueden abrir y editar la planilla de Google directamente. El portal solo necesita la clave comercial.</p>
        <div class="pl-acc">${A.owner ? `<div><span>${esc(A.owner)}</span><em>dueño</em></div>` : ''}${A.editors.map(m => `<div><span>${esc(m)}</span><button type="button" class="pl-ghost" data-rma="${esc(m)}">Quitar acceso</button></div>`).join('')}</div>
        <form class="pl-addp" id="plAddA">
          <input name="email" type="email" placeholder="correo@gmail.com" maxlength="120" required>
          <button class="btn sm" type="submit">Dar acceso</button>
        </form>
      </div>
      <form class="pl-aj" id="plAj">
        <h4>Parámetros</h4>
        <p class="muted">Se guardan en la hoja Parametros de la planilla y aplican a todo el equipo. Para agregar o renombrar unidades, tipos de cliente, etapas o motivos, edítalos en esa hoja${S.sheetUrl ? ` (<a href="${esc(S.sheetUrl)}" target="_blank" rel="noopener">abrir planilla</a>)` : ''}.</p>
        <h4>Metas 2027 por unidad de negocio</h4>
        <p class="muted">Monto total de convenios o contratos nuevos ganados en 2027 (lo define Gerencia General).</p>
        <div class="pl-grid2">${c.unidades.map((u, i) => `<label><span>${esc(u.n)}</span><input type="number" min="0" step="1000000" name="meta${i}" value="${u.meta ?? ''}" placeholder="$"></label>`).join('')}</div>
        <h4>Probabilidad de cierre por etapa</h4>
        <div class="pl-grid2">${c.etapas.map((e, i) => `<label><span>${esc(e.n)} <small>${esc(e.d)}</small></span><input type="number" min="0" max="100" step="5" name="p${i}" value="${Math.round(e.p * 100)}" ${e.activa ? '' : 'disabled'}><em>%</em></label>`).join('')}</div>
        <h4>Segmentación y alertas</h4>
        <div class="pl-grid2">
          <label><span>Segmento A · monto total mínimo</span><input type="number" name="aM" value="${c.reglas.aM}" step="1000000"></label>
          <label><span>Segmento A · margen mínimo</span><input type="number" name="aG" value="${Math.round(c.reglas.aG * 100)}"><em>%</em></label>
          <label><span>Segmento B · monto total mínimo</span><input type="number" name="bM" value="${c.reglas.bM}" step="1000000"></label>
          <label><span>Segmento B · margen mínimo</span><input type="number" name="bG" value="${Math.round(c.reglas.bG * 100)}"><em>%</em></label>
          <label><span>Días sin movimiento para marcar "Fría"</span><input type="number" name="fria" value="${c.reglas.fria}" min="1"></label>
        </div>
        <h4>Tipos de cliente</h4>
        <p class="muted">${c.tipos.map(t => `${esc(t.n)} <span class="muted2">(${esc(t.s)})</span>`).join(' · ')}</p>
        <div class="pl-save"><button class="btn" type="submit">Guardar ajustes</button></div>
      </form>`;
    }

    /* ---- Eventos de la vista ---- */
    function wire(m) {
      m.onclick = e => {
        const th = e.target.closest('[data-sort]');
        if (th) { const k = th.dataset.sort; S.sort = S.sort.k === k ? { k, dir: -S.sort.dir } : { k, dir: ['total', 'pond'].includes(k) ? -1 : 1 }; return render(); }
        const r = e.target.closest('[data-op]'); if (r) return edit(S.ops.find(o => Number(o.n) === Number(r.dataset.op)) || null);
      };
      const q = m.querySelector('#plQ');
      if (q) {
        q.oninput = () => { S.f.q = q.value; const pos = q.selectionStart; render(); const nq = root.querySelector('#plQ'); nq.focus(); nq.setSelectionRange(pos, pos); };
        m.querySelector('#plFE').onchange = e => { S.f.etapa = e.target.value; render(); };
        m.querySelector('#plFU').onchange = e => { S.f.unidad = e.target.value; render(); };
        m.querySelector('#plFR').onchange = e => { S.f.resp = e.target.value; render(); };
        m.querySelector('#plFA').onchange = e => { S.f.alerta = e.target.checked; render(); };
        m.querySelector('#plCsv').onclick = csv;
      }
      const adm = async (action, body, okMsg, form) => {
        const btn = form && form.querySelector('.btn'); if (btn) btn.disabled = true;
        try {
          const j = await call(action, body);
          if (!j.ok) throw new Error(j.error);
          if (j.config) S.cfg = Object.assign({}, DEFAULT_CONFIG, j.config);
          if (j.access) S.access = j.access;
          render(); toast(okMsg);
        } catch (ex) {
          if (ex.message === 'clave') return;
          toast({ email: 'Revisa el correo.', lleno: 'La planilla admite hasta 15 personas en el equipo.', admin: 'Necesitas la clave de administrador.' }[ex.message] || 'No se pudo guardar', true);
          if (btn) btn.disabled = false;
        }
      };
      const ap = m.querySelector('#plAddP');
      if (ap) ap.onsubmit = e => { e.preventDefault(); const nombre = ap.elements.nombre.value.trim(), email = ap.elements.email.value.trim(); if (nombre) adm('addPerson', { nombre, email }, email ? `${nombre} agregado al equipo y a la planilla` : `${nombre} agregado al equipo`, ap); };
      const aa = m.querySelector('#plAddA');
      if (aa) aa.onsubmit = e => { e.preventDefault(); adm('addAccess', { email: aa.elements.email.value.trim() }, 'Acceso a la planilla otorgado', aa); };
      m.querySelectorAll('[data-rmp]').forEach(b => b.onclick = () => { if (confirm(`¿Quitar a ${b.dataset.rmp} del equipo? Sus oportunidades no se borran.`)) adm('removePerson', { nombre: b.dataset.rmp }, 'Persona quitada del equipo'); });
      m.querySelectorAll('[data-rma]').forEach(b => b.onclick = () => { if (confirm(`¿Quitar el acceso a la planilla de ${b.dataset.rma}?`)) adm('removeAccess', { email: b.dataset.rma }, 'Acceso quitado'); });
      const aj = m.querySelector('#plAj');
      if (aj) aj.onsubmit = async e => {
        e.preventDefault();
        const el = aj.elements, c = JSON.parse(JSON.stringify(S.cfg));
        delete c.equipo;
        c.unidades.forEach((u, i) => { u.meta = num(el['meta' + i].value); });
        c.etapas.forEach((x, i) => { if (x.activa) x.p = Math.min(100, Math.max(0, num(el['p' + i].value) ?? x.p * 100)) / 100; });
        c.reglas = { aM: num(el.aM.value) ?? 0, aG: (num(el.aG.value) ?? 0) / 100, bM: num(el.bM.value) ?? 0, bG: (num(el.bG.value) ?? 0) / 100, fria: num(el.fria.value) ?? 30 };
        const btn = aj.querySelector('.btn'); btn.disabled = true; btn.textContent = 'Guardando…';
        try {
          const j = await call('saveConfig', { config: c }); if (!j.ok) throw 0;
          S.cfg = Object.assign({}, DEFAULT_CONFIG, j.config || c); render(); window.scrollTo(0, 0);
          toast(j.cut ? `Ajustes guardados (la planilla admite ${j.cut} personas en el equipo)` : 'Ajustes guardados', !!j.cut);
        }
        catch { toast('No se pudo guardar', true); btn.disabled = false; btn.textContent = 'Guardar ajustes'; }
      };
    }

    function csv() {
      const H = ['N°', 'Fecha creación', 'Oportunidad', 'Unidad', 'Tipo de cliente', 'Sector', 'Cliente', 'Contacto', 'Teléfono / correo',
        'Responsable', 'Aprobador', 'Consultados', 'Informados', 'Etapa', 'Estado', 'Prob.', 'Monto mensual', 'Duración (meses)', 'Monto total',
        'Margen %', 'Margen $', 'Ponderado', 'Segmento', 'Inversión', 'Cierre estimado', 'Inicio facturación', 'Competencia',
        'Próxima acción', 'Fecha próxima acción', 'Última actualización', 'Días sin movimiento', 'Alerta', 'Motivo pérdida', 'Comentarios'];
      const rows = filtered().map(({ o, c }) => [o.n, o.fecha, o.op, o.unidad, o.tipo, c.sector, o.cliente, o.contacto, o.datos, o.resp, o.aprob, o.cons, o.info,
        o.etapa, c.estado, c.prob, o.mmes, o.dur, c.total, o.mg, c.mgp, c.pond, c.seg, o.inv, o.cierre, o.fact, o.comp, o.accion, o.faccion, c.ult, c.dias, c.alerta, o.motivo, o.coment]);
      const cell = v => { const s = v == null ? '' : String(v).replace('.', typeof v === 'number' ? ',' : '.'); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const text = '﻿' + [H, ...rows].map(r => r.map(cell).join(';')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      a.download = `Pipeline comercial ${opts.clientName} ${todayISO()}.csv`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }

    /* ---- Ficha de oportunidad ---- */
    function edit(o0) {
      const isNew = !o0, o = o0 ? { ...o0 } : { fecha: todayISO(), etapa: S.cfg.etapas[0].n, resp: S.cfg.equipo.includes(S.who) ? S.who : '' };
      const sh = root.querySelector('#plSheet');
      const people = [...new Set([...S.cfg.equipo, ...S.ops.flatMap(x => [x.resp, x.aprob]).filter(Boolean)])];
      const opt = (list, v, blank = '—') => `<option value="">${blank}</option>` + list.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')
        + (v && !list.includes(v) ? `<option selected>${esc(v)}</option>` : '');
      const inp = (k, label, type = 'text', extra = '') => `<label class="pl-f"><span>${label}</span><input type="${type}" name="${k}" value="${esc(o[k] ?? '')}" ${extra}></label>`;
      const pctIn = (k, label, extra = '') => `<label class="pl-f"><span>${label}</span><div class="pl-suf"><input type="number" name="${k}" min="0" max="100" step="1" value="${num(o[k]) != null ? Math.round(num(o[k]) * 1000) / 10 : ''}" ${extra}><em>%</em></div></label>`;
      const logs = isNew ? [] : S.log.filter(l => Number(l.n) === Number(o.n)).sort((a, b) => (b.fecha + b.creado).localeCompare(a.fecha + a.creado));
      sh.innerHTML = `<form id="plForm" autocomplete="off">
        <div class="pl-sh-head"><div><div class="k">${isNew ? 'Nueva oportunidad' : 'Oportunidad N° ' + o.n}${o.updatedBy ? ` · editada por ${esc(o.updatedBy)} el ${fdate(o.updatedAt)}` : ''}</div>
          <input class="pl-title" name="op" value="${esc(o.op || '')}" placeholder="Nombre de la oportunidad" required maxlength="200"></div>
          <button type="button" class="pl-x" data-close aria-label="Cerrar">${Ico('cerrar')}</button></div>
        <div class="pl-calc" id="plCalc"></div>
        <fieldset><legend>General</legend><div class="pl-g">
          <label class="pl-f"><span>Unidad de negocio</span><select name="unidad">${opt(S.cfg.unidades.map(u => u.n), o.unidad, 'Sin definir')}</select></label>
          <label class="pl-f"><span>Tipo de cliente</span><select name="tipo">${opt(S.cfg.tipos.map(t => t.n), o.tipo, 'Sin definir')}</select></label>
          ${inp('fecha', 'Fecha de creación', 'date')}
          ${inp('comp', 'Competencia')}
        </div></fieldset>
        <fieldset><legend>Cliente</legend><div class="pl-g">
          ${inp('cliente', 'Cliente / institución')}${inp('contacto', 'Contacto clave (nombre y cargo)')}${inp('datos', 'Teléfono / correo')}
        </div></fieldset>
        <fieldset><legend>Equipo (RACI)</legend><div class="pl-g">
          <label class="pl-f"><span>Responsable (R) · ejecuta</span><input name="resp" list="plPeople" value="${esc(o.resp || '')}"></label>
          <label class="pl-f"><span>Aprobador (A) · decide</span><input name="aprob" list="plPeople" value="${esc(o.aprob || '')}"></label>
          ${inp('cons', 'Consultados (C) · separados por coma')}${inp('info', 'Informados (I) · separados por coma')}
          <datalist id="plPeople">${people.map(p => `<option value="${esc(p)}">`).join('')}</datalist>
        </div></fieldset>
        <fieldset><legend>Etapa y montos</legend><div class="pl-g">
          <label class="pl-f"><span>Etapa</span><select name="etapa">${S.cfg.etapas.map(e => `<option ${e.n === o.etapa ? 'selected' : ''}>${esc(e.n)}</option>`).join('')}</select></label>
          ${pctIn('paj', 'Prob. ajustada (opcional)', 'placeholder="según etapa"')}
          ${inp('mmes', 'Monto mensual estimado ($)', 'number', 'min="0" step="1000"')}${inp('dur', 'Duración (meses)', 'number', 'min="0" step="1"')}
          ${pctIn('mg', 'Margen directo')}${inp('inv', 'Inversión requerida ($)', 'number', 'min="0" step="1000"')}
          <label class="pl-f pl-motivo"><span>Motivo de pérdida / desestimación</span><select name="motivo">${opt(S.cfg.motivos, o.motivo, 'Elegir motivo')}</select></label>
        </div></fieldset>
        <fieldset><legend>Fechas y seguimiento</legend><div class="pl-g">
          ${inp('cierre', 'Fecha estimada de cierre', 'date')}${inp('fact', 'Inicio de facturación', 'date')}
          ${inp('accion', 'Próxima acción', 'text', 'placeholder="Ej: reunión con director, enviar cotización…"')}${inp('faccion', 'Fecha próxima acción', 'date')}
        </div></fieldset>
        <fieldset><legend>Comentarios</legend><textarea name="coment" rows="3">${esc(o.coment || '')}</textarea></fieldset>
        <div class="pl-err" id="plErr"></div>
        <div class="pl-btns">${isNew ? '' : '<button type="button" class="pl-del" id="plDel">Eliminar</button>'}<span></span>
          <button type="button" class="pl-ghost" data-close>Cancelar</button><button type="submit" class="btn">${isNew ? 'Crear oportunidad' : 'Guardar cambios'}</button></div>
      </form>
      ${isNew ? '' : `<div class="pl-hist"><h4>Bitácora</h4>
        <form id="plLogF" class="pl-logf">
          <div class="pl-g"><label class="pl-f"><span>Fecha</span><input type="date" name="fecha" value="${todayISO()}" required></label>
          <label class="pl-f pl-wide"><span>Qué pasó</span><input name="que" required maxlength="2000" placeholder="Ej: reunión con jefa de compras, pidió cotización de 200 exámenes/mes"></label>
          <label class="pl-f"><span>Próximo paso</span><input name="prox" maxlength="500"></label>
          <label class="pl-f"><span>Fecha próximo paso</span><input type="date" name="fprox"></label></div>
          <div class="pl-btns"><span class="muted">El próximo paso actualiza la próxima acción de la oportunidad.</span><button class="btn sm" type="submit">Registrar avance</button></div>
        </form>
        ${logs.map(l => `<div class="pl-log-it"><div class="pl-log-d">${fdate(l.fecha)}</div><div><div>${esc(l.que)}</div>${l.prox ? `<small>Próximo paso: ${esc(l.prox)}${l.fprox ? ' · ' + fdate(l.fprox) : ''}</small>` : ''}<small>${esc(l.quien || '')}</small></div><button class="pl-x sm" data-dellog="${esc(l.id)}" title="Borrar registro" aria-label="Borrar registro">${Ico('cerrar')}</button></div>`).join('') || '<p class="muted">Sin registros todavía.</p>'}
      </div>`}`;
      root.querySelector('#plModal').classList.add('open');
      const f = sh.querySelector('#plForm');
      const read = () => {
        const v = { ...o };
        ['op', 'unidad', 'tipo', 'fecha', 'comp', 'cliente', 'contacto', 'datos', 'resp', 'aprob', 'cons', 'info', 'etapa', 'cierre', 'fact', 'accion', 'faccion', 'motivo', 'coment']
          .forEach(k => { v[k] = f.elements[k].value.trim(); });
        ['mmes', 'dur', 'inv'].forEach(k => { v[k] = num(f.elements[k].value); });
        ['paj', 'mg'].forEach(k => { const x = num(f.elements[k].value); v[k] = x == null ? null : x / 100; });
        return v;
      };
      const paint = () => {
        const v = read(), c = C(v), et = S.cfg.etapas.find(e => e.n === v.etapa);
        sh.querySelector('#plCalc').innerHTML = [['Monto total', clp(c.total)], ['Probabilidad', pct(c.prob)], ['Ponderado', clp(c.pond)], ['Margen $', clp(c.mgp)], ['Segmento', c.seg || '—'], ['Sector', c.sector || '—']]
          .map(([l, x]) => `<div><b>${x}</b><span>${l}</span></div>`).join('') + (c.alerta ? `<div><span class="pl-al ${ALERTS[c.alerta]}">${c.alerta}</span><span>${c.dias != null ? c.dias + ' días sin movimiento' : ''}</span></div>` : '');
        f.elements.paj.disabled = et && !et.activa;
        sh.querySelector('.pl-motivo').style.display = et && !et.activa && v.etapa !== 'Ganado' ? '' : 'none';
      };
      paint(); f.oninput = paint; f.onchange = paint;
      if (isNew) f.elements.op.focus();
      sh.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
      f.onsubmit = async e => {
        e.preventDefault();
        const v = read(), err = sh.querySelector('#plErr');
        if (['Perdido', 'Desestimado'].includes(v.etapa) && !v.motivo) { err.textContent = 'Elige el motivo de pérdida o desestimación.'; return; }
        const c = C(v); Object.assign(v, { sector: c.sector, prob: c.prob, total: c.total, pond: c.pond, seg: c.seg });
        const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Guardando…'; err.textContent = '';
        try {
          const j = await call('saveOp', { op: v, base: o0?.updatedAt || '' });
          if (!j.ok && j.error === 'conflict') { err.innerHTML = `${j.op.updatedBy === 'Planilla' ? 'Alguien la editó en la planilla' : esc(j.op.updatedBy || 'Otra persona') + ' la modificó'} mientras la editabas. Tus cambios no se guardaron; <a href="#" id="plRe">ver la versión actual</a>.`;
            const i = S.ops.findIndex(x => Number(x.n) === Number(j.op.n)); if (i >= 0) S.ops[i] = j.op;
            sh.querySelector('#plRe').onclick = ev => { ev.preventDefault(); edit(j.op); render(); }; btn.disabled = false; btn.textContent = 'Guardar cambios'; return; }
          if (!j.ok) throw new Error(j.error);
          const i = S.ops.findIndex(x => Number(x.n) === Number(j.op.n)); if (i >= 0) S.ops[i] = j.op; else S.ops.push(j.op);
          if (!isNew && o0.etapa !== v.etapa) {
            const lj = await call('addLog', { entry: { n: j.op.n, fecha: todayISO(), que: `Cambio de etapa: ${o0.etapa || '—'} → ${v.etapa}${v.motivo && v.etapa !== 'Ganado' ? ' (' + v.motivo + ')' : ''}` } });
            if (lj.ok) S.log.push(lj.entry);
          }
          close(); render(); toast(isNew ? 'Oportunidad creada' : 'Cambios guardados');
        } catch (ex) {
          if (ex.message === 'clave') return;
          err.textContent = ex.message === 'gone' ? 'Esta oportunidad fue eliminada por otra persona.' : 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.';
          btn.disabled = false; btn.textContent = isNew ? 'Crear oportunidad' : 'Guardar cambios';
        }
      };
      const del = sh.querySelector('#plDel');
      if (del) del.onclick = async () => {
        if (!confirm(`¿Eliminar "${o.op}"? Se borra para todo el equipo (también de la planilla, con su bitácora). Si se perdió, mejor cambia la etapa a Perdido o Desestimado.`)) return;
        try { const j = await call('deleteOp', { n: o.n }); if (!j.ok) throw 0; S.ops = S.ops.filter(x => Number(x.n) !== Number(o.n)); close(); render(); toast('Oportunidad eliminada'); }
        catch (ex) { if (ex.message !== 'clave') toast('No se pudo eliminar', true); }
      };
      const lf = sh.querySelector('#plLogF');
      if (lf) lf.onsubmit = async e => {
        e.preventDefault();
        const el = lf.elements, entry = { n: o.n, fecha: el.fecha.value, que: el.que.value.trim(), prox: el.prox.value.trim(), fprox: el.fprox.value };
        if (!entry.que) return;
        const btn = lf.querySelector('.btn'); btn.disabled = true; btn.textContent = 'Guardando…';
        try {
          const j = await call('addLog', { entry }); if (!j.ok) throw 0;
          S.log.push(j.entry);
          let cur = S.ops.find(x => Number(x.n) === Number(o.n));
          if (entry.prox || entry.fprox) {
            const upd = { ...cur, accion: entry.prox || cur.accion, faccion: entry.fprox || cur.faccion };
            const sj = await call('saveOp', { op: upd, base: cur.updatedAt || '' });
            if (sj.ok) { cur = sj.op; S.ops[S.ops.findIndex(x => Number(x.n) === Number(o.n))] = sj.op; }
          }
          render(); edit(cur); toast('Avance registrado');
        } catch (ex) { if (ex.message !== 'clave') { toast('No se pudo registrar', true); btn.disabled = false; btn.textContent = 'Registrar avance'; } }
      };
      sh.querySelectorAll('[data-dellog]').forEach(b => b.onclick = async () => {
        if (!confirm('¿Borrar este registro de la bitácora?')) return;
        try { const j = await call('deleteLog', { id: b.dataset.dellog }); if (!j.ok) throw 0; S.log = S.log.filter(l => l.id !== b.dataset.dellog); render(); edit(S.ops.find(x => Number(x.n) === Number(o.n))); }
        catch (ex) { if (ex.message !== 'clave') toast('No se pudo borrar', true); }
      });
    }

    /* ---- Inicio ---- */
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && S.loadedAt && Date.now() - S.loadedAt > 60000 && !root.querySelector('#plModal.open, .e-in')) reload(true); });
    (async () => {
      root.innerHTML = '<div class="pl-loading">Cargando el pipeline…</div>';
      await Secure.migrate(CK, CK + '-old');                                   // clave que versiones anteriores dejaban sin cifrar
      const old = await Secure.get(CK + '-old'), kept = await Secure.get(CK) || (old ? { clave: old } : null) || opts.auth || null;
      Secure.del(CK + '-old');
      if (!kept || !S.who) { if (opts.who) S.who = opts.who; if (!kept || !S.who) return unlock(); }
      S.clave = kept.clave || ''; S.tok = kept.tok || '';
      try { const j = await api('load', { ...auth(), who: S.who }); if (!j.ok) throw new Error(j.error); if (old) await Secure.put(CK, kept, { ttl: 7 * DAY }); take(j); shell(); }
      catch (ex) { const no = ex.message === 'clave' || ex.message === 'sesion'; if (no) Secure.del(CK); S.clave = S.tok = ''; unlock(no ? '' : 'No se pudo conectar. Intenta de nuevo.'); }
    })();
  }

  global.Pipeline = { mount, calc, DEFAULT_CONFIG };
})(window);
