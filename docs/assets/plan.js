/* Portal cliente · Comercial · Plan de desarrollo.
   El plan vive en una planilla privada (propiedad PLAN_ID del Apps Script) y solo llega con la clave de administrador.
   Los números de la clínica salen del estado de resultados. Este archivo es público: aquí no va ningún dato real. */
(function (global) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
  const isNum = v => typeof v === 'number' && isFinite(v);
  const clp = n => !isNum(n) ? '—' : (n < -0.5 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('es-CL');
  const mm = n => !isNum(n) ? '—' : Math.abs(n) < 1e6 ? clp(n) : (n < 0 ? '-' : '') + '$' + (Math.abs(n) / 1e6).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + ' M';
  const pct = n => !isNum(n) ? '—' : (n * 100).toLocaleString('es-CL', { maximumFractionDigits: 1 }) + '%';
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fdate = s => /^\d{4}-\d{2}-\d{2}/.test(s || '') ? new Date(s.slice(0, 10) + 'T00:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }) : esc(s || '—');
  const low = s => String(s).toLowerCase(), done = r => ['hecho', 'firmado', 'vigente', 'pagada'].includes(low(r.Estado || ''));
  const tag = (s, late) => { const k = low(s || ''), c = late ? 'red' : done({ Estado: s }) ? 'green' : /curso|conversa|revisi|negocia|marcha/.test(k) ? 'yellow' : 'gray'; return `<span class="pl-al ${c}">${esc(late ? 'Vencido' : s || 'Sin estado')}</span>`; };

  /* Cifras del EERR que usa el plan. `kine` es una línea de ingresos mes a mes. */
  function figures(E) {
    if (!E) return null;
    const last = Eerr.closed(E); if (last < 0) return null;
    const m = E.months[last], C = Eerr.sums(E, [last]), all = E.months.slice(0, last + 1).map((_, i) => i), from = Math.max(0, last - 11);
    const kine = E.rows.filter(r => r.sec === 'ing' && low(r.g).startsWith('kinesio'));
    return {
      name: `${MES[m.m - 1]} de ${m.y}`, C, acum: Eerr.sums(E, all).res, desde: `${MES[E.months[0].m - 1]} de ${E.months[0].y}`,
      est: E.rows.some(r => r.f[last] === 2 && r.v[last]),
      kine: kine.length ? E.months.slice(from, last + 1).map((x, k) => ({ x, v: kine.reduce((a, r) => a + (r.v[from + k] || 0), 0), t: Eerr.sums(E, [from + k]).ing })) : []
    };
  }

  function mount(el, D, E, opts) {
    const T = k => D.hojas?.[k] || [], hoy = iso(new Date()), F = figures(E);
    const acc = T('Acciones'), acu = T('Acuerdos'), ali = T('Alianzas'), deu = T('Deudas'), met = T('Metas'), lec = T('Lectura');
    const isLate = r => !done(r) && /^\d{4}/.test(r.Fecha || '') && r.Fecha < hoy;
    const open = acc.filter(r => !done(r)).sort((a, b) => String(a.Fecha || '9').localeCompare(String(b.Fecha || '9')));
    const signed = acu.filter(done).length, saldos = deu.filter(r => isNum(r.Saldo)), cuotas = deu.filter(r => isNum(r['Cuota mensual']));
    const sum = (rows, k) => rows.reduce((a, r) => a + r[k], 0);
    const say = tema => lec.filter(r => low(r.Tema) === low(tema)).map(r => `<p>${esc(r.Texto)}</p>`).join('');
    const intro = say('Inicio');

    const tile = (n, l, d) => `<div class="tile"><div class="n">${n}</div><div class="l">${l}</div><div class="d">${d || ''}</div></div>`;
    const tiles = `<div class="tiles e-tiles">
      ${F ? tile(mm(F.C.ing), 'Ingresos del último mes', F.name) + tile(mm(F.C.be), 'Punto de equilibrio', 'Ingreso mensual que cubre todo') + tile(`<span class="${F.acum < 0 ? 'e-neg' : ''}">${mm(F.acum)}</span>`, 'Resultado acumulado', `Desde ${F.desde}`) : ''}
      ${tile(saldos.length ? mm(sum(saldos, 'Saldo')) : 'Sin datos', 'Deuda registrada', saldos.length < deu.length ? `Faltan ${deu.length - saldos.length} de ${deu.length} saldos` : `${mm(sum(cuotas, 'Cuota mensual'))} al mes en cuotas`)}
      ${tile(`${signed} de ${acu.length}`, 'Acuerdos médicos firmados', acu.length ? `${acu.filter(isLate).length} vencidos` : '')}</div>`;

    const table = (cols, rows, empty) => !rows.length ? `<p class="muted">${empty || 'Sin datos todavía.'}</p>` : `<div class="pl-tw"><table class="d-t p-t"><thead><tr>${cols.map(c => `<th class="${c[2] || ''}">${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c[2] || ''}" data-l="${esc(c[0])}">${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const two = (a, b) => r => `<b>${esc(r[a])}</b>${r[b] ? `<small>${esc(r[b])}</small>` : ''}`, txt = k => r => esc(r[k] || '—'), est = r => tag(r.Estado, isLate(r)), day = k => r => fdate(r[k]);
    const steps = (frente, cls = '') => { const rows = acc.filter(r => low(r.Frente) === low(frente)).sort((a, b) => String(a.Fecha || '9').localeCompare(String(b.Fecha || '9'))); return rows.length ? `<div class="p-steps ${cls}">${rows.map(r => `<div class="${done(r) ? 'ok' : ''}"><time>${fdate(r.Fecha)}</time><div><b>${esc(r['Acción'])}</b>${r.Detalle ? `<p>${esc(r.Detalle)}</p>` : ''}<small>${esc(r.Responsable || 'Sin responsable')}</small></div>${tag(r.Estado, isLate(r))}</div>`).join('')}</div>` : ''; };
    const sec = (id, h, p, body) => `<section class="d-sec" id="p-${id}"><div class="d-h"><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}</div>${body}</section>`;
    const val = (v, u) => v == null || v === '' ? '—' : !isNum(v) ? esc(v) : u === '$' ? mm(v) : u === '%' ? pct(v) : v.toLocaleString('es-CL');

    let kine = '';
    if (F?.kine.length) {
      const mx = Math.max(1, ...F.kine.map(k => k.v)), z = F.kine[F.kine.length - 1];
      kine = `<div class="p-bars" role="img" aria-label="Ingresos de kinesiología por mes">${F.kine.map(k => `<div><span>${(k.v / 1e6).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span><i style="height:${k.v / mx * 100}px"></i><small>${MES[k.x.m - 1].slice(0, 3)}</small></div>`).join('')}</div>
        <p class="muted e-note">Millones de pesos al mes, según el estado de resultados. En ${F.name} fue ${k100(z)} de los ingresos.</p>`;
    }
    el.innerHTML = `<div class="res e-res p-res">
      <section class="d-read"><div class="d-say">${intro || '<p>El plan todavía no tiene una lectura inicial.</p>'}</div>
        <div class="d-next"><h2>Lo próximo</h2><ul>${open.slice(0, 4).map(r => `<li>${Ico(isLate(r) ? 'alerta' : 'calendario')}<span><b>${esc(r['Acción'])}</b>, ${isLate(r) ? 'venció el ' : ''}${fdate(r.Fecha)}.</span></li>`).join('') || `<li>${Ico('listo')}<span>No quedan acciones abiertas.</span></li>`}</ul></div></section>
      ${tiles}
      ${F?.est ? `<p class="muted e-note">${F.name.charAt(0).toUpperCase() + F.name.slice(1)} todavía tiene montos estimados: el resultado puede cambiar.</p>` : ''}
      ${sec('metas', 'Metas del año', 'Propuestas para revisar', table([['Indicador', two('Indicador', 'Nota')], ['Hoy', r => val(r.Hoy, r.Unidad), 'r'], ['Junio', r => val(r.Junio, r.Unidad), 'r'], ['Diciembre', r => val(r.Diciembre, r.Unidad), 'r']], met))}
      ${sec('finanzas', 'Finanzas y deudas', '', `<div class="p-say">${say('Finanzas')}</div>${table([['Deuda', two('Deuda', 'Nota')], ['Saldo', r => isNum(r.Saldo) ? clp(r.Saldo) : '<span class="pl-al yellow">Falta</span>', 'r'], ['Cuota mensual', r => clp(r['Cuota mensual']), 'r'], ['Termina', day('Termina')], ['Quién lo confirma', txt('Responsable')]], deu)}${steps('Finanzas', 'gap')}`)}
      ${sec('kine', 'Kinesiología', '', `<div class="p-say">${say('Kinesiología')}</div>${kine}${steps('Kinesiología', 'gap')}`)}
      ${sec('acuerdos', 'Acuerdos con médicos de cabecera', '', `<div class="p-say">${say('Acuerdos')}</div>${table([['Área', two('Área', 'Nota')], ['Médico', txt('Médico')], ['Estado', est], ['Fecha meta', day('Fecha')], ['Próximo paso', txt('Próximo paso')]], acu)}${steps('Acuerdos', 'gap')}`)}
      ${sec('alianzas', 'Alianzas', '', `<div class="p-say">${say('Alianzas')}</div>${table([['Alianza', two('Alianza', 'Qué busca')], ['Estado', est], ['Fecha meta', day('Fecha')], ['Próximo paso', txt('Próximo paso')]], ali)}`)}
      ${sec('operacion', 'Operación ordenada', '', `<div class="p-say">${say('Operación')}</div>${steps('Operación')}`)}
      <p class="muted e-note">Para cambiar estados, fechas o montos, usa el botón Planilla. Los cambios aparecen aquí al presionar Actualizar.</p></div>`;
    function k100(k) { return pct(k.t ? k.v / k.t : null); }
  }

  /* Datos inventados para probar en localhost con ?mock=1 */
  function demo() {
    return { url: '', hojas: {
      Lectura: [{ Tema: 'Inicio', Texto: 'Lectura de prueba del plan.' }, { Tema: 'Finanzas', Texto: 'Texto demo de finanzas.' }, { Tema: 'Kinesiología', Texto: 'Texto demo.' }],
      Metas: [{ Indicador: 'Ingresos demo', Nota: 'Nota', Unidad: '$', Hoy: 2e7, Junio: 2.5e7, Diciembre: 3e7 }, { Indicador: 'Margen demo', Unidad: '%', Hoy: .3, Junio: .35, Diciembre: .4 }],
      Deudas: [{ Deuda: 'Crédito demo', Saldo: 5e6, 'Cuota mensual': 2e5, Termina: '2028-01-31', Responsable: 'Persona A' }, { Deuda: 'Leasing demo', Nota: 'Sin confirmar' }],
      Acuerdos: [{ 'Área': 'Área demo', 'Médico': 'Dra. Demo', Estado: 'Firmado', Fecha: '2027-01-15', 'Próximo paso': 'Archivar' }, { 'Área': 'Otra área', 'Médico': 'Dr. Demo', Estado: 'Por firmar', Fecha: '2027-02-26', 'Próximo paso': 'Reunión' }],
      Alianzas: [{ Alianza: 'Centro demo', 'Qué busca': 'Derivación', Estado: 'En conversación', Fecha: '2027-03-01', 'Próximo paso': 'Llamar' }],
      Acciones: [{ Frente: 'Finanzas', 'Acción': 'Acción vencida demo', Detalle: 'Detalle', Responsable: 'Persona A', Fecha: '2026-01-08', Estado: 'Por hacer' }, { Frente: 'Kinesiología', 'Acción': 'Acción demo', Responsable: 'Persona B', Fecha: '2027-03-31', Estado: 'En curso' }, { Frente: 'Operación', 'Acción': 'Acción hecha', Fecha: '2026-02-01', Estado: 'Hecho' }]
    } };
  }
  global.Plan = { mount, figures, demo };
})(window);
