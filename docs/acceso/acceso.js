/* Entrada del portal: primero quién eres (Founder o Cliente), después a qué vas (Marketing o Comercial). */
(() => {
  const $ = id => document.getElementById(id), q = new URLSearchParams(location.search);
  const duo = $('duo'), DAY = 864e5, esc = Cal.esc;
  const REPO = 'https://api.github.com/repos/benjaminrqm/organizador-data/contents/organizador.json';
  const wait = (t, el) => { const s = t.wait(); if (s) el.textContent = `Demasiados intentos. Prueba de nuevo en ${s > 90 ? Math.ceil(s / 60) + ' minutos' : s + ' segundos'}.`; return s; };
  const eye = f => f.querySelectorAll('.pw button').forEach(b => b.onclick = () => { const i = b.previousElementSibling, on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.setAttribute('aria-pressed', on); });
  const pwField = (name, label, auto, extra = '') => `<label class="f"><span>${label}</span><span class="pw" style="display:block"><input type="password" name="${name}" autocomplete="${auto}" required><button type="button" aria-label="Mostrar u ocultar" aria-pressed="false">${Ico('ojo')}</button></span>${extra}</label>`;

  function side(s) {
    duo.dataset.side = s; duo.dataset.step = s ? 'entrar' : 'quien';
    $('pickF').hidden = s === 'founder'; $('pickC').hidden = s === 'cliente';
    $('bodyF').hidden = s !== 'founder'; $('bodyC').hidden = s !== 'cliente';
  }

  /* ---- Cliente ---- */
  async function client() {
    const known = Clients.slug(q.get('c') || localStorage.getItem('cg-portal-last') || '');
    if (known) {
      await Secure.migrate('cg-portal-' + known, 'legacy-' + known, { ttl: 30 * DAY });     // claves que antes quedaban en texto plano
      const s = await Secure.get('portal-' + known); if (s) return areas({ who: s.name, slug: known });
      const old = await Secure.get('legacy-' + known);
      if (old) { try { const d = await load(known, old); await remember(known, old, d, true); Secure.del('legacy-' + known); return areas({ who: d.client.name, slug: known }); } catch { Secure.del('legacy-' + known); } }
    }
    side('cliente');
    const nice = known && q.get('c') ? known.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ') : '';
    $('bodyC').innerHTML = `<form autocomplete="on"><h1 class="g">Cliente</h1><p>Entra con el nombre de tu marca y la contraseña que te enviamos.</p>
      <label class="f"><span>Marca</span><input name="user" autocomplete="username" autocapitalize="words" spellcheck="false" required value="${esc(nice)}"></label>
      ${pwField('pass', 'Contraseña', 'current-password')}
      <label class="chk"><input type="checkbox" name="remember"> Recordar en este dispositivo por 30 días</label>
      <div class="err" role="alert"></div><button class="btn">Entrar</button>
      <div class="more"><a class="link" href="mailto:creatorgrowth@cgchile.com?subject=Acceso%20al%20portal">Pedir mi contraseña</a></div></form>`;
    const f = $('bodyC').querySelector('form'), err = f.querySelector('.err'); eye(f);
    (nice ? f.elements.pass : f.elements.user).focus();
    f.onsubmit = async e => {
      e.preventDefault();
      const slug = Clients.slug(f.elements.user.value), t = Secure.throttle('c-' + slug), b = f.querySelector('.btn');
      if (wait(t, err)) return;
      // Acepta la clave aunque se pegue el mensaje completo ("Contraseña: …") o con espacios
      const pass = f.elements.pass.value.replace(/^[\s\S]*contraseña:\s*/i, '').trim();
      b.disabled = true; b.textContent = 'Abriendo…'; err.textContent = '';
      try {
        const d = await load(slug, pass); t.ok();
        await remember(slug, pass, d, f.elements.remember.checked);
        areas({ who: d.client.name, slug });
      } catch (x) {
        if (x instanceof TypeError) err.textContent = 'No hay conexión. Revisa tu internet y prueba de nuevo.';
        else { t.fail(); if (!wait(t, err)) err.textContent = 'La marca o la contraseña no coinciden. Revisa ambas y prueba de nuevo.'; }
        b.disabled = false; b.textContent = 'Entrar';
      }
    };
  }
  async function load(slug, pass) {
    const r = await fetch(`../c/${encodeURIComponent(slug)}.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('no existe');
    return Cal.decrypt(pass, await r.json());
  }
  async function remember(slug, pass, d, keep) {
    await Secure.put('portal-' + slug, { pass, name: d.client.name }, { ttl: keep ? 30 * DAY : DAY / 2, session: !keep });
    localStorage.setItem('cg-portal-last', slug);
  }

  /* ---- Founder ---- */
  const strong = (inp, box) => { const p = () => { box.dataset.l = inp.value ? Secure.strength(inp.value).level : ''; }; inp.addEventListener('input', p); p(); };
  async function founder() {
    if (await Secure.vault.session()) return done();
    side('founder');
    const V = Secure.vault.exists(), legacy = localStorage.getItem('cg-gh-token'), box = $('bodyF');
    const meter = '<span class="meter"><i></i><i></i><i></i></span><small>Mínimo 10 caracteres. Una frase de varias palabras es fácil de recordar y difícil de adivinar.</small>';
    box.innerHTML = V
      ? `<form><h1>Founder</h1><p>Tu sesión se cierra sola tras 30 minutos sin uso.</p>${pwField('pass', 'Contraseña', 'current-password')}<div class="err" role="alert"></div><button class="btn">Entrar</button><div class="more"><button type="button" class="link" id="forgot">Olvidé mi contraseña</button></div></form>`
      : `<form><h1>Founder</h1><p>${legacy ? 'Este equipo ya está conectado a tu GitHub. Crea una contraseña y tu acceso queda cifrado con ella.' : 'Primera vez en este equipo. Conecta tu GitHub y crea una contraseña para este dispositivo.'}</p>
        ${legacy ? '' : pwField('token', 'Token de GitHub', 'off', '<small>Con acceso solo a <b>organizador-data</b> y <b>cgchile</b>, permiso Contents de lectura y escritura. <a class="link" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">Crear token</a></small>')}
        ${pwField('pass', 'Crea tu contraseña', 'new-password', meter)}<div class="err" role="alert"></div><button class="btn">${legacy ? 'Proteger y entrar' : 'Conectar y entrar'}</button></form>`;
    const f = box.querySelector('form'), err = f.querySelector('.err'), b = f.querySelector('.btn'), txt = b.textContent; eye(f);
    if (!V) strong(f.elements.pass, f.querySelector('.meter'));
    f.querySelector('input').focus();
    const fg = $('forgot'); if (fg) fg.onclick = () => { if (confirm('Se borrará el acceso guardado en este equipo y tendrás que pegar un token de GitHub de nuevo. Tus datos no se pierden. ¿Continuar?')) Secure.vault.destroy().then(() => founder()); };
    f.onsubmit = async e => {
      e.preventDefault(); const t = Secure.throttle('founder'); if (wait(t, err)) return;
      const pass = f.elements.pass.value; b.disabled = true; b.textContent = 'Abriendo…'; err.textContent = '';
      try {
        if (V) { await Secure.vault.unlock(pass); t.ok(); return done(); }
        if (!Secure.strength(pass).level) throw Error('weak');
        // Al pegar desde Notas o un mensaje pueden colarse espacios, saltos de línea o caracteres invisibles
        const token = (legacy || f.elements.token.value).replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, '');
        if (!legacy && !/^(github_pat_|gh[a-z]_)\w{20,}$/.test(token)) throw Error('formato');
        const r = await fetch(REPO, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' }, cache: 'no-store' });
        if (!r.ok && r.status !== 404) throw Error({ 401: 'invalido', 403: 'permiso' }[r.status] || 'net');
        if (r.status === 404 && !legacy) throw Error('repo');
        await Secure.vault.create(pass, { token }); localStorage.removeItem('cg-gh-token'); done();
      } catch (x) {
        if (V) { t.fail(); if (!wait(t, err)) err.textContent = 'Contraseña incorrecta.'; }
        else err.textContent = { weak: 'Usa una contraseña más larga: al menos 10 caracteres.', formato: 'Eso no parece el código completo. Empieza con github_pat_ y es largo; no es el nombre del token.',
          invalido: 'GitHub no reconoce ese código: está incompleto, venció o lo regeneraste después. Regenera el token y copia el nuevo.',
          repo: 'El código es válido, pero no puede ver organizador-data. En GitHub, abre el token y agrega ese repositorio y cgchile.',
          permiso: 'El código es válido, pero le falta permiso. En GitHub, pon «Contenido» en Lectura y escritura.' }[x.message] || 'No se pudo conectar con GitHub. Revisa tu internet y prueba de nuevo.';
        b.disabled = false; b.textContent = txt;
      }
    };
  }
  const done = () => q.get('volver') === 'organizador' ? location.replace('../organizador/') : areas({ founder: true, who: 'Benjamín Riquelme' });

  /* ---- Segundo paso: a qué área vas ---- */
  function areas({ who, slug, founder: F }) {
    duo.dataset.step = 'area'; duo.dataset.side = '';
    const m = Clients.mock ? '&mock=1' : '';
    const url = a => F ? `../founder/${Clients.mock ? '?mock=1' : ''}#${a}` : `../cliente/?c=${encodeURIComponent(slug)}${m}#${a}`;
    const com = F || Clients.comercial(slug);
    const half = (id, ico, t, d, href, cls = '') => { $(id).innerHTML = `<a class="half__pick" ${href ? `href="${esc(href)}"` : 'aria-disabled="true"'}>${Ico(ico)}<span class="half__t ${cls}">${t}</span><span class="half__d">${d}</span></a>`; $(id).setAttribute('aria-label', t); };
    half('halfA', 'marketing', 'Marketing', F ? 'Resultados de cada marca, metas y contenido.' : 'Resultados, calendario de contenidos, plan e ideas.', url('marketing'));
    half('halfB', 'comercial', 'Comercial', com ? (F ? 'Los pipelines que gestionas con tus clientes.' : 'Oportunidades, bitácora y metas de tu equipo.') : 'Tu marca aún no tiene activa el área comercial. Escríbenos y la sumamos.', com && url('comercial'), 'g');
    let w = document.querySelector('.duo__who'); if (!w) { w = document.createElement('div'); w.className = 'duo__who'; duo.append(w); }
    w.innerHTML = `<b>${esc(who)}</b><button class="link" type="button">Cambiar de cuenta</button>`;
    w.querySelector('button').onclick = () => { if (F) Secure.vault.lock(); else { Secure.del('portal-' + slug); localStorage.removeItem('cg-portal-last'); } location.href = location.pathname; };
    document.title = `${who} — Creator Growth`;
  }

  $('pickF').onclick = founder; $('pickC').onclick = client;
  if (q.get('lado') === 'founder') founder(); else if (q.get('lado') === 'cliente' || q.get('c')) client();
})();
