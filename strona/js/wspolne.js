// Funkcje wspólne: wyszukiwarka i karta osoby.
(() => {
  const R = window.RODY, baza = document.body.dataset.baza || '';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
  const O = R.osoby, F = R.rodziny, ma = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const imie = id => [O[id].i, O[id].n].filter(Boolean).join(' ') || '(bez nazwiska)';
  const lata = id => O[id].l || (O[id].u ? 'bez szczegółów' : '');
  let indeks;
  const buduj = () => indeks ||= Object.keys(O).map(id => { const o = O[id], n = norm([o.i, o.n, ...(o.po || []), ...(o.in || []), o.k || ''].join(' ')); return { id, n, s: norm(o.n || ''), t: n + ' ' + norm([o.l, ...(o.e || []).map(z => [z.m, z.r, z.v].filter(Boolean).join(' '))].join(' ')) }; });
  const szukaj = q => {
    const s = norm(q.trim()).split(/\s+/).filter(Boolean); if (!s.length) return [];
    const wsp = (o, x) => (o.s.startsWith(x) ? 0 : o.n.split(/[\s-]+/).some(w => w.startsWith(x)) ? 1 : o.n.includes(x) ? 2 : 4);
    return buduj().filter(o => s.every(x => o.t.includes(x))).map(o => [s.reduce((a, x) => a + wsp(o, x), 0), o.id]).sort((a, b) => a[0] - b[0] || imie(a[1]).localeCompare(imie(b[1]), 'pl')).map(x => x[1]);
  };
  const rodzice = id => (O[id].fc || []).flatMap(([f]) => F[f].r);
  const zwiazki = id => (O[id].fs || []).map(f => ({ f, m: F[f].r.filter(x => x !== id), d: F[f].c }));

  // Wyszukiwarka z podpowiedziami (klawisze: strzałki, Enter, Escape)
  function pole(el, wybierz) {
    const inp = el.querySelector('input'), ul = document.createElement('ul'); let akt = -1, w = [];
    ul.id = inp.id + '-l'; ul.setAttribute('role', 'listbox'); ul.setAttribute('aria-label', 'Znalezione osoby'); ul.hidden = true; el.append(ul);
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-controls', ul.id); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('aria-autocomplete', 'list');
    const rys = () => {
      w = szukaj(inp.value).slice(0, 12); akt = -1; const pusto = !inp.value.trim();
      ul.hidden = pusto; inp.setAttribute('aria-expanded', String(!pusto)); inp.removeAttribute('aria-activedescendant');
      ul.innerHTML = w.length ? w.map((id, i) => `<li role="option" id="${ul.id}${i}" data-id="${esc(id)}" aria-selected="false">${esc(imie(id))} <span>${esc(lata(id))}</span></li>`).join('') : '<li class="brak">Nie ma takiej osoby w drzewie.</li>';
    };
    const zam = () => { ul.hidden = true; inp.setAttribute('aria-expanded', 'false'); };
    const idz = id => { zam(); inp.value = ''; wybierz(id); };
    inp.addEventListener('input', rys); inp.addEventListener('focus', () => inp.value && rys());
    inp.addEventListener('keydown', e => {
      if (e.key === 'Escape') return zam();
      if (e.key === 'Enter' && w.length && !ul.hidden) { e.preventDefault(); return idz(w[Math.max(akt, 0)]); }
      if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !w.length) return;
      e.preventDefault(); akt = (akt + (e.key === 'ArrowDown' ? 1 : -1) + w.length) % w.length;
      [...ul.children].forEach((l, i) => l.setAttribute('aria-selected', String(i === akt))); ul.children[akt].scrollIntoView({ block: 'nearest' }); inp.setAttribute('aria-activedescendant', ul.children[akt].id);
    });
    ul.addEventListener('pointerdown', e => e.preventDefault());
    ul.addEventListener('click', e => { const l = e.target.closest('[data-id]'); if (l) idz(l.dataset.id); });
    inp.addEventListener('blur', () => setTimeout(zam, 150));
  }

  // Karta osoby; link(id) zwraca adres
  function karta(id, { link, pelna }) {
    const o = O[id], a = i => `<a href="${esc(link(i))}" data-os="${esc(i)}">${esc(imie(i))}</a>${lata(i) ? ` <span>${esc(lata(i))}</span>` : ''}`;
    const zr = l => (l || []).map(c => {
      const z = c.i && ma(R.zrodla, c.i) ? R.zrodla[c.i] : {}, url = [c.g, c.t, z.p, z.x, ...(c.n || [])].join(' ').match(/https?:\/\/[^\s<>")]+/)?.[0];
      const op = [z.t || c.o || 'Źródło', z.a, c.g && !/^https?:\S+$/.test(c.g) ? c.g : ''].filter(Boolean).join(', '), pew = { 0: 'niewiarygodny', 1: 'wątpliwy', 2: 'pośredni', 3: 'bezpośredni' }[c.q];
      return `<li>${url ? `<a href="${esc(url)}" rel="noopener noreferrer">${esc(op)}</a>` : esc(op)}${pew ? ` <span>(dowód ${pew})</span>` : ''}${pelna && c.d ? `<br><span>${esc(c.d)}</span>` : ''}${pelna && c.t ? `<br><q>${esc(c.t)}</q>` : ''}${pelna && c.n ? c.n.map(n => `<br>${esc(n)}`).join('') : ''}</li>`;
    }).join('');
    const zrodla = l => { const s = zr(l); return s ? `<ul class="zrodla">${s}</ul>` : ''; };
    const zd = z => `<dt>${esc(z.t)}</dt><dd>${[z.v && esc(z.v), [z.d, z.m].filter(Boolean).map(esc).join(', '), z.w && 'wiek: ' + esc(z.w), z.p && 'przyczyna: ' + esc(z.p)].filter(Boolean).join('<br>') || 'brak szczegółów'}${(pelna && z.n || []).map(n => `<p class="nota">${esc(n)}</p>`).join('')}${zrodla(z.s)}</dd>`;
    const lista = (t, l) => (l.length ? `<h3>${t}</h3><ul class="lista">${l.map(i => `<li>${a(i)}</li>`).join('')}</ul>` : '');
    const rodz = (O[id].fc || []).map(([f, r]) => lista('Rodzice' + (r ? ` (${{ adopted: 'adopcyjni', foster: 'zastępczy' }[r.toLowerCase()] || r})` : ''), F[f].r)).join('');
    const brat = [...new Set((O[id].fc || []).flatMap(([f]) => F[f].c))].filter(x => x !== id);
    const zw = zwiazki(id).map(z => `<h3>${z.m.length ? 'Małżonek lub partner' : 'Dzieci'}</h3>${z.m.length ? `<ul class="lista">${z.m.map(i => `<li>${a(i)}</li>`).join('')}</ul>` : ''}${F[z.f].e ? `<dl>${F[z.f].e.map(zd).join('')}</dl>` : ''}${z.d.length ? `${z.m.length ? '<h4>Dzieci</h4>' : ''}<ul class="lista">${z.d.map(i => `<li>${a(i)}</li>`).join('')}</ul>` : ''}`).join('');
    const drugie = [o.k && `zwany(-a) „${esc(o.k)}”`, o.po && 'po mężu: ' + o.po.map(esc).join(', '), o.in && 'także: ' + o.in.map(esc).join('; ')].filter(Boolean).join('<br>');
    return { naglowek: imie(id), drugie, fakty: o.u ? `<p>${o.u === 2 ? 'Dane tej osoby są ukryte.' : 'Osoba żyjąca. Pokazujemy tylko imię, nazwisko i rodzinę.'}</p>` : o.e ? `<dl>${o.e.map(zd).join('')}</dl>` : '<p>Brak dat i miejsc w drzewie.</p>', rodzina: rodz + zw + lista('Rodzeństwo', brat), notatki: (o.nt || []).map(n => `<p class="nota">${esc(n)}</p>`).join(''), zrodla: zrodla(o.s) };
  }

  window.Rody = { O, F, R, esc, norm, imie, lata, szukaj, rodzice, zwiazki, pole, karta, ma };
  if (!document.body.classList.contains('str-drzewo')) document.querySelectorAll('[data-szukaj]').forEach(el => pole(el, id => { location.href = `${baza}osoba.html#${id}`; }));
})();
