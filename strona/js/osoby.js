(() => {
  const { O, imie, lata, esc, szukaj } = window.Rody, $ = i => document.getElementById(i); let ile = 100;
  const wsz = Object.keys(O).sort((a, b) => (O[a].n || 'żżż').localeCompare(O[b].n || 'żżż', 'pl') || O[a].i.localeCompare(O[b].i, 'pl'));
  const rys = () => {
    const q = $('filtr').value.trim(), r = $('rod').value, l = (q ? szukaj(q) : wsz).filter(i => !r || O[i].g === r);
    $('ile').textContent = l.length ? `Osób na liście: ${l.length}` : 'Nikt nie pasuje. Spróbuj krótszego słowa.';
    $('wyniki').innerHTML = l.slice(0, ile).map(i => `<li><a href="osoba.html#${esc(i)}">${esc([O[i].n, O[i].i].filter(Boolean).join(' ') || imie(i))}</a> <span>${esc(lata(i))}</span></li>`).join('');
    $('wiecej').hidden = l.length <= ile;
  };
  $('filtr').oninput = $('rod').onchange = () => { ile = 100; rys(); }; $('wiecej').onclick = () => { ile += 200; rys(); }; rys();
})();
