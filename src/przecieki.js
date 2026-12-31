// Szuka w gotowych plikach danych osób, które miały zostać ograniczone.
import { dzieci, wartosc } from './gedcom.js';
import { norm } from './model.js';
import { rdzenie, datyDoSzukania } from './prywatnosc.js';

export function przygotujSzukanie(model, tryby) {
  const jawni = [...model.osoby.values()].filter(o => tryby.get(o.id) === 'jawnie'), ogr = [...model.osoby.values()].filter(o => tryby.get(o.id) !== 'jawnie');
  const pary = o => o.nazwy.flatMap(n => n.imiona.split(/\s+/).filter(Boolean).flatMap(i => [n.nazwisko, ...n.poMezu].filter(Boolean).map(s => [i, s])));
  const klucz = ([i, s]) => rdzenie(i)[0] + '|' + rdzenie(s)[0];
  const jawnePary = new Set([...model.osoby.values()].filter(o => tryby.get(o.id) !== 'ukryj').flatMap(pary).map(klucz)), jawneDaty = new Set(jawni.flatMap(datyDoSzukania));
  const teksty = o => [...o.notatki, ...o.zdarzenia.flatMap(e => [...e.notatki, e.miejsce, e.wartosc])].map(t => norm(t).replace(/\s+/g, ' ').trim()).filter(t => t.length >= 8).map(t => t.slice(0, 60));
  const jawneTeksty = jawni.flatMap(teksty).join('\n') + '\n' + [...model.rodziny.values()].flatMap(f => [f.maz, f.zona].flat().every(i => tryby.get(i) === 'jawnie') ? f.zdarzenia.map(e => norm(e.miejsce)) : []).join('\n');
  const cele = [], imiennicy = new Set();
  for (const o of ogr) {
    if (tryby.get(o.id) === 'ukryj') for (const p of pary(o)) {
      if (jawnePary.has(klucz(p))) { imiennicy.add(o.id); continue; }
      const i = rdzenie(p[0]).join('|'), s = p[1].split(/[\s-]+/).flatMap(rdzenie).join('|');
      if (!i || !s) continue;
      const kon = '[a-z]{0,4}', sep = '[^a-z0-9]{1,6}(?:[a-z]+\\.? /?){0,2}';
      cele.push({ id: o.id, co: 'imię i nazwisko', re: new RegExp(`(?<![a-z])(?:(?:${i})${kon}${sep}(?:${s})${kon}|(?:${s})${kon}${sep}(?:${i})${kon})(?![a-z])`) });
    }
    for (const d of datyDoSzukania(o)) if (!jawneDaty.has(d)) cele.push({ id: o.id, co: 'dokładna data', t: d });
    for (const u of dzieci(o.rek, '_UID').map(x => norm(x.value.trim()))) if (u.length > 5) cele.push({ id: o.id, co: 'identyfikator _UID', t: u });
    for (const t of teksty(o)) if (!jawneTeksty.includes(t)) cele.push({ id: o.id, co: 'miejsce, notatka lub opis', t });
    const zb = w => { if (/MAIL|EMAI|PHON/.test(w.tag) && w.value.length > 5) cele.push({ id: o.id, co: 'dane kontaktowe', t: norm(w.value.trim()).replace(/@@/g, '@') }); w.children.forEach(zb); }; zb(o.rek);
  }
  return { cele, imiennicy };
}

export function szukajPrzeciekow({ cele }, nazwaPliku, tresc) {
  const n = norm(tresc).replace(/@@/g, '@').replace(/\\n/g, ' ').replace(/[ \t\r\n]+/g, ' ');
  return cele.filter(c => (c.re ? c.re.test(n) : n.includes(c.t))).map(c => ({ plik: nazwaPliku, id: c.id, co: c.co }));
}
