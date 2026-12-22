/* Organizador de proyectos: Gantt, flujo y calendario de contenidos.
   Los datos viven en el repositorio privado organizador-data. */
/* ============ Datos ============ */
const STATUSES = [
  {id:'idea',   name:'Ideas'},
  {id:'todo',   name:'Por hacer'},
  {id:'doing',  name:'En proceso'},
  {id:'review', name:'Revisión'},
  {id:'done',   name:'Entregado'},
];
const PROGRESS = {idea:0, todo:0, doing:.5, review:.85, done:1};
const KEY = 'cg-organizador-v1';

function iso(d){ return d.toISOString().slice(0,10); }
function addDays(d,n){ const x=new Date(d); x.setDate(x.getDate()+n); return x; }
const T0 = new Date(); T0.setHours(0,0,0,0);
const rel = n => iso(addDays(T0,n));

// Datos de ejemplo: se reemplazan por los tuyos
const SAMPLE = {
  clients:[
    {id:'mp',  name:'Medical Plaza',   color:'#0a84ff'},
    {id:'igl', name:'Iglesia',         color:'#bf5af2'},
    {id:'cdo', name:'Casa de Oración', color:'#D9702B'},
    {id:'per', name:'Personal',        color:'#58A67F'},
  ],
  tasks:[
    {id:1, title:'Parrilla de contenidos', client:'mp',  project:'Contenido mensual', start:rel(-6), end:rel(-1), status:'done'},
    {id:2, title:'Grabación reels',        client:'mp',  project:'Contenido mensual', start:rel(-1), end:rel(3),  status:'doing'},
    {id:3, title:'Edición y publicación',  client:'mp',  project:'Contenido mensual', start:rel(3),  end:rel(10), status:'todo'},
    {id:4, title:'Afiche evento',          client:'igl', project:'Evento',            start:rel(-3), end:rel(2),  status:'review'},
    {id:5, title:'Historias semanales',    client:'igl', project:'Redes',             start:rel(0),  end:rel(14), status:'doing'},
    {id:6, title:'Carrusel versículo',     client:'cdo', project:'Redes',             start:rel(2),  end:rel(6),  status:'todo'},
    {id:7, title:'Idea de serie',          client:'cdo', project:'Redes',             start:rel(8),  end:rel(16), status:'idea'},
    {id:8, title:'Diseño portafolio web',  client:'per', project:'cgchile.com',       start:rel(-2), end:rel(12), status:'doing'},
  ]
};

/* ============ Sincronización ============
   - Copia local en localStorage para abrir al instante y funcionar sin internet.
   - Un repo privado de GitHub es la fuente de verdad entre dispositivos.
   - "version" (sha) evita pisar cambios hechos en otro dispositivo (409 = conflicto). */
// La sesión viene de la entrada (/acceso/). Sin ella no se abre nada, ni siquiera la copia local.
if (!await Secure.vault.session()) { location.replace('../acceso/?lado=founder&volver=organizador'); await new Promise(() => {}); }
// La copia local se guarda cifrada con la llave de este equipo. Antes quedaba en texto plano: se convierte y se borra.
const plain = localStorage.getItem(KEY);
if (plain) { await Secure.put('org-cache', JSON.parse(plain)); localStorage.removeItem(KEY); }
const cached = await Secure.get('org-cache');
let db = cached?.data || cached?.clients && cached || SAMPLE;   // acepta el formato antiguo
let sync = { version: cached?.version || 0, dirty: !!cached?.dirty, saving: false, timer: null, status: 'loading' };
let state = { client:'all', view:'gantt', editing:null, calMode:'month', cursor:new Date(), editingPost:null };
const norm = d => { d.clients ||= []; d.tasks ||= []; d.posts ||= []; d.plans ||= []; d.monthly ||= []; d.settings ||= {}; return d; };
norm(db);

sync.base = cached?.base || null;   // última versión que este equipo vio en el servidor
const persistLocal = () => Secure.put('org-cache', { data: db, version: sync.version, dirty: sync.dirty, base: sync.base }).catch(() => {});

// Combina por elemento (cliente / tarea) usando la última versión común ("base"):
// lo que cambiaste aquí gana; lo que cambió solo en el otro dispositivo se conserva.
function merge(base, mine, theirs){
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const out = {};
  for (const key of ['clients', 'tasks', 'posts', 'plans', 'monthly']) {
    const B = new Map((base?.[key] || []).map(x => [x.id, x]));
    const M = new Map((mine[key] || []).map(x => [x.id, x]));
    const T = new Map((theirs[key] || []).map(x => [x.id, x]));
    const result = [];
    for (const id of new Set([...T.keys(), ...M.keys()])) {
      const b = B.get(id), m = M.get(id), t = T.get(id);
      const mineChanged = !same(b, m);
      if (mineChanged) { if (m) result.push(m); }          // cambio o borrado local gana
      else if (t) result.push(t);                          // sin cambio local: lo del servidor
    }
    out[key] = result;
  }
  // Ajustes (no es lista): gana el cambio local si lo hubo
  out.settings = !same(base?.settings, mine.settings) ? mine.settings : (theirs.settings || mine.settings || {});
  return out;
}

function setSync(status){
  sync.status = status;
  const el = document.getElementById('syncStatus'); if(!el) return;
  const map = {
    loading: ['var(--text2)','Conectando…'],
    ok:      ['#58A67F','Sincronizado'],
    saving:  ['#D9702B','Guardando…'],
    offline: ['#D9702B','Sin conexión · guardado en este equipo'],
    auth:    ['var(--bad)','Sin conectar. <a href="../acceso/?lado=founder&volver=organizador">Volver a entrar</a>'],
    error:   ['var(--bad)','Error al sincronizar'],
  };
  const [c, t] = map[status];
  el.innerHTML = `<span class="dot" style="background:${c};width:8px;height:8px"></span>${t}`;
}

/* ---- Almacenamiento: un archivo JSON en un repositorio PRIVADO de GitHub ----
   La "versión" es el sha del archivo: GitHub rechaza (409) un guardado con sha viejo,
   así se detecta cuando otro dispositivo guardó antes. */
const GH = { owner:'benjaminrqm', repo:'organizador-data', path:'organizador.json', branch:'main' };
const getToken = async () => (await Secure.vault.session())?.token;

const b64encode = str => { const bytes = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
const b64decode = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));
const authErr = () => Object.assign(new Error('auth'), {auth:true});

async function gh(method, body){
  const token = await getToken(); if (!token) throw authErr();
  const url = `https://api.github.com/repos/${GH.owner}/${GH.repo}/contents/${GH.path}` + (method === 'GET' ? `?ref=${GH.branch}` : '');
  const res = await fetch(url, {
    method, cache:'no-store',
    headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 || res.status === 403) throw authErr();
  return res;
}

async function readRemote(){
  const res = await gh('GET');
  if (res.status === 404) return { version: 0, data: null };            // todavía no existe el archivo
  if (!res.ok) throw new Error('read ' + res.status);
  const f = await res.json();
  return { version: f.sha, data: JSON.parse(b64decode(f.content)) };
}

// Mismo contrato que tendría un servidor: { status: 200 | 409 | otro, body }
async function api(method, body){
  if (method === 'GET') return { status: 200, body: await readRemote() };
  const res = await gh('PUT', {
    message: `Organizador: actualización ${new Date().toISOString()}`,
    content: b64encode(JSON.stringify(body.data, null, 1)),
    branch: GH.branch,
    ...(body.version ? { sha: body.version } : {}),
  });
  if (res.ok) return { status: 200, body: { version: (await res.json()).content.sha } };
  if (res.status === 409 || res.status === 422) return { status: 409, body: await readRemote() };
  if (res.status === 404) throw authErr();                              // el token no ve el repo
  return { status: res.status, body: null };
}

function save(){
  sync.dirty = true; persistLocal();
  clearTimeout(sync.timer);
  sync.timer = setTimeout(push, 600);
  setSync('saving');
}

async function push(){
  if (sync.saving || !sync.dirty) return;
  sync.saving = true;
  try {
    const sent = JSON.stringify(db);
    const { status, body } = await api('PUT', { version: sync.version, data: db });
    if (status === 200) {
      sync.version = body.version; sync.base = JSON.parse(sent);
      if (JSON.stringify(db) === sent) sync.dirty = false;   // si hubo cambios mientras guardaba, se vuelve a enviar
      persistLocal(); setSync(sync.dirty ? 'saving' : 'ok');
      if (sync.dirty) setTimeout(push, 0);
    } else if (status === 409) {
      // Otro dispositivo guardó antes: se combinan ambos cambios y se vuelve a enviar.
      db = norm(merge(sync.base, db, body.data)); sync.version = body.version; sync.base = body.data;
      persistLocal(); render();
      toast('Se combinaron tus cambios con los de otro dispositivo.');
      sync.saving = false; return push();
    } else { setSync('error'); }
  } catch (e) {
    setSync(e.auth ? 'auth' : 'offline');
  } finally { sync.saving = false; }
}

async function pull(){
  if (sync.dirty) return push();          // primero subir lo pendiente
  try {
    const { status, body } = await api('GET');
    if (status !== 200) return setSync('error');
    if (body.version === 0) {             // servidor vacío: se sube lo que hay en este equipo
      sync.dirty = true; return push();
    }
    if (body.version !== sync.version) { db = norm(body.data); sync.version = body.version; sync.base = body.data; persistLocal(); render(); }
    else if (!sync.base) { sync.base = body.data; persistLocal(); }
    setSync('ok');
  } catch (e) { setSync(e.auth ? 'auth' : 'offline'); }
}

function toast(msg){
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 5000);
}

window.addEventListener('online', pull);
document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
setInterval(() => { if (!document.hidden) pull(); }, 30000);

const clientById = id => db.clients.find(c=>c.id===id) || {name:'—', color:'#7A776F'};
const visibleTasks = () => db.tasks.filter(t => state.client==='all' || t.client===state.client);
const fmt = s => new Date(s+'T00:00').toLocaleDateString('es-CL',{day:'numeric',month:'short'});
const esc = s => String(s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ============ Sidebar ============ */
function renderSide(){
  const list = document.getElementById('clientList');
  list.innerHTML = db.clients.map(c => {
    const n = db.tasks.filter(t=>t.client===c.id && t.status!=='done').length;
    return `<button class="nav ${state.client===c.id?'on':''}" data-client="${esc(c.id)}">
      <span class="dot" style="background:${Cal.color(c.color)}"></span><span class="name">${esc(c.name)}</span><span class="n">${n||''}</span></button>`;
  }).join('');
  document.querySelector('[data-client="all"]').classList.toggle('on', state.client==='all');
  document.getElementById('count-all').textContent = db.tasks.filter(t=>t.status!=='done').length || '';
  const vt = visibleTasks();
  const late = vt.filter(t=>t.status!=='done' && t.end < iso(T0)).length;
  const week = vt.filter(t=>t.status!=='done' && t.end >= iso(T0) && t.end <= rel(7)).length;
  document.getElementById('stats').innerHTML =
    `<div>${vt.filter(t=>t.status==='doing').length} en proceso</div>
     <div>${week} entregas esta semana</div>
     <div style="color:${late?'var(--bad)':'inherit'}">${late} atrasadas</div>`;
  document.getElementById('viewTitle').textContent = state.client==='all' ? 'Todo' : clientById(state.client).name;
}

/* ============ Gantt ============ */
function renderGantt(){
  const tasks = visibleTasks();
  if(!tasks.length) return `<div class="empty">Sin tareas todavía. Crea la primera con «Nueva tarea».</div>`;
  const min = new Date(Math.min(...tasks.map(t=>+new Date(t.start+'T00:00')), +addDays(T0,-7)));
  const max = new Date(Math.max(...tasks.map(t=>+new Date(t.end+'T00:00')), +addDays(T0,21)));
  const start = addDays(min,-2), days = Math.round((max-start)/864e5)+4;
  const dayW = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--day'));
  const width = days*dayW;

  let head = '', weekends = '', lastMonth = -1;
  for(let i=0;i<days;i++){
    const d = addDays(start,i), we = d.getDay()===0||d.getDay()===6, today = +d===+T0;
    const m = d.getMonth()!==lastMonth ? `<div class="g-month">${d.toLocaleDateString('es-CL',{month:'short'})}</div>` : '<div class="g-month">&nbsp;</div>';
    lastMonth = d.getMonth();
    head += `<div class="g-day ${we?'we':''} ${today?'today':''}">${m}${'LMMJVSD'[(d.getDay()+6)%7]}<b>${d.getDate()}</b></div>`;
    if(we) weekends += `<div class="we" style="left:${i*dayW}px"></div>`;
  }

  // Agrupar por cliente → proyecto
  const groups = {};
  tasks.forEach(t => { const k = t.client+'|'+(t.project||'Sin proyecto'); (groups[k] ||= []).push(t); });
  let rows = '';
  Object.keys(groups).sort().forEach(k => {
    const [cid, proj] = k.split('|'), c = clientById(cid);
    rows += `<div class="g-row group"><div class="label"><span class="dot" style="background:${Cal.color(c.color)}"></span>${esc(c.name)} · ${esc(proj)}</div><div class="g-track" style="width:${width}px">${weekends}</div></div>`;
    groups[k].sort((a,b)=>a.start.localeCompare(b.start)).forEach(t => {
      const s = Math.round((new Date(t.start+'T00:00')-start)/864e5);
      const len = Math.round((new Date(t.end+'T00:00')-new Date(t.start+'T00:00'))/864e5)+1;
      const st = STATUSES.find(x=>x.id===t.status).name;
      rows += `<div class="g-row"><div class="label"><span class="t">${esc(t.title)}</span><span class="status-pill">${st}</span></div>
        <div class="g-track" style="width:${width}px">${weekends}
          <div class="bar" data-task="${t.id}" title="${esc(t.title)} · ${fmt(t.start)} → ${fmt(t.end)}"
               style="left:${s*dayW+2}px;width:${len*dayW-4}px;background:${Cal.color(c.color)};opacity:${t.status==='done'?.45:1}">
            <div class="prog" style="width:${(1-PROGRESS[t.status])*100}%"></div><span>${esc(t.title)}</span></div>
        </div></div>`;
    });
  });
  const todayX = Math.round((T0-start)/864e5)*dayW + dayW/2;
  return `<div class="gantt"><div class="g-head"><div class="corner">Proyecto / tarea</div><div class="g-days">${head}</div></div>
    <div style="position:relative">${rows}<div class="todayline" style="left:calc(var(--labelw) + ${todayX}px)"></div></div></div>`;
}

/* ============ Flujo (Kanban) ============ */
function renderFlujo(){
  const tasks = visibleTasks();
  return `<div class="board">${STATUSES.map(s => {
    const items = tasks.filter(t=>t.status===s.id).sort((a,b)=>a.end.localeCompare(b.end));
    return `<div class="col" data-status="${s.id}"><h3>${s.name}<small>${items.length}</small></h3>
      ${items.map(t => { const c = clientById(t.client), late = t.status!=='done' && t.end < iso(T0);
        return `<div class="card ${late?'late':''}" draggable="true" data-task="${t.id}" style="border-left-color:${c.color}">
          <div class="ct">${esc(t.title)}</div>
          <div class="meta"><span>${esc(c.name)}${t.project?' · '+esc(t.project):''}</span><span class="due">${fmt(t.end)}</span></div></div>`;
      }).join('')}</div>`;
  }).join('')}</div>`;
}

/* ============ Calendario de contenidos ============ */
const visiblePosts = () => db.posts.filter(p => state.client==='all' || p.client===state.client);
function renderCal(){
  const posts = visiblePosts(), mode = state.calMode;
  const opts = state.client==='all' ? { clientColor: id => clientById(id).color } : {};
  return `<div class="cal-bar">
      <h3>${Cal.title(state.cursor, mode)}</h3>
      <div class="seg" id="calModeSeg"><button data-mode="week" class="${mode==='week'?'on':''}">Semana</button><button data-mode="month" class="${mode==='month'?'on':''}">Mes</button></div>
      <div class="cal-nav"><button data-move="-1" aria-label="Anterior">${Ico('izq')}</button><button class="today-btn" data-move="0">Hoy</button><button data-move="1" aria-label="Siguiente">${Ico('der')}</button></div>
    </div>
    <div class="legend">${Cal.legendHTML()}${state.client==='all' ? ' · <span>Borde izquierdo = color del cliente</span>' : ''}</div>
    <div class="cal-wrap">${mode==='week' ? Cal.weekHTML(posts, state.cursor, opts) : Cal.monthHTML(posts, state.cursor, opts)}</div>`;
}

/* ============ Render ============ */
function render(){
  renderSide();
  const isCal = state.view==='cal';
  const v = document.getElementById('view');
  v.classList.toggle('calmode', isCal);
  v.innerHTML = isCal ? renderCal() : state.view==='gantt' ? renderGantt() : renderFlujo();
  document.querySelector('#newTask span').textContent = isCal ? 'Nueva pieza' : 'Nueva tarea';
  document.getElementById('portalBtn').style.display = isCal && state.client!=='all' ? '' : 'none';
  document.getElementById('planBtn').style.display = isCal && state.client!=='all' ? '' : 'none';
  document.getElementById('ideasBtn').style.display = isCal ? '' : 'none';
  const pk = Cal.monthKey(state.cursor), hasPlan = db.plans.some(p => p.client===state.client && p.month===pk);
  document.getElementById('planBtn').textContent = hasPlan ? 'Plan del mes' : 'Crear plan del mes';
  document.querySelectorAll('#viewSeg button').forEach(b=>b.classList.toggle('on', b.dataset.view===state.view));
  if(state.view==='gantt'){ // centrar en hoy
    const g = document.querySelector('.gantt'), line = document.querySelector('.todayline');
    if(g && line) g.scrollLeft = Math.max(0, line.offsetLeft - g.clientWidth/2);
  }
}

/* ============ Eventos ============ */
document.querySelector('.side').addEventListener('click', e => {
  const b = e.target.closest('[data-client]'); if(!b) return;
  state.client = b.dataset.client; render();
});
document.getElementById('viewSeg').addEventListener('click', e => {
  const b = e.target.closest('button'); if(!b) return; state.view = b.dataset.view; render();
});
document.getElementById('view').addEventListener('click', e => {
  const el = e.target.closest('[data-task]'); if(el) return openTask(+el.dataset.task);
  const p = e.target.closest('[data-post]'); if(p) return openPost(p.dataset.post);
  const mv = e.target.closest('[data-move]'); if(mv){ state.cursor = Cal.move(state.cursor, state.calMode, +mv.dataset.move); return render(); }
  const md = e.target.closest('[data-mode]'); if(md){ state.calMode = md.dataset.mode; return render(); }
  const more = e.target.closest('[data-week]'); if(more){ state.calMode='week'; state.cursor=new Date(more.dataset.week+'T00:00'); return render(); }
  const n = e.target.closest('[data-day]'); if(n) return openPost(null, n.dataset.day);
});
// Doble clic en un día vacío crea una pieza (como en iCloud)
document.getElementById('view').addEventListener('dblclick', e => {
  if (e.target.closest('[data-post]')) return;
  const d = e.target.closest('[data-date]'); if(d) openPost(null, d.dataset.date);
});

// Drag & drop en Flujo
let dragId = null;
document.getElementById('view').addEventListener('dragstart', e => { const c = e.target.closest('.card'); if(c) dragId = +c.dataset.task; });
document.getElementById('view').addEventListener('dragover', e => { const col = e.target.closest('.col'); if(col){ e.preventDefault(); col.classList.add('over'); }});
document.getElementById('view').addEventListener('dragleave', e => { const col = e.target.closest('.col'); if(col) col.classList.remove('over'); });
document.getElementById('view').addEventListener('drop', e => {
  const col = e.target.closest('.col'); if(!col || dragId==null) return;
  db.tasks.find(t=>t.id===dragId).status = col.dataset.status; dragId = null; save(); render();
});

// Modales
const taskModal = document.getElementById('taskModal'), taskForm = document.getElementById('taskForm');
const clientModal = document.getElementById('clientModal'), clientForm = document.getElementById('clientForm');
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.modal').classList.remove('open'));
document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => { if(e.target===m) m.classList.remove('open'); }));
document.addEventListener('keydown', e => { if(e.key==='Escape') document.querySelectorAll('.modal.open').forEach(m=>m.classList.remove('open')); });

function openTask(id){
  state.editing = id ?? null;
  const t = id ? db.tasks.find(x=>x.id===id)
               : {title:'', client: state.client==='all' ? db.clients[0]?.id : state.client, project:'', start:iso(T0), end:rel(3), status:'todo'};
  document.getElementById('clientSelect').innerHTML = db.clients.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  document.getElementById('statusSelect').innerHTML = STATUSES.map(s=>`<option value="${s.id}">${s.name}</option>`).join('');
  document.getElementById('projectList').innerHTML = [...new Set(db.tasks.map(x=>x.project).filter(Boolean))].map(p=>`<option value="${esc(p)}">`).join('');
  ['title','client','project','start','end','status'].forEach(k => taskForm.elements[k].value = t[k] || '');
  document.getElementById('taskFormTitle').textContent = id ? 'Editar tarea' : 'Nueva tarea';
  document.getElementById('deleteTask').style.display = id ? '' : 'none';
  taskModal.classList.add('open'); taskForm.elements.title.focus();
}
document.getElementById('newTask').onclick = () => state.view==='cal' ? openPost() : openTask();

// Piezas de contenido
const postModal = document.getElementById('postModal'), postForm = document.getElementById('postForm');
const POST_FIELDS = ['client','date','time','type','code','title','tag','status','copy','notes'];
function openPost(id, date){
  state.editingPost = id ?? null;
  const p = id ? db.posts.find(x=>String(x.id)===String(id))
               : {client: state.client==='all' ? db.clients[0]?.id : state.client, date: date || Cal.iso(new Date()), type:'post', status:'idea'};
  document.getElementById('postClient').innerHTML = db.clients.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
  document.getElementById('postType').innerHTML = Cal.TYPES.map(t=>`<option value="${t.id}">${t.name}</option>`).join('');
  document.getElementById('postStatus').innerHTML = Cal.PSTATUS.map(s=>`<option value="${s.id}">${s.name}</option>`).join('');
  POST_FIELDS.forEach(k => postForm.elements[k].value = p[k] || '');
  document.getElementById('postFormTitle').textContent = id ? 'Editar pieza' : 'Nueva pieza';
  document.getElementById('deletePost').style.display = id ? '' : 'none';
  postModal.classList.add('open'); postForm.elements.title.focus();
}
postForm.onsubmit = e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(postForm));
  if (state.editingPost) Object.assign(db.posts.find(p=>String(p.id)===String(state.editingPost)), f);
  else db.posts.push({id: 'p'+Date.now(), ...f});
  save(); postModal.classList.remove('open'); render();
};
document.getElementById('deletePost').onclick = () => {
  if(!confirm('¿Eliminar esta pieza?')) return;
  db.posts = db.posts.filter(p=>String(p.id)!==String(state.editingPost)); save(); postModal.classList.remove('open'); render();
};

/* ---- Portal del cliente: publica SOLO el calendario de ese cliente, cifrado con su contraseña,
   en el repo público de la web (docs/c/<slug>.json). Sin la contraseña el archivo es ilegible. ---- */
const SITE = { owner:'benjaminrqm', repo:'cgchile', branch:'main', base: location.origin + location.pathname.replace(/organizador\/?.*$/, '') };
const portalModal = document.getElementById('portalModal'), portalForm = document.getElementById('portalForm');
const slugify = s => s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const portalLink = c => `${SITE.base}acceso/?lado=cliente&c=${c.portal.slug}`;
/* La contraseña la defines tú y NO cambia sola: "Actualizar contenido" siempre usa la guardada.
   Solo cambia si apretas "Cambiar", escribes una nueva y publicas. */
let changingPass = false;
function paintPortal(){
  const c = clientById(state.client), has = !!(c.portal?.publishedAt && c.portal.password);
  const editing = !has || changingPass;
  document.getElementById('passView').style.display = editing ? 'none' : 'flex';
  const show = document.getElementById('passShow'); show.textContent = has ? '•'.repeat(10) : ''; show.dataset.on = '';
  document.getElementById('passEdit').style.display = editing ? '' : 'none';
  document.getElementById('passLabel').textContent = has ? 'Nueva contraseña' : 'Crea la contraseña del cliente';
  document.getElementById('cancelPass').style.display = has && changingPass ? '' : 'none';
  portalForm.elements.password.required = editing;
  document.getElementById('publishBtn').textContent = !has ? 'Publicar portal' : changingPass ? 'Guardar nueva contraseña y publicar' : 'Actualizar contenido';
  document.getElementById('copyLink').disabled = !has || changingPass;
  document.getElementById('portalError').style.display = 'none';
}
function openPortal(){
  const c = clientById(state.client);
  c.portal ||= { slug: slugify(c.name) || c.id, password: '', publishedAt: null };
  changingPass = false; portalForm.elements.password.value = '';
  document.getElementById('portalTitle').textContent = `Portal de ${c.name}`;
  const n = db.posts.filter(p=>p.client===c.id).length;
  document.getElementById('portalInfo').innerHTML = `<b>Enlace:</b> ${esc(portalLink(c))}<br><b>Piezas:</b> ${n}<br><b>Última publicación:</b> ${c.portal.publishedAt ? new Date(c.portal.publishedAt).toLocaleString('es-CL') : 'nunca'}`;
  paintPortal();
  portalModal.classList.add('open');
}
document.getElementById('portalBtn').onclick = openPortal;
document.getElementById('seePass').onclick = () => { const s = document.getElementById('passShow'), c = clientById(state.client); s.dataset.on = s.dataset.on ? '' : '1'; s.textContent = s.dataset.on ? c.portal.password : '•'.repeat(10); };
document.getElementById('genPass').onclick = () => { portalForm.elements.password.value = Secure.passphrase(); };
document.getElementById('changePass').onclick = () => { changingPass = true; paintPortal(); portalForm.elements.password.focus(); };
document.getElementById('cancelPass').onclick = e => { e.preventDefault(); changingPass = false; portalForm.elements.password.value = ''; paintPortal(); };
document.getElementById('copyLink').onclick = async () => {
  const c = clientById(state.client); if(!c.portal?.publishedAt || changingPass) return;
  await navigator.clipboard.writeText(portalLink(c));
  toast('Enlace copiado. Envía la contraseña por separado.');
};
async function sitePut(path, content, message){
  const token = await getToken(); if(!token) throw authErr();
  const url = `https://api.github.com/repos/${SITE.owner}/${SITE.repo}/contents/${path}`;
  const headers = { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const cur = await fetch(`${url}?ref=${SITE.branch}`, { headers, cache:'no-store' });
  if (cur.status === 401 || cur.status === 403) throw authErr();
  const sha = cur.ok ? (await cur.json()).sha : undefined;
  const res = await fetch(url, { method:'PUT', headers, body: JSON.stringify({ message, branch: SITE.branch, content: b64encode(content), ...(sha ? {sha} : {}) }) });
  if (res.status === 401 || res.status === 403 || res.status === 404) throw authErr();
  if (!res.ok) throw new Error('put ' + res.status);
}
portalForm.onsubmit = async e => {
  e.preventDefault();
  const c = clientById(state.client);
  const has = !!(c.portal.publishedAt && c.portal.password), editing = !has || changingPass;
  const pass = editing ? portalForm.elements.password.value.trim() : c.portal.password;   // sin cambio: siempre la guardada
  const btn = document.getElementById('publishBtn'), err = document.getElementById('portalError');
  if (editing && Secure.strength(pass).level < 2) { err.textContent = 'Esa contraseña se puede adivinar. Usa «Generar una fuerte», o cinco palabras o más.'; err.style.display = 'block'; return; }
  if (has && changingPass && pass !== c.portal.password &&
      !confirm(`¿Cambiar la contraseña de ${c.name}? La anterior dejará de funcionar y tendrás que mandarle la nueva.`)) return;
  btn.disabled = true; btn.textContent = 'Publicando…'; err.style.display = 'none';
  try {
    const box = await Cal.encrypt(pass, await Store.payload(db, c));   // sin notas internas
    await sitePut(`docs/c/${c.portal.slug}.json`, JSON.stringify(box), `Portal ${c.portal.slug}: actualización`);
    c.portal.password = pass; c.portal.publishedAt = new Date().toISOString(); save();
    openPortal(); toast('Portal publicado. Estará visible en ~1 minuto.');
  } catch (ex) {
    err.textContent = ex.auth ? 'Tu token no tiene permiso para escribir en el repo "cgchile". Agrégalo al token en GitHub.' : 'No se pudo publicar. Revisa tu conexión.';
    err.style.display = 'block'; btn.disabled = false; btn.textContent = 'Reintentar';
  }
};
taskForm.onsubmit = e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(taskForm));
  if(f.end < f.start) [f.start, f.end] = [f.end, f.start];
  if(state.editing) Object.assign(db.tasks.find(t=>t.id===state.editing), f);
  else db.tasks.push({id: Date.now(), ...f});
  save(); taskModal.classList.remove('open'); render();
};
document.getElementById('deleteTask').onclick = () => {
  if(!confirm('¿Eliminar esta tarea?')) return;
  db.tasks = db.tasks.filter(t=>t.id!==state.editing); save(); taskModal.classList.remove('open'); render();
};
document.getElementById('addClient').onclick = () => { clientForm.reset(); clientModal.classList.add('open'); clientForm.elements.name.focus(); };
clientForm.onsubmit = e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(clientForm));
  const c = {id:'c'+Date.now(), name:f.name.trim(), color:f.color};
  db.clients.push(c); state.client = c.id; save(); clientModal.classList.remove('open'); render();
};

/* ---- Plan del mes (por cliente y mes) ---- */
const planModal = document.getElementById('planModal'), planForm = document.getElementById('planForm');
let editingPlan = null;
function openPlan(){
  const c = clientById(state.client), month = Cal.monthKey(state.cursor);
  editingPlan = db.plans.find(p => p.client===c.id && p.month===month) || null;
  document.getElementById('planTitle').textContent = `Plan · ${c.name} · ${Cal.monthName(month)}`;
  planForm.elements.title.value = editingPlan?.title || '';
  planForm.elements.body.value = editingPlan?.body || '';
  document.getElementById('deletePlan').style.display = editingPlan ? '' : 'none';
  planModal.classList.add('open'); planForm.elements.title.focus();
}
document.getElementById('planBtn').onclick = openPlan;
planForm.onsubmit = e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(planForm));
  if (editingPlan) Object.assign(editingPlan, f);
  else db.plans.push({ id: 'pl' + Date.now(), client: state.client, month: Cal.monthKey(state.cursor), ...f });
  save(); planModal.classList.remove('open'); render();
  toast('Plan guardado. Usa "Actualizar contenido" en el portal para que el cliente lo vea.');
};
document.getElementById('deletePlan').onclick = () => {
  if (!editingPlan || !confirm('¿Eliminar el plan de este mes?')) return;
  db.plans = db.plans.filter(p => p !== editingPlan); save(); planModal.classList.remove('open'); render();
};

/* ---- Ideas de clientes (Google Sheets vía Apps Script) ---- */
const ideasModal = document.getElementById('ideasModal');
const ideasCfg = () => db.settings.ideas || null;
function ensureSecret(){
  db.settings.ideas ||= { url: '', secret: Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2,'0')).join('') };
  return db.settings.ideas;
}
async function fetchIdeas(){
  const cfg = ideasCfg(); if (!cfg?.url) return null;
  const admin = await Cal.hmacHex(cfg.secret, 'admin');
  const res = await fetch(`${cfg.url}?admin=${admin}`, { cache: 'no-store' });
  const j = await res.json(); if (!j.ok) throw new Error(j.error || 'error');
  return j.ideas;
}
async function openIdeas(){
  const cfg = ideasCfg(), setup = document.getElementById('ideasSetup'), list = document.getElementById('ideasList');
  document.getElementById('ideasErr').style.display = 'none';
  ideasModal.classList.add('open');
  if (!cfg?.url) { setup.style.display = ''; list.innerHTML = ''; document.getElementById('ideasTitle').textContent = 'Conectar ideas de clientes'; return; }
  setup.style.display = 'none';
  const c = state.client==='all' ? null : clientById(state.client);
  document.getElementById('ideasTitle').textContent = c ? `Ideas · ${c.name}` : 'Ideas de clientes';
  list.innerHTML = '<p style="color:var(--text2)">Cargando…</p>';
  try {
    const slugOf = Object.fromEntries(db.clients.filter(x=>x.portal).map(x => [x.portal.slug, x]));
    let ideas = (await fetchIdeas()).filter(i => !c || i.client === c.portal?.slug).reverse();
    list.innerHTML = (ideas.length ? ideas.map(i => {
      const cl = slugOf[i.client];
      return `<div style="background:var(--paper-2);border-radius:12px;padding:12px 14px;margin-bottom:8px;border-left:4px solid ${Cal.color(cl?.color)}">
        <div style="font-size:12px;color:var(--text2);margin-bottom:4px">${esc(cl?.name || i.client)} · para ${esc(i.month ? Cal.monthName(String(i.month)) : '—')} · ${new Date(i.date).toLocaleDateString('es-CL',{day:'numeric',month:'short'})}${i.name ? ' · ' + esc(i.name) : ''}</div>
        <div style="white-space:pre-wrap;line-height:1.45">${esc(i.idea)}</div></div>`; }).join('')
      : '<p style="color:var(--text2)">Todavía no hay ideas.</p>')
      + `<div class="actions"><button type="button" class="btn ghost left" id="reconfIdeas">Configurar Google Sheets</button><button type="button" class="btn" data-close>Cerrar</button></div>`;
    list.querySelector('[data-close]').onclick = () => ideasModal.classList.remove('open');
    document.getElementById('reconfIdeas').onclick = () => { document.getElementById('ideasUrl').value = cfg.url; setup.style.display = ''; list.innerHTML = ''; };
  } catch {
    list.innerHTML = '<p style="color:var(--bad)">No se pudieron cargar las ideas. Revisa la configuración.</p>';
    setup.style.display = ''; document.getElementById('ideasUrl').value = cfg.url;
  }
}
document.getElementById('ideasBtn').onclick = openIdeas;
document.getElementById('copyScript').onclick = async () => {
  const cfg = ensureSecret(); save();
  const code = await (await fetch('../assets/ideas-apps-script.js', { cache: 'no-store' })).text();
  await navigator.clipboard.writeText(code.replace('__SECRET__', cfg.secret));
  toast('Código copiado. Pégalo en Apps Script.');
};
document.getElementById('saveIdeas').onclick = async () => {
  const url = document.getElementById('ideasUrl').value.trim(), err = document.getElementById('ideasErr');
  err.style.display = 'none';
  if (!/^https:\/\/script\.google(usercontent)?\.com\/.+\/exec$/.test(url)) { err.textContent = 'La URL debe ser de script.google.com y terminar en /exec.'; err.style.display = 'block'; return; }
  const cfg = ensureSecret(), prev = cfg.url; cfg.url = url;
  try { await fetchIdeas(); save(); toast('Google Sheets conectado. Actualiza el portal de cada cliente para activar las ideas.'); openIdeas(); }
  catch { cfg.url = prev; err.textContent = 'No respondió bien. Revisa que pegaste el código con tu clave (botón "Copiar código"), que implementaste como "Aplicación web" con acceso "Cualquier usuario" y que la URL es la correcta.'; err.style.display = 'block'; }
};

document.getElementById('disconnect').onclick = () => { Secure.vault.lock(); location.href = '../acceso/'; };
Secure.keepAlive(() => { location.href = '../acceso/?lado=founder&volver=organizador'; });

render(); setSync('loading'); pull();
