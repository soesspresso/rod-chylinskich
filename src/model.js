// Czytelny model osób i rodzin zbudowany z rekordów GEDCOM.
import { dziecko, dzieci, wartosc, tekst, czyWskaznik } from './gedcom.js';
import { parsujDate } from './daty.js';

export const ZDARZENIA = {
  BIRT: 'Urodzenie', CHR: 'Chrzest', BAPM: 'Chrzest', DEAT: 'Śmierć', BURI: 'Pochówek', CREM: 'Kremacja', ADOP: 'Adopcja',
  CONF: 'Bierzmowanie', FCOM: 'Pierwsza komunia', ORDN: 'Święcenia', NATU: 'Naturalizacja', EMIG: 'Emigracja', IMMI: 'Imigracja',
  CENS: 'Spis ludności', PROB: 'Poświadczenie testamentu', WILL: 'Testament', GRAD: 'Ukończenie szkoły', RETI: 'Emerytura',
  RESI: 'Zamieszkanie', OCCU: 'Zawód', EDUC: 'Wykształcenie', RELI: 'Wyznanie', NATI: 'Narodowość', TITL: 'Tytuł', PROP: 'Majątek',
  CAST: 'Stan społeczny', DSCR: 'Opis', FACT: 'Fakt', EVEN: 'Zdarzenie', BARM: 'Bar micwa', BASM: 'Bat micwa', CHRA: 'Chrzest dorosłego', BLES: 'Błogosławieństwo',
  MARR: 'Ślub', DIV: 'Rozwód', DIVF: 'Pozew rozwodowy', ENGA: 'Zaręczyny', ANUL: 'Unieważnienie', MARB: 'Zapowiedzi', MARC: 'Umowa małżeńska', MARL: 'Zezwolenie na ślub', MARS: 'Intercyza', NCHI: 'Liczba dzieci', IDNO: 'Numer', SSN: 'Numer',
};

export const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
export const kid = x => String(x).trim().replace(/^@|@$/g, '');

function imie(n) {
  const m = /^([^/]*)(?:\/([^/]*)\/?)?(.*)$/s.exec(n.value.replace(/@@/g, '@')) || [];
  return {
    typ: wartosc(n, 'TYPE'),
    imiona: (wartosc(n, 'GIVN') || (m[1] || '')).trim().replace(/\s+/g, ' '),
    nazwisko: (wartosc(n, 'SURN') || (m[2] || '')).trim(),
    poMezu: dzieci(n, '_MARNM').map(x => x.value.replace(/\//g, '').trim()).filter(Boolean),
    przydomek: wartosc(n, 'NICK') || wartosc(n, '_AKA'),
    przed: wartosc(n, 'NPFX'), po: wartosc(n, 'NSFX') || (m[3] || '').trim(),
  };
}

export function zbudujModel(dok) {
  const rek = new Map(dok.rekordy.filter(r => r.xref).map(r => [r.xref, r]));
  const notatka = w => czyWskaznik(w.value) ? tekst(rek.get(w.value.trim())) : tekst(w);
  const notatki = w => dzieci(w, 'NOTE').map(notatka).map(s => s.trim()).filter(Boolean);
  const cytaty = w => dzieci(w, 'SOUR').map(s => {
    const d = dzieci(s, 'DATA');
    return {
      id: czyWskaznik(s.value) ? kid(s.value) : '', opis: czyWskaznik(s.value) ? '' : tekst(s),
      strona: tekst(dziecko(s, 'PAGE')), jakosc: wartosc(s, 'QUAY'), data: d.map(x => wartosc(x, 'DATE')).filter(Boolean).join(', '),
      tekst: [...d.flatMap(x => dzieci(x, 'TEXT')), ...dzieci(s, 'TEXT')].map(tekst).filter(Boolean).join('\n'), notatki: notatki(s),
    };
  });
  const zdarzenia = r => r.children.filter(c => ZDARZENIA[c.tag]).map(c => ({
    tag: c.tag, typ: wartosc(c, 'TYPE'), wartosc: tekst(c).trim(), data: parsujDate(wartosc(c, 'DATE')), miejsce: tekst(dziecko(c, 'PLAC')).trim(),
    wiek: wartosc(c, 'AGE'), przyczyna: tekst(dziecko(c, 'CAUS')).trim(), cytaty: cytaty(c), notatki: notatki(c),
  }));
  const osoby = new Map(), rodziny = new Map(), zrodla = new Map();
  for (const r of dok.rekordy) {
    if (r.tag === 'INDI' && r.xref) {
      const im = dzieci(r, 'NAME').map(imie);
      osoby.set(kid(r.xref), {
        id: kid(r.xref), rek: r, nazwy: im, imie: im[0]?.imiona || '', nazwisko: im[0]?.nazwisko || '',
        plec: wartosc(r, 'SEX').toUpperCase(), zdarzenia: zdarzenia(r), ukryta: /privacy/i.test(wartosc(r, 'RESN')),
        famc: dzieci(r, 'FAMC').map(f => ({ id: kid(f.value), rodzaj: wartosc(f, 'PEDI') })), fams: dzieci(r, 'FAMS').map(f => kid(f.value)),
        cytaty: cytaty(r), notatki: notatki(r),
      });
    } else if (r.tag === 'FAM' && r.xref) {
      rodziny.set(kid(r.xref), {
        id: kid(r.xref), rek: r, maz: dzieci(r, 'HUSB').map(x => kid(x.value)), zona: dzieci(r, 'WIFE').map(x => kid(x.value)), dzieci: dzieci(r, 'CHIL').map(x => kid(x.value)),
        zdarzenia: zdarzenia(r), cytaty: cytaty(r), notatki: notatki(r),
      });
    } else if (r.tag === 'SOUR' && r.xref) {
      zrodla.set(kid(r.xref), { id: kid(r.xref), tytul: tekst(dziecko(r, 'TITL')) || tekst(dziecko(r, 'ABBR')), autor: tekst(dziecko(r, 'AUTH')), publikacja: tekst(dziecko(r, 'PUBL')), tekst: tekst(dziecko(r, 'TEXT')), notatki: notatki(r) });
    }
  }
  return { dok, rek, osoby, rodziny, zrodla };
}

export const pelneImie = o => [o.imie, o.nazwisko].filter(Boolean).join(' ') || '(bez nazwiska)';
export const zdarzenie = (o, ...tagi) => { for (const t of tagi) { const z = o.zdarzenia.find(e => e.tag === t && (e.data || e.miejsce)) || o.zdarzenia.find(e => e.tag === t); if (z) return z; } return null; };

// ---- kto może żyć ----
export const WIEK_GRANICZNY = 110;
const MIN_WIEK_RODZICA = 13;

export function ustalZyjacych(model, rokTeraz = new Date().getFullYear()) {
  const { osoby, rodziny } = model;
  const zmarlyWpis = o => o.zdarzenia.some(e => (e.tag === 'DEAT' || e.tag === 'BURI') && !/^N(O|IE)?$/i.test(e.wartosc));
  const urMax = o => {
    const daty = o.zdarzenia.filter(e => ['BIRT', 'CHR', 'BAPM'].includes(e.tag)).map(e => e.data);
    const zn = daty.filter(d => d && d.rMax !== null).map(d => d.rMax);
    return { jest: daty.some(Boolean), rok: zn.length ? Math.max(...zn) : null };
  };
  // Najpóźniejszy możliwy rok urodzenia; bez własnej daty liczony od potomków.
  const pamiec = new Map();
  const granica = (id, sciezka) => {
    if (pamiec.has(id)) return pamiec.get(id);
    const o = osoby.get(id);
    if (!o || sciezka.has(id)) return null;
    const u = urMax(o);
    let g = u.rok;
    if (!u.jest) {
      const s = new Set(sciezka).add(id);
      for (const e of o.zdarzenia) if (e.tag === 'DEAT' && e.data?.rMax != null) g = Math.min(g ?? Infinity, e.data.rMax);
      for (const f of o.fams) for (const d of rodziny.get(f)?.dzieci || []) {
        const x = osoby.get(d)?.famc.find(q => q.id === f);
        if (x && /adopt|foster/i.test(x.rodzaj)) continue;
        const gd = granica(d, s);
        if (gd !== null) g = Math.min(g ?? Infinity, gd - MIN_WIEK_RODZICA);
      }
    }
    pamiec.set(id, g);
    return g;
  };
  const zyjacy = new Set();
  for (const o of osoby.values()) {
    if (o.ukryta) { zyjacy.add(o.id); continue; }
    if (zmarlyWpis(o)) continue;
    const g = granica(o.id, new Set());
    if (g === null || rokTeraz - g <= WIEK_GRANICZNY) zyjacy.add(o.id);
  }
  return zyjacy;
}
