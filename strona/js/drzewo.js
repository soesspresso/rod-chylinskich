// Interaktywne drzewo w SVG. Rysowane są tylko karty widoczne na ekranie, więc duże drzewa działają płynnie.
(() => {
  const { O, F, R, esc, imie, lata, zwiazki, pole, karta, ma } = window.Rody;
  // w drzewie jedna para rodziców: rodzeni przed przybranymi (wszyscy są na karcie osoby)
  const rodzice = id => { const l = O[id].fc || [], f = l.find(x => !x[1]) || l[0]; return f ? F[f[0]].r : []; };
  const $ = i => document.getElementById(i), W = 176, H = 64, GX = 16, GY = 56, SP = 8, NS = 'http://www.w3.org/2000/svg';
  const plotno = $('plotno'), panel = $('panel');
  plotno.innerHTML = '<svg aria-hidden="true"><g class="swiat"><path class="wiez"/><g class="karty"></g></g></svg>';
  const svg = plotno.firstChild, swiat = svg.firstChild, wiez = swiat.firstChild, warstwa = swiat.lastChild;
  let centrum = R.start, wyb = '', wezly = [], vx = 0, vy = 0, z = 1, zywe = new Map(), klatka = 0;

  function uklad(id, widok, gen) {
    const n = [], linie = [];
    const dodaj = (id, x, y, r) => { const w = { id, x, y, r, k: n.length }; n.push(w); return w; };
    const luk = (x1, y1, x2, y2) => { const s = (y1 + y2) / 2; linie.push(`M${x1} ${y1}V${s}H${x2}V${y2}`); };
    // Przodkowie: liście zajmują kolejne miejsca, rodzic dziecka stoi nad środkiem.
    let nast = 0;
    const gora = (id, g, droga) => {
      const r = g < gen ? [...new Set(rodzice(id))].filter(x => !droga.has(x)) : [];
      if (!r.length) { const w = dodaj(id, nast * (W + GX), -g * (H + GY), 'p'); w.wiecej = g >= gen && rodzice(id).length > 0; nast++; return w; }
      const d = new Set(droga).add(id), k = r.map(x => gora(x, g + 1, d)), w = dodaj(id, (k[0].x + k[k.length - 1].x) / 2, -g * (H + GY), 'p');
      for (const q of k) luk(w.x + W / 2, w.y, q.x + W / 2, q.y + H); return w;
    };
    // Potomkowie: osoba z małżonkami obok, dzieci pod właściwym związkiem.
    const dol = (id, g, x0, droga) => {
      const zw = zwiazki(id).filter(q => q.m.length || q.d.length), ms = zw.map(q => q.m[0]).filter(m => m && !droga.has(m)), ow = W + ms.length * (W + SP), y = g * (H + GY), start = n.length, ld = linie.length;
      const dz = g < gen ? zw.flatMap(q => q.d.map(d => [d, q])).filter(([d]) => !droga.has(d)) : [];
      const d = new Set(droga).add(id); let x = x0; const k = [];
      for (const [c, q] of dz) { const s = dol(c, g + 1, x, d); k.push([s, q]); x += s.w + GX; }
      const dw = k.length ? x - GX - x0 : 0; let ox = x0;
      if (dw > ow) { const a = k[0][0].cx, b = k[k.length - 1][0].cx; ox = Math.max(x0, Math.min((a + b) / 2 - ow / 2, x0 + dw - ow)); }
      else if (k.length) { const s = (ow - dw) / 2; for (let i = start; i < n.length; i++) n[i].x += s; for (let i = ld; i < linie.length; i++) linie[i] = przesun(linie[i], s); for (const q of k) q[0].cx += s; }
      const w = dodaj(id, ox, y, 'd'); w.wiecej = g >= gen && zw.some(q => q.d.length);
      const px = new Map(); let mx = ox + W + SP, mi = 0;
      for (const q of zw) { const m = q.m[0]; if (m && !droga.has(m)) { dodaj(m, mx, y, 'm'); linie.push(`M${mx - SP} ${y + H / 2}H${mx}`); px.set(q, mx - SP / 2); mx += W + SP; mi++; } else px.set(q, ox + W / 2); }
      for (const [s, q] of k) { const a = px.get(q), odY = q.m[0] && !droga.has(q.m[0]) ? y + H / 2 : y + H, sr = y + H + GY * (zw.length > 1 ? .3 + .45 * zw.indexOf(q) / (zw.length - 1) : .5); linie.push(`M${a} ${odY}V${sr}H${s.cx}V${y + H + GY}`); }
      return { w: Math.max(ow, dw), cx: ox + W / 2, n: w };
    };
    const przesun = (l, s) => l.replace(/([MH])(-?[\d.]+)/g, (_, c, v) => c + (+v + s));
    let g0;
    if (widok !== 'przodkowie') g0 = dol(id, 0, 0, new Set()).n;
    if (widok !== 'potomkowie') {
      const od = n.length, lod = linie.length, w = gora(id, 0, new Set());
      if (g0) { const s = g0.x - w.x; for (let i = od; i < n.length; i++) n[i].x += s; for (let i = lod; i < linie.length; i++) linie[i] = przesun(linie[i], s); n.splice(w.k, 1); } else g0 = w;
    }
    n.forEach((w, i) => { w.k = i; });
    return { n, d: linie.join(''), g0 };
  }

  const tnij = (s, m) => (s.length > m ? s.slice(0, m - 1).trimEnd() + '…' : s);
  function rysuj() {
    klatka = 0; const b = svg.getBoundingClientRect(); if (!b.width) return;
    swiat.setAttribute('transform', `translate(${vx} ${vy}) scale(${z})`); svg.classList.toggle('daleko', z < .33);
    const x1 = -vx / z - W, x2 = (b.width - vx) / z, y1 = -vy / z - H, y2 = (b.height - vy) / z, nowe = new Set();
    for (const w of wezly) if (w.x > x1 && w.x < x2 && w.y > y1 && w.y < y2) nowe.add(w.k);
    for (const [k, g] of zywe) if (!nowe.has(k)) { g.remove(); zywe.delete(k); }
    const fr = document.createDocumentFragment();
    for (const k of nowe) if (!zywe.has(k)) {
      const w = wezly[k], o = O[w.id], g = document.createElementNS(NS, 'g');
      g.setAttribute('transform', `translate(${w.x} ${w.y})`); g.dataset.k = k;
      g.innerHTML = `<rect width="${W}" height="${H}" rx="6"/><text x="11" y="20">${esc(tnij(o.i || (o.n ? '' : '(bez nazwiska)'), 23))}</text><text class="naz" x="11" y="38">${esc(tnij(o.n || '', 21))}</text><text class="lat" x="11" y="55">${esc(tnij(lata(w.id), 25))}</text>${w.wiecej ? `<text class="wie" x="${W - 9}" y="${w.r === 'p' ? 18 : 56}" text-anchor="end">${w.r === 'p' ? '▲' : '▼'}</text>` : ''}`;
      zywe.set(k, g); fr.append(g);
    }
    warstwa.append(fr); oznacz();
  }
  function oznacz() { for (const [k, g] of zywe) { const w = wezly[k]; g.setAttribute('class', `os ${w.id === centrum ? 'centrum ' : ''}${w.k === wybK ? 'wyb ' : ''}${O[w.id].u ? 'zyje' : ''}`); } }
  const odswiez = () => { klatka ||= requestAnimationFrame(rysuj); };
  let wybK = -1;

  function pokazPanel(id) {
    const k = karta(id, { link: i => `drzewo.html#${i}`, pelna: false });
    panel.innerHTML = `<button class="zamknij" aria-label="Zamknij dane osoby">×</button><h2>${esc(k.naglowek)}</h2>${O[id].l ? `<p class="lata">${esc(O[id].l)}</p>` : ''}${k.drugie ? `<p>${k.drugie}</p>` : ''}<p class="akcje">${id === centrum ? '' : `<button class="guzik ciemny" data-centrum="${esc(id)}">Ustaw w centrum</button>`}<a class="guzik jasny" href="osoba.html#${esc(id)}">Pełna karta</a></p>${k.fakty}${k.rodzina}`;
    panel.scrollTop = 0;
  }
  function wybierz(k, { panelMob = true } = {}) { const w = wezly[k]; if (!w) return; wybK = k; wyb = w.id; pokazPanel(w.id); panel.classList.toggle('otwarty', panelMob); if (panelMob && innerWidth <= 860) plotno.scrollIntoView({ block: 'start' }); oznacz(); $('glos').textContent = `${imie(w.id)}, ${lata(w.id) || 'daty nieznane'}`; }
  function wRamie(w) { const b = svg.getBoundingClientRect(), dolny = panel.classList.contains('otwarty') && innerWidth <= 860 ? Math.max(0, b.bottom - innerHeight * .54) : 0, x = vx + w.x * z, y = vy + w.y * z; if (x < 8) vx += 24 - x; if (x + W * z > b.width) vx -= x + W * z - b.width + 24; if (y < 8) vy += 24 - y; if (y + H * z > b.height - dolny) vy -= y + H * z - b.height + dolny + 24; odswiez(); }
  function skala(n, cx, cy) { const b = svg.getBoundingClientRect(); cx ??= b.width / 2; cy ??= b.height / 2; n = Math.min(2.5, Math.max(.04, n)); vx = cx - (cx - vx) * n / z; vy = cy - (cy - vy) * n / z; z = n; odswiez(); }
  function calosc() { const b = svg.getBoundingClientRect(), xs = wezly.map(w => w.x), ys = wezly.map(w => w.y), a = Math.min(...xs), c = Math.max(...xs) + W, d = Math.min(...ys), e = Math.max(...ys) + H; z = Math.min(1, Math.max(.04, Math.min((b.width - 40) / (c - a), (b.height - 40) / (e - d)))); vx = (b.width - (a + c) * z) / 2; vy = (b.height - (d + e) * z) / 2; odswiez(); }

  function ustaw(id, historia) {
    centrum = id; const widok = $('widok').value, u = uklad(id, widok, +$('pokolenia').value), b = svg.getBoundingClientRect();
    wezly = u.n; zywe.forEach(g => g.remove()); zywe.clear(); wiez.setAttribute('d', u.d);
    z = innerWidth < 700 ? .8 : 1; vx = b.width / 2 - (u.g0.x + W / 2) * z; vy = b.height * (widok === 'przodkowie' ? .78 : widok === 'potomkowie' ? .12 : .45) - H / 2 * z;
    wybierz(u.g0.k, { panelMob: false }); rysuj();
    const h = '#' + id + (widok === 'rodzina' ? '' : '/' + widok); if (historia && location.hash !== h) history.pushState(null, '', h);
    document.title = `${imie(id)}. Drzewo`; $('rod').value = R.seniorzy[O[id].g] === id ? O[id].g : '';
  }
  function zAdresu() { let [id, w] = decodeURIComponent(location.hash.slice(1)).split('/'); if (['przodkowie', 'potomkowie'].includes(w)) $('widok').value = w; else if (id) $('widok').value = 'rodzina'; ustaw(ma(O, id) ? id : R.start, false); }

  // mysz, dotyk, szczypanie
  const pal = new Map(); let ruch = 0, odl = 0, ostatni = { k: -1, t: 0 };
  const poz = e => { const b = svg.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  svg.addEventListener('pointerdown', e => { if (e.button) return; pal.set(e.pointerId, poz(e)); if (pal.size === 1) ruch = 0; odl = 0; });
  svg.addEventListener('pointermove', e => {
    if (!pal.has(e.pointerId)) return; const p = poz(e), s = pal.get(e.pointerId); pal.set(e.pointerId, p);
    if (pal.size === 1) { ruch += Math.hypot(p[0] - s[0], p[1] - s[1]); if (ruch > 6) { svg.setPointerCapture(e.pointerId); vx += p[0] - s[0]; vy += p[1] - s[1]; odswiez(); } }
    else if (pal.size === 2) { const [a, b] = [...pal.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); ruch = 99; if (odl) skala(z * d / odl, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); odl = d; }
  });
  const koniec = e => { if (!pal.delete(e.pointerId)) return; odl = 0; if (e.type !== 'pointerup' || ruch > 6) return;
    const g = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('g.os'); if (!g) return; const k = +g.dataset.k, t = Date.now();
    if (ostatni.k === k && t - ostatni.t < 400) { ustaw(wezly[k].id, true); ostatni.k = -1; return; } ostatni = { k, t }; wybierz(k); wRamie(wezly[k]); };
  svg.addEventListener('pointerup', koniec); svg.addEventListener('pointercancel', koniec);
  svg.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = poz(e); skala(z * Math.exp(-e.deltaY * (e.deltaMode ? .04 : .0015)), x, y); }, { passive: false });

  plotno.addEventListener('keydown', e => {
    const kier = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key], w = wezly[wybK];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (kier && e.shiftKey) { vx -= kier[0] * 80; vy -= kier[1] * 80; odswiez(); }
    else if (kier && w) { let n = null, m = Infinity; for (const q of wezly) { const dx = q.x - w.x, dy = q.y - w.y, wz = dx * kier[0] + dy * kier[1], bok = Math.abs(dx * kier[1]) + Math.abs(dy * kier[0]); if (wz <= 0 || (kier[0] && bok > 1)) continue; const s = wz * 4 + bok; if (s < m) { m = s; n = q; } } if (n) { wybierz(n.k); wRamie(n); } }
    else if (e.key === 'Enter' && wyb) ustaw(wyb, true); else if (e.key === '+' || e.key === '=') skala(z * 1.25); else if (e.key === '-') skala(z / 1.25); else if (e.key === '0') calosc(); else if (e.key === 'Escape') panel.classList.remove('otwarty'); else return;
    e.preventDefault();
  });
  panel.addEventListener('click', e => { const b = e.target.closest('button,a[data-os]'); if (!b) return; if (b.classList.contains('zamknij')) { panel.classList.remove('otwarty'); plotno.focus(); return; } const id = b.dataset.centrum || b.dataset.os; if (id) { e.preventDefault(); ustaw(id, true); } });
  $('plus').onclick = () => skala(z * 1.3); $('minus').onclick = () => skala(z / 1.3); $('calosc').onclick = calosc;
  $('rod').onchange = e => { const id = R.seniorzy[e.target.value]; if (!id) return; $('widok').value = 'potomkowie'; ustaw(id, true); };
  $('widok').onchange = $('pokolenia').onchange = () => ustaw(centrum, true);
  document.querySelectorAll('[data-szukaj]').forEach(el => pole(el, id => { ustaw(id, true); plotno.focus({ preventScroll: true }); }));
  addEventListener('popstate', zAdresu); addEventListener('resize', odswiez);
  if (!R.start) { panel.innerHTML = '<p>Drzewo jest puste.</p>'; return; }
  zAdresu(); window.__drzewo = { stan: () => ({ wezly: wezly.length, karty: zywe.size, z, vx, vy, centrum, wyb }), wezly: () => wezly };
})();
