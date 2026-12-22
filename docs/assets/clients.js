/* Marcas del portal. Aquí no hay claves: solo cómo se llama cada archivo y qué áreas tiene activas. */
(function (global) {
  const ALIAS = { 'cso': 'clinica-sol-oriente', 'sol-oriente': 'clinica-sol-oriente', 'clinica-sol-oriente': 'clinica-sol-oriente', 'mp': 'medical-plaza', 'medical-plaza': 'medical-plaza' };
  // URL de la aplicación web de Apps Script de cada pipeline. La clave comercial la valida ese script.
  const COMERCIAL = {
    'clinica-sol-oriente': { url: 'https://script.google.com/macros/s/AKfycbyt_WWS4XnBffJGbb9RlDVoi48BnzqUvEsg0dZjRf_U7Y6vqR5RjAazI2jVpC3ZJMAZ/exec' }
  };
  const slug = s => { const k = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); return ALIAS[k] || k; };
  const mock = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has('mock');
  global.Clients = {
    slug, mock,
    comercial: s => !Object.hasOwn(COMERCIAL, s) ? null : mock ? { url: 'mock' } : COMERCIAL[s],
    withComercial: () => Object.keys(COMERCIAL)
  };
})(window);
