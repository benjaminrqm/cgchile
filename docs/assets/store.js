/* Datos del founder: el repositorio privado organizador-data es la fuente de verdad.
   Solo funciona con la bóveda abierta (ver secure.js). Publicar cifra los datos de una marca con la clave de su portal. */
(function (global) {
  const GH = 'https://api.github.com/repos/benjaminrqm/', DATA = GH + 'organizador-data/contents/organizador.json', SITE = GH + 'cgchile/contents/';
  const fail = (m, x) => Object.assign(new Error(m), x);
  const to64 = s => { const b = new TextEncoder().encode(s); let o = ''; for (let i = 0; i < b.length; i += 0x8000) o += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(o); };
  const from64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
  async function gh(url, method = 'GET', body) {
    const s = await Secure.vault.session(); if (!s?.token) throw fail('auth', { auth: true });
    const r = await fetch(url + (method === 'GET' ? '?ref=main' : ''), { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + s.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body: body && JSON.stringify(body) });
    if (r.status === 401 || r.status === 403) throw fail('auth', { auth: true });
    return r;
  }
  const norm = d => { ['clients', 'tasks', 'posts', 'plans', 'monthly'].forEach(k => d[k] ||= []); d.settings ||= {}; return d; };
  const Store = {
    db: null, sha: null, norm, to64, from64, gh,
    async load() {
      const r = await gh(DATA); if (!r.ok) throw fail('read ' + r.status);
      const f = await r.json(); Store.sha = f.sha; Store.db = norm(JSON.parse(from64(f.content))); return Store.db;
    },
    /* Cambia los datos sobre la última versión. Si otro equipo guardó antes, relee y vuelve a aplicar el cambio. */
    async update(change, message) {
      for (let i = 0; i < 4; i++) {
        await Store.load(); change(Store.db);
        const r = await gh(DATA, 'PUT', { message, branch: 'main', sha: Store.sha, content: to64(JSON.stringify(Store.db, null, 1)) });
        if (r.ok) { Store.sha = (await r.json()).content.sha; return Store.db; }
        if (r.status !== 409 && r.status !== 422) throw fail(r.status === 404 ? 'auth' : 'put ' + r.status, { auth: r.status === 404 });
      }
      throw fail('conflicto');
    },
    // Lo que ve la marca: nunca incluye notas internas, claves ni datos de otras marcas
    async payload(db, c) {
      const sl = c.portal.slug, key = (cfg, what) => cfg?.url ? Cal.hmacHex(cfg.secret, what + ':' + sl).then(k => ({ url: cfg.url, key: k })) : null;
      return { client: { name: c.name, color: c.color, slug: sl, rubro: c.rubro }, publishedAt: new Date().toISOString(),
        posts: db.posts.filter(p => p.client === c.id).map(({ notes, ...p }) => p),
        plans: db.plans.filter(p => p.client === c.id).map(({ id, month, title, body }) => ({ id, month, title, body })),
        monthly: (db.monthly || []).filter(m => m.client === c.id).map(({ client, ...m }) => m),
        ideas: await key(db.settings.ideas, 'client'), meta: await key(db.settings.meta, 'meta') };
    },
    async publish(id, newPass) {
      const c = Store.db.clients.find(x => x.id === id), pass = newPass || c.portal?.password; if (!pass) throw fail('sin clave');
      const box = await Cal.encrypt(pass, await Store.payload(Store.db, c)), path = `${SITE}docs/c/${c.portal.slug}.json`;
      const cur = await gh(path), sha = cur.ok ? (await cur.json()).sha : undefined;
      const r = await gh(path, 'PUT', { message: `Portal ${c.portal.slug}: actualización`, branch: 'main', content: to64(JSON.stringify(box)), ...(sha ? { sha } : {}) });
      if (!r.ok) throw fail(r.status === 404 ? 'auth' : 'put ' + r.status, { auth: r.status === 404 });
      await Store.update(db => { const x = db.clients.find(y => y.id === id); x.portal.password = pass; x.portal.publishedAt = new Date().toISOString(); }, `Portal ${c.portal.slug}: publicado`);
    }
  };
  global.Store = Store;
})(window);
