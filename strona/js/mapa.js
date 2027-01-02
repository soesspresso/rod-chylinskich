// Mapa wędrówek; dane z tresci/migracje.json. Na stronach: Leaflet i OpenStreetMap. W wydrukach (bez Leafletu): rysunek schematyczny.
(() => {
  const M = window.MIGRACJE; if (!M?.rody?.length) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), W = 800, H = 620;
  const baza = document.body.dataset.baza || '', punkty = r => [...r.kroki, ...(r.gniazdo ? [r.gniazdo] : []), ...(r.boczne || [])].filter(k => M.miejsca[k.miejsce]);
  // połączenia niepewne: gniazdo rodu oraz „boczne”, czyli rodzina matki albo żony; punkty bez numeru kroku
  const numer = (r, k, i) => k === r.gniazdo ? 'G' : (r.boczne || []).includes(k) ? '?' : i + 1;
  const niepewne = r => [...(r.gniazdo && r.kroki.length ? [[r.gniazdo.miejsce, r.kroki[0].miejsce]] : []), ...(r.boczne || []).filter(b => b.do).map(b => [b.miejsce, b.do])].filter(p => p.every(x => M.miejsca[x]));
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
      for (const [a, b] of niepewne(r)) g += `<path class="trasa" d="M${xy(M.miejsca[a])} L${xy(M.miejsca[b])}" fill="none" stroke="${esc(r.kolor)}" stroke-width="3" stroke-dasharray="6 7"/>`; }
    const nazwy = new Set(akt < 0 ? [] : [...m.keys()].map(k => M.miejsca[k][2]));
    const miasta = (M.miasta || []).filter(c => !nazwy.has(c[2])).map(c => [xy(c), c[2]]).filter(([p]) => wKadrze(p));
    if (akt < 0) for (const [p, t] of miasta) txt += podpis(...p, t, 'miasto', true);
    for (const k of m.keys()) { const p = xy(M.miejsca[k]); kropki += `<circle cx="${p[0]}" cy="${p[1]}" r="6"/>`; if (akt >= 0) txt += podpis(...p, M.miejsca[k][2] || k, '', true); }
    if (akt >= 0) for (const [p, t] of miasta) txt += podpis(...p, t, 'miasto', false);
    for (const [p] of miasta) g += `<rect class="miasto" x="${p[0] - 5}" y="${p[1] - 5}" width="10" height="10"/>`;
    for (const [n, l] of M.rzeki || []) { const s = l.map(xy).filter(p => p[0] > 60 && p[0] < W - 120 && p[1] > 50 && p[1] < H - 50); if (s.length) txt += podpis(...s[s.length >> 1], n, 'rz', false); }
    svg.innerHTML = g + kropki + txt;
  };
  // Mapa prawdziwa. Zwraca funkcję pokazującą ród o danym numerze albo wszystkie (-1).
  const PODKLAD = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', dotyk = matchMedia('(pointer:coarse)').matches;
  const osm = (el, lista) => {
    const map = L.map(el, { scrollWheelZoom: false, dragging: !dotyk, zoomSnap: .5, maxZoom: 17, minZoom: 5 });
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    map.zoomControl.setPosition('topright'); map.zoomControl._zoomInButton.title = 'Przybliż'; map.zoomControl._zoomOutButton.title = 'Oddal';
    map.zoomControl._zoomInButton.setAttribute('aria-label', 'Przybliż'); map.zoomControl._zoomOutButton.setAttribute('aria-label', 'Oddal');
    // kółko myszy przybliża dopiero po kliknięciu mapy, żeby nie przeszkadzało w przewijaniu strony
    map.on('click', () => map.scrollWheelZoom.enable()); el.addEventListener('mouseleave', () => map.scrollWheelZoom.disable());
    const kafle = L.tileLayer(PODKLAD, { maxZoom: 19, attribution: '© autorzy <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    const brak = document.createElement('p'); brak.className = 'brak-podkladu'; brak.hidden = true; brak.setAttribute('role', 'status'); brak.textContent = 'Podkład mapy się nie wczytał. Miejsca i linie są poprawne, spróbuj odświeżyć stronę.'; el.after(brak);
    let wczytane = 0; kafle.on('tileload', () => { wczytane++; brak.hidden = true; }).on('tileerror', () => { if (!wczytane) brak.hidden = false; });
    const warstwa = L.layerGroup().addTo(map); let znaki = {};
    const linia = (a, b, kolor, kreski) => {
      const p = map.project(a, 12), q = map.project(b, 12), d = q.subtract(p); if (Math.hypot(d.x, d.y) < 1) return;
      const c = kreski ? p.add(q).divideBy(2) : L.point((p.x + q.x) / 2 - d.y * .16, (p.y + q.y) / 2 + d.x * .16), pkt = [];
      for (let i = 0; i <= 24; i++) { const t = i / 24, u = 1 - t; pkt.push(map.unproject(L.point(u * u * p.x + 2 * u * t * c.x + t * t * q.x, u * u * p.y + 2 * u * t * c.y + t * t * q.y), 12)); }
      const dash = kreski ? '7 8' : null;
      L.polyline(pkt, { color: '#14213d', weight: 7, dashArray: dash, interactive: false }).addTo(warstwa); L.polyline(pkt, { color: kolor, weight: 4, dashArray: dash, interactive: false }).addTo(warstwa);
      if (!kreski) L.marker(pkt[12], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'strzalka', iconSize: [20, 20], html: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 2L18 10L4 18z" fill="${esc(kolor)}" stroke="#14213d" stroke-width="2" stroke-linejoin="round" transform="rotate(${(Math.atan2(d.y, d.x) * 180 / Math.PI).toFixed(1)} 10 10)"/></svg>` }) }).addTo(warstwa);
    };
    const pokaz = akt => {
      warstwa.clearLayers(); map.closePopup(); znaki = {}; const widoczne = akt < 0 ? M.rody : [M.rody[akt]], gdzie = new Map();
      for (const r of widoczne) {
        const k = r.kroki.filter(x => M.miejsca[x.miejsce]);
        for (let j = 1; j < k.length; j++) linia(M.miejsca[k[j - 1].miejsce].slice(0, 2), M.miejsca[k[j].miejsce].slice(0, 2), r.kolor, false);
        for (const [a, b] of niepewne(r)) linia(M.miejsca[a].slice(0, 2), M.miejsca[b].slice(0, 2), r.kolor, true);
        punkty(r).forEach((x, i) => gdzie.set(x.miejsce, [...(gdzie.get(x.miejsce) || []), { ...x, nr: numer(r, x, i), r }]));
      }
      for (const [kod, wpisy] of gdzie) {
        const m = M.miejsca[kod], nr = akt < 0 ? '' : wpisy.map(x => x.nr).join(', '), bok = akt < 0 ? 16 : 28;
        znaki[kod] = L.marker(m.slice(0, 2), { title: m[2], alt: m[2], riseOnHover: true, icon: L.divIcon({ className: 'pkt' + (akt < 0 ? ' maly' : ''), iconSize: [akt < 0 ? bok : Math.max(bok, 12 + nr.length * 8), bok], html: nr }) })
          .bindPopup(`<b>${esc(m[2])}</b>${wpisy.map(x => `<p>${akt < 0 ? `<a href="#${x.r.slug}">${esc(x.r.nazwa)}</a>, ` : ''}${esc(x.kiedy)}<br>${esc(x.opis)}</p>`).join('')}${m[3] ? `<p class="przyb">${esc(m[3])}</p>` : ''}`, { maxWidth: 260 })
          .bindTooltip(esc(m[2]), { direction: 'top', offset: [0, -bok / 2] }).addTo(warstwa);
      }
      map.invalidateSize(); map.fitBounds(L.latLngBounds([...gdzie.keys()].map(k => M.miejsca[k].slice(0, 2))), { padding: [38, 38], maxZoom: 13, animate: false });
    };
    lista.addEventListener('click', e => { const b = e.target.closest('[data-kod]'), z = b && znaki[b.dataset.kod]; if (!z) return; map.setView(z.getLatLng(), Math.max(map.getZoom(), 12)); z.openPopup(); el.scrollIntoView({ block: 'nearest' }); });
    return pokaz;
  };
  const lista = r => `<ol>${punkty(r).map((k, i) => `<li style="--c:${esc(r.kolor)}"><span>${esc(k.kiedy)}</span><b>${window.L ? `<button type="button" data-kod="${esc(k.miejsce)}"><i>${numer(r, k, i)}</i>${esc(M.miejsca[k.miejsce][2])}</button>` : esc(M.miejsca[k.miejsce][2])}</b>${esc(k.opis)}</li>`).join('')}</ol>`;
  const uklad = w => `<div class="mapa-uklad">${window.L ? '<div><div class="osm" role="region" aria-label="Mapa wędrówek. Opis kolejnych miejsc jest obok."></div></div>' : `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa schematyczna. Opis kolejnych miejsc jest obok."></svg>`}<div class="kroki"${w ? ' aria-live="polite"' : ''}></div></div><p class="mala">${esc((window.L ? M.uwagaOsm + (dotyk ? ' Na telefonie przesuwaj i przybliżaj mapę dwoma palcami.' : ' Kliknij mapę, aby przybliżać kółkiem myszy.') : M.uwaga) || '')}</p>`;
  const odswiezane = [];

  // mapy jednego rodu: strona rodu i wydruk
  for (const el of document.querySelectorAll('[data-mapa]')) {
    const i = M.rody.findIndex(r => r.slug === el.dataset.mapa); if (i < 0) continue;
    el.classList.add('mapa', 'jasna'); el.innerHTML = uklad(false); el.querySelector('.kroki').innerHTML = lista(M.rody[i]);
    if (window.L) { osm(el.querySelector('.osm'), el.querySelector('.kroki'))(i); continue; }
    if (!niepewne(M.rody[i]).length) el.querySelector('.mala').textContent = 'Mapa schematyczna: rzeki i położenie wsi są przybliżone.';
    const svg = el.querySelector('svg'); odswiezane.push(() => rysuj(svg, i));
  }

  // duża mapa z wyborem rodu; adres mapa.html#gajewscy otwiera od razu wybrany ród
  const cel = document.getElementById('mapa');
  if (cel) {
    cel.innerHTML = `<div class="fam" role="group" aria-label="Wybierz ród"></div>${uklad(true)}`;
    const fam = cel.firstChild, svg = cel.querySelector('svg'), kroki = cel.querySelector('.kroki'), pokaz = window.L ? osm(cel.querySelector('.osm'), kroki) : a => rysuj(svg, a); let akt = -1;
    const zAdresu = () => { akt = M.rody.findIndex(r => r.slug === location.hash.slice(1)); };
    const rys = () => {
      const r = M.rody[akt];
      kroki.innerHTML = !r ? `<h2>Wszystkie rody</h2><p>Wybierz ród, aby przybliżyć mapę i przeczytać jego drogę.</p><ol>${M.rody.map(q => `<li style="--c:${esc(q.kolor)}"><b><a href="#${q.slug}">${esc(q.nazwa)}</a></b>${esc(q.kroki.map(k => M.miejsca[k.miejsce]?.[2]).filter((x, i, a) => x && x !== a[i - 1]).join(' → '))}</li>`).join('')}</ol>`
        : `<h2>${esc(r.nazwa)}</h2>${lista(r)}<p class="akcje"><a class="guzik" href="${baza}rody/${r.slug}.html">Historia rodu</a><a class="guzik obrys" href="${baza}druk/${r.slug}.html">Drukuj lub zapisz PDF</a></p>`;
      fam.innerHTML = `<button data-i="-1" aria-pressed="${akt < 0}"${akt < 0 ? ' class="akt"' : ''}>Wszystkie</button>` + M.rody.map((q, i) => `<button data-i="${i}" aria-pressed="${i === akt}"${i === akt ? ' class="akt"' : ''}><i style="background:${esc(q.kolor)}"></i>${esc(q.nazwa)}</button>`).join('');
      pokaz(akt);
    };
    fam.onclick = e => { const x = e.target.closest('[data-i]'); if (!x) return; akt = +x.dataset.i; history.replaceState(null, '', akt < 0 ? location.pathname + location.search : '#' + M.rody[akt].slug); rys(); fam.querySelector(`[data-i="${akt}"]`).focus(); };
    addEventListener('hashchange', () => { zAdresu(); rys(); cel.scrollIntoView({ block: 'nearest' }); });
    zAdresu(); odswiezane.push(rys);
  }
  odswiezane.forEach(f => f()); let szer = innerWidth; addEventListener('resize', () => { if (innerWidth !== szer) { szer = innerWidth; odswiezane.forEach(f => f()); } });
})();
