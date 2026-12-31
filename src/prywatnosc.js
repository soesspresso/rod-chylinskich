// Tworzy publiczny wariant GEDCOM. Zasada: na stronę trafia tylko to, co przejdzie przez tę funkcję.
import { parsuj, zapisz, dziecko, dzieci, wartosc, tekst, czyWskaznik, wezel, wezelTekstowy } from './gedcom.js';
import { zbudujModel, ustalZyjacych, norm, kid } from './model.js';
import { parsujDate, dataPl } from './daty.js';

export const TRYBY = ['jawnie', 'bez-szczegolow', 'ukryj'];
const ZNANE = ['trybZyjacych', 'ukryjNiepelnoletnich', 'wyjatki', 'publikujDaneKontaktowe', 'publikujPrzyczynyZgonu', 'publikujOdnosnikiDoZdjec', 'indeksowanieWWyszukiwarkach', 'osobaStartowa', 'adres'];

// Literówka w ustawieniach ma zatrzymać pracę, a nie po cichu ujawnić dane.
export function sprawdzUstawienia(u) {
  if (!TRYBY.includes(u?.trybZyjacych)) throw new Error(`ustawienia.json: "trybZyjacych" musi mieć jedną z wartości: ${TRYBY.join(', ')}. Jest: ${JSON.stringify(u?.trybZyjacych)}.`);
  for (const k of Object.keys(u)) if (!ZNANE.includes(k)) throw new Error(`ustawienia.json: nieznane ustawienie "${k}" (literówka?).`);
  if ('ukryjNiepelnoletnich' in u && typeof u.ukryjNiepelnoletnich !== 'boolean') throw new Error('ustawienia.json: "ukryjNiepelnoletnich" musi mieć wartość true albo false.');
  if (!Array.isArray(u.wyjatki)) throw new Error('ustawienia.json: "wyjatki" musi być listą.');
  const w = new Map();
  for (const x of u.wyjatki) {
    const id = kid(typeof x === 'string' ? x : x?.id ?? ''), tryb = typeof x === 'string' ? 'ukryj' : x?.tryb ?? 'ukryj';
    if (!id || !TRYBY.includes(tryb)) throw new Error(`ustawienia.json: niepoprawny wyjątek ${JSON.stringify(x)}. Przykład: {"id": "I123", "tryb": "ukryj"}`);
    if (typeof x === 'object') for (const k of Object.keys(x)) if (!['id', 'tryb'].includes(k)) throw new Error(`ustawienia.json: wyjątek ${id} ma nieznane pole "${k}". Nie wpisuj tu nazwisk ani powodów, ten plik trafia do repozytorium.`);
    w.set(id, tryb);
  }
  return w;
}

// Wiek liczony ostrożnie: przy samym roku urodzenia osoba uchodzi za dziecko do końca roku, w którym kończy 18 lat.
export function wiekOsoby(o, rok) {
  const u = o.zdarzenia.filter(e => ['BIRT', 'CHR', 'BAPM'].includes(e.tag)).map(e => e.data?.rMax).filter(r => r != null);
  return !u.length ? 'nieznany' : rok - Math.max(...u) < 19 ? 'dziecko' : 'dorosly';
}

export function ustalTryby(model, ustawienia, rok) {
  const wyj = sprawdzUstawienia(ustawienia), zyjacy = ustalZyjacych(model, rok);
  const brak = [...wyj.keys()].filter(id => !model.osoby.has(id));
  if (brak.length) throw new Error(`Wyjątki z ustawienia.json, których nie ma w pliku GEDCOM: ${brak.join(', ')}. Sprawdź identyfikatory, bo po nowym eksporcie mogły się zmienić.`);
  const tryby = new Map();
  const r = rok ?? new Date().getFullYear();
  for (const [id, o] of model.osoby) {
    const dziecko = ustawienia.ukryjNiepelnoletnich && zyjacy.has(id) && wiekOsoby(o, r) === 'dziecko';
    tryby.set(id, wyj.get(id) || (dziecko ? 'ukryj' : zyjacy.has(id) ? ustawienia.trybZyjacych : 'jawnie'));
  }
  return { tryby, zyjacy };
}

// Rdzeń słowa odporny na polską odmianę: Anna -> ann(a|y|ie|ę), Marek -> marek|mark, Chylińska -> chylinsk
export function rdzenie(slowo) {
  const s = norm(slowo).replace(/[^a-z]/g, '');
  if (s.length < 2) return [];
  const r = /[aeiouy]$/.test(s) && s.length > 3 ? [s.slice(0, -1)] : [s], m = /^(.+)e([a-z])$/.exec(s);
  if (m && s.length > 4) r.push(m[1] + m[2]);
  // wymiany spółgłosek: Telimenka -> Telimence, Jadwiga -> Jadwidze, Robert -> Robercie
  for (const [z, na] of [['k', 'c'], ['g', 'dz'], ['ch', 'sz'], ['t', 'c']]) if (r[0].length > 3 && r[0].endsWith(z)) r.push(r[0].slice(0, -z.length) + na);
  return r;
}
const wzor = lista => (lista.length ? new RegExp(`(?<![a-z])(?:${[...new Set(lista)].join('|')})[a-z]{0,4}(?![a-z])`) : null);

const KONTAKT = /[\w.+-]+@[\w-]+\.[\w.-]+|(?:\+48[ -]?)?(?<!\d)\d{3}[ -]\d{3}[ -]\d{3}(?!\d)/;
const POLA_KONTAKTOWE = new Set(['EMAIL', '_EMAIL', 'EMAI', 'PHON', 'FAX', 'WWW', 'SSN', 'IDNO', 'AFN', 'RFN']);
const POLA_STRUKTURY = new Set(['NAME', 'GIVN', 'SURN', '_MARNM', 'NICK', '_AKA', '_FORMERNAME', 'NPFX', 'NSFX', 'SPFX', 'SEX', 'DATE', 'PLAC', 'MAP', 'LATI', 'LONG', 'TIME', 'QUAY', 'AGE', 'RIN', '_UID', '_UPD', 'FAMC', 'FAMS', 'HUSB', 'WIFE', 'CHIL', 'PEDI', '_FREL', '_MREL', 'CHAN']);

export function datyDoSzukania(o) {
  const w = new Set();
  for (const e of o.zdarzenia) {
    const d = e.data; if (!d?.dokladna) continue;
    const { d: dd, m, r } = d.a, z = n => String(n).padStart(2, '0');
    for (const f of [d.raw, dataPl({ ...d, a: { ...d.a, jul: false } }), `${dd}.${m}.${r}`, `${z(dd)}.${z(m)}.${r}`, `${r}-${z(m)}-${z(dd)}`, `${z(dd)}-${z(m)}-${r}`, `${z(dd)}/${z(m)}/${r}`]) w.add(norm(f));
  }
  return [...w];
}

export function publicznyWariant(dok, ustawienia, rok = new Date().getFullYear()) {
  const xr = dok.rekordy.map(r => r.xref).filter(Boolean), dwa = xr.filter((x, i) => xr.indexOf(x) !== i);
  if (dwa.length) throw new Error(`Powtórzone identyfikatory w pliku: ${dwa.slice(0, 5).join(', ')}. Nie da się bezpiecznie ustalić, kogo dotyczą dane.`);
  const model = zbudujModel(dok);
  const { tryby, zyjacy } = ustalTryby(model, ustawienia, rok);
  const ograniczone = [...tryby].filter(([, t]) => t !== 'jawnie').map(([id]) => model.osoby.get(id));
  const ukryty = id => tryby.get(id) !== 'jawnie';
  const usuniete = { kontakt: 0, zdjecia: 0, teksty: [], zrodlaObce: 0, przyczyny: 0 };

  // Tekst wolny odrzucamy w całości, jeśli wspomina osobę ograniczoną (imię w dowolnej odmianie, data, _UID).
  const imiona = wzor(ograniczone.flatMap(o => o.nazwy.flatMap(n => [...n.imiona.split(/[\s-]+/), ...n.przydomek.split(/\s+/)])).flatMap(rdzenie));
  const daty = new Set(ograniczone.flatMap(datyDoSzukania));
  const uidy = new Set(ograniczone.flatMap(o => [...dzieci(o.rek, '_UID'), ...dzieci(o.rek, 'RIN')].map(x => norm(x.value.trim()))).filter(x => x.length > 5));
  const zdradza = t => {
    if (!ograniczone.length || !t) return false;
    const n = norm(t);
    return (imiona && imiona.test(n)) || [...daty].some(d => n.includes(d)) || [...uidy].some(d => n.includes(d));
  };

  const cele = new Set();       // rekordy, które będą w wyniku
  for (const r of dok.rekordy) if (['INDI', 'FAM', 'SOUR', 'NOTE', 'REPO'].includes(r.tag) && r.xref) cele.add(r.xref);
  if (ustawienia.publikujOdnosnikiDoZdjec) for (const r of dok.rekordy) if (r.tag === 'OBJE' && r.xref) cele.add(r.xref);
  for (const x of [...cele]) if (model.rek.get(x).tag === 'NOTE' && zdradza(tekst(model.rek.get(x)))) { cele.delete(x); usuniete.teksty.push(`notatka ${kid(x)}`); }

  const KON = new Set(['CONC', 'CONT']);
  // Kopia pola z filtrem; null = pole odrzucone
  const kopia = (w, gdzie, zywy) => {
    if (w.tag === 'OBJE' && !ustawienia.publikujOdnosnikiDoZdjec) { usuniete.zdjecia++; return null; }
    // Przyczyna zgonu to wrażliwa informacja rodzinna: zostaje tylko w pliku prywatnym.
    if (w.tag === 'CAUS' && ustawienia.publikujPrzyczynyZgonu !== true) { usuniete.przyczyny++; return null; }
    if (w.tag === 'PERSONALPHOTO' || w.tag === 'SUBM' || w.tag === 'ANCI' || w.tag === 'DESI') return null;
    if ((POLA_KONTAKTOWE.has(w.tag) || (w.tag === 'ADDR' && zywy)) && !ustawienia.publikujDaneKontaktowe) { usuniete.kontakt++; return null; }
    let t;
    if (czyWskaznik(w.value)) {
      const x = w.value.trim();
      if (!cele.has(x)) return null;
      if ((w.tag === 'ASSO' || w.tag === 'ALIA') && ukryty(kid(x))) return null;
      t = null;
    } else {
      t = tekst(w);
      if (w.tag === 'NOTE' || w.tag === 'TEXT') t = bezHtml(t);
      if ((!POLA_STRUKTURY.has(w.tag) || (w.tag === 'DATE' && t.includes('('))) && zdradza(t)) { usuniete.teksty.push(`${gdzie}, pole ${w.tag}`); return null; }
      if (!ustawienia.publikujDaneKontaktowe && !POLA_STRUKTURY.has(w.tag) && KONTAKT.test(t)) { usuniete.kontakt++; t = t.replace(new RegExp(KONTAKT, 'g'), '[dane kontaktowe usunięte]'); }
    }
    // data z oznaczeniem kalendarza (@#DJULIAN@) musi przejść dosłownie
    const n = t === null || (w.tag === 'DATE' && !w.children.some(c => KON.has(c.tag))) ? wezel(w.level, w.tag, w.value) : wezelTekstowy(w.level, w.tag, t);
    for (const c of w.children) if (!KON.has(c.tag)) { const k = kopia(c, gdzie, zywy); if (k) n.children.push(k); }
    return n;
  };

  const rekordy = [];
  for (const r of dok.rekordy) {
    if (!cele.has(r.xref)) continue;
    const id = kid(r.xref);
    if (r.tag === 'INDI' && ukryty(id)) {
      const n = wezel(0, 'INDI', '', [], r.xref), rodz = r.children.filter(c => ['FAMC', 'FAMS'].includes(c.tag) && cele.has(c.value.trim())).map(c => wezel(1, c.tag, c.value.trim()));
      if (tryby.get(id) === 'ukryj') n.children.push(wezel(1, 'NAME', 'osoba żyjąca'));
      else {
        for (const x of dzieci(r, 'NAME')) n.children.push(wezel(1, 'NAME', x.value, x.children.filter(c => ['GIVN', 'SURN', '_MARNM', 'TYPE'].includes(c.tag)).map(c => wezel(2, c.tag, c.value))));
        if (dziecko(r, 'SEX')) n.children.push(wezel(1, 'SEX', wartosc(r, 'SEX')));
      }
      n.children.push(wezel(1, 'RESN', 'privacy'), ...rodz);
      rekordy.push(n);
    } else if (r.tag === 'FAM' && [...dzieci(r, 'HUSB'), ...dzieci(r, 'WIFE')].some(c => ukryty(kid(c.value)))) {
      // Data i miejsce ślubu to też dane osoby żyjącej: zostają same powiązania.
      rekordy.push(wezel(0, 'FAM', '', r.children.filter(c => ['HUSB', 'WIFE', 'CHIL'].includes(c.tag) && cele.has(c.value.trim())).map(c => wezel(1, c.tag, c.value.trim())), r.xref));
    } else if (r.tag === 'SOUR' && obceDrzewo(r)) {
      // Dopasowania Smart Match podają nazwisko właściciela cudzego drzewa: to osoba trzecia, która nie wyraziła zgody.
      usuniete.zrodlaObce++;
      rekordy.push(wezel(0, 'SOUR', '', [wezel(1, 'TITL', 'Drzewo innego użytkownika MyHeritage (dane właściciela pominięte)')], r.xref));
    } else {
      const zywy = r.tag === 'INDI' ? zyjacy.has(id) : r.tag === 'FAM' && [...dzieci(r, 'HUSB'), ...dzieci(r, 'WIFE')].some(c => zyjacy.has(kid(c.value)));
      const n = r.tag === 'NOTE' ? wezelTekstowy(0, 'NOTE', kontaktPrecz(bezHtml(tekst(r))), r.xref) : wezel(0, r.tag, r.value, [], r.xref);
      for (const c of r.children) if (!KON.has(c.tag)) { const k = kopia(c, `${r.tag} ${id}`, zywy); if (k) n.children.push(k); }
      rekordy.push(n);
    }
  }
  function kontaktPrecz(t) { return ustawienia.publikujDaneKontaktowe ? t : t.replace(new RegExp(KONTAKT, 'g'), '[dane kontaktowe usunięte]'); }

  // Przy ograniczeniach usuń rekordy, do których nic już nie prowadzi (np. akt urodzenia osoby ukrytej).
  let wynik = rekordy;
  if (ograniczone.length) for (;;) {
    const uzyte = new Set(); const zb = w => { if (czyWskaznik(w.value)) uzyte.add(w.value.trim()); w.children.forEach(zb); }; wynik.forEach(zb);
    const dalej = wynik.filter(r => ['INDI', 'FAM'].includes(r.tag) || uzyte.has(r.xref));
    if (dalej.length === wynik.length) break; wynik = dalej;
  }

  let sub = '@SUBM1@'; while (model.rek.has(sub)) sub = sub.replace('SUBM', 'SUBMX');
  const nag = wezel(0, 'HEAD', '', [
    wezel(1, 'SOUR', 'RODY-WWW'), wezel(1, 'SUBM', sub), wezel(1, 'GEDC', '', [wezel(2, 'VERS', '5.5.1'), wezel(2, 'FORM', 'LINEAGE-LINKED')]), wezel(1, 'CHAR', 'UTF-8'),
    wezel(1, '_RODY_WARIANT', 'publiczny'), wezel(1, '_RODY_TRYB', ustawienia.trybZyjacych),
    ...(wartosc(dok.rekordy[0], '_RODY_FIKCYJNE') ? [wezel(1, '_RODY_FIKCYJNE', 'Y')] : []),
  ]);
  const nowy = { bom: true, eol: '\r\n', wstep: [], uwagi: [], rekordy: [nag, wezel(0, 'SUBM', '', [wezel(1, 'NAME', 'Strona rodowa')], sub), ...wynik, wezel(0, 'TRLR')] };
  return { tekst: zapisz(nowy), tryby, zyjacy, usuniete, model };
}

// MyHeritage zapisuje notatki jako HTML (<p>, &oacute;). Na stronie ma być zwykły tekst.
const ENCJE = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', oacute: 'ó', Oacute: 'Ó', ndash: '–', mdash: '—', bdquo: '„', rdquo: '”', ldquo: '“', rsquo: '’', lsquo: '‘', hellip: '…' };
export function bezHtml(t) {
  if (!/<\/?[a-z][^>]*>|&(?:#\d+|#x[\da-f]+|\w+);/i.test(t)) return t;
  return t.replace(/<br\s*\/?>|<\/p>\s*<p[^>]*>/gi, '\n').replace(/<\/?(?:p|b|i|u|em|strong|span|div|a|ul|ol|li|font|h\d)(?:\s[^>]*)?>/gi, '')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (c, k) => (k[0] === '#' ? String.fromCodePoint(/^#x/i.test(k) ? parseInt(k.slice(2), 16) : +k.slice(1)) : ENCJE[k] ?? c)).trim();
}

function obceDrzewo(r) {
  if (/smart|discovery/i.test(wartosc(r, '_TYPE'))) return true;
  return /family tree:\s*\d|family site:|witryna rodo?wa:|witryna rodzinna:|drzewo genealogiczne:\s*\d/i.test([tekst(dziecko(r, 'TEXT')), tekst(dziecko(r, 'PUBL'))].join('\n'));
}

// Kontrola pliku publicznego przed budowaniem (także w GitHub Actions, gdzie pełnego pliku nie ma).
export function sprawdzPubliczny(txt, ustawienia) {
  const wyj = sprawdzUstawienia(ustawienia), dok = parsuj(txt), h = dok.rekordy[0], bl = [];
  if (wartosc(h, '_RODY_WARIANT') !== 'publiczny') bl.push('To nie jest wariant publiczny. Wygląda na pełny plik GEDCOM; nie wolno z niego budować strony.');
  else if (wartosc(h, '_RODY_TRYB') !== ustawienia.trybZyjacych) bl.push(`Plik publiczny powstał w trybie "${wartosc(h, '_RODY_TRYB')}", a ustawienia mówią "${ustawienia.trybZyjacych}". Uruchom ponownie wczytywanie pełnego pliku.`);
  if (!bl.length) {
    const m = zbudujModel(dok), zyj = ustalZyjacych(m);
    for (const [id, t] of wyj) if (t !== 'jawnie' && !m.osoby.get(id)?.ukryta) bl.push(`Wyjątek ${id} nie jest zastosowany w pliku publicznym. Uruchom ponownie wczytywanie pełnego pliku.`);
    if (ustawienia.trybZyjacych !== 'jawnie') for (const id of zyj) if (!m.osoby.get(id).ukryta && wyj.get(id) !== 'jawnie') bl.push(`Osoba ${id} może żyć, a ma w pliku publicznym pełne dane.`);
  }
  if (bl.length) throw new Error(bl.join('\n'));
  return dok;
}

export function podsumujZyjacych(model, zyjacy, tryby) {
  const w = { razem: zyjacy.size, jawnie: 0, bezSzczegolow: 0, ukryte: 0, zDataUrodzenia: 0, zDokladnaData: 0, zMiejscem: 0, zNotatka: 0, niepelnoletnie: 0 };
  const rok = new Date().getFullYear();
  for (const id of zyjacy) {
    const o = model.osoby.get(id), t = tryby ? tryby.get(id) : o.ukryta ? (o.nazwy[0]?.imiona === 'osoba żyjąca' ? 'ukryj' : 'bez-szczegolow') : 'jawnie';
    if (t === 'ukryj') { w.ukryte++; continue; }
    if (t === 'bez-szczegolow') { w.bezSzczegolow++; continue; }
    w.jawnie++;
    const u = o.zdarzenia.find(e => e.tag === 'BIRT')?.data;
    if (u) w.zDataUrodzenia++; if (u?.dokladna) w.zDokladnaData++;
    if (u?.rMax != null && rok - u.rMax < 19) w.niepelnoletnie++;
    if (o.zdarzenia.some(e => e.miejsce)) w.zMiejscem++;
    if (o.notatki.length || o.zdarzenia.some(e => e.notatki.length)) w.zNotatka++;
  }
  return w;
}
