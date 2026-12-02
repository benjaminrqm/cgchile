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
