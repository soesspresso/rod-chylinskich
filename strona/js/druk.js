// Strona wydruku: wybór części dokumentu i przycisk drukowania.
(() => {
  document.querySelectorAll('[data-pokaz]').forEach(p => { p.onchange = () => document.querySelectorAll(`[data-czesc="${p.dataset.pokaz}"]`).forEach(c => { c.hidden = !p.checked; }); });
  // nazwa pliku PDF bierze się z tytułu strony
  document.getElementById('drukuj').onclick = () => window.print();
})();
