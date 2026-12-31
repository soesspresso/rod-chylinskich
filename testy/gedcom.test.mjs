import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parsuj, zapisz, dekoduj, tekst, dzieci, dziecko, wezelTekstowy } from '../src/gedcom.js';
import { parsujDate, dataPl, naGedcom } from '../src/daty.js';
import { zbudujModel, ustalZyjacych } from '../src/model.js';
import { sprawdzSpojnosc } from '../src/spojnosc.js';
import { zapiszOsobe, dodajDziecko, dodajRodzica, dodajMalzonka, odlacz } from '../src/edycja.js';
import { duzeDrzewo } from './fikcyjne/generuj-duzy.mjs';

const plik = new URL('./fikcyjne/drzewo-testowe.ged', import.meta.url), bajty = fs.readFileSync(plik), T = dekoduj(bajty);
const N = '0 HEAD\n1 CHAR UTF-8\n', K = '0 TRLR\n';

test('odczyt i zapis bez strat: ten sam plik co do bajta (BOM, CRLF, pola _X, RIN, _UID)', () => {
  assert.ok(Buffer.from(zapisz(parsuj(T)), 'utf8').equals(bajty));
  const d = duzeDrzewo(2400); assert.equal(zapisz(parsuj(d)), d);
});
test('bez strat także przy dziwnych zapisach', () => {
  for (const s of [N + '0 @I1@ INDI\n1 NOTE  dwie spacje na końcu  \nlinia bez numeru\n1945 rok na początku linii\n\n1 SEX M\n' + K, N.replace(/\n/g, '\r') + '0 TRLR', N + '0 @I1@ INDI\r\n1 NOTE a\u2028b\n  1 SEX M\n0  _PUBLISH\n1 X\n0 TRLR', '\ufeff' + N + '0 @I1@ INDI\n3 DATE 1900\n' + K]) assert.equal(zapisz(parsuj(s)), s);
});
test('linia bez numeru poziomu nie ginie z notatki', () => {
  const n = parsuj(N + '0 @I1@ INDI\n1 NOTE a\nb\n1945 c\n' + K).rekordy[1].children[0];
  assert.equal(tekst(n), 'a\nb\n1945 c');
});
test('zły plik jest odrzucany z wyjaśnieniem', () => {
  assert.throws(() => dekoduj(new Uint8Array([0x30, 0xff, 0xb3])), /UTF-8/); assert.throws(() => dekoduj(new Uint8Array([0xff, 0xfe, 0x30, 0])), /UTF-16/); assert.throws(() => parsuj('<html>'), /HEAD/);
});
test('CONC, CONT, @@ i dzielenie długich notatek', () => {
  const m = zbudujModel(parsuj(T));
  assert.equal(m.osoby.get('I3').notatki[0], 'Notatka z długim tekstem, który program podzielił w połowie wyrazu, a potem\nprzeniósł do nowej linii. Adres testowy: test@example.org.\n\nKoniec.');
  assert.match(m.osoby.get('I1').notatki[0], /^Notatka jako osobny rekord\.\nDruga linia/);
  const dl = ('Zażółć gęślą jaźń ' + '😀 a@b ').repeat(80) + '\n\nkoniec', d = parsuj(N + K); d.rekordy.splice(1, 0, wezelTekstowy(0, 'NOTE', dl, '@N1@'));
  const z = zapisz(d); assert.ok(z.split('\n').every(l => [...l].length <= 255)); assert.equal(tekst(parsuj(z).rekordy[1]), dl);
});
test('daty', () => {
  const p = { 'ABT 1844': 'ok. 1844', 'BEF 1873': 'przed 1873', 'AFT MAY 1900': 'po maj 1900', 'BET 1850 AND 1852': 'między 1850 a 1852', 'FROM 1874 TO 1916': 'od 1874 do 1916', '22 MAY 1921': '22 maja 1921', '@#DJULIAN@ 5 JAN 1844': '5 stycznia 1844 (st. styl)', '(nieznana)': 'nieznana', 'coś dziwnego': 'coś dziwnego', 'INT 1950 (wg rodziny)': '1950 (wg rodziny)' };
  for (const [a, b] of Object.entries(p)) assert.equal(dataPl(a), b);
  assert.ok(parsujDate('30 FEB 1900').a.zla); assert.ok(parsujDate('29 FEB 1900').a.zla); assert.ok(!parsujDate('29 FEB 1904').a.zla);
  for (const [a, b] of Object.entries({ '12.05.1919': '12 MAY 1919', '12 maja 1919 r.': '12 MAY 1919', 'maj 1919': 'MAY 1919', 'ok. 1844': 'ABT 1844', 'przed 1873': 'BEF 1873', 'między 1840 a 1850': 'BET 1840 AND 1850', 'od 1900 do 1905': 'FROM 1900 TO 1905', '1921-05-22': '22 MAY 1921', 'ABT 1900': 'ABT 1900', '': '' })) assert.equal(naGedcom(a), b, a);
  assert.equal(naGedcom('31.02.1919'), null); assert.equal(naGedcom('dawno'), null);
});
test('model: wiele nazwisk, małżeństw i rodzin rodziców, źródła', () => {
  const m = zbudujModel(parsuj(T));
  assert.deepEqual(m.osoby.get('I6').nazwy[0].poMezu, ['Chylińska', 'Gajewska']); assert.equal(m.osoby.get('I6').fams.length, 2); assert.equal(m.osoby.get('I2').nazwy.length, 2);
  assert.equal(m.osoby.get('I12').famc[1].rodzaj, 'adopted');
  const c = m.osoby.get('I1').zdarzenia.find(z => z.tag === 'DEAT').cytaty[0]; assert.deepEqual([c.id, c.strona, c.jakosc, c.data, c.tekst], ['S1', 'Zgon 9/1916', '3', '1 MAR 1916', 'Odpis testowy aktu']);
});
test('kto może żyć', () => {
  const z = ustalZyjacych(zbudujModel(parsuj(T)), 2026); assert.deepEqual([...z].sort(), ['I10', 'I7', 'I8', 'I9']);
  const r = (d, x = '') => ustalZyjacych(zbudujModel(parsuj(N + `0 @I1@ INDI\n1 NAME A /B/\n${d ? `1 BIRT\n2 DATE ${d}\n` : ''}${x}` + K)), 2026).has('I1');
  assert.equal(r('1915'), false); assert.equal(r('1916'), true); assert.equal(r('ABT 1915'), true); assert.equal(r('AFT 1850'), true); assert.equal(r('BEF 1900'), false); assert.equal(r('BET 1890 AND 1930'), true); assert.equal(r('dziwna'), true); assert.equal(r(''), true);
  assert.equal(r('1950', '1 DEAT\n'), false); assert.equal(r('1950', '1 BURI\n'), false); assert.equal(r('1950', '1 DEAT N\n'), true);
});
test('kontrola spójności znajduje każdy rodzaj błędu', () => {
  assert.deepEqual(sprawdzSpojnosc(parsuj(T), 2026).filter(w => w.poziom === 'blad'), []);
  const s = N + `0 @I1@ INDI
1 NAME Adam /Zły/
1 SEX M
1 BIRT
2 DATE 1 JAN 1900
1 DEAT
2 DATE 1 JAN 1890
1 FAMS @F1@
0 @I2@ INDI
1 NAME Ewa /Zła/
1 SEX F
1 BIRT
2 DATE 31 FEB 1895
1 FAMS @F9@
0 @I3@ INDI
1 NAME Jan /Zły/
1 BIRT
2 DATE 1905
1 FAMC @F1@
0 @I4@ INDI
1 NAME Jan /Zły/
1 BIRT
2 DATE 1906
1 FAMC @F1@
0 @I5@ INDI
1 NAME Pętla /Zła/
1 BIRT
2 DATE 1 JAN 2099
1 FAMC @F2@
1 FAMS @F2@
0 @F1@ FAM
1 HUSB @I1@
1 WIFE @I2@
1 CHIL @I3@
0 @F2@ FAM
1 HUSB @I5@
1 CHIL @I5@
1 CHIL @I77@
0 @N1@ NOTE a
0 @N1@ NOTE b
`, w = sprawdzSpojnosc(parsuj(s), 2026).map(x => x.opis).join('\n');
  for (const r of [/śmierć .* przed urodzeniem/, /FAMS wskazuje na @F9@/, /CHIL wskazuje na @I77@/, /nie wymienia tej osoby wśród dzieci/, /ta osoba nie wskazuje tej rodziny/, /nie istnieje w kalendarzu/, /mniej niż 13 lat/, /mogą być tą samą osobą/, /własnym przodkiem/, /w przyszłości/, /więcej niż raz/, /TRLR/]) assert.match(w, r);
});
test('edycja zmienia tylko dotknięte linie', () => {
  const roz = (a, b) => { const A = a.split('\r\n'), B = b.split('\r\n'); return { usun: A.filter(l => !B.includes(l)), dod: B.filter(l => !A.includes(l)) }; };
  let d = parsuj(T); zapiszOsobe(d, 'I5', { urData: 'ok. 1904' });
  assert.deepEqual(roz(T, zapisz(d)), { usun: ['2 DATE 3 FEB 1905'], dod: ['2 DATE ABT 1904'] });
  d = parsuj(T); zapiszOsobe(d, 'I6', { imiona: 'Symulina Anna', nazwisko: 'Mróz' }); assert.ok(zapisz(d).includes('2 _MARNM Gajewska'));
  assert.equal(roz(T, zapisz(d)).usun.length, 2);
  assert.throws(() => zapiszOsobe(parsuj(T), 'I5', { urData: 'dawno temu' }), /Nie rozumiem daty/);
});
test('dodawanie osób i relacji daje spójny plik', () => {
  const d = parsuj(T), a = zapiszOsobe(d, '', { imiona: 'Nowa', nazwisko: 'Osoba', plec: 'F', urData: '1.02.1890', zmarl: true }), b = zapiszOsobe(d, '', { imiona: 'Drugi', nazwisko: 'Osoba', plec: 'M', urData: '1860' }), c = zapiszOsobe(d, '', { imiona: 'Dziecko', nazwisko: 'Osoba', urData: '1912' });
  assert.equal(a, 'I16'); const f = dodajMalzonka(d, a, b); dodajDziecko(d, a, c, f); dodajRodzica(d, 'I15', b);
  const t = zapisz(d), p = parsuj(t); assert.equal(zapisz(p), t); assert.equal(p.rekordy.at(-1).tag, 'TRLR');
  assert.deepEqual(sprawdzSpojnosc(p, 2026).filter(w => w.poziom === 'blad'), []);
  assert.throws(() => dodajRodzica(d, a, c), /potomkiem/); assert.throws(() => dodajDziecko(d, c, a), /przodkiem/); assert.throws(() => dodajMalzonka(d, a, b), /już połączone/);
  odlacz(d, c, f); assert.equal(dzieci(d.rekordy.find(r => r.xref === `@${c}@`), 'FAMC').length, 0); assert.deepEqual(sprawdzSpojnosc(d, 2026).filter(w => w.poziom === 'blad'), []);
  assert.ok(dziecko(d.rekordy.find(r => r.xref === '@I16@'), 'DEAT'));
});
