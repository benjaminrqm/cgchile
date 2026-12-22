/* Vistas de contenido que comparten el portal del cliente y el panel founder: calendario, lista, biblioteca y ficha. */
(function (global) {
  const { esc } = Cal, nf = new Intl.NumberFormat('es-CL'), n0 = n => n == null ? '—' : nf.format(Math.round(n));
  const fmt = p => { const t = Cal.typeOf(p.type); return `<span class="d-fmt" style="color:${t.color}">${Ico('fmt-' + t.id)}<span style="color:var(--ink)">${t.name}</span></span>`; };
  const long = d => new Date(d + 'T00:00').toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
  const small = matchMedia('(max-width:760px)');

  function calendar(el, posts, S, onPost) {
    S.cursor ||= new Date(); S.mode ||= small.matches ? 'list' : 'month';
    const m = S.mode, [mon, yr] = Cal.title(S.cursor, m === 'week' ? 'week' : 'month').split(' <span>');
    const list = () => {
      const k = Cal.monthKey(S.cursor), today = Cal.iso(new Date()); let last = '', h = '';
      posts.filter(p => p.date.startsWith(k)).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).forEach(p => {
        if (p.date !== last) { last = p.date; h += `<h4 class="${p.date === today ? 'today' : ''}">${long(p.date)}${p.date === today ? ', hoy' : ''}</h4>`; }
        const t = Cal.typeOf(p.type), s = Cal.statusOf(p.status);
        h += `<button class="li" data-post="${esc(p.id)}"><span style="color:${t.color}">${Ico('fmt-' + t.id)}</span><span><b>${esc(p.title)}</b><small>${[t.name, p.code, p.time, p.tag].filter(Boolean).map(esc).join(', ')}${p.metrics?.views != null ? `. ${n0(p.metrics.views)} visualizaciones` : ''}</small></span><span class="st">${s.icon}${s.name}</span></button>`;
      });
      return `<div class="list">${h || '<div class="empty">No hay piezas programadas este mes.</div>'}</div>`;
    };
    el.innerHTML = `<div class="head2"><h1>${mon} <span class="g">${(yr || '').replace('</span>', '')}</span></h1>
        <div class="nv"><button data-mv="-1" aria-label="Anterior">${Ico('izq')}</button><button class="hoy" data-mv="0">Hoy</button><button data-mv="1" aria-label="Siguiente">${Ico('der')}</button></div>
        <div class="seg sp">${[['list', 'Lista'], ['week', 'Semana'], ['month', 'Mes']].map(([k, l]) => `<button data-mode="${k}" class="${m === k ? 'on' : ''}" aria-pressed="${m === k}">${l}</button>`).join('')}</div></div>
      ${m === 'list' ? '' : `<div class="legend">${Cal.legendHTML()}</div>`}
      ${m === 'list' ? list() : `<div class="cal-wrap">${m === 'week' ? Cal.weekHTML(posts, S.cursor) : Cal.monthHTML(posts, S.cursor)}</div>`}`;
    el.onclick = e => {
      const q = s => e.target.closest(s), again = () => calendar(el, posts, S, onPost); let b;
      if ((b = q('[data-post]'))) return onPost(posts.find(p => String(p.id) === b.dataset.post));
      if ((b = q('[data-mv]'))) { S.cursor = Cal.move(S.cursor, m === 'week' ? 'week' : 'month', +b.dataset.mv); return again(); }
      if ((b = q('[data-mode]'))) { S.mode = b.dataset.mode; return again(); }
      if ((b = q('[data-week],[data-day]'))) { S.mode = 'week'; S.cursor = new Date((b.dataset.week || b.dataset.day) + 'T00:00'); return again(); }
    };
  }

  function library(el, pieces, posts, S, onPost) {
    const by = new Map(pieces.map(p => [String(p.id), p])), all = posts.map(p => by.get(String(p.id)) || { ...p, m: null }).concat(pieces.filter(p => String(p.id).startsWith('ig-')));
    S.q ??= ''; S.type ??= ''; S.tag ??= ''; S.st ??= ''; S.by ??= 'date'; S.show ??= 60;
    const key = { date: p => p.date + (p.time || ''), views: p => p.m?.views ?? -1, inter: p => p.m?.interactions ?? -1, follows: p => p.m?.follows ?? -1 }[S.by];
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const L = all.filter(p => (!S.type || p.type === S.type) && (!S.tag || p.tag === S.tag) && (!S.st || p.status === S.st) && (!S.q || norm(p.title + ' ' + p.copy + ' ' + p.tag + ' ' + p.code).includes(norm(S.q)))).sort((a, b) => key(b) > key(a) ? 1 : key(b) < key(a) ? -1 : 0);
    const tags = [...new Set(all.map(p => p.tag).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), th = (k, l, c = 'r') => `<th class="${c}"><button data-by="${k}" class="${S.by === k ? 'on' : ''}">${l}</button></th>`;
    const opt = (v, l, s) => `<option value="${esc(v)}" ${s === v ? 'selected' : ''}>${esc(l)}</option>`;
    el.innerHTML = `<div class="head2"><h1>Contenido</h1><p class="muted">${n0(L.length)} ${L.length === 1 ? 'pieza' : 'piezas'}</p></div>
      <div class="flt"><input class="in" type="search" placeholder="Buscar por título, texto o tema" value="${esc(S.q)}" aria-label="Buscar"><select class="in" data-f="type" aria-label="Formato">${opt('', 'Todos los formatos', S.type)}${Cal.TYPES.filter(t => all.some(p => p.type === t.id)).map(t => opt(t.id, t.name, S.type)).join('')}</select><select class="in" data-f="tag" aria-label="Tema">${opt('', 'Todos los temas', S.tag)}${tags.map(t => opt(t, t, S.tag)).join('')}</select><select class="in" data-f="st" aria-label="Estado">${opt('', 'Todos los estados', S.st)}${Cal.PSTATUS.filter(t => all.some(p => p.status === t.id)).map(t => opt(t.id, t.name, S.st)).join('')}</select></div>
      <div class="tw">${L.length ? `<table class="d-t"><tr><th>Pieza</th><th class="d-hide">Formato</th>${th('date', 'Fecha', '')}${th('views', 'Vistas')}${th('inter', 'Interacciones', 'r d-hide')}${th('follows', 'Seguidores', 'r d-hide')}</tr>${L.slice(0, S.show).map(p => `<tr data-post="${esc(p.id)}" tabindex="0"><td><span class="d-title">${esc(p.title)}</span><small>${p.m ? esc(p.tag) : `${Cal.statusOf(p.status).icon} ${Cal.statusOf(p.status).name}${p.tag ? ', ' + esc(p.tag) : ''}`}</small></td><td class="d-hide">${fmt(p)}</td><td style="white-space:nowrap">${new Date(p.date + 'T00:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: '2-digit' })}</td><td class="r">${p.m ? n0(p.m.views) : ''}</td><td class="r d-hide">${p.m ? n0(p.m.interactions) : ''}</td><td class="r d-hide">${p.m ? n0(p.m.follows) : ''}</td></tr>`).join('')}</table>${L.length > S.show ? '<p style="margin-top:18px"><button class="btn alt" data-more>Mostrar más piezas</button></p>' : ''}` : '<div class="empty">Ninguna pieza coincide con esa búsqueda. Prueba quitando un filtro.</div>'}</div>`;
    const again = f => { library(el, pieces, posts, S, onPost); if (f) { const i = el.querySelector('input'); i.focus(); i.setSelectionRange(f, f); } };
    el.querySelector('input').oninput = e => { S.q = e.target.value; S.show = 60; again(e.target.selectionStart); };
    el.querySelectorAll('[data-f]').forEach(s => s.onchange = () => { S[s.dataset.f] = s.value; S.show = 60; again(); });
    el.onclick = e => { let b; if ((b = e.target.closest('[data-by]'))) { S.by = b.dataset.by; return again(); } if (e.target.closest('[data-more]')) { S.show += 120; return again(); } if ((b = e.target.closest('[data-post]'))) onPost(all.find(p => String(p.id) === b.dataset.post)); };
    el.onkeydown = e => { if (e.key === 'Enter' && e.target.dataset.post) onPost(all.find(p => String(p.id) === e.target.dataset.post)); };
  }

  function detail(modal, p, pieces) {
    if (!p) return; const m = p.m || p.metrics, t = Cal.typeOf(p.type), s = Cal.statusOf(p.status), box = modal.firstElementChild, back = document.activeElement;
    const same = m ? pieces.filter(x => x.type === p.type) : [], typ = Metrics.median(same.map(x => x.m.views)), x = typ ? m.views / typ : null;
    const M = [['views', 'Visualizaciones'], ['reach', 'Cuentas alcanzadas'], ['interactions', 'Interacciones'], ['follows', 'Seguidores nuevos'], ['likes', 'Me gusta'], ['comments', 'Comentarios'], ['shares', 'Compartidos'], ['saves', 'Guardados']];
    box.innerHTML = `<div class="det"><div><div class="k"><span style="color:${t.color}">${Ico('fmt-' + t.id)}</span>${t.name}${p.code ? ' ' + esc(p.code) : ''}, ${long(p.date)}${p.time ? ' a las ' + esc(p.time) : ''}</div><h2 id="detT">${esc(p.title)}</h2><div class="k" style="margin-bottom:16px">${s.icon}${s.name}${p.tag ? `<span>Tema: ${esc(p.tag)}</span>` : ''}</div></div><button class="x" data-x aria-label="Cerrar">${Ico('cerrar')}</button></div>
      ${m ? `<div class="mg">${M.map(([k, l]) => `<div><b>${n0(m[k])}</b><span>${l}</span></div>`).join('')}</div>${x && same.length > 4 ? `<p class="vsm">${x >= 1.15 ? `Rindió <b>${x.toLocaleString('es-CL', { maximumFractionDigits: 1 })} veces</b> lo típico de un ${t.name.toLowerCase()} (${n0(typ)} visualizaciones).` : x <= .85 ? `Quedó bajo lo típico de un ${t.name.toLowerCase()} (${n0(typ)} visualizaciones).` : `Rindió como un ${t.name.toLowerCase()} típico (${n0(typ)} visualizaciones).`}</p>` : ''}<p class="muted" style="font-size:13.5px;margin:8px 0 18px">${m.platform ? `Publicado en ${esc(m.platform.replace('FB+IG', 'Facebook e Instagram').replace(/\bFB\b/, 'Facebook').replace(/\bIG\b/, 'Instagram').replace('Colab', 'colaboración con'))}. ` : ''}Fuente: Meta${p.live ? ', en vivo' : ' Business Suite'}.</p>` : ''}
      ${p.copy ? `<div class="copy">${esc(p.copy)}</div>` : '<p class="muted">El texto de esta pieza aún está pendiente.</p>'}
      ${/^https:\/\/(www\.)?instagram\.com\//.test(p.link || '') ? `<p style="margin-top:16px"><a class="link" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">Ver en Instagram</a></p>` : ''}`;
    const close = () => { modal.classList.remove('open'); removeEventListener('keydown', key); back?.focus?.(); }, key = e => { if (e.key === 'Escape') close(); };
    modal.onclick = e => { if (e.target === modal || e.target.closest('[data-x]')) close(); }; addEventListener('keydown', key);
    modal.classList.add('open'); box.scrollTop = 0; box.querySelector('[data-x]').focus();
  }

  // Trae los números en vivo que el script de Meta dejó en la planilla. Si falla, el dashboard sigue con lo publicado.
  async function meta(cfg, slug) {
    if (!cfg?.url || !/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(cfg.url)) return null;
    try { const j = await (await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ slug, key: cfg.key }) })).json(); return j.ok ? j : null; } catch { return null; }
  }
  global.Content = { calendar, library, detail, meta };
})(window);
