// Odczyt i zapis GEDCOM 5.5.1 bez strat.
// Każdy węzeł pamięta oryginalną linię (raw). Zapis niezmienionego węzła oddaje ją znak w znak,
// więc pola nieznane (np. z podkreśleniem) przechodzą nietknięte.

const LINIA = /^\s*(\d{1,2})\s+(?:(@[^@\s][^@]*@)\s+)?([A-Z0-9_]+)(?: (.*))?$/s;

export function dekoduj(bajty) {
  const b = bajty instanceof Uint8Array ? bajty : new Uint8Array(bajty);
  if ((b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff)) {
    throw new Error('Plik jest zapisany w UTF-16. Wyeksportuj GEDCOM w kodowaniu UTF-8 (tak robi MyHeritage).');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(b);
  } catch {
    throw new Error('Plik nie jest poprawnym UTF-8. Nie wczytuję go, bo polskie litery mogłyby się uszkodzić.');
  }
}

export function parsuj(tekst) {
  const bom = tekst.charCodeAt(0) === 0xfeff;
  if (bom) tekst = tekst.slice(1);
  const dok = { bom, eol: /\r\n/.test(tekst) ? '\r\n' : /\n/.test(tekst) ? '\n' : /\r/.test(tekst) ? '\r' : '\n', rekordy: [], wstep: [], uwagi: [] };
  const re = /([^\r\n]*)(\r\n|\n|\r|$)/g;
  let m, nr = 0, stos = [], ostatni = null;
  while ((m = re.exec(tekst)) !== null) {
    if (m[0] === '') break;
    nr++;
    const raw = { t: m[1], e: m[2] };
    const p = LINIA.exec(m[1]);
    if (!p) {
      // Linia bez numeru poziomu: MyHeritage i inne programy bywa, że łamią tak długie notatki.
      if (ostatni) {
        ostatni.raw.push(raw);
        if (m[1].trim()) { ostatni.value += '\n' + m[1]; dok.uwagi.push({ linia: nr, opis: 'linia bez numeru poziomu, dołączona do poprzedniego pola' }); }
      } else dok.wstep.push(raw);
      continue;
    }
    const w = { level: +p[1], xref: p[2] || '', tag: p[3], value: p[4] ?? '', children: [], raw: [raw], linia: nr };
    while (stos.length && stos[stos.length - 1].level >= w.level) stos.pop();
    if (w.level === 0) dok.rekordy.push(w);
    else if (stos.length) {
      const rodzic = stos[stos.length - 1];
      if (w.level > rodzic.level + 1) dok.uwagi.push({ linia: nr, opis: 'przeskok poziomu' });
      rodzic.children.push(w);
    } else { dok.uwagi.push({ linia: nr, opis: 'pole poza rekordem' }); dok.rekordy.push(w); }
    stos.push(w); ostatni = w;
  }
  if (dok.rekordy[0]?.tag !== 'HEAD') throw new Error('To nie wygląda na plik GEDCOM: brak nagłówka HEAD na początku.');
  return dok;
}

export function zapisz(dok) {
  const L = [...dok.wstep];
  const idz = w => {
    if (w.raw) for (const r of w.raw) L.push(r);
    else {
      const [pierwsza, ...reszta] = String(w.value).split('\n');
      L.push({ t: w.level + (w.xref ? ' ' + w.xref : '') + ' ' + w.tag + (pierwsza !== '' ? ' ' + pierwsza : ''), e: dok.eol });
      for (const r of reszta) L.push({ t: (w.level + 1) + ' CONT' + (r ? ' ' + r : ''), e: dok.eol });
    }
    for (const c of w.children) idz(c);
  };
  for (const r of dok.rekordy) idz(r);
  let s = dok.bom ? '\ufeff' : '';
  L.forEach((l, i) => { s += l.t + (l.e || (i < L.length - 1 ? dok.eol : '')); });
  return s;
}

// --- pomocnicze ---
export const dziecko = (w, tag) => w?.children.find(c => c.tag === tag);
export const dzieci = (w, tag) => (w ? w.children.filter(c => c.tag === tag) : []);
export const wartosc = (w, tag) => dziecko(w, tag)?.value.trim() || '';
export const czyWskaznik = v => /^@[^@#\s][^@]*@$/.test(String(v).trim());

// Pełny tekst pola razem z kontynuacjami CONC (bez łamania) i CONT (nowa linia).
export function tekst(w) {
  if (!w) return '';
  let s = w.value;
  for (const c of w.children) {
    if (c.tag === 'CONC') s += c.value;
    else if (c.tag === 'CONT') s += '\n' + c.value;
  }
  return s.replace(/@@/g, '@');
}

export function wezel(level, tag, value = '', children = [], xref = '') {
  return { level, xref, tag, value, children, raw: null };
}

// Tworzy pole tekstowe, dzieląc długie linie na CONC (limit 255 znaków w GEDCOM 5.5.1).
export function wezelTekstowy(level, tag, txt, xref = '') {
  const w = wezel(level, tag, '', [], xref);
  ustawTekst(w, txt);
  return w;
}

export function ustawTekst(w, txt) {
  const inne = w.children.filter(c => c.tag !== 'CONC' && c.tag !== 'CONT');
  const kon = [];
  String(txt).replace(/\r\n?/g, '\n').split('\n').forEach((lin, i) => {
    // @ podwajamy zgodnie ze standardem
    const kawalki = potnij([...lin.replace(/@/g, '@@')]);
    if (i === 0) w.value = kawalki[0]; else kon.push(wezel(w.level + 1, 'CONT', kawalki[0]));
    for (const k of kawalki.slice(1)) kon.push(wezel(w.level + 1, 'CONC', k));
  });
  w.raw = null;
  w.children = [...kon, ...inne];
}

function potnij(z) {
  const wyn = [], MAX = 200;
  while (z.length > MAX) {
    let i = MAX;
    // nie dziel przy spacji (część programów ją gubi) ani w środku pary @@
    while (i > 100 && (z[i] === ' ' || z[i - 1] === ' ' || z[i - 1] === '@')) i--;
    wyn.push(z.slice(0, i).join('')); z = z.slice(i);
  }
  wyn.push(z.join(''));
  return wyn;
}

export function ustawWartosc(w, v) { if (w.value !== v) { w.value = v; w.raw = null; } }

export function ustawPole(rodzic, tag, v) {
  let c = dziecko(rodzic, tag);
  if (!v) { if (c) rodzic.children = rodzic.children.filter(x => x !== c); return null; }
  if (!c) { c = wezel(rodzic.level + 1, tag, v); rodzic.children.push(c); } else ustawWartosc(c, v);
  return c;
}

export function dodajRekord(dok, w) {
  const i = dok.rekordy.findIndex(r => r.tag === 'TRLR');
  if (i < 0) dok.rekordy.push(w); else dok.rekordy.splice(i, 0, w);
  return w;
}

export function nowyXref(dok, litera) {
  const zaj = new Set(dok.rekordy.map(r => r.xref));
  let n = 0;
  for (const x of zaj) { const m = new RegExp('^@' + litera + '(\\d+)@$').exec(x); if (m) n = Math.max(n, +m[1]); }
  do n++; while (zaj.has(`@${litera}${n}@`));
  return `@${litera}${n}@`;
}
