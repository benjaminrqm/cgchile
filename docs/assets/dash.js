/* Dashboard de marketing: "del post al paciente". Lo usan el portal del cliente y el panel founder.
   Dash.mount(el, { data, live, onPost, action }) */
(function (global) {
  const M = global.Metrics, esc = Cal.esc, PEN = 'M4 32.5L22 31.4L38 31.0L54 31.3L69 30.4L84 30.0L98 30.1L112 30.5L126 31.3L140 32.3L154 33.4L167 34.5L181 35.6L195 36.6L209 37.3L223 37.8L238 37.8L253 37.3L269 36.2L285 34.4L301 31.9L318 29.2L335 27.2L352 25.9L368 25.2L384 24.9L399 25.1L414 25.6L430 26.4L445 27.3L460 28.3L475 29.4L490 30.4L505 31.3L520 32.0L536 32.4L552 32.4L569 32.0L585 31.1L603 29.6L620 27.3L638 25.1L656 23.5L673 22.4L690 21.7L707 21.3L725 21.3L742 21.4L759 21.8L777 22.2L794 22.7L812 23.2L831 23.5L850 23.7L869 23.7L888 23.4L909 22.7L929 21.6L951 20.0L973 17.9L996 15.1L996 15.1L996 12.9L996 12.9L973 15.5L951 17.4L929 18.8L908 19.7L888 20.1L869 20.2L850 20.0L831 19.6L813 19.0L795 18.3L777 17.5L759 16.9L742 16.3L725 15.9L707 15.7L690 15.8L673 16.3L655 17.2L638 18.7L620 20.7L602 22.5L585 23.7L568 24.3L552 24.4L536 24.1L521 23.4L506 22.4L490 21.3L475 20.0L460 18.7L445 17.4L430 16.2L415 15.2L400 14.4L384 14.1L368 14.1L351 14.7L334 15.8L317 17.6L299 20.1L283 22.2L268 23.5L253 24.2L238 24.3L224 23.9L210 23.2L196 22.1L182 20.9L169 19.5L155 18.1L141 16.7L127 15.5L113 14.5L99 13.8L84 13.6L68 13.8L53 14.7L37 18.0L20 22.3L4 27.5Z';
  const nf = new Intl.NumberFormat('es-CL'), n0 = n => n == null ? '—' : nf.format(Math.round(n));
  const pct = (x, d = 0) => x == null ? '—' : (x * 100).toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' %';
  const short = n => n >= 1e6 ? (n / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' MM' : n >= 1e4 ? nf.format(Math.round(n / 1e3)) + ' mil' : n0(n);
  const clp = n => n == null ? '—' : '$' + n0(n);
  const day = (d, o = { day: 'numeric', month: 'long' }) => new Date(d + 'T00:00').toLocaleDateString('es-CL', o);
  const mName = (k, long) => { const s = new Date(k + '-01T00:00').toLocaleDateString('es-CL', { month: long ? 'long' : 'short' }).replace('.', ''); return s; };
  const pl = (n, one, many) => `${n0(n)} ${n === 1 ? one : many}`;
  const DOW = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'], DOWL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const PLUR = { reel: 'reels', carrusel: 'carruseles', post: 'posts', historia: 'historias', otro: 'otros' };
  const WORDS = { salud: { one: 'paciente', many: 'pacientes', booked: 'Citas agendadas', attended: 'Pacientes atendidos', b1: 'cita agendada' }, otro: { one: 'cliente', many: 'clientes', booked: 'Reuniones agendadas', attended: 'Ventas cerradas', b1: 'reunión agendada' } };
  /* Referencias externas. Se muestran siempre con su fuente y su límite. */
  const REF = {
    rate: { v: .026, t: 'Promedio de Instagram', src: 'Dash Social, 3.313 cuentas, enero a junio de 2026', url: 'https://www.taiwannews.com.tw/en/news/6477629' },
    cpl: { v: 32.14, ctr: .0418, src: 'WordStream, campañas de médicos y cirujanos en EE. UU., abril de 2025 a junio de 2026', url: 'https://www.wordstream.com/blog/facebook-ads-benchmarks-2026' }
  };
  const METRIC = { views: ['Visualizaciones', p => p.m.views], inter: ['Interacciones', p => p.m.interactions], follows: ['Seguidores nuevos', p => p.m.follows] };

  function mount(el, opts) {
    const data = opts.data, posts = data.posts || [], live = opts.live || null, ps = M.pieces(posts, live);
    const W = WORDS[data.client.rubro || (/cl[ií]nic|m[eé]dic|salud|dental|kine/i.test(data.client.name) ? 'salud' : 'otro')] || WORDS.otro;
    const S = opts.state || {}; const months = M.byMonth(ps), lastK = months.length ? months[months.length - 1].k : null;
    S.span ??= 1; S.end ??= lastK; S.metric ??= 'views'; S.sort ??= 'steady'; S.table ??= false;
    const todayISO = Cal.iso(new Date());

    if (!ps.length) { el.innerHTML = `<div class="dsh"><div class="empty">${Ico('resultados')}<h2 style="color:var(--ink);margin:14px 0 6px">Aún no hay resultados que mostrar</h2><p>Aparecerán aquí con las primeras publicaciones medidas de ${esc(data.client.name)}.</p></div></div>`; el.querySelector('.ico').style.cssText = 'width:64px;height:64px'; return; }

    function title(r) {
      if (!r.span) return ['Todo el', 'historial'];
      if (r.span === 1) return [mName(S.end, true).replace(/^./, c => c.toUpperCase()), S.end.slice(0, 4)];
      const a = M.mk(r.from); return [`${mName(a, 1)} a ${mName(S.end, 1)}`.replace(/^./, c => c.toUpperCase()), a.slice(0, 4) === S.end.slice(0, 4) ? S.end.slice(0, 4) : `${a.slice(0, 4)}–${S.end.slice(0, 4)}`];
    }

    /* ---- Lectura ---- */
    function reading(r, R) {
      const c = R.cur, per = r.span === 1 ? (r.partial ? `Hasta el ${day(r.to)}` : `En ${mName(S.end, 1)}`) : r.span === 0 ? 'Desde que medimos' : r.span === 3 ? 'En estos tres meses' : 'En los últimos doce meses';
      const vs = r.partial ? `los mismos días ${r.span === 1 ? 'de ' + mName(M.addM(S.end, -1), 1) : 'del período anterior'}` : r.span === 1 ? mName(M.addM(S.end, -1), 1) : 'el período anterior';
      let a = c.n ? `${per}, ${pl(c.n, 'publicación sumó', 'publicaciones sumaron')} <b>${n0(c.views)} visualizaciones</b>` : `${per} no hubo publicaciones medidas`;
      if (c.n && R.dViews != null) a += Math.abs(R.dViews) < .05 ? `, casi igual que en ${vs}.` : `, <b>${pct(Math.abs(R.dViews))} ${R.dViews > 0 ? 'más' : 'menos'}</b> que en ${vs}.`; else a += '.';
      const soft = [];
      if (R.outlier && R.dViews < -.05) soft.push(`La comparación es exigente: antes, «${esc(R.outlier.title)}» sumó por sí sola ${n0(R.outlier.m.views)}.`);
      if (R.down >= 2 && r.span === 1) soft.push(`${r.partial ? 'Los' : 'Van'} ${R.down} meses ${r.partial ? 'anteriores cerraron' : 'seguidos'} a la baja.`);
      const w = [];
      if (R.top) w.push(`Lo más visto fue ${R.top.type === 'otro' ? 'la pieza' : `el ${Cal.typeOf(R.top.type).name.toLowerCase()}`} <b>«${esc(R.top.title)}»</b>, con ${n0(R.top.m.views)}.`);
      if (c.follows) w.push(`Llegaron <b>${pl(c.follows, 'seguidor nuevo', 'seguidores nuevos')}</b>${R.prev?.follows ? ` (antes, ${n0(R.prev.follows)})` : ''}.`);
      const biz = M.business(data.monthly, live, r);
      const next = [];
      if (R.pend.length) { const d = R.pend[0].date; next.push(['listo', `<span>${R.pend.length === 1 ? 'Una pieza espera' : `${R.pend.length} piezas esperan`} aprobación. La primera sale ${d === todayISO ? '<b>hoy</b>' : `el <b>${day(d)}</b>`}.</span>`]); }
      if (R.win) next.push(['seguidor', `<span><b>${esc(R.win.k)}</b> es el tema que más seguidores trae de forma constante: ${R.win.fpp.toLocaleString('es-CL', { maximumFractionDigits: 0 })} por pieza. ${R.win.now ? `Hubo ${R.win.now} en este período; vale la pena mantenerlo.` : 'No hubo ninguna en este período.'}</span>`]);
      if (R.bestFormat && R.bestFormat.best.typical > 1.15 * R.bestFormat.worst.typical) { const { best: b, worst: x } = R.bestFormat; next.push([`fmt-${b.k}`, `<span>Los <b>${PLUR[b.k]}</b> rinden más por pieza: ${n0(b.typical)} visualizaciones típicas, contra ${n0(x.typical)} de los ${PLUR[x.k]}.</span>`]); }
      return `<section class="d-read"><div class="d-say"><p>${a}</p>${w.length ? `<p>${w.join(' ')}</p>` : ''}${soft.length ? `<p class="soft">${soft.join(' ')}</p>` : ''}${biz?.note ? `<div class="d-note"><b>Comentario de Creator Growth</b>${esc(biz.note)}</div>` : ''}</div>
        <div class="d-next"><h2>Qué conviene hacer</h2>${next.length ? `<ul>${next.map(([i, t]) => `<li>${Ico(i)}${t}</li>`).join('')}</ul>` : '<p>Con más publicaciones medidas, aquí aparecerán los siguientes pasos.</p>'}</div></section>`;
    }

    /* ---- Del post al paciente ---- */
    function route(r, R) {
      const c = R.cur, b = M.business(data.monthly, live, r), st = [
        ['ojo', c.views, 'Visualizaciones', ''], ['interaccion', c.inter, 'Interacciones', c.rate != null ? `${pct(c.rate, 1)} de lo visto` : ''], ['seguidor', c.follows, 'Seguidores nuevos', ''],
        ['mensaje', b.chats, 'Conversaciones', b.chats == null ? 'Se activa al conectar Meta' : b.chatsFromMeta ? 'Desde anuncios, con formularios' : ''],
        ['calendario', b.booked, W.booked, b.booked == null ? 'Dato de tu agenda' : b.chats ? `${pct(b.booked / b.chats)} de las conversaciones` : ''],
        ['paciente', b.attended, W.attended, b.attended == null ? 'Dato de tu agenda' : b.booked ? `${pct(b.attended / b.booked)} de lo agendado` : '']];
      const reach = st.reduce((m, x, i) => x[1] != null ? i : m, 0), cut = reach === 5 ? 100 : Math.round((reach + .72) / 6 * 100);
      const cells = [[b.cpb, `Costo por ${W.b1}`], [b.cpa, `Costo por ${W.one} ${W.one === 'paciente' ? 'atendido' : 'nuevo'}`], [b.cpc, 'Costo por conversación'], [b.spend, `Inversión${b.fromMeta ? ' en Meta' : ''}`]].filter(x => x[0] != null);
      const cost = cells.length > 1 ? `<div class="d-cost" style="--n:${cells.length}">${cells.map(([v, l], i) => `<div class="${i || b.cpb == null ? '' : 'star'}"><b>${clp(v)}</b><span>${l}</span></div>`).join('')}</div>`
        : `<div class="d-ask">${Ico('inversion')}<div><b>Falta un dato para saber cuánto cuesta cada ${W.one}.</b><br>${opts.founder ? 'Carga la inversión y las citas del mes, o conecta Meta para que la inversión llegue sola.' : `Con la inversión y ${W.booked.toLowerCase()} de cada mes, aquí verás el costo por ${W.b1}.`}</div>${opts.founder ? '<button class="btn sm noprint" data-act="negocio">Cargar datos</button>' : ''}</div>`;
      const g = [['Visualizaciones', c.views, b.goalViews], ['Seguidores nuevos', c.follows, b.goalFollows], [W.booked, b.booked, b.goalBooked]].filter(x => x[2]);
      return `<section class="d-sec"><div class="d-h"><h2>Del post al ${W.one}</h2><p>El camino completo, desde quien ve una publicación hasta quien llega.</p>${opts.founder ? '<div class="d-act noprint"><button class="btn alt sm" data-act="negocio">' + Ico('editar') + 'Datos del mes</button></div>' : ''}</div>
        <div class="d-route"><svg class="d-pen" viewBox="0 0 1000 46" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="dpen"><stop offset="${cut}%" stop-color="#1E7A57"/><stop offset="${cut}%" stop-color="#C9C5BA"/></linearGradient></defs><path fill="url(#dpen)" d="${PEN}"/></svg>
        ${st.map(([i, v, l, s]) => `<div class="d-st ${v == null ? 'off' : ''}">${Ico(i)}<b>${v == null ? '—' : n0(v)}</b><span>${l}</span>${s ? `<small>${s}</small>` : ''}</div>`).join('')}</div>
        ${g.length ? `<div class="d-goal">${g.map(([l, v, m]) => `<div><span><b>${l}</b><span class="muted">${n0(v || 0)} de ${n0(m)}</span></span><i><u style="width:${Math.min(100, (v || 0) / m * 100)}%"></u></i></div>`).join('')}</div>` : ''}${b.months && b.months < b.of ? `<p class="muted" style="font-size:14px;margin-top:18px">Conversaciones, citas e inversión: solo hay datos cargados de ${b.months} de los ${b.of} meses.</p>` : ''}${cost}</section>`;
    }

    /* ---- Meses ---- */
    function chart(r) {
      const [label, f] = METRIC[S.metric], types = Cal.TYPES.map(t => t.id).filter(t => ps.some(p => p.type === t));
      const rows = months.slice(-24).map(m => ({ k: m.k, n: m.n, tot: m.list.reduce((a, p) => a + (f(p) || 0), 0), by: types.map(t => m.list.filter(p => p.type === t).reduce((a, p) => a + (f(p) || 0), 0)) }));
      const max = Math.max(...rows.map(x => x.tot), 1), pow = 10 ** Math.floor(Math.log10(max)), step = [1, 2, 2.5, 5, 10].map(x => x * pow / 2).find(s => max / s <= 4) || pow, top = Math.ceil(max * 1.06 / step) * step;
      const best = rows.reduce((a, b) => b.tot > a.tot ? b : a), inn = k => r.span === 0 || (k >= M.mk(r.from) && k <= M.mk(r.to)), one = r.span === 1 && rows.find(x => x.k === S.end);
      const partial = +r.last.slice(8) < M.lastDay(lastK) - 2;
      const grid = []; for (let v = step; v <= top; v += step) grid.push(`<div class="d-grid" style="bottom:${v / top * 100}%"><span>${short(v)}</span></div>`);
      return `<section class="d-sec"><div class="d-h"><h2>Mes a mes</h2><p>Toca un mes para verlo en detalle.</p><div class="d-act noprint"><div class="seg" role="group" aria-label="Métrica">${Object.entries(METRIC).map(([k, [l]]) => `<button data-metric="${k}" class="${k === S.metric ? 'on' : ''}" aria-pressed="${k === S.metric}">${l}</button>`).join('')}</div><button class="btn alt sm" data-act="tabla">${S.table ? 'Ver gráfico' : 'Ver tabla'}</button></div></div>
        ${S.table ? `<div style="overflow-x:auto"><table class="d-t"><tr><th>Mes</th><th class="r">Piezas</th>${types.map(t => `<th class="r">${Cal.typeOf(t).name}</th>`).join('')}<th class="r">${label}</th></tr>${rows.slice().reverse().map(x => `<tr><td>${esc(Cal.monthName(x.k))}${partial && x.k === lastK ? ' <small>hasta el ' + day(r.last) + '</small>' : ''}</td><td class="r">${x.n}</td>${x.by.map(v => `<td class="r">${n0(v)}</td>`).join('')}<td class="r"><b>${n0(x.tot)}</b></td></tr>`).join('')}</table></div>`
        : `<div class="d-chart"><div class="d-plot">${grid.join('')}<div class="d-cols">${rows.map(x => `<button class="d-col ${inn(x.k) && r.span ? 'sel' : ''}" data-month="${x.k}" aria-label="${esc(Cal.monthName(x.k))}: ${n0(x.tot)} ${label.toLowerCase()}">${x === best || x === one ? `<em style="bottom:${x.tot / top * 100}%;transform:translateY(-3px)">${short(x.tot)}</em>` : ''}${types.map((t, i) => x.by[i] ? `<i style="height:${x.by[i] / top * 100}%;background:${Cal.typeOf(t).color}"></i>` : '').join('')}</button>`).join('')}</div></div>
          <div class="d-x">${rows.map((x, i) => `<span class="${inn(x.k) && r.span ? 'sel' : ''} ${(rows.length - 1 - i) % 2 ? 'alt' : ''}">${mName(x.k)}${x.k.endsWith('-01') || !i ? `<small>${x.k.slice(0, 4)}</small>` : partial && x.k === lastK ? '<small>parcial</small>' : ''}</span>`).join('')}</div></div>
          <div class="d-leg">${types.map(t => `<span><i style="background:${Cal.typeOf(t).color}"></i>${Cal.typeOf(t).name}</span>`).join('')}</div>`}</section>`;
    }

    /* ---- Formatos y días (últimos 12 meses: un mes solo tiene muy pocas piezas para concluir) ---- */
    function habits(r) {
      const y = M.within(ps, { from: M.addM(M.mk(r.to), -11) + '-01', to: r.to }), F = M.formats(y).sort((a, b) => b.typical - a.typical), mx = Math.max(...F.map(f => f.typical), 1);
      const D = M.weekdays(y), ok = D.filter(d => d.n >= 8), hi = ok.length ? ok.reduce((a, b) => b.typical > a.typical ? b : a) : null, dm = Math.max(...D.map(d => d.typical || 0), 1);
      return `<section class="d-sec d-two"><div><div class="d-h"><h2>Qué formato rinde más</h2><p>Por pieza típica, últimos 12 meses.</p></div><table class="d-t"><tr><th>Formato</th><th>Visualizaciones por pieza</th><th class="r">Interacción</th><th class="r">Piezas</th></tr>
        ${F.map(f => `<tr><td><span class="d-fmt" style="color:${Cal.typeOf(f.k).color}">${Ico('fmt-' + f.k)}<span style="color:var(--ink)">${Cal.typeOf(f.k).name}</span></span></td><td><div class="d-bar"><i style="width:${Math.max(2, f.typical / mx * 58)}%;background:${Cal.typeOf(f.k).color}"></i><span>${n0(f.typical)}</span></div></td><td class="r">${pct(f.rate, 1)}</td><td class="r">${f.n}</td></tr>`).join('')}</table></div>
        <div><div class="d-h"><h2>Qué día conviene</h2><p>${hi ? `El ${DOWL[hi.k]} suele andar mejor.` : 'Aún hay pocas piezas por día.'}</p></div><div class="d-week">${D.map(d => `<div class="${hi && d.k === hi.k ? 'hi' : ''}" data-tip="${DOWL[d.k]}|Visualizaciones por pieza:${n0(d.typical)}|Piezas:${d.n}">${hi && d.k === hi.k ? `<em>${short(d.typical)}</em>` : ''}<i style="height:${(d.typical || 0) / dm * 78}%"></i></div>`).join('')}</div><div class="d-wx">${D.map(d => `<span>${DOW[d.k]}<small>${d.n}</small></span>`).join('')}</div></div></section>`;
    }

    /* ---- Temas ---- */
    function themes(r) {
      const y = M.within(ps, { from: M.addM(M.mk(r.to), -11) + '-01', to: r.to }), T = M.topics(y, 4); if (T.length < 2) return '';
      const key = { steady: t => t.steady, typical: t => t.typical, rate: t => t.rate || 0, n: t => t.n }[S.sort], L = T.sort((a, b) => key(b) - key(a)).slice(0, 10), mx = Math.max(...L.map(t => t.typical), 1);
      const th = (k, l, c = 'r') => `<th class="${c}" ${S.sort === k ? 'aria-sort="descending"' : ''}><button data-sort="${k}" class="${S.sort === k ? 'on' : ''}">${l}</button></th>`;
      return `<section class="d-sec"><div class="d-h"><h2>Qué temas mueven a la gente</h2><p>Temas con cuatro piezas o más, últimos 12 meses.</p></div><div style="overflow-x:auto"><table class="d-t"><tr><th>Tema</th>${th('steady', 'Seguidores por pieza')}${th('typical', 'Visualizaciones por pieza', 'bcol')}${th('rate', 'Interacción')}${th('n', 'Piezas', 'r d-hide')}</tr>
        ${L.map(t => `<tr><td><b style="font-weight:600">${esc(t.k)}</b></td><td class="r">${t.fpp == null ? '—' : t.fpp.toLocaleString('es-CL', { maximumFractionDigits: 1 })}</td><td class="bcol"><div class="d-bar"><i style="width:${Math.max(1, t.typical / mx * 60)}%"></i><span>${n0(t.typical)}</span></div></td><td class="r">${pct(t.rate, 1)}</td><td class="r d-hide">${t.n}</td></tr>`).join('')}</table></div>${S.sort === 'steady' ? '<p class="muted" style="font-size:14px;margin-top:10px">El orden no considera la mejor pieza de cada tema, para que un solo acierto no lo ponga primero.</p>' : ''}</section>`;
    }

    function best(r) {
      const L = M.within(ps, r).sort((a, b) => b.m.views - a.m.views).slice(0, 8); if (!L.length) return '';
      return `<section class="d-sec"><div class="d-h"><h2>Lo más visto del período</h2></div><div style="overflow-x:auto"><table class="d-t"><tr><th>Pieza</th><th class="d-hide">Formato</th><th class="d-hide">Fecha</th><th class="r">Vistas</th><th class="r">Interacciones</th><th class="r d-hide">Seguidores</th></tr>${L.map(p => `<tr data-post="${esc(p.id)}" tabindex="0"><td><span class="d-title">${esc(p.title)}</span></td><td class="d-hide"><span class="d-fmt" style="color:${Cal.typeOf(p.type).color}">${Ico('fmt-' + Cal.typeOf(p.type).id)}<span style="color:var(--ink)">${Cal.typeOf(p.type).name}</span></span></td><td class="d-hide" style="white-space:nowrap">${day(p.date, { day: 'numeric', month: 'short' })}</td><td class="r">${n0(p.m.views)}</td><td class="r">${n0(p.m.interactions)}</td><td class="r d-hide">${n0(p.m.follows)}</td></tr>`).join('')}</table></div></section>`;
    }

    /* ---- Pauta en Meta ---- */
    function ads(r) {
      const b = M.business(data.monthly, live, r), cur = live?.currency || 'CLP', money = n => n == null ? '—' : cur === 'CLP' ? clp(n) : `${cur} ${n.toLocaleString('es-CL', { maximumFractionDigits: 2 })}`;
      if (!live?.ads) return opts.founder ? `<section class="d-sec"><div class="d-h"><h2>Anuncios en Meta</h2></div><div class="d-ask">${Ico('enlace')}<div><b>Meta todavía no está conectado.</b><br>Al conectarlo llegan solos la inversión, las conversaciones y el resultado de cada campaña.</div><button class="btn sm noprint" data-act="meta">Conectar Meta</button></div></section>` : '';
      const C = new Map(); b.campaigns.forEach(x => { const o = C.get(x.campaign) || C.set(x.campaign, { campaign: x.campaign, spend: 0, impressions: 0, clicks: 0, chats: 0, leads: 0 }).get(x.campaign); ['spend', 'impressions', 'clicks', 'chats', 'leads'].forEach(k => o[k] += Number(x[k]) || 0); });
      const L = [...C.values()].sort((a, z) => z.spend - a.spend);
      return `<section class="d-sec"><div class="d-h"><h2>Anuncios en Meta</h2><p>Lo que se invirtió en el período y qué trajo.</p></div>${L.length ? `<div style="overflow-x:auto"><table class="d-t"><tr><th>Campaña</th><th class="r">Inversión</th><th class="r d-hide">Impresiones</th><th class="r">Clics</th><th class="r">Conversaciones</th><th class="r">Costo por conversación</th></tr>${L.map(x => `<tr><td><span class="d-title">${esc(x.campaign)}</span></td><td class="r">${money(x.spend)}</td><td class="r d-hide">${n0(x.impressions)}</td><td class="r">${pct(x.impressions ? x.clicks / x.impressions : null, 2)}</td><td class="r">${n0(x.chats + x.leads)}</td><td class="r">${money(x.chats + x.leads ? x.spend / (x.chats + x.leads) : null)}</td></tr>`).join('')}</table></div>
        <p class="muted" style="font-size:14px;margin-top:10px">Referencia: las campañas de contactos de médicos y cirujanos en EE. UU. pagan US$ 32,14 por contacto, con 4,18 % de clics (<a href="${REF.cpl.url}" target="_blank" rel="noopener noreferrer">WordStream, 2026</a>). Chile suele tener otros precios: sirve para orientar, no como meta.</p>` : '<p class="muted">No hubo campañas activas en este período.</p>'}</section>`;
    }

    function refs(R) {
      const v = R.cur.rate; if (v == null) return ''; const mx = Math.max(.04, v * 1.2, REF.rate.v * 1.3);
      return `<section class="d-sec"><div class="d-h"><h2>Cómo estamos frente al resto</h2></div><div class="d-ref"><div><p style="font-size:17px;line-height:1.45">De cada 1.000 visualizaciones, <b>${n0(v * 1000)}</b> terminan en una interacción. En el promedio de Instagram son <b>${n0(REF.rate.v * 1000)}</b>.</p></div>
        <div class="d-scale" role="img" aria-label="${pct(v, 1)} frente a ${pct(REF.rate.v, 1)} de referencia"><u><i style="width:${v / mx * 100}%"></i></u><em style="left:${REF.rate.v / mx * 100}%"></em><span style="left:${REF.rate.v / mx * 100}%">Promedio ${pct(REF.rate.v, 1)}</span><span style="left:0;transform:none;top:30px;color:var(--ink);font-weight:600">${esc(data.client.name)} ${pct(v, 1)}</span></div></div>
        <p class="muted" style="font-size:14px;margin-top:12px">Fuente: <a href="${REF.rate.url}" target="_blank" rel="noopener noreferrer">${REF.rate.src}</a>. Son marcas de todo el mundo y de todos los rubros, y tus cifras incluyen Facebook: úsalo como orientación.</p></section>`;
    }

    function render(keep) {
      const y = keep ? el.closest('.main')?.scrollTop : 0, r = M.range(ps, S.span, S.end), R = M.reading(ps, r, posts, todayISO), [t1, t2] = title(r), firstK = months[0].k;
      el.innerHTML = `<div class="dsh"><div class="d-top"><h1>${esc(t1)} <span class="g">${esc(t2)}</span></h1>
          ${S.span ? `<div class="d-nav noprint"><button data-move="-1" aria-label="Período anterior" ${S.end <= firstK ? 'disabled' : ''}>${Ico('izq')}</button><button data-move="1" aria-label="Período siguiente" ${S.end >= lastK ? 'disabled' : ''}>${Ico('der')}</button></div>` : ''}
          <div class="d-act noprint"><div class="seg" role="group" aria-label="Período">${[[1, 'Mes'], [3, '3 meses'], [12, '12 meses'], [0, 'Todo']].map(([v, l]) => `<button data-span="${v}" class="${S.span === v ? 'on' : ''}" aria-pressed="${S.span === v}">${l}</button>`).join('')}</div><button class="btn alt sm" data-act="pdf">${Ico('descargar')}Informe</button><button class="btn alt sm" data-act="csv">${Ico('planilla')}Datos</button></div>
          <p class="d-cut">${esc(data.client.name)}. Datos hasta el ${day(r.last, { day: 'numeric', month: 'long', year: 'numeric' })}${live?.updatedAt ? `, con Meta actualizado el ${new Date(live.updatedAt).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}` : ''}.</p></div>
        ${reading(r, R)}${route(r, R)}${chart(r)}${habits(r)}${themes(r)}${best(r)}${ads(r)}${refs(R)}
        <p class="d-foot">Una pieza típica es la mediana: la mitad de las publicaciones rinde más y la otra mitad, menos. Interacción es el total de me gusta, comentarios, compartidos y guardados sobre las visualizaciones. Fuente: Meta Business Suite, Facebook e Instagram.</p></div>`;
      if (keep && el.closest('.main')) el.closest('.main').scrollTop = y;
    }

    const tip = () => document.querySelector('.d-tip') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'd-tip', hidden: true }));
    function hover(e) {
      const c = e.target.closest?.('.d-col,[data-tip]'), t = tip(); if (!c || !el.contains(c)) { t.hidden = true; return; }
      if (c.dataset.tip) { const [h, ...L] = c.dataset.tip.split('|'); t.innerHTML = `<b style="text-transform:capitalize">${esc(h)}</b>${L.map(x => { const i = x.lastIndexOf(':'); return `<div><span>${esc(x.slice(0, i))}</span><span>${esc(x.slice(i + 1))}</span></div>`; }).join('')}`; }
      else { const m = months.find(x => x.k === c.dataset.month), f = METRIC[S.metric][1]; t.innerHTML = `<b>${esc(Cal.monthName(m.k))}</b>${M.formats(m.list).map(g => `<div><span>${Cal.typeOf(g.k).name}</span><span>${n0(g.list.reduce((a, p) => a + (f(p) || 0), 0))}</span></div>`).join('')}<div><span>Total, ${pl(m.n, 'pieza', 'piezas')}</span><span>${n0(m.list.reduce((a, p) => a + (f(p) || 0), 0))}</span></div>`; }
      t.hidden = false; const b = c.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2)) + 'px';
      const barTop = (c.querySelector('i')?.getBoundingClientRect().top ?? b.top) - (c.querySelector('em') ? 22 : 0); t.style.top = Math.max(8, barTop - h - 8) + 'px';
    }
    function csv() {
      const H = ['Fecha', 'Formato', 'Título', 'Tema', 'Visualizaciones', 'Alcance', 'Interacciones', 'Me gusta', 'Comentarios', 'Compartidos', 'Guardados', 'Seguidores nuevos'], r = M.range(ps, S.span, S.end);
      // Un título que empiece con = + - @ no debe ejecutarse como fórmula al abrir el archivo
      const cell = v => { let s = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const rows = M.within(ps, r).sort((a, b) => a.date.localeCompare(b.date)).map(p => [p.date, Cal.typeOf(p.type).name, p.title, p.tag, p.m.views, p.m.reach, p.m.interactions, p.m.likes, p.m.comments, p.m.shares, p.m.saves, p.m.follows]);
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob(['\ufeff' + [H, ...rows].map(x => x.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })), download: `Resultados ${data.client.name} ${title(r).join(' ')}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    el.onclick = e => {
      const b = e.target.closest('button,[data-post]'); if (!b) return; tip().hidden = true;
      if (b.dataset.post) return opts.onPost?.(ps.find(p => String(p.id) === b.dataset.post));
      if (b.dataset.span) { S.span = +b.dataset.span; return render(); }
      if (b.dataset.move) { S.end = M.addM(S.end, b.dataset.move * (S.span === 12 ? 1 : S.span)); if (S.end > lastK) S.end = lastK; if (S.end < months[0].k) S.end = months[0].k; return render(); }
      if (b.dataset.month) { S.end = b.dataset.month; S.span = 1; return render(); }
      if (b.dataset.metric) { S.metric = b.dataset.metric; return render(true); }
      if (b.dataset.sort) { S.sort = b.dataset.sort; return render(true); }
      const a = b.dataset.act; if (a === 'tabla') { S.table = !S.table; return render(true); } if (a === 'pdf') { const t = document.title; document.title = `Informe ${data.client.name}, ${title(M.range(ps, S.span, S.end)).join(' ')}`; print(); document.title = t; return; } if (a === 'csv') return csv(); if (a) opts.action?.(a, S);
    };
    el.onkeydown = e => { if (e.key === 'Enter' && e.target.dataset.post) opts.onPost?.(ps.find(p => String(p.id) === e.target.dataset.post)); };
    el.onpointerover = hover; el.onpointerleave = () => { tip().hidden = true; }; el.onfocusin = hover; el.onfocusout = () => { tip().hidden = true; };
    render();
    return { render, state: S, pieces: ps };
  }
  global.Dash = { mount };
})(window);
