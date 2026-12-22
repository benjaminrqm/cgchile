/* Portal del cliente. La entrada está en /acceso/: aquí se llega con la sesión ya abierta. */
(() => {
  const $ = id => document.getElementById(id), { esc } = Cal, q = new URLSearchParams(location.search);
  const slug = Clients.slug(q.get('c') || localStorage.getItem('cg-portal-last') || '');
  const V = { cal: {}, lib: {}, dash: {} };
  let data, live = null, ideas = null, comOn = false;
  const toEntry = extra => location.replace(`../acceso/?lado=cliente${slug ? '&c=' + encodeURIComponent(slug) : ''}${Clients.mock ? '&mock=1' : ''}${extra || ''}`);
  const area = () => location.hash.replace('#', '').split('/');
  const pieces = () => Metrics.pieces(data.posts, live), open = p => Content.detail($('detail'), p, pieces());

  function plan(el) {
    V.cal.cursor ||= new Date();
    const c = V.cal.cursor, mk = Cal.monthKey(c), next = Cal.nextMonthKey(c), p = (data.plans || []).find(x => x.month === mk), on = !!data.ideas?.url, mine = (ideas || []).filter(i => String(i.month) === next);
    const [m, y] = Cal.monthName(mk).split(' de ');
    el.innerHTML = `<div class="head2"><h1>Plan de ${m.toLowerCase()} <span class="g">${y}</span></h1><div class="nv"><button data-mv="-1" aria-label="Mes anterior">${Ico('izq')}</button><button data-mv="1" aria-label="Mes siguiente">${Ico('der')}</button></div></div>
      <div class="pgrid"><section>${p?.body ? `<h2>${esc(p.title)}</h2><div class="plan-body">${Cal.md(p.body)}</div>` : '<p class="muted">El plan de este mes aún no está publicado. Aparecerá aquí apenas esté listo.</p>'}</section>
      <section><form class="idea"><h2>Tus ideas para ${esc(Cal.monthName(next).split(' de ')[0].toLowerCase())}</h2><p>${on ? 'Una fecha especial, una campaña, algo que quieras mostrar. Lo consideramos al armar el plan.' : 'Este espacio aún no está activo. Mientras tanto, escríbenos tu idea por correo.'}</p>
        ${on ? `<label class="f"><span>Tu nombre</span><input name="name" maxlength="80" autocomplete="name" value="${esc(localStorage.getItem('cg-portal-name-' + slug) || '')}"></label><label class="f"><span>Tu idea</span><textarea name="idea" rows="5" maxlength="2000" required></textarea></label><button class="btn">Enviar idea</button><div class="msg" role="status"></div>` : `<a class="btn" href="mailto:creatorgrowth@cgchile.com?subject=${encodeURIComponent('Idea para ' + data.client.name)}">Escribir a Creator Growth</a>`}
        ${mine.length ? `<div class="sent"><h2 style="margin-top:18px">Ideas enviadas</h2>${mine.map(i => `<div>${esc(i.idea)}<small>${esc(i.name || '')}</small></div>`).join('')}</div>` : ''}</form></section></div>`;
    el.onclick = e => { const b = e.target.closest('[data-mv]'); if (b) { V.cal.cursor = Cal.move(c, 'month', +b.dataset.mv); plan(el); } };
    const f = el.querySelector('form');
    f.onsubmit = async e => {
      e.preventDefault(); if (!on) return; const b = f.querySelector('.btn'), msg = f.querySelector('.msg'), idea = f.elements.idea.value.trim(), name = f.elements.name.value.trim(); if (!idea) return;
      b.disabled = true; b.textContent = 'Enviando…';
      try {
        // text/plain evita la verificación previa que Apps Script no responde
        const j = await (await fetch(data.ideas.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ client: data.client.slug, key: data.ideas.key, month: next, name, idea }) })).json(); if (!j.ok) throw 0;
        if (name) localStorage.setItem('cg-portal-name-' + slug, name); (ideas ||= []).push({ date: new Date().toISOString(), month: next, name, idea }); plan(el); el.querySelector('.msg').textContent = 'Idea enviada. Gracias.';
      } catch { b.disabled = false; b.textContent = 'Enviar idea'; msg.innerHTML = '<span style="color:var(--bad)">No se pudo enviar. Prueba de nuevo en un momento.</span>'; }
    };
  }

  function render() {
    let [a, v] = area();
    if (a === 'comercial' && Clients.comercial(slug)) {
      $('app').classList.remove('on'); $('com').classList.add('on'); document.title = `Comercial, ${data.client.name}`;
      if (!comOn) { comOn = true; Pipeline.mount($('com'), { url: Clients.comercial(slug).url, slug, clientName: data.client.name, color: data.client.color, onBack: () => { comOn = false; location.hash = 'marketing'; }, onMarketing: () => { location.hash = 'marketing'; }, onLogout: logout }); }
      return;
    }
    v = ['resumen', 'calendario', 'contenido', 'plan'].includes(v) ? v : pieces().length ? 'resumen' : 'calendario';   // sin resultados aún, parte en el calendario
    $('com').classList.remove('on'); $('app').classList.add('on'); document.title = `${{ resumen: 'Resultados', calendario: 'Calendario', contenido: 'Contenido', plan: 'Plan e ideas' }[v]}, ${data.client.name}`;
    document.querySelectorAll('#tabs [data-view]').forEach(b => { const on = b.dataset.view === v; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    const old = $('view'), el = old.cloneNode(false); old.replaceWith(el); $('main').scrollTop = 0;     // limpia los eventos de la vista anterior
    if (v === 'resumen') Dash.mount(el, { data, live, state: V.dash, onPost: open });
    else if (v === 'calendario') Content.calendar(el, data.posts, V.cal, p => open(pieces().find(x => x.id === p.id) || p));
    else if (v === 'contenido') Content.library(el, pieces(), data.posts, V.lib, open);
    else plan(el);
  }
  const logout = () => { Secure.del('portal-' + slug); Secure.del('cg-com-' + slug); localStorage.removeItem('cg-portal-last'); location.href = '../acceso/'; };

  $('tabs').onclick = e => { const b = e.target.closest('[data-view]'); if (b) location.hash = 'marketing/' + b.dataset.view; };
  $('goCom').onclick = () => { location.hash = 'comercial'; };
  $('logout').onclick = logout;
  addEventListener('hashchange', render);

  (async () => {
    if (!slug) return toEntry();
    const s = await Secure.get('portal-' + slug);
    if (!s || !['marketing', 'comercial'].includes(area()[0])) return toEntry();
    try {
      const r = await fetch(`../c/${encodeURIComponent(slug)}.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) throw Error('red');
      const box = await r.json(); try { data = await Cal.decrypt(s.pass, box); } catch { Secure.del('portal-' + slug); return toEntry(); }   // la contraseña cambió
    } catch { $('boot').innerHTML = '<div style="text-align:center"><p style="margin-bottom:16px">No pudimos cargar tu portal. Revisa tu internet.</p><button class="btn">Reintentar</button></div>'; $('boot').querySelector('button').onclick = () => location.reload(); return; }
    $('boot').remove();
    $('cName').textContent = $('topName').textContent = data.client.name; $('cDot').style.background = Cal.color(data.client.color);
    $('updated').textContent = data.publishedAt ? 'Actualizado el ' + new Date(data.publishedAt).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' }) : '';
    $('goCom').hidden = !Clients.comercial(slug);
    render();
    const again = () => { if (area()[0] === 'marketing' && !document.querySelector('.modal.open')) render(); };
    if (data.meta?.url) Content.meta(data.meta, slug).then(j => { if (j) { live = j; again(); } });
    if (data.ideas?.url) fetch(`${data.ideas.url}?client=${encodeURIComponent(data.client.slug)}&key=${encodeURIComponent(data.ideas.key)}`).then(r => r.json()).then(j => { if (j.ok) { ideas = j.ideas; if (area()[1] === 'plan') again(); } }).catch(() => {});
  })();
})();
