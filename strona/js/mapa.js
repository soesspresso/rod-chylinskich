// Schematyczna mapa wędrówek; dane z tresci/migracje.json
(() => {
  const M = window.MIGRACJE; if (!M?.rody?.length) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), W = 800, H = 620;
  const baza = document.body.dataset.baza || '', punkty = r => [...r.kroki, ...(r.gniazdo ? [r.gniazdo] : [])].filter(k => M.miejsca[k.miejsce]);
  let nrMapy = 0;
  // akt: numer rodu albo -1, gdy widać wszystkie
  const rysuj = (svg, akt) => {
    const zn = svg.dataset.zn ||= 'm' + nrMapy++;
    const widoczne = akt < 0 ? M.rody : [M.rody[akt]], P = widoczne.flatMap(punkty).map(k => M.miejsca[k.miejsce]);
    const maly = innerWidth < 600, sz = maly ? 15.5 : 8.4, odst = maly ? 31 : 17, mar = maly ? 110 : 80;
    // jedna skala w obu kierunkach: kadr obejmuje wszystkie punkty wybranego rodu
    const la = P.map(p => p[0]), lo = P.map(p => p[1]), sr = [(Math.min(...la) + Math.max(...la)) / 2, (Math.min(...lo) + Math.max(...lo)) / 2], cs = Math.cos(sr[0] * Math.PI / 180);
    const sk = Math.min((W - 2 * mar) / Math.max((Math.max(...lo) - Math.min(...lo)) * cs, .12), (H - 2 * mar) / Math.max(Math.max(...la) - Math.min(...la), .1));
    const xy = ([y, x]) => [+(W / 2 + (x - sr[1]) * cs * sk).toFixed(1), +(H / 2 - (y - sr[0]) * sk).toFixed(1)], wKadrze = ([x, y]) => x > 8 && x < W - 8 && y > 16 && y < H - 8;
    const zaj = [], podpis = (x, y, t, klasa, musi) => {
      const l = t.length * sz, poz = [[x + 11, y - 9], [x - 11 - l, y - 9], [x + 11, y + odst + 3], [x - 11 - l, y + odst + 3], [x - l / 2, y - odst], [x - l / 2, y + odst * 1.7]].filter(q => q[0] > 4 && q[0] + l < W - 4 && q[1] > odst && q[1] < H - 4);
      const kol = q => zaj.filter(o => Math.abs(o[1] - q[1]) < odst && q[0] < o[0] + o[2] && q[0] + l > o[0]).length, n = poz.reduce((a, q) => (a === null || kol(q) < kol(a) ? q : a), null);
      if (!n || (kol(n) && !musi)) return ''; zaj.push([n[0], n[1], l]); return `<text class="${klasa}" x="${n[0].toFixed(1)}" y="${n[1].toFixed(1)}">${esc(t)}</text>`;
    };
    let g = '<defs>' + M.rody.map((r, i) => `<marker id="${zn}s${i}" viewBox="0 0 10 10" refX="12" refY="5" markerUnits="userSpaceOnUse" markerWidth="17" markerHeight="17" orient="auto"><path class="grot" d="M0 0L10 5L0 10z" fill="${esc(r.kolor)}"/></marker>`).join('') + '</defs>', txt = '', kropki = '';
    for (const [, l] of M.rzeki || []) g += `<polyline class="rzeka" points="${l.map(p => xy(p).join(',')).join(' ')}"/>`;
    const m = new Map();
    for (const r of widoczne) { const i = M.rody.indexOf(r), k = r.kroki.filter(x => M.miejsca[x.miejsce]); punkty(r).forEach(x => m.set(x.miejsce, 1));
      for (let j = 1; j < k.length; j++) { const p = xy(M.miejsca[k[j - 1].miejsce]), q = xy(M.miejsca[k[j].miejsce]); if (p + '' === q + '') continue;
        g += `<path class="trasa" d="M${p} Q${((p[0] + q[0]) / 2 - (q[1] - p[1]) * .16).toFixed(1)},${((p[1] + q[1]) / 2 + (q[0] - p[0]) * .16).toFixed(1)} ${q}" fill="none" stroke="${esc(r.kolor)}" stroke-width="${akt < 0 ? 3 : 5}" marker-end="url(#${zn}s${i})"/>`; }
      if (r.gniazdo && M.miejsca[r.gniazdo.miejsce] && k.length) g += `<path class="trasa" d="M${xy(M.miejsca[r.gniazdo.miejsce])} L${xy(M.miejsca[k[0].miejsce])}" fill="none" stroke="${esc(r.kolor)}" stroke-width="3" stroke-dasharray="6 7"/>`; }
    const nazwy = new Set(akt < 0 ? [] : [...m.keys()].map(k => M.miejsca[k][2]));
    const miasta = (M.miasta || []).filter(c => !nazwy.has(c[2])).map(c => [xy(c), c[2]]).filter(([p]) => wKadrze(p));
    if (akt < 0) for (const [p, t] of miasta) txt += podpis(...p, t, 'miasto', true);
    for (const k of m.keys()) { const p = xy(M.miejsca[k]); kropki += `<circle cx="${p[0]}" cy="${p[1]}" r="6"/>`; if (akt >= 0) txt += podpis(...p, M.miejsca[k][2] || k, '', true); }
    if (akt >= 0) for (const [p, t] of miasta) txt += podpis(...p, t, 'miasto', false);
    for (const [p] of miasta) g += `<rect class="miasto" x="${p[0] - 5}" y="${p[1] - 5}" width="10" height="10"/>`;
    for (const [n, l] of M.rzeki || []) { const s = l.map(xy).filter(p => p[0] > 60 && p[0] < W - 120 && p[1] > 50 && p[1] < H - 50); if (s.length) txt += podpis(...s[s.length >> 1], n, 'rz', false); }
    svg.innerHTML = g + kropki + txt;
  };
  const lista = r => `<ol>${punkty(r).map(k => `<li style="--c:${esc(r.kolor)}"><span>${esc(k.kiedy)}</span><b>${esc(M.miejsca[k.miejsce][2])}</b>${esc(k.opis)}</li>`).join('')}</ol>`;
  const uklad = w => `<div class="mapa-uklad"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa schematyczna. Opis kolejnych miejsc jest obok."></svg><div class="kroki"${w ? ' aria-live="polite"' : ''}></div></div><p class="mala">${esc(M.uwaga || '')}</p>`;
  const odswiezane = [];

  // mapy jednego rodu: strona rodu i wydruk
  for (const el of document.querySelectorAll('[data-mapa]')) {
    const i = M.rody.findIndex(r => r.slug === el.dataset.mapa); if (i < 0) continue;
    el.classList.add('mapa', 'jasna'); el.innerHTML = uklad(false); el.querySelector('.kroki').innerHTML = lista(M.rody[i]);
    if (!M.rody[i].gniazdo) el.querySelector('.mala').textContent = 'Mapa schematyczna: rzeki i położenie wsi są przybliżone.';
    const svg = el.querySelector('svg'); odswiezane.push(() => rysuj(svg, i));
  }

  // duża mapa z wyborem rodu; adres mapa.html#gajewscy otwiera od razu wybrany ród
  const cel = document.getElementById('mapa');
  if (cel) {
    cel.innerHTML = `<div class="fam" role="group" aria-label="Wybierz ród"></div>${uklad(true)}`;
    const fam = cel.firstChild, svg = cel.querySelector('svg'), kroki = cel.querySelector('.kroki'); let akt = -1;
    const zAdresu = () => { akt = M.rody.findIndex(r => r.slug === location.hash.slice(1)); };
    const rys = () => {
      rysuj(svg, akt); const r = M.rody[akt];
      kroki.innerHTML = !r ? `<h2>Wszystkie rody</h2><p>Wybierz ród, aby przybliżyć mapę i przeczytać jego drogę.</p><ol>${M.rody.map(q => `<li style="--c:${esc(q.kolor)}"><b><a href="#${q.slug}">${esc(q.nazwa)}</a></b>${esc(q.kroki.map(k => M.miejsca[k.miejsce]?.[2]).filter((x, i, a) => x && x !== a[i - 1]).join(' → '))}</li>`).join('')}</ol>`
        : `<h2>${esc(r.nazwa)}</h2>${lista(r)}<p class="akcje"><a class="guzik" href="${baza}rody/${r.slug}.html">Historia rodu</a><a class="guzik obrys" href="${baza}druk/${r.slug}.html">Drukuj lub zapisz PDF</a></p>`;
      fam.innerHTML = `<button data-i="-1" aria-pressed="${akt < 0}"${akt < 0 ? ' class="akt"' : ''}>Wszystkie</button>` + M.rody.map((q, i) => `<button data-i="${i}" aria-pressed="${i === akt}"${i === akt ? ' class="akt"' : ''}><i style="background:${esc(q.kolor)}"></i>${esc(q.nazwa)}</button>`).join('');
    };
    fam.onclick = e => { const x = e.target.closest('[data-i]'); if (!x) return; akt = +x.dataset.i; history.replaceState(null, '', akt < 0 ? location.pathname + location.search : '#' + M.rody[akt].slug); rys(); fam.querySelector(`[data-i="${akt}"]`).focus(); };
    addEventListener('hashchange', () => { zAdresu(); rys(); cel.scrollIntoView({ block: 'nearest' }); });
    zAdresu(); odswiezane.push(rys);
  }
  odswiezane.forEach(f => f()); let szer = innerWidth; addEventListener('resize', () => { if (innerWidth !== szer) { szer = innerWidth; odswiezane.forEach(f => f()); } });
})();
