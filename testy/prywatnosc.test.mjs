import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parsuj, zapisz, dekoduj } from '../src/gedcom.js';
import { zbudujModel, norm } from '../src/model.js';
import { publicznyWariant, sprawdzPubliczny, sprawdzUstawienia, rdzenie, bezHtml } from '../src/prywatnosc.js';
import { przygotujSzukanie, szukajPrzeciekow } from '../src/przecieki.js';
import { sprawdzSpojnosc } from '../src/spojnosc.js';
import { budujStrone, plikiW, KAT } from '../src/budowa.js';

const T = dekoduj(fs.readFileSync(new URL('./fikcyjne/drzewo-testowe.ged', import.meta.url)));
const ust = (trybZyjacych, wyjatki = []) => ({ trybZyjacych, wyjatki, publikujDaneKontaktowe: false, publikujOdnosnikiDoZdjec: false, indeksowanieWWyszukiwarkach: true, osobaStartowa: '', adres: 'https://example.org/x/' });
function zbuduj(u) {
  const w = publicznyWariant(parsuj(T), u, 2026), kat = fs.mkdtempSync(path.join(os.tmpdir(), 'rody-'));
  const wynik = budujStrone(w.tekst, u, kat), pliki = { 'publiczny.ged': w.tekst, ...Object.fromEntries(plikiW(kat).map(f => [f, f + '\n' + fs.readFileSync(path.join(kat, f), 'utf8')])) };
  fs.rmSync(kat, { recursive: true }); return { ...w, wynik, pliki, szuk: przygotujSzukanie(w.model, w.tryby) };
}
// Niezależnie od skanera: dosłowne „kanarki”, czyli dane występujące wyłącznie u osób żyjących.
const kanarki = (pliki, slowa) => Object.entries(pliki).flatMap(([f, t]) => slowa.filter(s => norm(t).includes(norm(s))).map(s => `${f}: ${s}`));
const SZCZEGOLY = ['12 MAY 1960', '12 maja 1960', '3 AUG 1962', '7 SEP 2015', '15 JUN 1985', '1985', 'Kanarkowo', 'Kanarkowa', 'kanarkotreser', 'Notatka kanarkowa', 'KANAREKUID', '77/1960', 'zyndramir@', '600 700 800', 'Zyndramirowi'];
const NAZWISKA = ['Zyndramir', 'Telimenka', 'Kanarkowska', 'Bogumysł', 'Niewiadomir', 'Bezdatny'];

test('tryb „ukryj”: nic o osobach żyjących w żadnym pliku wyniku', () => {
  const w = zbuduj(ust('ukryj')); assert.ok(Object.keys(w.pliki).length > 20);
  assert.deepEqual(kanarki(w.pliki, [...SZCZEGOLY, ...NAZWISKA]), []);
  assert.deepEqual(Object.entries(w.pliki).flatMap(([f, t]) => szukajPrzeciekow(w.szuk, f, t)), []);
  assert.equal(w.wynik.zyjacy.ukryte, 4); assert.match(w.pliki['dane/drzewo.js'], /osoba żyjąca/);
  // dane osób zmarłych zostają
  assert.match(w.tekst, /Był sołtysem Atrapowa/); assert.match(w.tekst, /_ODCIEN butelkowy/); assert.match(w.tekst, /Odpis testowy aktu/); assert.match(w.tekst, /@F4@ FAM\r\n1 HUSB @I7@/);
});
test('tryb „bez-szczegolow”: imię, nazwisko i relacje, bez dat, miejsc i notatek', () => {
  const w = zbuduj(ust('bez-szczegolow'));
  assert.deepEqual(kanarki(w.pliki, SZCZEGOLY.filter(s => s !== 'Zyndramirowi')), []);
  assert.deepEqual(Object.entries(w.pliki).flatMap(([f, t]) => szukajPrzeciekow(w.szuk, f, t)), []);
  assert.match(w.pliki['dane/drzewo.js'], /Telimenka/); assert.equal(w.wynik.zyjacy.bezSzczegolow, 4);
});
test('dzieci są ukryte automatycznie, a dorośli żyjący bez szczegółów', () => {
  const w = zbuduj({ ...ust('bez-szczegolow'), ukryjNiepelnoletnich: true });
  assert.deepEqual(kanarki(w.pliki, [...SZCZEGOLY.filter(s => s !== 'Zyndramirowi'), 'Bogumysł']), []);
  assert.deepEqual(Object.entries(w.pliki).flatMap(([f, t]) => szukajPrzeciekow(w.szuk, f, t)), []);
  assert.equal(w.tryby.get('I9'), 'ukryj'); assert.match(w.pliki['dane/drzewo.js'], /Telimenka/);
  assert.equal(w.wynik.zyjacy.ukryte, 1); assert.equal(w.wynik.zyjacy.bezSzczegolow, 3);
  assert.throws(() => sprawdzUstawienia({ ...ust('jawnie'), ukryjNiepelnoletnich: 'tak' }), /true albo false/);
});
test('tryb „jawnie”: pełne dane, ale bez kontaktów, zdjęć i właścicieli cudzych drzew', () => {
  const w = zbuduj(ust('jawnie')), d = w.pliki['dane/drzewo.js'];
  assert.match(d, /12 maja 1960/); assert.match(d, /Notatka kanarkowa/); assert.match(d, /oddał Zyndramirowi/);
  assert.deepEqual(kanarki(w.pliki, ['zyndramir@', '600 700 800', 'ul. Kanarkowa', 'zdjecie-testowe', 'Obcegodrzewa', 'Kanarek Obcy', 'TESTPROJEKTKANAREK', 'test@example']), []);
  assert.equal(w.wynik.zyjacy.jawnie, 4); assert.equal(w.wynik.zyjacy.zDokladnaData, 3); assert.equal(w.wynik.zyjacy.niepelnoletnie, 1);
});
test('wyjątki działają w trybie jawnym, także dla osoby zmarłej', () => {
  const w = zbuduj(ust('jawnie', [{ id: '@I9@', tryb: 'ukryj' }, 'I7', { id: 'I5', tryb: 'bez-szczegolow' }]));
  assert.deepEqual(kanarki(w.pliki, ['Bogumysł', '7 września 2015', '7 SEP 2015', 'Zyndramir', '12 maja 1960', 'KANAREKUID', '15 JUN 1985', '15 czerwca 1985', '3 FEB 1905', 'sołtysem']), []);
  assert.deepEqual(Object.entries(w.pliki).flatMap(([f, t]) => szukajPrzeciekow(w.szuk, f, t)), []);
  assert.match(w.pliki['dane/drzewo.js'], /Telimenka/); assert.match(w.pliki['dane/drzewo.js'], /Makietosław/);
});
test('skaner naprawdę wykrywa podłożony przeciek', () => {
  const w = zbuduj(ust('ukryj')), z = t => szukajPrzeciekow(w.szuk, 'x', t).length;
  for (const t of ['spotkanie u Zyndramira Chylińskiego', 'Kanarkowskiej Telimence', '1 NAME Zyndramir Adam /Chyliński/', 'Zyndramir Adam Chyliński', 'Chyliński, Zyndramir', 'ur. 12.05.1960', '1960-05-12', 'w Kanarkowo Tajne, Polska', 'KANAREKUID0007', 'pisz na zyndramir@kanarek.example']) assert.ok(z(t) > 0, t);
  assert.equal(z('Testomir Chyliński zmarł 28 lutego 1916'), 0);
});
test('wariant publiczny jest poprawnym GEDCOM i ma spójne powiązania', () => {
  for (const t of ['jawnie', 'bez-szczegolow', 'ukryj']) { const { tekst } = publicznyWariant(parsuj(T), ust(t), 2026), d = parsuj(tekst); assert.equal(zapisz(d), tekst); assert.match(tekst, /2 DATE @#DJULIAN@ 5 JAN 1944/); assert.deepEqual(sprawdzSpojnosc(d, 2026).filter(w => w.poziom === 'blad'), []); assert.equal(zbudujModel(d).osoby.size, 15); }
});
test('polski eksport MyHeritage: bez przyczyn zgonu i właściciela cudzego drzewa, notatki bez HTML', () => {
  const g = ['0 HEAD', '1 GEDC', '2 VERS 5.5.1', '1 CHAR UTF-8', '0 @I1@ INDI', '1 NAME Atrapa /Testowa/', '1 DEAT Y', '2 DATE 1950', '2 CAUS KANAREKCAUS', '1 NOTE <p>w W&oacute;lce</p><p>drugi</p>', '1 SOUR @S1@', '0 @S1@ SOUR', '1 AUTH Obca Kanarkowa', '1 TITL Rodzina Obcych', '1 TEXT <p>Witryna rodowa: X</p>Drzewo genealogiczne: 123-4', '1 _TYPE Discovery', '1 _MEDI 123-4', '0 TRLR', ''].join('\n');
  const { tekst } = publicznyWariant(parsuj(g), ust('jawnie'), 2026);
  assert.doesNotMatch(tekst, /KANAREKCAUS|Obca|Obcych|123-4|<p>|oacute/); assert.match(tekst, /w Wólce\r\n2 CONT drugi/); assert.equal(bezHtml('a < b & c'), 'a < b & c');
});
test('odmiana imion', () => {
  for (const [a, b] of [['Jadwiga', 'jadwidze'], ['Marek', 'marka'], ['Robert', 'robercie'], ['Anna', 'annie'], ['Paweł', 'pawła'], ['Dorota', 'dorocie']]) assert.ok(rdzenie(a).some(r => norm(b).startsWith(r)), a);
});
test('powtórzony identyfikator zatrzymuje pracę', () => {
  assert.throws(() => publicznyWariant(parsuj(T.replace('0 TRLR', '0 @I7@ INDI\r\n1 DEAT Y\r\n0 TRLR')), ust('ukryj')), /Powtórzone/);
});
test('błędne ustawienia zatrzymują pracę zamiast ujawniać dane', () => {
  assert.throws(() => sprawdzUstawienia({ ...ust('ukryj'), trybZyjacych: 'ukry' }), /trybZyjacych/); assert.throws(() => sprawdzUstawienia({ ...ust('jawnie'), wyjatek: [] }), /nieznane/);
  assert.throws(() => sprawdzUstawienia(ust('jawnie', [{ id: 'I7', nazwisko: 'x' }])), /nieznane pole/); assert.throws(() => publicznyWariant(parsuj(T), ust('jawnie', ['I999'])), /I999/);
});
test('strony nie da się zbudować z pełnego pliku ani z pliku w innym trybie', () => {
  assert.throws(() => sprawdzPubliczny(T, ust('jawnie')), /wariant publiczny/);
  const p = publicznyWariant(parsuj(T), ust('jawnie'), 2026).tekst; assert.throws(() => sprawdzPubliczny(p, ust('ukryj')), /trybie/); assert.throws(() => sprawdzPubliczny(p, ust('jawnie', ['I9'])), /Wyjątek I9/);
});
test('strona nie korzysta z zewnętrznych usług poza podkładem mapy i używa ścieżek względnych', () => {
  const w = zbuduj(ust('jawnie'));
  for (const [f, t] of Object.entries(w.pliki)) if (/\.(html|css)$/.test(f)) { assert.doesNotMatch(t, /src="(?:https?:)?\/\/|<link[^>]*href="(?:https?:)?\/\//, f); assert.doesNotMatch(t, /(?:src|href)="\//, f); assert.doesNotMatch(t, /@import|url\(/, f); }
  for (const [f, t] of Object.entries(w.pliki)) if (/\.js$/.test(f)) assert.doesNotMatch(t, /\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage/, f);
  // jedyny dozwolony obcy adres w regule CSP: kafle OpenStreetMap, i to tylko na stronach z mapą
  for (const [f, t] of Object.entries(w.pliki)) if (/\.html$/.test(f)) {
    const csp = t.match(/Content-Security-Policy" content="([^"]*)"/)[1], obce = csp.match(/https?:[^\s;]+/g) || [], mapa = t.includes('js/leaflet.js');
    assert.deepEqual(obce, mapa ? ['https://tile.openstreetmap.org'] : [], f); assert.equal(t.includes('content="no-referrer"'), !mapa, f); if (/^(druk\/|osob|drzewo|index|edytor)/.test(f)) assert.ok(!mapa, f);
  }
  assert.doesNotMatch(w.pliki['sitemap.xml'], /osoba/);
});
test('workflow działa tylko ręcznie, a .gitignore chroni pełny plik', () => {
  const y = fs.readFileSync(path.join(KAT, '.github/workflows/publikacja.yml'), 'utf8'); assert.match(y, /workflow_dispatch/); assert.doesNotMatch(y, /^\s+(push|schedule|pull_request|workflow_run):/m);
  const g = fs.readFileSync(path.join(KAT, '.gitignore'), 'utf8'); assert.match(g, /^prywatne\/\*$/m); assert.match(g, /^\*\.ged$/m);
});
