/* Portal cliente · Comercial · Estado de resultados (EERR).
   Los montos viven en la planilla del EERR (hoja Consolidado) y llegan por el mismo Apps Script del pipeline,
   después de validar la sesión. Este archivo es público: aquí no va ninguna cifra real. */
(function (global) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
  const clp = n => n == null || isNaN(n) ? '—' : (n < -0.5 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('es-CL');
  const mm = n => n == null || isNaN(n) ? '—' : Math.abs(n) < 1e6 ? clp(n) : (n < 0 ? '-' : '') + '$' + (Math.abs(n) / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' M';
  const num = n => Math.abs(n || 0) < 0.5 ? '–' : (n < 0 ? '-' : '') + Math.abs(Math.round(n)).toLocaleString('es-CL');
  const pct = (n, d = 1) => n == null || !isFinite(n) ? '—' : (n * 100).toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%';
  const div = (a, b) => b ? a / b : null, low = s => s.charAt(0).toLowerCase() + s.slice(1);

  /* ---------------- Cálculos: todo sale de las cuentas, no de los totales de la planilla ---------------- */
  function sums(D, idx) {
    const S = { ing: 0, cos: 0, gav: 0, dep: 0, g: {} };
    D.rows.forEach(r => {
      const v = idx.reduce((a, i) => a + (r.v[i] || 0), 0), k = r.sec + '|' + r.g;
      S[r.sec] += v; S.g[k] = (S.g[k] || 0) + v; if (r.g === 'Depreciación') S.dep += v;
    });
    S.mar = S.ing - S.cos; S.res = S.mar - S.gav; S.ebitda = S.res + S.dep;
    S.be = S.mar > 0 ? S.gav / (S.mar / S.ing) : null;      // ingreso que cubre los gastos con el margen del periodo
    return S;
  }
  const closed = D => D.months.reduce((l, _, i) => D.rows.some(r => r.sec === 'ing' && r.v[i]) ? i : l, -1);
  const groups = (D, sec) => [...new Set(D.rows.filter(r => r.sec === sec).map(r => r.g))];
  function range(D, i, mode) {
    const m = D.months[i], at = (y, k) => D.months.findIndex(x => x.y === y && x.m === k);
    if (mode === 'mes') return { cur: [i], prev: i ? [i - 1] : null, year: at(m.y - 1, m.m) >= 0 ? [at(m.y - 1, m.m)] : null };
    const ytd = y => { const a = []; for (let k = 1; k <= m.m; k++) { const j = at(y, k); if (j < 0) return null; a.push(j); } return a; };
    return { cur: D.months.map((x, j) => x.y === m.y && j <= i ? j : -1).filter(j => j >= 0), prev: null, year: ytd(m.y - 1) };
  }

  function mount(el, D, st, opts) {
    const last = closed(D);
    if (last < 0) { el.innerHTML = '<div class="pl-empty"><h2>Todavía no hay meses con ingresos</h2><p>Aparecerán aquí al completar la hoja Consolidado.</p></div>'; return; }
    if (st.i == null || st.i > last) st.i = last;
    st.mode ||= 'mes'; st.tab ||= 'comp'; st.open ||= {};
    const i = st.i, M = D.months[i], R = range(D, i, st.mode), C = sums(D, R.cur), P = R.prev && sums(D, R.prev), Y = R.year && sums(D, R.year), B = P || Y;
    const name = `${MES[M.m - 1]} ${M.y}`, per = R.cur.length === 1 ? name : `${MES[D.months[R.cur[0]].m - 1]} a ${name}`, vs = P ? 'el mes anterior' : 'el mismo período del año anterior';
    const first = R.cur[0], yFirst = Math.min(...D.months.filter(x => x.y === M.y).map(x => x.m));
    const est = D.rows.filter(r => R.cur.some(j => r.f[j] === 2 && r.v[j]));
    const chg = (a, b, good = 1) => b ? `<span class="${(a - b) * good >= 0 ? 'e-up' : 'e-dn'}">${a >= b ? '+' : ''}${pct(a / b - 1)}</span>` : '';

    /* Lectura */
    const all = [...groups(D, 'cos').map(g => ['cos', g]), ...groups(D, 'gav').map(g => ['gav', g])];
    const mov = B ? all.map(([s, g]) => ({ g, d: (C.g[s + '|' + g] || 0) - (B.g[s + '|' + g] || 0) })).sort((a, b) => b.d - a.d) : [];
    const mix = groups(D, 'ing').map(g => ({ g, v: C.g['ing|' + g] || 0, d: B ? (C.g['ing|' + g] || 0) - (B.g['ing|' + g] || 0) : 0 })).sort((a, b) => b.v - a.v);
    const grow = B ? mix.slice().sort((a, b) => b.d - a.d)[0] : null, gap = C.be == null ? null : C.ing - C.be;
    const say = `<p>En ${esc(per)} ingresaron <b>${mm(C.ing)}</b> y, después de costos y gastos, ${C.res >= 0 ? `quedaron <b>${mm(C.res)}</b>` : `faltaron <b>${mm(-C.res)}</b>`} (${pct(div(C.res, C.ing))} de los ingresos).</p>
      ${B ? `<p>${C.ing >= B.ing ? 'Los ingresos subieron' : 'Los ingresos bajaron'} ${pct(Math.abs(div(C.ing, B.ing) - 1))} contra ${vs}${grow && grow.d > 0 ? `; lo que más creció fue <b>${esc(low(grow.g))}</b>, con ${mm(grow.d)} más` : ''}.</p>` : ''}
      <p class="soft">De cada $100 que entran, $${Math.round(div(C.cos, C.ing) * 100)} se van en costos directos y $${Math.round(div(C.gav, C.ing) * 100)} en gastos de administración y ventas.</p>`;
    const next = [
      gap != null && `<li>${Ico('inversion')}<span>${gap >= 0 ? `Está <b>${mm(gap)}</b> sobre el punto de equilibrio${st.mode === 'mes' ? ` (${mm(C.be)} al mes)` : ''}.` : `Faltaron <b>${mm(-gap)}</b> de ingresos para llegar al punto de equilibrio.`}</span></li>`,
      mov[0]?.d > 0 && `<li>${Ico('alerta')}<span>Lo que más aumentó: <b>${esc(low(mov[0].g))}</b>, ${mm(mov[0].d)} más que ${vs}.</span></li>`,
      est.length && `<li>${Ico('alerta')}<span>Todavía con <b>montos estimados</b>: ${esc([...new Set(est.map(r => low(r.g)))].join(' y '))}. El resultado puede cambiar.</span></li>`
    ].filter(Boolean).slice(0, 3).join('');

    const tile = (n, l, d) => `<div class="tile"><div class="n">${n}</div><div class="l">${l}</div><div class="d">${d || ''}</div></div>`;
    const meta = (v, t, good, f) => t == null || t === '' ? '' : ` · meta ${f(t)} <span class="${(v - t) * good >= 0 ? 'e-up' : 'e-dn'}">${(v - t) * good >= 0 ? 'cumple' : 'no cumple'}</span>`;
    const T = D.metas || {}, one = st.mode === 'mes';
    const tiles = `<div class="tiles e-tiles">
      ${tile(mm(C.ing), 'Ingresos', (B ? chg(C.ing, B.ing) + ' vs ' + (P ? 'mes anterior' : 'año anterior') : '') + (one ? meta(C.ing, T.ingresos, 1, mm) : ''))}
      ${tile(pct(div(C.mar, C.ing)), 'Margen operacional', mm(C.mar) + meta(div(C.mar, C.ing), T.margen, 1, pct))}
      ${tile(pct(div(C.gav, C.ing)), 'Gastos adm. y ventas', mm(C.gav) + meta(div(C.gav, C.ing), T.gav, -1, pct))}
      ${tile(`<span class="${C.res < 0 ? 'e-neg' : ''}">${mm(C.res)}</span>`, 'Resultado operacional', pct(div(C.res, C.ing)) + ' de los ingresos' + meta(div(C.res, C.ing), T.resultado, 1, pct))}
      ${C.dep ? tile(mm(C.ebitda), 'EBITDA', pct(div(C.ebitda, C.ing)) + ' de los ingresos') : tile(mm(C.be), 'Punto de equilibrio', one ? 'Ingreso mensual que cubre todo' : 'Ingreso que cubre todo el período')}
    </div>`;

    /* Cascada */
    const steps = [['Ingresos', C.ing, 'tot'], ...groups(D, 'cos').map(g => [g, -(C.g['cos|' + g] || 0)]), ['Margen operacional', C.mar, 'tot'], ...groups(D, 'gav').map(g => [g, -(C.g['gav|' + g] || 0)]), ['Resultado', C.res, 'tot']].filter(s => s[2] || Math.abs(s[1]) > 0.5);
    let run = 0; const wf = steps.map(([l, v, t]) => { const a = t ? 0 : run, b = t ? v : run + v; run = b; return { l, v, t, a, b }; });
    const hi = Math.max(1, ...wf.map(s => Math.max(s.a, s.b))), lo = Math.min(0, ...wf.map(s => Math.min(s.a, s.b))), X = v => (v - lo) / (hi - lo) * 100;
    const cascade = `<div class="e-wf">${wf.map(s => `<div class="e-row ${s.t ? 'tot' : ''}"><span class="e-l">${esc(s.l)}</span><span class="e-tr"><i class="${s.t ? s.b < 0 ? 'neg' : 'tot' : 'dn'}" style="left:${X(Math.min(s.a, s.b))}%;width:${Math.max(.3, X(Math.max(s.a, s.b)) - X(Math.min(s.a, s.b)))}%"></i></span><span class="e-v">${mm(s.v)}</span><span class="e-p">${pct(div(Math.abs(s.v), C.ing), 0)}</span></div>`).join('')}</div>`;

    /* Evolución: hasta 13 meses, para ver el mismo mes del año anterior */
    const from = Math.max(0, i - 12), ev = D.months.slice(from, i + 1).map((m, k) => ({ m, j: from + k, s: sums(D, [from + k]) }));
    const W = 1000, H = 270, top = Math.max(1, ...ev.map(e => Math.max(e.s.ing, e.s.cos + e.s.gav))) * 1.06, bot = Math.min(0, ...ev.map(e => e.s.res)) * 1.15, y = v => H - (v - bot) / (top - bot) * H, cw = W / ev.length, bw = Math.min(24, cw * .32);
    const step = [1e5, 2e5, 5e5, 1e6, 2e6, 5e6, 1e7, 2e7, 5e7, 1e8, 2e8, 5e8, 1e9].find(s => (top - bot) / s <= 5) || 2e9, ticks = []; for (let v = Math.ceil(bot / step) * step; v <= top; v += step) ticks.push(v);
    const chart = `<div class="e-chart"><div class="e-ys">${ticks.map(v => `<span style="top:${y(v) / H * 100}%">${v ? (v / 1e6).toLocaleString('es-CL') + ' M' : '0'}</span>`).join('')}</div>
      <div class="e-plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        ${ticks.map(v => `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="${v ? 'gr' : 'ze'}"/>`).join('')}
        ${ev.map((e, k) => { const x = k * cw + cw / 2; return `<rect class="a" x="${x - bw - 1}" y="${y(e.s.ing)}" width="${bw}" height="${y(0) - y(e.s.ing)}"/><rect class="b" x="${x + 1}" y="${y(e.s.cos)}" width="${bw}" height="${y(0) - y(e.s.cos)}"/><rect class="c" x="${x + 1}" y="${y(e.s.cos + e.s.gav)}" width="${bw}" height="${Math.max(0, y(e.s.cos) - y(e.s.cos + e.s.gav) - 1)}"/>`; }).join('')}
        <polyline class="ln" points="${ev.map((e, k) => `${k * cw + cw / 2},${y(e.s.res)}`).join(' ')}"/></svg>
        <div class="e-hit">${ev.map(e => `<button data-i="${e.j}" class="${e.j === i ? 'sel' : ''}" aria-label="${MES[e.m.m - 1]} ${e.m.y}: ingresos ${mm(e.s.ing)}, resultado ${mm(e.s.res)}"></button>`).join('')}</div></div>
      <div class="e-xs">${ev.map((e, k) => `<span class="${e.j === i ? 'sel' : ''}">${MES[e.m.m - 1].slice(0, 3)}${!k || e.m.m === 1 ? `<small>${e.m.y}</small>` : ''}</span>`).join('')}</div>
      <div class="d-leg"><span><i class="a"></i>Ingresos</span><span><i class="b"></i>Costos directos</span><span><i class="c"></i>Gastos adm. y ventas</span><span><i class="l"></i>Resultado</span></div></div>`;

    /* Listas */
    const list = (rows, tot, good) => { const mx = Math.max(1, ...rows.map(r => r.v)); return `<table class="d-t e-list"><tr><th></th><th class="r">Monto</th><th class="r">Peso</th>${B ? '<th class="r">Variación</th>' : ''}</tr>${rows.filter(r => r.v > 0.5 || Math.abs(r.d) > 0.5).map(r => `<tr><td>${esc(r.g)}<div class="e-mini"><i style="width:${r.v / mx * 100}%"></i></div></td><td class="r">${mm(r.v)}</td><td class="r">${pct(div(r.v, tot), 0)}</td>${B ? `<td class="r">${r.v - r.d > 0.5 ? chg(r.v, r.v - r.d, good) : 'nuevo'}</td>` : ''}</tr>`).join('')}</table>`; };
    const spend = all.map(([s, g]) => ({ g, v: C.g[s + '|' + g] || 0, d: B ? (C.g[s + '|' + g] || 0) - (B.g[s + '|' + g] || 0) : 0 })).sort((a, b) => b.v - a.v);

    /* Estado de resultados completo */
    const val = (r, ix) => ix ? ix.reduce((a, j) => a + (r.v[j] || 0), 0) : null;
    const blocks = [['ing', 'Ingresos operacionales', 'ing'], ['cos', 'Costos directos', 'cos'], [null, 'Margen operacional', 'mar'], ['gav', 'Gastos adm. y ventas', 'gav'], [null, 'Resultado operacional', 'res'], ...(C.dep ? [[null, 'EBITDA', 'ebitda']] : [])];
    const yI = D.months.map((x, j) => x.y === M.y && j <= i ? j : -1).filter(j => j >= 0), yS = sums(D, yI);
    const body = (cells, wide) => blocks.map(([sec, label, k]) => `<tr class="e-t">${cells(label, null, k)}</tr>` + (sec ? groups(D, sec).map(g => {
      const key = sec + '|' + g, rs = D.rows.filter(r => r.sec === sec && r.g === g && r.v.some(Boolean)), op = st.open[key];
      if (!rs.length) return '';
      return `<tr class="e-g">${cells(`<button data-g="${esc(key)}" aria-expanded="${!!op}"><i>${Ico('abajo')}</i>${esc(g)}</button>`, null, 'g', key)}</tr>` + (op ? rs.map(r => `<tr class="e-a">${cells(esc(r.n), r)}</tr>`).join('') : '');
    }).join('') : '')).join('');
    const get = (S, k, key) => !S ? null : k === 'g' ? S.g[key] || 0 : S[k];
    const comp = () => `<table class="e-tab"><thead><tr><th>Cuenta</th><th>${esc(one ? name : 'Acumulado')}</th><th>% ing.</th>${P ? '<th>Mes anterior</th><th>Variación $</th><th>Var. %</th>' : ''}${Y ? '<th>Año anterior</th>' : ''}${one ? `<th>Acumulado ${M.y}</th><th>% ing.</th>` : ''}</tr></thead><tbody>
      ${body((label, r, k, key) => {
        const v = r ? val(r, R.cur) : get(C, k, key), p = r ? val(r, R.prev) : get(P, k, key), ya = r ? val(r, R.year) : get(Y, k, key), ac = r ? val(r, yI) : get(yS, k, key), sec = r ? r.sec : k === 'g' ? key.split('|')[0] : k, good = sec === 'cos' || sec === 'gav' ? -1 : 1, d = p == null ? null : v - p, c = d == null || Math.abs(d) < .5 ? '' : d * good > 0 ? 'e-up' : 'e-dn';
        return `<th scope="row">${label}${r && R.cur.some(j => r.f[j] === 2 && r.v[j]) ? ' <em>estimado</em>' : ''}</th><td>${num(v)}</td><td>${pct(div(v, C.ing))}</td>${P ? `<td>${num(p)}</td><td class="${c}">${num(d)}</td><td class="${c}">${p ? pct(d / Math.abs(p)) : ''}</td>` : ''}${Y ? `<td>${num(ya)}</td>` : ''}${one ? `<td>${num(ac)}</td><td>${pct(div(ac, yS.ing))}</td>` : ''}`;
      })}</tbody></table>`;
    const cols = D.months.map((x, j) => x.y === M.y ? j : -1).filter(j => j >= 0), mS = cols.map(j => sums(D, [j])), tS = sums(D, cols);
    const monthly = () => `<table class="e-tab e-wide"><thead><tr><th>Cuenta</th>${cols.map(j => `<th class="${j === i ? 'sel' : ''}">${MES[D.months[j].m - 1].slice(0, 3)}</th>`).join('')}<th>Total ${M.y}</th></tr></thead><tbody>
      ${body((label, r, k, key) => `<th scope="row">${label}</th>${cols.map((j, n) => { const v = r ? r.v[j] || 0 : get(mS[n], k, key), can = r && opts.admin && !r.f[j]; return `<td class="${j === i ? 'sel' : ''} ${r && r.f[j] === 2 && r.v[j] ? 'est' : ''}">${can ? `<button data-r="${r.r}" data-j="${j}" title="Editar">${num(v)}</button>` : num(v)}</td>`; }).join('')}<td>${num(r ? val(r, cols) : get(tS, k, key))}</td>`)}</tbody></table>`;

    el.innerHTML = `<div class="res e-res">
      <div class="e-bar"><h2>${esc(per.charAt(0).toUpperCase() + per.slice(1))}</h2><div class="nv"><button data-mv="-1" aria-label="Mes anterior" ${i ? '' : 'disabled'}>${Ico('izq')}</button><button data-mv="1" aria-label="Mes siguiente" ${i < last ? '' : 'disabled'}>${Ico('der')}</button></div>
        <div class="seg"><button data-mode="mes" class="${one ? 'on' : ''}">Mes</button><button data-mode="ano" class="${one ? '' : 'on'}">Acumulado del año</button></div></div>
      ${!one && yFirst > 1 ? `<p class="muted e-note">Los datos de ${M.y} comienzan en ${MES[D.months[first].m - 1]}.</p>` : ''}
      <section class="d-read"><div class="d-say">${say}</div><div class="d-next"><h2>Qué mirar</h2><ul>${next}</ul></div></section>
      ${tiles}
      <div class="d-sec"><div class="d-h"><h2>De los ingresos al resultado</h2><p>Cuánto queda después de cada costo, y su peso sobre los ingresos</p></div>${cascade}</div>
      <div class="d-sec"><div class="d-h"><h2>Evolución mensual</h2><p>Toca un mes para verlo</p></div>${chart}</div>
      <div class="d-two d-sec"><div><div class="d-h"><h2>Ingresos por línea</h2></div>${list(mix, C.ing, 1)}</div><div><div class="d-h"><h2>En qué se gasta</h2><p>Peso sobre los ingresos</p></div>${list(spend, C.ing, -1)}</div></div>
      <div class="d-sec"><div class="d-h"><h2>Estado de resultados</h2><div class="d-act"><button class="pl-ghost" data-all>${Object.values(st.open).some(Boolean) ? 'Cerrar cuentas' : 'Ver todas las cuentas'}</button><button class="pl-ghost" data-csv>${Ico('descargar')}Descargar</button><div class="seg"><button data-tab="comp" class="${st.tab === 'comp' ? 'on' : ''}">Comparado</button><button data-tab="mes" class="${st.tab === 'mes' ? 'on' : ''}">Mes a mes</button></div></div></div>
        <div class="pl-tw">${st.tab === 'comp' ? comp() : monthly()}</div>
        <p class="muted e-note">Montos en pesos.${st.tab === 'comp' ? ' Verde: la variación mejora el resultado. Rojo: lo empeora.' : opts.admin ? ' Abre un grupo y toca un monto para corregirlo: también cambia en la planilla. Los que no se pueden tocar son fórmulas.' : ''}${C.dep ? '' : ' Sin depreciación registrada, el EBITDA es igual al resultado operacional.'}</p></div>
    </div>`;

    const again = () => { const s = el.closest('.main'), t = s && s.scrollTop; mount(el, D, st, opts); if (s) s.scrollTop = t; };
    const tip = (() => { let t; return { on(e, h) { t ||= Object.assign(document.createElement('div'), { className: 'd-tip' }); t.innerHTML = h; el.append(t); t.style.left = Math.min(innerWidth - 230, e.clientX + 14) + 'px'; t.style.top = Math.max(8, e.clientY - 96) + 'px'; }, off() { t?.remove(); } }; })();
    el.querySelectorAll('.e-hit button').forEach(b => {
      const e0 = ev.find(e => e.j === +b.dataset.i), s = e0.s;
      b.onpointermove = e => tip.on(e, `<b>${MES[e0.m.m - 1]} ${e0.m.y}</b>${[['Ingresos', s.ing], ['Costos directos', s.cos], ['Gastos', s.gav], ['Resultado', s.res]].map(([l, v]) => `<div><span>${l}</span><span>${mm(v)}</span></div>`).join('')}`);
      b.onpointerleave = tip.off;
    });
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.mv) st.i = Math.min(last, Math.max(0, i + +d.mv)); else if (d.i) st.i = +d.i; else if (d.mode) st.mode = d.mode; else if (d.tab) st.tab = d.tab;
      else if (d.g) st.open[d.g] = !st.open[d.g];
      else if ('all' in d) { const on = !Object.values(st.open).some(Boolean); st.open = {}; if (on) D.rows.forEach(r => { st.open[r.sec + '|' + r.g] = true; }); }
      else if ('csv' in d) return csv(D, opts.clientName);
      else if (d.r) return cell(b, D.rows.find(r => r.r === +d.r), +d.j);
      else return;
      again();
    };
    function cell(b, r, j) {
      const old = r.v[j] || 0, inp = document.createElement('input'); inp.className = 'e-in'; inp.inputMode = 'numeric'; inp.value = old ? Math.round(old) : ''; inp.setAttribute('aria-label', `${r.n}, ${MES[D.months[j].m - 1]}`);
      b.replaceWith(inp); inp.focus(); inp.select(); let done = false;
      const end = async ok => {
        if (done) return; done = true;
        const raw = inp.value.replace(/[$.\s]/g, ''), v = raw === '' ? 0 : Number(raw);
        if (!ok || v === old || (Math.round(old) === v)) return again();
        if (!Number.isFinite(v)) { opts.toast('Escribe solo números', true); return again(); }
        inp.disabled = true;
        const x = await opts.save({ r: r.r, n: r.n, y: D.months[j].y, m: D.months[j].m, v, base: old });
        if (x) { r.v[j] = v; opts.toast('Guardado en la planilla'); }
        again();
      };
      inp.onkeydown = e => { if (e.key === 'Enter') end(true); if (e.key === 'Escape') { e.stopPropagation(); end(false); } }; inp.onblur = () => end(true);
    }
  }

  function csv(D, name) {
    const H = { ing: 'Ingresos', cos: 'Costos directos', gav: 'Gastos adm. y ventas' }, q = s => /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    const out = [['Sección', 'Grupo', 'Cuenta', ...D.months.map(m => `${String(m.m).padStart(2, '0')}-${m.y}`)], ...D.rows.map(r => [H[r.sec], r.g, r.n, ...r.v.map(v => Math.round(v || 0))])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + out.map(r => r.map(x => q(String(x))).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = `Estado de resultados ${name}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* Cifras inventadas para probar en localhost con ?mock=1 */
  function demo() {
    const months = [...[10, 11, 12].map(m => ({ y: 2025, m })), ...[...Array(12)].map((_, k) => ({ y: 2026, m: k + 1 }))], row = (r, sec, n, g, a, b, est) => ({ r, sec, n, g, v: months.map((_, k) => k === 14 ? 0 : Math.round((a + b * k) * (1 + ((k * 7 + r) % 5 - 2) / 40) / 1000) * 1000), f: months.map((_, k) => est && k === 13 ? 2 : 0) });
    return { months, metas: { margen: .4 }, url: '', rows: [row(4, 'ing', 'Consultas demo', 'Consultas', 5e6, 1e6), row(5, 'ing', 'Exámenes demo', 'Exámenes', 1e6, 9e5), row(6, 'ing', 'Laboratorio demo', 'Laboratorio', 5e5, 4e5), row(7, 'ing', 'Kinesiología demo', 'Kinesiología', 8e5, 5e4), row(23, 'cos', 'Participación demo', 'Participación médica', 4e6, 1.1e6, true), row(24, 'cos', 'Insumos demo', 'Insumos y otros', 6e5, 5e4), row(33, 'gav', 'Sueldos demo', 'Personal', 5e6, 3e5), row(34, 'gav', 'Capacitación demo', 'Personal', 1e5, 1e4), row(37, 'gav', 'Arriendo demo', 'Local y servicios', 2e6, 3e4), row(61, 'gav', 'Publicidad demo', 'Comercial y comisiones', 3e5, 4e4)] };
  }
  global.Eerr = { mount, sums, closed, demo };
})(window);
