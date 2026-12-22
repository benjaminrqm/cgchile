/* Panel founder: todas las marcas en un lugar. Marketing y Comercial van separados, igual que para el cliente. */
(() => {
  const $ = id => document.getElementById(id), { esc } = Cal, M = Metrics, nf = new Intl.NumberFormat('es-CL'), n0 = n => n == null ? '—' : nf.format(Math.round(n));
  const V = { dash: {}, lib: {}, cal: {}, tab: {} }, live = {}, today = Cal.iso(new Date());
  let db; const entry = () => location.replace('../acceso/?lado=founder' + (Clients.mock ? '&mock=1' : ''));
  const toast = (m, bad) => { document.querySelector('.toast')?.remove(); const t = Object.assign(document.createElement('div'), { className: 'toast' + (bad ? ' bad' : ''), textContent: m }); t.setAttribute('role', 'status'); document.body.append(t); setTimeout(() => t.remove(), 5000); };
  const oops = e => { if (e.auth && !Secure.has('founder')) return entry(); toast(e.auth ? 'Tu token de GitHub no tiene permiso para guardar ahí. Revisa que incluya organizador-data y cgchile.' : 'No se pudo guardar. Revisa tu conexión y prueba de nuevo.', true); };
  const route = () => { const [a, b] = location.hash.replace('#', '').split('/'); return [['marketing', 'comercial', 'conexiones', 'seguridad'].includes(a) ? a : 'marketing', b ? decodeURIComponent(b) : '']; };
  const brands = () => db.clients.filter(c => c.portal?.slug || db.posts.some(p => p.client === c.id));
  const of = (k, c) => db[k].filter(x => x.client === c.id);
  const pieces = c => M.pieces(of('posts', c), live[c.id]);
  const days = d => Math.floor((Date.now() - new Date(d)) / 864e5);
  const delta = x => x == null ? '<span class="muted">sin comparación</span>' : `<span class="${x < -.005 ? 'down' : 'up'}">${x > 0 ? '+' : x < 0 ? '−' : ''}${n0(Math.abs(x) * 100)} %</span>`;

  function rail(a, b) {
    const it = (h, i, l, on) => `<a href="#${h}" class="${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''}>${Ico(i)}${l}</a>`;
    $('rail').innerHTML = `<a class="rail__brand" href="../"><img src="../assets/brand/creator-growth-negro.png" alt="Creator Growth"></a><div class="rail__who"><b>Benjamín Riquelme</b><small>Founder</small></div>
      ${it('marketing', 'marketing', 'Marketing', a === 'marketing' && !b)}${a === 'marketing' ? brands().map(c => `<a class="sub ${b === c.id ? 'on' : ''}" href="#marketing/${encodeURIComponent(c.id)}"><span class="dot" style="background:${Cal.color(c.color)}"></span>${esc(c.name)}</a>`).join('') : ''}
      ${it('comercial', 'comercial', 'Comercial', a === 'comercial')}<a href="../organizador/">${Ico('organizador')}Organizador</a><hr>${it('conexiones', 'enlace', 'Conexiones', a === 'conexiones')}${it('seguridad', 'candado', 'Seguridad', a === 'seguridad')}
      <div class="rail__end"><button class="nav" id="lock">${Ico('salir')}Cerrar sesión</button></div>`;
    $('lock').onclick = () => { Secure.vault.lock(); location.href = '../acceso/'; };
  }

  /* ---- Marketing: todas las marcas ---- */
  function spark(ms) {
    const v = ms.slice(-12).map(m => m.views); if (v.length < 2) return ''; const mx = Math.max(...v, 1), X = i => 4 + i / (v.length - 1) * 112, Y = x => 26 - x / mx * 21;
    return `<svg class="spark" viewBox="0 0 120 30" role="img" aria-label="Visualizaciones de los últimos ${v.length} meses"><path d="M${v.map((x, i) => X(i).toFixed(1) + ' ' + Y(x).toFixed(1)).join('L')}"/><circle cx="${X(v.length - 1)}" cy="${Y(v[v.length - 1])}" r="4.5"/></svg>`;
  }
  function wallet(el) {
    const rows = brands().map(c => {
      const ps = pieces(c), ms = M.byMonth(ps), posts = of('posts', c), end = ms.length && ms[ms.length - 1].k, r = end ? M.range(ps, 1, end) : null, cur = r && M.agg(M.within(ps, r)), pv = r?.prev && M.agg(M.within(ps, r.prev));
      const lim = Cal.iso(new Date(Date.now() + 14 * 864e5));
      return { c, ms, r, cur, d: pv?.n ? M.delta(cur.views, pv.views) : null, next: posts.filter(p => p.date >= today && p.date <= lim).length, pend: posts.filter(p => p.status === 'aprobacion' && p.date >= today).sort((a, b) => a.date.localeCompare(b.date)), age: c.portal?.publishedAt ? days(c.portal.publishedAt) : null, stale: r ? days(r.last + 'T00:00') : null };
    });
    const pend = rows.flatMap(x => x.pend.map(p => ({ ...p, c: x.c }))).sort((a, b) => a.date.localeCompare(b.date)), old = rows.filter(x => x.age != null && x.age > 7), late = rows.filter(x => x.stale > 20), dry = rows.filter(x => !x.next);
    const when = d => d === today ? 'hoy' : `el ${new Date(d + 'T00:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })}`, names = L => L.map(x => esc(x.c.name)).join(' y ');
    el.innerHTML = `<div class="fw"><h1>Todas tus <span class="g">marcas</span></h1>
      <section class="d-read"><div class="d-say"><p>${rows.length === 1 ? 'Una marca activa' : `<b>${rows.length} marcas</b> activas`} y <b>${rows.reduce((t, x) => t + x.next, 0)} piezas</b> programadas para las próximas dos semanas.</p>${pend.length ? `<p>${pend.length === 1 ? 'Una espera' : `${pend.length} esperan`} aprobación. La primera es <b>«${esc(pend[0].title)}»</b>, de ${esc(pend[0].c.name)}, y sale ${when(pend[0].date)}.</p>` : '<p>No hay piezas esperando aprobación.</p>'}</div>
        <div class="d-next"><h2>Qué conviene hacer</h2><ul>${late.length ? `<li>${Ico('resultados')}<span>Faltan resultados de <b>${names(late)}</b>: el último dato tiene ${late[0].stale} días.${db.settings.meta?.url ? '' : ' Conectar Meta lo resuelve.'}</span></li>` : ''}${old.length ? `<li>${Ico('publicar')}<span>El portal de <b>${names(old)}</b> lleva más de una semana sin publicarse.</span></li>` : ''}${dry.length ? `<li>${Ico('calendario')}<span><b>${names(dry)}</b> no ${dry.length === 1 ? 'tiene' : 'tienen'} nada programado.</span></li>` : ''}${!late.length && !old.length && !dry.length ? `<li>${Ico('listo')}<span>Todo al día.</span></li>` : ''}</ul></div></section>
      <div style="overflow-x:auto;margin-top:36px"><table class="d-t"><tr><th>Marca</th><th class="r">Vistas</th><th class="r">Contra el mes anterior</th><th class="bcol d-hide">12 meses</th><th class="r">Próximos 14 días</th><th class="r">Por aprobar</th><th class="bcol">Portal</th></tr>
      ${rows.map(x => `<tr data-go="${esc(x.c.id)}" tabindex="0"><td><span class="brand"><span class="dot" style="background:${Cal.color(x.c.color)}"></span>${esc(x.c.name)}</span></td><td class="r">${x.cur ? `${n0(x.cur.views)}<br><small>${esc(Cal.monthName(x.r.to.slice(0, 7)).split(' de ')[0].toLowerCase())}${x.r.partial ? ', parcial' : ''}</small>` : '<small>sin datos</small>'}</td><td class="r">${x.cur ? delta(x.d) : ''}</td><td class="bcol d-hide">${spark(x.ms)}</td><td class="r">${x.next || '<span class="tag b">Vacío</span>'}</td><td class="r">${x.pend.length ? `<span class="tag w">${x.pend.length}</span>` : '0'}</td><td class="bcol">${x.age == null ? '<span class="tag n">Sin publicar</span>' : `<span class="tag ${x.age > 7 ? 'w' : ''}">${x.age ? `Hace ${x.age} ${x.age === 1 ? 'día' : 'días'}` : 'Hoy'}</span>`}</td></tr>`).join('')}</table></div>
      ${db.clients.length > rows.length ? `<p class="muted" style="margin-top:16px">Sin contenido ni portal todavía: ${db.clients.filter(c => !brands().includes(c)).map(c => esc(c.name)).join(', ')}. Se activan desde el organizador.</p>` : ''}</div>`;
    const go = e => { const r = e.target.closest('[data-go]'); if (r && (e.type === 'click' || e.key === 'Enter')) location.hash = 'marketing/' + encodeURIComponent(r.dataset.go); }; el.onclick = go; el.onkeydown = go;
  }

  /* ---- Marketing: una marca ---- */
  function brand(el, c) {
    const tab = V.tab[c.id] ||= 'resultados', age = c.portal?.publishedAt ? days(c.portal.publishedAt) : null;
    el.innerHTML = `<div class="strip"><div class="seg">${[['resultados', 'Resultados'], ['calendario', 'Calendario'], ['contenido', 'Contenido']].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><p>${age == null ? 'El portal aún no se publica.' : `Portal publicado ${age ? `hace ${age} ${age === 1 ? 'día' : 'días'}` : 'hoy'}.`}</p><div class="d-act"><button class="btn sm" id="pub" ${c.portal?.password ? '' : 'disabled title="Crea primero la clave del portal en el organizador"'}>${Ico('publicar')}Publicar en su portal</button></div></div><div class="vw" id="inner"></div>`;
    const inn = $('inner'), ps = pieces(c), open = p => Content.detail($('detail'), p, ps), data = { client: { ...c, slug: c.portal?.slug }, posts: of('posts', c), plans: of('plans', c), monthly: of('monthly', c) };
    if (tab === 'calendario') Content.calendar(inn, data.posts, V.cal[c.id] ||= {}, p => open(ps.find(x => x.id === p.id) || p));
    else if (tab === 'contenido') Content.library(inn, ps, data.posts, V.lib[c.id] ||= {}, open);
    else Dash.mount(inn, { data, live: live[c.id], founder: true, state: V.dash[c.id] ||= {}, onPost: open, action: (a, S) => a === 'meta' ? (location.hash = 'conexiones') : business(c, S.end) });
    el.querySelector('.seg').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { V.tab[c.id] = b.dataset.tab; render(); } };
    $('pub').onclick = async e => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Publicando…'; try { await Store.publish(c.id); db = Store.db; render(); toast(`Publicado. ${c.name} lo verá en cerca de un minuto.`); } catch (x) { oops(x); render(); } };
  }
  function business(c, month) {
    const F = [['spend', 'Inversión en pauta ($)', live[c.id]?.ads ? 'Meta está conectado: si hay campañas, se usa su dato.' : ''], ['chats', 'Conversaciones o consultas', ''], ['booked', 'Citas agendadas', 'Las que vinieron de redes o anuncios.'], ['attended', 'Pacientes atendidos', ''], ['goalViews', 'Meta de visualizaciones', ''], ['goalFollows', 'Meta de seguidores nuevos', ''], ['goalBooked', 'Meta de citas agendadas', '']];
    const draw = mk => {
      const x = db.monthly.find(m => m.client === c.id && m.month === mk) || {};
      $('formBody').innerHTML = `<form autocomplete="off"><h2 class="mt" style="margin-top:0">Datos del mes, ${esc(c.name)}</h2><p class="muted" style="margin-bottom:18px">Con esto el portal calcula el costo por cita agendada. Deja en blanco lo que no tengas: no se inventa nada.</p>
        <label class="f"><span>Mes</span><input type="month" name="month" value="${mk}" required></label><div class="g2">${F.map(([k, l, h]) => `<label class="f"><span>${l}</span><input name="${k}" type="number" inputmode="numeric" min="0" step="1" value="${x[k] ?? ''}">${h ? `<small>${h}</small>` : ''}</label>`).join('')}</div>
        <label class="f"><span>Comentario para el cliente</span><textarea name="note" rows="3" maxlength="600">${esc(x.note || '')}</textarea><small>Aparece junto a la lectura del mes.</small></label><div class="err" role="alert"></div><div class="acts"><button type="button" class="btn alt" data-x>Cancelar</button><button class="btn">Guardar</button></div></form>`;
      const f = $('formBody').querySelector('form'); f.elements.month.onchange = () => f.elements.month.value && draw(f.elements.month.value);
      f.onsubmit = async e => {
        e.preventDefault(); const b = f.querySelector('.btn:not(.alt)'), m = f.elements.month.value, v = {}; F.forEach(([k]) => { const s = f.elements[k].value; v[k] = s === '' ? null : Number(s); }); v.note = f.elements.note.value.trim();
        if (v.booked != null && v.attended > v.booked) { f.querySelector('.err').textContent = 'Los atendidos no pueden ser más que las citas agendadas.'; return; }
        b.disabled = true; b.textContent = 'Guardando…';
        try { db = await Store.update(d => { const id = `${c.id}-${m}`, i = d.monthly.findIndex(z => z.id === id), row = { id, client: c.id, month: m, ...v }; i < 0 ? d.monthly.push(row) : d.monthly[i] = row; }, `Datos de ${m}: ${c.name}`); close(); render(); toast('Guardado. Publica en su portal para que el cliente lo vea.'); }
        catch (x) { oops(x); b.disabled = false; b.textContent = 'Guardar'; }
      };
    };
    draw(month); modal();
  }
  const modal = () => { $('form').classList.add('open'); $('formBody').querySelector('input,textarea,button')?.focus(); }, close = () => $('form').classList.remove('open');
  $('form').onclick = e => { if (e.target.id === 'form' || e.target.closest('[data-x]')) close(); }; addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  /* ---- Comercial ---- */
  function comercial(el, slug) {
    const L = db.clients.filter(c => c.portal?.slug || Clients.withComercial().includes(Clients.slug(c.name))).map(c => ({ c, slug: c.portal?.slug || Clients.slug(c.name) })), x = slug && L.find(z => z.slug === slug);
    if (x && Clients.comercial(slug)) {
      $('app').classList.remove('on'); const com = $('com'), box = com.cloneNode(false); com.replaceWith(box); box.classList.add('on'); document.title = `Comercial, ${x.c.name}`;
      return Pipeline.mount(box, { url: Clients.comercial(slug).url, slug, clientName: x.c.name, color: x.c.color, who: 'Benjamín Riquelme', onBack: () => { location.hash = 'comercial'; }, onMarketing: () => { location.hash = 'marketing/' + x.c.id; }, onLogout: () => { location.hash = 'comercial'; } });
    }
    el.innerHTML = `<div class="fw"><h1>Gestión <span class="g">comercial</span></h1><p class="lead">Cada pipeline vive en la planilla de su marca y tiene su propia clave. Entra con la de administrador para ver también equipo y metas.</p>
      ${L.map(({ c, slug: s }) => { const on = Clients.comercial(s); return `<div class="pipe">${Ico('comercial')}<div><b>${esc(c.name)}</b><p>${on ? 'Oportunidades, bitácora, equipo y metas 2027.' : 'Aún no tiene área comercial.'}</p></div>${on ? `<a class="btn" href="#comercial/${encodeURIComponent(s)}">Abrir pipeline</a>` : ''}</div>`; }).join('')}</div>`;
  }

  /* ---- Conexiones ---- */
  function conexiones(el) {
    const cfg = db.settings.meta, on = !!cfg?.url, L = brands().filter(c => c.portal?.slug);
    el.innerHTML = `<div class="fw"><h1>Conectar <span class="g">Meta</span></h1><p class="lead">${on ? 'Meta está conectado. Los números de Instagram, Facebook y los anuncios se actualizan solos cada mañana.' : 'Se hace una sola vez, en el computador, y toma unos 15 minutos. Después los números de Instagram, Facebook y los anuncios llegan solos cada mañana.'} Tu token de Meta queda guardado en tu Google y nunca pasa por esta página.</p>
      ${on ? `<div style="overflow-x:auto"><table class="d-t"><tr><th>Marca</th><th>Estado</th><th class="r">Publicaciones</th><th class="r">Campañas</th></tr>${L.map(c => { const j = live[c.id]; return `<tr><td><span class="brand"><span class="dot" style="background:${Cal.color(c.color)}"></span>${esc(c.name)}</span></td><td>${j ? `<span class="tag">Al día, ${new Date(j.updatedAt).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>` : '<span class="tag w">Sin datos: asigna su cuenta en la hoja Cuentas</span>'}</td><td class="r">${j ? n0(j.media?.length) : ''}</td><td class="r">${j ? n0(new Set((j.ads || []).map(a => a.campaign)).size) : ''}</td></tr>`; }).join('')}</table></div><h2>Volver a configurar</h2>` : ''}
      <ol class="steps">
        <li><b>Crea la planilla</b><p>Abre una planilla nueva y ponle de nombre «Marketing Meta». Entra a Extensiones, Apps Script, borra lo que haya, pega el código y guarda.</p><p><a class="btn alt sm" href="https://sheets.new" target="_blank" rel="noopener noreferrer">${Ico('planilla')}Abrir planilla</a> <button class="btn sm" id="code">${Ico('copiar')}Copiar código</button></p></li>
        <li><b>Genera el token en Meta</b><p>En la configuración de tu portafolio comercial, sección Usuarios del sistema: crea uno, asígnale las páginas, las cuentas de Instagram y las cuentas publicitarias de tus marcas, y genera un token con estos permisos:</p><ul><li><b>instagram_basic</b> e <b>instagram_manage_insights</b></li><li><b>pages_show_list</b> y <b>pages_read_engagement</b></li><li><b>ads_read</b></li></ul><p>Son de lectura: con ese token no se puede publicar ni gastar. Si en el paso 4 no aparecen tus páginas, agrega también <b>business_management</b>. <a class="link" href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener noreferrer">Abrir usuarios del sistema</a></p></li>
        <li><b>Guárdalo en Apps Script</b><p>En Configuración del proyecto, Propiedades del script, agrega <code>META_TOKEN</code> y pega el token ahí. No lo pegues en esta página ni en un chat.</p></li>
        <li><b>Asigna las cuentas</b><p>Elige la función <code>preparar</code> y presiona Ejecutar. Se crea la hoja «Cuentas» con todo lo que el token puede ver. En la columna Marca escribe ${L.map(c => `<code>${esc(c.portal.slug)}</code>`).join(' o ')} según corresponda y ejecuta <code>actualizar</code>.</p></li>
        <li><b>Publica el script y conéctalo</b><p>Implementar, Nueva implementación, Aplicación web. Ejecutar como: Yo. Acceso: Cualquier usuario. Copia la dirección que termina en /exec y pégala aquí.</p>
          <form id="murl" style="max-width:560px"><label class="f"><span>Dirección de la aplicación web</span><input name="url" type="url" required placeholder="https://script.google.com/macros/s/…/exec" value="${esc(cfg?.url || '')}"></label><div class="err" role="alert"></div><button class="btn">Probar y conectar</button></form></li></ol></div>`;
    $('code').onclick = async () => {
      try {
        if (!db.settings.meta?.secret) db = await Store.update(d => { d.settings.meta ||= { url: '', secret: [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('') }; }, 'Meta: llave de conexión');
        const code = await (await fetch('../assets/meta-apps-script.js', { cache: 'no-store' })).text(); await navigator.clipboard.writeText(code.replace('__SECRET__', db.settings.meta.secret)); toast('Código copiado. Pégalo en Apps Script.');
      } catch (x) { oops(x); }
    };
    const f = $('murl'), err = f.querySelector('.err');
    f.onsubmit = async e => {
      e.preventDefault(); const url = f.elements.url.value.trim(), b = f.querySelector('.btn'); err.textContent = '';
      if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) { err.textContent = 'La dirección debe empezar con script.google.com/macros/s/ y terminar en /exec.'; return; }
      if (!db.settings.meta?.secret) { err.textContent = 'Primero copia el código del paso 1: lleva la llave de esta conexión.'; return; }
      b.disabled = true; b.textContent = 'Probando…';
      const got = await Promise.all(L.map(async c => [c.id, await Content.meta({ url, key: await Cal.hmacHex(db.settings.meta.secret, 'meta:' + c.portal.slug) }, c.portal.slug)])), ok = got.filter(x => x[1]);
      if (!ok.length) { err.textContent = 'El script respondió, pero sin datos de ninguna marca, o no se pudo leer. Revisa los pasos 3 y 4, y que el acceso sea «Cualquier usuario».'; b.disabled = false; b.textContent = 'Probar y conectar'; return; }
      try { db = await Store.update(d => { d.settings.meta.url = url; }, 'Meta: conectado'); ok.forEach(([k, j]) => { live[k] = j; }); render(); toast(`Conectado: ${ok.length} de ${L.length} marcas con datos. Publica cada portal para que el cliente lo vea.`); } catch (x) { oops(x); b.disabled = false; b.textContent = 'Probar y conectar'; }
    };
  }

  /* ---- Seguridad ---- */
  function seguridad(el) {
    const L = brands().filter(c => c.portal?.password), T = [['b', 'Débil'], ['w', 'Regular'], ['', 'Fuerte']];
    el.innerHTML = `<div class="fw"><h1>Claves y <span class="g">accesos</span></h1><p class="lead">Los datos de cada marca se guardan cifrados en un repositorio público. Alguien podría descargar ese archivo e intentar adivinar la clave sin límite de intentos: por eso el largo de la clave es lo que más importa.</p>
      <div style="overflow-x:auto"><table class="d-t"><tr><th>Portal</th><th>Clave actual</th><th class="r"></th></tr>${L.map(c => { const s = Secure.strength(c.portal.password), [k, l] = T[s.level]; return `<tr><td><span class="brand"><span class="dot" style="background:${Cal.color(c.color)}"></span>${esc(c.name)}</span></td><td><span class="tag ${k}">${l}</span> <span class="muted">${c.portal.password.length} caracteres</span></td><td class="r"><button class="btn ${s.level ? 'alt' : ''} sm" data-new="${esc(c.id)}">Generar clave fuerte</button></td></tr>`; }).join('')}</table></div>
      <h2>Este equipo</h2><p class="lead" style="margin-top:-4px">Tu token de GitHub está cifrado con tu contraseña y la sesión se cierra tras 30 minutos sin uso.</p>
      <form id="chg" style="max-width:400px"><label class="f"><span>Contraseña actual</span><input type="password" name="a" autocomplete="current-password" required></label><label class="f"><span>Contraseña nueva</span><input type="password" name="b" autocomplete="new-password" required><small>Mínimo 10 caracteres.</small></label><div class="err" role="alert"></div><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn">Cambiar contraseña</button><button class="btn alt" type="button" id="wipe">Desconectar este equipo</button></div></form></div>`;
    el.onclick = e => { const b = e.target.closest('[data-new]'); if (b) newPass(db.clients.find(c => c.id === b.dataset.new)); };
    $('chg').onsubmit = async e => { e.preventDefault(); const f = e.target, err = f.querySelector('.err'); if (!Secure.strength(f.elements.b.value).level) { err.textContent = 'La contraseña nueva es muy corta: usa al menos 10 caracteres.'; return; } try { const d = await Secure.vault.unlock(f.elements.a.value); await Secure.vault.create(f.elements.b.value, d); f.reset(); err.textContent = ''; toast('Contraseña cambiada.'); } catch { err.textContent = 'La contraseña actual no es correcta.'; } };
    $('wipe').onclick = async () => { if (confirm('Se borrarán el token y la copia local de este equipo. Tus datos en GitHub no se tocan. ¿Continuar?')) { await Secure.vault.destroy(); location.href = '../acceso/'; } };
  }
  function newPass(c) {
    const p = Secure.passphrase();
    $('formBody').innerHTML = `<h2 class="mt" style="margin-top:0">Clave nueva para ${esc(c.name)}</h2><p class="muted">La anterior dejará de funcionar apenas publiques. Envía esta por WhatsApp o en persona, separada del enlace.</p><div class="pass">${p}</div><div class="acts"><button class="btn alt" data-x>Cancelar</button><button class="btn alt" id="cp">${Ico('copiar')}Copiar</button><button class="btn" id="ok">Usar y publicar</button></div>`;
    $('cp').onclick = () => navigator.clipboard.writeText(p).then(() => toast('Clave copiada.'));
    $('ok').onclick = async e => { const b = e.currentTarget; b.disabled = true; b.textContent = 'Publicando…'; try { await Store.publish(c.id, p); db = Store.db; close(); render(); toast(`Listo. ${c.name} ya entra solo con la clave nueva.`); } catch (x) { oops(x); b.disabled = false; b.textContent = 'Usar y publicar'; } };
    modal();
  }

  function render() {
    const [a, b] = route(); $('com').classList.remove('on'); $('app').classList.add('on'); rail(a, b);
    const old = $('view'), el = old.cloneNode(false); old.replaceWith(el); $('main').scrollTop = 0; document.title = `${{ marketing: 'Marketing', comercial: 'Comercial', conexiones: 'Conexiones', seguridad: 'Seguridad' }[a]}, Creator Growth`;
    if (a === 'comercial') return comercial(el, b); if (a === 'conexiones') return conexiones(el); if (a === 'seguridad') return seguridad(el);
    const c = b && db.clients.find(x => x.id === b); c ? brand(el, c) : wallet(el);
  }
  addEventListener('hashchange', () => db && render());

  (async () => {
    if (!await Secure.vault.session()) return entry();
    try { db = await Store.load(); } catch (e) { if (e.auth && !Secure.has('founder')) return entry(); $('boot').innerHTML = `<div style="text-align:center;max-width:420px"><p style="margin-bottom:16px">${e.auth ? 'GitHub no aceptó tu token. Puede haber vencido: desconecta este equipo desde la entrada y conecta uno nuevo.' : 'No pudimos traer tus datos. Revisa tu internet.'}</p><button class="btn">Reintentar</button></div>`; $('boot').querySelector('button').onclick = () => location.reload(); return; }
    $('boot').remove(); Secure.keepAlive(entry); render();
    const cfg = db.settings.meta;
    if (cfg?.url) Promise.all(brands().filter(c => c.portal?.slug).map(async c => { const j = await Content.meta({ url: cfg.url, key: await Cal.hmacHex(cfg.secret, 'meta:' + c.portal.slug) }, c.portal.slug); if (j) live[c.id] = j; })).then(() => { if (Object.keys(live).length && !document.querySelector('.modal.open')) render(); });
  })();
})();
