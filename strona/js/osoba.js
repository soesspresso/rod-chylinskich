(() => {
  const { O, R, ma, karta, esc } = window.Rody;
  const rys = () => {
    let id = ''; try { id = decodeURIComponent(location.hash.slice(1)); } catch { /* zły adres */ }
    const cel = document.getElementById('karta');
    if (!ma(O, id)) { cel.innerHTML = `<h1>Nie wybrano osoby</h1><p>${id ? 'Tej osoby nie ma w drzewie. ' : ''}Znajdź ją na <a href="osoby.html">liście osób</a>.</p>`; return; }
    const k = karta(id, { link: i => '#' + i, pelna: true }), g = O[id].g;
    cel.innerHTML = `<header class="osoba"><h1>${esc(k.naglowek)}</h1>${O[id].l ? `<p class="lata">${esc(O[id].l)}</p>` : ''}${k.drugie ? `<p>${k.drugie}</p>` : ''}
<p><a class="guzik ciemny" href="drzewo.html#${esc(id)}">Pokaż w drzewie</a>${g ? ` <a class="guzik jasny" href="rody/${g}.html">Ród: ${esc(R.rody[g])}</a>` : ''}</p></header>
<div class="dwie"><div><h2>Życie</h2>${k.fakty}${k.notatki ? `<h2>Notatki</h2>${k.notatki}` : ''}${k.zrodla ? `<h2>Źródła</h2>${k.zrodla}` : ''}</div><aside><h2>Rodzina</h2>${k.rodzina || '<p>Brak powiązań w drzewie.</p>'}</aside></div>`;
    document.title = k.naglowek + '. Nasze rody'; scrollTo(0, 0);
  };
  addEventListener('hashchange', rys); rys();
})();
