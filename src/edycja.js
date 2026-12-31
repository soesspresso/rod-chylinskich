// Operacje edytora. Zmieniają tylko dotknięte pola; reszta pliku zostaje znak w znak.
import { dziecko, dzieci, wartosc, wezel, wezelTekstowy, ustawPole, ustawTekst, ustawWartosc, dodajRekord, nowyXref, czyWskaznik } from './gedcom.js';
import { naGedcom } from './daty.js';

const rekord = (dok, id) => dok.rekordy.find(r => r.xref === `@${id}@`);
const bez = x => x.replace(/^@|@$/g, '');
const czysc = s => String(s || '').replace(/[/\r\n]/g, ' ').replace(/\s+/g, ' ').trim();

// pola: {imiona, nazwisko, poMezu, plec, urData, urMiejsce, zmarl, zmData, zmMiejsce, notatka}; daty po polsku lub w GEDCOM
export function zapiszOsobe(dok, id, pola) {
  const daty = {};
  for (const [k, n] of [['urData', 'urodzenia'], ['zmData', 'śmierci']]) if (pola[k] !== undefined) {
    daty[k] = naGedcom(pola[k]);
    if (daty[k] === null) throw new Error(`Nie rozumiem daty ${n}: „${pola[k]}”. Przykłady: 12.05.1919, maj 1919, ok. 1844, przed 1873, między 1840 a 1850.`);
  }
  let r = id && rekord(dok, id);
  const nowa = !r;
  if (nowa) {
    if (!czysc(pola.imiona) && !czysc(pola.nazwisko)) throw new Error('Podaj imię lub nazwisko.');
    r = wezel(0, 'INDI', '', [], nowyXref(dok, 'I'));
  }
  if (pola.imiona !== undefined || pola.nazwisko !== undefined) {
    let n = dziecko(r, 'NAME');
    if (!n) { n = wezel(1, 'NAME', ''); r.children.unshift(n); }
    const im = czysc(pola.imiona), na = czysc(pola.nazwisko), sufiks = (/\/[^/]*\/(.*)$/.exec(n.value) || [])[1] || '';
    ustawWartosc(n, `${im}${im ? ' ' : ''}/${na}/${sufiks}`);
    ustawPole(n, 'GIVN', im); ustawPole(n, 'SURN', na);
    if (pola.poMezu !== undefined) ustawPole(n, '_MARNM', czysc(pola.poMezu));
  }
  if (pola.plec !== undefined) ustawPole(r, 'SEX', pola.plec);
  const zd = (tag, data, miejsce, trzymaj) => {
    let z = dziecko(r, tag);
    if (!z) { if (!data && !miejsce && !trzymaj) return; z = wezel(1, tag, ''); const i = r.children.findIndex(c => ['FAMC', 'FAMS'].includes(c.tag)); r.children.splice(i < 0 ? r.children.length : i, 0, z); }
    if (data !== undefined) ustawPole(z, 'DATE', data);
    if (miejsce !== undefined) ustawPole(z, 'PLAC', czysc(miejsce));
    const puste = !z.children.length;
    if (puste && !trzymaj) r.children = r.children.filter(c => c !== z);
    else if (tag === 'DEAT') ustawWartosc(z, puste ? 'Y' : z.value === 'Y' ? '' : z.value);
  };
  if (pola.urData !== undefined || pola.urMiejsce !== undefined) zd('BIRT', daty.urData, pola.urMiejsce, false);
  if (pola.zmarl === false) r.children = r.children.filter(c => c.tag !== 'DEAT');
  else if (pola.zmarl) zd('DEAT', daty.zmData, pola.zmMiejsce, true);
  if (pola.notatka !== undefined) {
    const n = dzieci(r, 'NOTE').find(x => !czyWskaznik(x.value)), t = pola.notatka.trim();
    if (n && t) ustawTekst(n, t); else if (n) r.children = r.children.filter(c => c !== n); else if (t) r.children.push(wezelTekstowy(1, 'NOTE', t));
  }
  if (nowa) dodajRekord(dok, r);
  return bez(r.xref);
}

const podepnij = (r, tag, x) => { if (!dzieci(r, tag).some(c => c.value.trim() === x)) r.children.push(wezel(1, tag, x)); };
const rola = r => (wartosc(r, 'SEX').toUpperCase() === 'F' ? 'WIFE' : 'HUSB');
const wolna = (f, r) => { const a = rola(r); return !dziecko(f, a) ? a : a === 'HUSB' ? 'WIFE' : 'HUSB'; };
function nowaRodzina(dok) { return dodajRekord(dok, wezel(0, 'FAM', '', [], nowyXref(dok, 'F'))); }
function jestPotomkiem(dok, przodek, kto) {
  const st = [przodek], w = new Set();
  while (st.length) { const i = st.pop(); if (i === kto) return true; if (w.has(i)) continue; w.add(i);
    for (const f of dzieci(rekord(dok, i), 'FAMS')) for (const c of dzieci(rekord(dok, bez(f.value.trim())), 'CHIL')) st.push(bez(c.value.trim())); }
  return false;
}
const dolacz = (dok, f, r) => {
  if (dziecko(f, 'HUSB') && dziecko(f, 'WIFE')) throw new Error('Ta rodzina ma już dwoje małżonków.');
  const t = wolna(f, r); podepnij(f, t, r.xref); podepnij(r, 'FAMS', f.xref);
};

export function dodajMalzonka(dok, id, idM) {
  const a = rekord(dok, id), b = rekord(dok, idM);
  if (a === b) throw new Error('Nie można połączyć osoby z nią samą.');
  if (dzieci(a, 'FAMS').some(f => dzieci(b, 'FAMS').some(g => g.value.trim() === f.value.trim()))) throw new Error('Te osoby są już połączone związkiem.');
  const f = nowaRodzina(dok); dolacz(dok, f, a); dolacz(dok, f, b); return bez(f.xref);
}

export function dodajRodzica(dok, id, idR) {
  const d = rekord(dok, id), r = rekord(dok, idR);
  if (jestPotomkiem(dok, id, idR)) throw new Error('Ta osoba jest potomkiem, nie może być rodzicem.');
  const fc = dziecko(d, 'FAMC');
  let f = fc && rekord(dok, bez(fc.value.trim()));
  if (f && [...dzieci(f, 'HUSB'), ...dzieci(f, 'WIFE')].some(x => x.value.trim() === r.xref)) throw new Error('Ta osoba jest już rodzicem.');
  if (f && dziecko(f, 'HUSB') && dziecko(f, 'WIFE')) throw new Error('Ta osoba ma już wpisanych oboje rodziców.');
  if (!f) { f = nowaRodzina(dok); podepnij(f, 'CHIL', d.xref); podepnij(d, 'FAMC', f.xref); }
  dolacz(dok, f, r); return bez(f.xref);
}

// idRodziny: do której rodziny dopisać; puste = nowa rodzina z jednym rodzicem
export function dodajDziecko(dok, id, idD, idRodziny) {
  const r = rekord(dok, id), d = rekord(dok, idD);
  if (jestPotomkiem(dok, idD, id)) throw new Error('Ta osoba jest przodkiem, nie może być dzieckiem.');
  if (dziecko(d, 'FAMC')) throw new Error('Ta osoba ma już wpisanych rodziców. Najpierw odłącz ją od nich.');
  let f = idRodziny && rekord(dok, idRodziny);
  if (!f) { f = nowaRodzina(dok); dolacz(dok, f, r); }
  podepnij(f, 'CHIL', d.xref); podepnij(d, 'FAMC', f.xref); return bez(f.xref);
}

export function odlacz(dok, id, idRodziny) {
  const r = rekord(dok, id), f = rekord(dok, idRodziny), x = `@${idRodziny}@`;
  r.children = r.children.filter(c => !(['FAMC', 'FAMS'].includes(c.tag) && c.value.trim() === x));
  if (f) f.children = f.children.filter(c => !(['HUSB', 'WIFE', 'CHIL'].includes(c.tag) && c.value.trim() === `@${id}@`));
}
