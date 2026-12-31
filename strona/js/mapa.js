// Schematyczna mapa wędrówek; dane z tresci/migracje.json
(() => {
  const M = window.MIGRACJE; if (!M?.rody?.length) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), W = 800, cel = document.getElementById('mapa');
  const uz = [...new Set(M.rody.flatMap(r => [...r.kroki, ...(r.gniazdo ? [r.gniazdo] : [])].map(k => k.miejsce)))].filter(k => M.miejsca[k]), P = uz.map(k => M.miejsca[k]);
  const lo = P.map(p => p[1]), la = P.map(p => p[0]), a = Math.min(...lo) - .1, b = Math.max(...lo) + .1, c = Math.min(...la) - .05, d = Math.max(...la) + .05, cs = Math.cos((c + d) / 2 * Math.PI / 180), H = Math.round(Math.min(900, Math.max(420, W * (d - c) / ((b - a) * cs)))), xy = k => { const [y, x] = M.miejsca[k]; return [(x - a) / (b - a) * W, (d - y) / (d - c) * H]; };
  let akt = 0; const wid = new Set(M.rody.map((_, i) => i));
  cel.innerHTML = `<div class="fam"></div><div class="mapa-uklad"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa schematyczna. Opis kolejnych miejsc jest obok."></svg><div class="kroki" aria-live="polite"></div></div><p class="mala">${esc(M.uwaga || '')}</p>`;
  const [fam, uk] = cel.children, svg = uk.children[0], kroki = uk.children[1];
  const rys = () => {
    let g = '<defs>' + M.rody.map((r, i) => `<marker id="s${i}" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="17" markerHeight="17" orient="auto"><path d="M0 0L10 5L0 10z" fill="${esc(r.kolor)}"/></marker>`).join('') + '</defs>'; const m = new Set();
    M.rody.forEach((r, i) => { if (!wid.has(i)) return; const k = r.kroki.filter(x => M.miejsca[x.miejsce]); k.forEach(x => m.add(x.miejsce));
      for (let j = 1; j < k.length; j++) { const [p, q] = [xy(k[j - 1].miejsce), xy(k[j].miejsce)]; g += `<path d="M${p} Q${(p[0] + q[0]) / 2 - (q[1] - p[1]) * .18},${(p[1] + q[1]) / 2 + (q[0] - p[0]) * .18} ${q}" fill="none" stroke="${esc(r.kolor)}" stroke-width="${i === akt ? 5 : 3}" marker-end="url(#s${i})"/>`; }
      if (r.gniazdo && M.miejsca[r.gniazdo.miejsce] && k.length) { m.add(r.gniazdo.miejsce); g += `<path d="M${xy(r.gniazdo.miejsce)} L${xy(k[0].miejsce)}" fill="none" stroke="${esc(r.kolor)}" stroke-width="3" stroke-dasharray="6 7"/>`; } });
    const maly = innerWidth < 600, sz = maly ? 15.5 : 7.4, odst = maly ? 31 : 15, podpis = new Set((maly ? [M.rody[akt]] : M.rody).flatMap(r => [...r.kroki, ...(r.gniazdo ? [r.gniazdo] : [])].map(q => q.miejsce)));
    const zaj = []; for (const k of m) { const [x, y] = xy(k), t = podpis.has(k) ? M.miejsca[k][2] || k : '', l = t.length * sz, gora = y - 9, dol = y + (maly ? 32 : 21);
      // podpis staje w pierwszym wolnym miejscu wokół punktu
      const poz = [[x + 10, gora], [x - 10 - l, gora], [x + 10, dol], [x - 10 - l, dol], [x + 10, dol + odst]].filter(q => q[0] > 0 && q[0] + l < W);
      const kol = q => zaj.filter(o => Math.abs(o[1] - q[1]) < odst && q[0] < o[0] + o[2] && q[0] + l > o[0]).length, [tx, ty] = poz.reduce((n, q) => (kol(q) < kol(n) ? q : n), poz[0] || [x + 10, gora]);
      if (t) zaj.push([tx, ty, l]); g += `<circle cx="${x}" cy="${y}" r="6"/><text x="${tx < x ? x - 10 : tx}" y="${ty}"${tx < x ? ' text-anchor="end"' : ''}>${esc(t)}</text>`; }
    svg.innerHTML = g; const r = M.rody[akt];
    kroki.innerHTML = `<h2>${esc(r.nazwa)}</h2><ol>${[...r.kroki, ...(r.gniazdo ? [r.gniazdo] : [])].map(k => `<li style="--c:${esc(r.kolor)}"><span>${esc(k.kiedy)}</span><b>${esc(M.miejsca[k.miejsce]?.[2] || k.miejsce)}</b>${esc(k.opis)}</li>`).join('')}</ol>`;
    fam.innerHTML = M.rody.map((r, i) => `<button data-i="${i}" aria-pressed="${wid.has(i)}"${i === akt ? ' class="akt"' : ''}><i style="background:${esc(r.kolor)}"></i>${esc(r.nazwa)}</button>`).join('');
  };
  fam.onclick = e => { const x = e.target.closest('[data-i]'); if (!x) return; const i = +x.dataset.i; if (wid.has(i) && akt === i && wid.size > 1) { wid.delete(i); akt = [...wid][0]; } else { wid.add(i); akt = i; } rys(); fam.querySelector(`[data-i="${i}"]`).focus(); };
  rys(); addEventListener('resize', rys);
})();
