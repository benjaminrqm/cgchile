// Año del footer
document.getElementById('year').textContent = new Date().getFullYear();

// Menú móvil
const nav = document.getElementById('nav');
const toggle = document.getElementById('navToggle');
toggle.addEventListener('click', () => {
  const open = nav.classList.toggle('open');
  toggle.setAttribute('aria-expanded', open);
});
document.querySelectorAll('#navLinks a').forEach(a =>
  a.addEventListener('click', () => {
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  })
);

// Aparición suave al hacer scroll
const io = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.classList.add('visible');
      io.unobserve(e.target);
    }
  });
}, { threshold: 0.15 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

// Frase "Sobre mí": las palabras se iluminan según el scroll
if (document.getElementById('statement')) {
const statement = document.getElementById('statement');
const words = statement.textContent.trim().split(/\s+/);
statement.innerHTML = words.map(w => `<span class="w">${w}</span> `).join('');
const spans = statement.querySelectorAll('.w');

function lightWords() {
  const r = statement.getBoundingClientRect();
  const vh = window.innerHeight;
  // progreso 0 → 1 mientras la frase cruza la pantalla
  const progress = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
  const n = Math.round(progress * spans.length);
  spans.forEach((s, i) => s.classList.toggle('on', i < n));
}
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  spans.forEach(s => s.classList.add('on'));
} else {
  window.addEventListener('scroll', lightWords, { passive: true });
  window.addEventListener('resize', lightWords);
  lightWords();
}
}

// Logo animado del hero: "Creator Growth" se presiona hacia el centro,
// forma el CG entrelazado (misma idea que la animación v2 de After Effects)
(function () {
  const $ = id => document.getElementById(id);
  const C = $('mk-C'), R = $('mk-reator'), G = $('mk-G'), W = $('mk-rowth'), CG = $('mk-CG');
  const zoom = $('markZoom');
  if (!C) return;
  // geometría en unidades del viewBox (medida de los SVG del logo)
  const DXC = 643.5, DXG = -94.4, DYG = 8.9;     // cuánto viajan C y G hasta formar el CG
  const RX = 350, WX = 1214;                      // bordes contra los que se comprimen "reator" y "rowth"
  const CY = 985;                                  // centro vertical del logo
  const ZOOM = 1.75;
  const clamp = x => Math.min(1, Math.max(0, x));
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const seg = (t, a, b) => clamp((t - a) / (b - a));

  function frame(t) {                              // t en segundos
    const fadeIn = seg(t, 0, .5);
    const p = ease(seg(t, 1.0, 2.0));              // presión 0 → 1
    const sx = Math.max(1 - p, 0.0001);
    [C, R, G, W].forEach(el => el.style.opacity = fadeIn);
    C.setAttribute('transform', `translate(${DXC * p} 0)`);
    G.setAttribute('transform', `translate(${DXG * p} ${DYG * p})`);
    R.setAttribute('transform', `translate(${DXC * p} 0) translate(${RX} 0) scale(${sx} 1) translate(${-RX} 0)`);
    W.setAttribute('transform', `translate(${DXG * p} ${DYG * p}) translate(${WX} 0) scale(${sx} 1) translate(${-WX} 0)`);
    R.style.opacity = W.style.opacity = fadeIn * (1 - seg(t, 1.45, 1.9));
    const swap = seg(t, 2.0, 2.17);                // cambio al CG entrelazado
    CG.style.opacity = swap;
    C.style.opacity = G.style.opacity = swap < 1 ? fadeIn : 0;   // el CG entra encima, sin transparencias
    // encuadre: pequeño golpe al presionar, luego acercamiento al CG
    const punch = Math.sin(Math.PI * seg(t, 1.0, 1.5)) * 0.04;
    const z = 1 + (ZOOM - 1) * ease(seg(t, 1.9, 3.6));
    zoom.setAttribute('transform',
      `translate(${984.5} ${CY}) scale(${z * (1 + punch)} ${z * (1 - punch)}) translate(${-984.5} ${-CY})`);
  }

  const END = 3.7;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { frame(END); return; }
  frame(0);
  let t0 = null;
  function tick(now) {
    if (t0 === null) t0 = now;
    const t = (now - t0) / 1000 * 1 - 0.2;
    frame(Math.max(0, t));
    if (t < END) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  // reproducir de nuevo al tocar el logo
  $('mark').addEventListener('click', () => { t0 = null; requestAnimationFrame(tick); });
  window.__markFrame = frame;   // para revisar fotogramas
})();

// Carrusel de clientes: avanza solo hacia el lado, se pausa al pasar el mouse o tocarlo
(function () {
  const track = document.getElementById('clientsTrack');
  if (!track) return;
  const step = () => track.querySelector('.client').getBoundingClientRect().width + 16;
  const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
  const go = dir => {
    if (dir > 0 && atEnd()) track.scrollTo({ left: 0 });
    else if (dir < 0 && track.scrollLeft <= 4) track.scrollTo({ left: track.scrollWidth });
    else track.scrollBy({ left: dir * step() });
  };
  document.getElementById('clientsPrev').addEventListener('click', () => { go(-1); restart(); });
  document.getElementById('clientsNext').addEventListener('click', () => { go(1); restart(); });
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let timer = null, paused = false;
  const restart = () => { clearInterval(timer); timer = setInterval(() => { if (!paused && !document.hidden) go(1); }, 4000); };
  ['mouseenter', 'touchstart', 'focusin'].forEach(e => track.addEventListener(e, () => paused = true, { passive: true }));
  ['mouseleave', 'touchend', 'focusout'].forEach(e => track.addEventListener(e, () => paused = false, { passive: true }));
  restart();
})();
