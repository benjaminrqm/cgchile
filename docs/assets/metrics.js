/* Cálculos del dashboard de marketing. Sin pantalla: solo números, para poder revisarlos por separado. */
(function (global) {
  const pad = n => String(n).padStart(2, '0');
  const mk = d => d.slice(0, 7);
  const addM = (k, n) => { const [y, m] = k.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const lastDay = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
  const sum = (a, f) => a.reduce((t, x) => t + (f(x) || 0), 0);
  const flat = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

  /* Piezas con números. Lo que llega en vivo desde Meta completa las piezas del calendario que aún no los tienen;
     las que ya traen números cargados no se tocan, para no contar dos veces. */
  function pieces(posts, live) {
    const out = posts.map(p => ({ ...p, m: p.metrics || null })), media = (live?.media || []).slice();
    const withM = new Set(out.filter(p => p.m).map(p => p.date + p.type));
    media.forEach(x => {
      const same = out.filter(p => p.date === x.date && p.type === x.type);
      const words = flat(x.caption).split(' ').slice(0, 40);
      const like = same.find(p => !p.m && !p.live && (same.length === 1 || flat(p.copy || p.title).split(' ').slice(0, 12).filter(w => w.length > 3 && words.includes(w)).length >= 3));
      if (like) { like.m = x.metrics; like.live = true; like.link = x.link; return; }
      if (withM.has(x.date + x.type) || same.some(p => p.live)) { if (same.every(p => p.m)) return; }
      out.push({ id: 'ig-' + x.id, date: x.date, time: x.time, type: x.type, code: '', title: (x.caption || 'Publicación sin texto').split('\n')[0].slice(0, 80), tag: '', status: 'publicado', copy: x.caption || '', m: x.metrics, live: true, link: x.link });
    });
    return out.filter(p => p.m && p.m.views != null);
  }

  // Suma de un grupo. La interacción solo considera piezas que la informan (algunas colaboraciones no la entregan).
  function agg(list) {
    const known = list.filter(p => p.m.interactions != null), views = sum(list, p => p.m.views), kv = sum(known, p => p.m.views);
    return { n: list.length, views, inter: sum(known, p => p.m.interactions), follows: sum(list, p => p.m.follows), shares: sum(list, p => p.m.shares), saves: sum(list, p => p.m.saves),
             rate: kv ? sum(known, p => p.m.interactions) / kv : null, typical: median(list.map(p => p.m.views)) };
  }

  /* Ventana de análisis: 1, 3 o 12 meses que terminan en "end"; 0 = todo.
     Si el último mes está a medio cargar, se compara con los mismos días del período anterior. */
  function range(ps, span, end) {
    const dates = ps.map(p => p.date).sort(), first = dates[0], last = dates[dates.length - 1];
    if (!last) return null;
    if (!span) return { span, from: first, to: last, last, partial: false, prev: null };
    const from = addM(end, 1 - span) + '-01', partial = end === mk(last) && +last.slice(8) < lastDay(end) - 2;
    const to = partial ? last : `${end}-${pad(lastDay(end))}`;
    const pe = addM(end, -span), pf = addM(pe, 1 - span) + '-01', pt = `${pe}-${pad(partial ? Math.min(+last.slice(8), lastDay(pe)) : lastDay(pe))}`;
    return { span, from, to, last, partial, prev: pf >= mk(first) + '-01' ? { from: pf, to: pt } : null };
  }
  const within = (ps, r) => r ? ps.filter(p => p.date >= r.from && p.date <= r.to) : [];
  const delta = (a, b) => b ? (a - b) / b : null;

  function byMonth(ps) {
    if (!ps.length) return [];
    const ks = ps.map(p => mk(p.date)).sort(), out = [];
    for (let k = ks[0]; k <= ks[ks.length - 1]; k = addM(k, 1)) { const l = ps.filter(p => mk(p.date) === k); out.push({ k, list: l, ...agg(l) }); }
    return out;
  }
  const group = (ps, f) => { const g = new Map(); ps.forEach(p => { const k = f(p); if (k == null || k === '') return; (g.get(k) || g.set(k, []).get(k)).push(p); }); return [...g].map(([k, l]) => ({ k, list: l, ...agg(l) })); };
  const formats = ps => group(ps, p => p.type);
  const topics = (ps, min = 3) => group(ps, p => p.tag === 'Sin texto' ? '' : p.tag).filter(t => t.n >= min).map(t => {
    // Seguidores por pieza sin contar la mejor: un solo acierto no convierte a un tema en ganador
    // y sin contar como cero a los reels que llegan de Meta, que no informan ese dato.
    const F = t.list.map(p => p.m.follows).filter(x => x != null), best = Math.max(0, ...F);
    return { ...t, fpp: F.length ? t.follows / F.length : null, steady: F.length > 1 ? (t.follows - best) / (F.length - 1) : 0 };
  });
  const weekdays = ps => [0, 1, 2, 3, 4, 5, 6].map(i => { const l = ps.filter(p => (new Date(p.date + 'T00:00').getDay() + 6) % 7 === i); return { k: i, ...agg(l) }; });

  /* Negocio: inversión y pacientes. La inversión sale de Meta si está conectado; si no, de lo que se cargó a mano. */
  function business(monthly, live, r) {
    const keys = []; if (!r) return null;
    for (let k = mk(r.from); k <= mk(r.to); k = addM(k, 1)) keys.push(k);
    const M = (monthly || []).filter(x => keys.includes(x.month)), A = (live?.ads || []).filter(x => keys.includes(x.month));
    const tot = (arr, f) => arr.some(x => x[f] != null && x[f] !== '') ? sum(arr, x => Number(x[f])) : null;
    const spend = A.length ? tot(A, 'spend') : tot(M, 'spend'), ads = A.length ? (tot(A, 'chats') || 0) + (tot(A, 'leads') || 0) : 0, chats = ads || tot(M, 'chats');   // conversaciones más formularios
    const booked = tot(M, 'booked'), attended = tot(M, 'attended'), per = (n) => spend != null && n ? spend / n : null;
    // Un costo por cita solo vale si los mismos meses tienen inversión y citas
    const okB = M.filter(x => x.booked != null && x.booked !== '').length === keys.length || keys.length === 1;
    const goal = f => M.length === keys.length && M.every(x => x[f]) ? tot(M, f) : null;      // una meta vale si está puesta en todos los meses
    return { months: M.filter(x => x.spend != null || x.booked != null || x.chats != null).length, of: keys.length, spend, chats, booked, attended, cpc: per(chats), cpb: okB ? per(booked) : null, cpa: okB ? per(attended) : null, partialBooked: !okB && booked != null, fromMeta: A.length > 0, chatsFromMeta: ads > 0, campaigns: A,
             goalViews: goal('goalViews'), goalFollows: goal('goalFollows'), goalBooked: goal('goalBooked'), note: r.span === 1 ? M[0]?.note || '' : '' };
  }

  /* Materia prima de la lectura del período: hechos con su evidencia. El texto lo arma la vista. */
  function reading(ps, r, posts, today) {
    const cur = within(ps, r), prev = within(ps, r.prev), a = agg(cur), b = r.prev && prev.length ? agg(prev) : null;
    const top = cur.slice().sort((x, y) => y.m.views - x.m.views)[0] || null, ptop = prev.slice().sort((x, y) => y.m.views - x.m.views)[0] || null;
    const yearFrom = addM(mk(r.to), -11) + '-01', year = ps.filter(p => p.date >= yearFrom && p.date <= r.to);
    const F = formats(year).filter(f => f.n >= 5).sort((x, y) => y.typical - x.typical);
    const T = topics(year, 4).sort((x, y) => y.steady - x.steady), base = year.length ? sum(year, p => p.m.follows) / year.length : 0;
    let down = 0; const ms = byMonth(ps).filter(m => m.k <= mk(r.to) && !(m.k === mk(r.last) && +r.last.slice(8) < lastDay(m.k) - 2));
    for (let i = ms.length - 1; i > 0 && ms[i].views < ms[i - 1].views; i--) down++;
    const pend = posts.filter(p => p.status === 'aprobacion' && p.date >= today).sort((x, y) => x.date.localeCompare(y.date));
    const win = T[0] && T[0].steady >= 1 && T[0].steady > 1.2 * (T[1]?.steady || 0) ? { ...T[0], base, now: cur.filter(p => p.tag === T[0].k).length } : null;
    return { cur: a, prev: b, dViews: b ? delta(a.views, b.views) : null, top, outlier: ptop && b && ptop.m.views / b.views > .4 ? ptop : null, bestFormat: F.length > 1 ? { best: F[0], worst: F[F.length - 1] } : null, win, down, pend };
  }

  global.Metrics = { pieces, agg, range, within, delta, byMonth, formats, topics, weekdays, business, reading, median, addM, mk, lastDay };
})(typeof window === 'undefined' ? globalThis : window);
