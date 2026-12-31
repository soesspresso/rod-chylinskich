// Jedno polecenie: pełny GEDCOM -> kontrola -> wariant publiczny -> strona -> szukanie przecieków.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { dekoduj, parsuj, zapisz, wartosc } from '../src/gedcom.js';
import { sprawdzSpojnosc, raportHtml, POZIOMY } from '../src/spojnosc.js';
import { publicznyWariant, sprawdzUstawienia, wiekOsoby } from '../src/prywatnosc.js';
import { pelneImie, zdarzenie } from '../src/model.js';
import { przygotujSzukanie, szukajPrzeciekow } from '../src/przecieki.js';
import { KAT, budujStrone, opisZyjacych, plikiW } from '../src/budowa.js';
import { dataPl } from '../src/daty.js';

const P = (...a) => path.join(KAT, ...a), PRYW = P('prywatne');
const stop = m => { console.error('\nZATRZYMANO: ' + m + '\nNic nie zmieniono na stronie ani w pliku publicznym.'); process.exit(1); };
const argi = process.argv.slice(2), potwierdz = argi.includes('--potwierdzam-wyjatki'), arg = argi.find(a => !a.startsWith('--'));
try {
  const zr = arg ? path.resolve(arg) : P('prywatne/drzewo.ged');
  if (!fs.existsSync(zr)) stop(`Nie znalazłem pliku ${zr}. Podaj ścieżkę: node skrypty/wczytaj.mjs "ścieżka/do/pliku.ged"`);
  const bajty = fs.readFileSync(zr), t = dekoduj(bajty), dok = parsuj(t);
  if (wartosc(dok.rekordy[0], '_RODY_WARIANT')) stop('To jest okrojony wariant publiczny, a nie pełny plik z MyHeritage.');
  if (!Buffer.from(zapisz(dok), 'utf8').equals(bajty)) stop('Test odczytu bez strat nie powiódł się dla tego pliku.');
  console.log(`Wczytano ${path.basename(zr)}: rekordów ${dok.rekordy.length}. Odczyt i zapis bez strat: zgodne co do bajta.`);

  const ust = JSON.parse(fs.readFileSync(P('ustawienia.json'), 'utf8')), wyj = sprawdzUstawienia(ust);
  const { tekst: pub, tryby, zyjacy, usuniete, model } = publicznyWariant(dok, ust);
  fs.mkdirSync(PRYW, { recursive: true });

  // Identyfikatory mogą się zmienić po nowym eksporcie. Wyjątek nie może po cichu przejść na inną osobę.
  if (wyj.size) {
    const odcisk = id => { const o = model.osoby.get(id); return crypto.createHash('sha256').update([o.imie, o.nazwisko, zdarzenie(o, 'BIRT')?.data?.raw || ''].join('|')).digest('hex'); };
    const plik = P('prywatne/wyjatki-kontrola.json'), stare = fs.existsSync(plik) ? JSON.parse(fs.readFileSync(plik, 'utf8')) : {};
    console.log('\nWyjątki z ustawienia.json (sprawdź, czy to właściwe osoby):');
    for (const [id, tr] of wyj) console.log(`  ${id}: ${pelneImie(model.osoby.get(id))}, tryb ${tr}`);
    const inne = [...wyj.keys()].filter(id => stare[id] && stare[id] !== odcisk(id));
    if (inne.length && !potwierdz) stop(`Pod identyfikatorem ${inne.join(', ')} są teraz inne dane niż poprzednio. Sprawdź wyjątki, a jeśli są dobre, dodaj na końcu polecenia: --potwierdzam-wyjatki`);
    fs.writeFileSync(plik, JSON.stringify(Object.fromEntries([...wyj.keys()].map(id => [id, odcisk(id)])), null, 1));
  }

  const w = sprawdzSpojnosc(dok);
  fs.writeFileSync(P('prywatne/raport-spojnosci.html'), raportHtml(w, `Plik: ${path.basename(zr)}. Osób: ${model.osoby.size}, rodzin: ${model.rodziny.size}. Sprawdzono: ${dataPl(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase().replace('SEPT', 'SEP'))}.`));
  console.log('\nKontrola spójności: ' + Object.entries(POZIOMY).map(([k, n]) => `${n.toLowerCase()}: ${w.filter(x => x.poziom === k).length}`).join(', ') + '\n  Szczegóły: prywatne/raport-spojnosci.html');

  // Budowa na boku; podmiana dopiero po czystej kontroli przecieków.
  const tmp = P('prywatne/tmp-strona'), wynik = budujStrone(pub, ust, tmp), szuk = przygotujSzukanie(model, tryby);
  const przec = [...szukajPrzeciekow(szuk, 'dane/drzewo-publiczne.ged', pub), ...plikiW(tmp).flatMap(f => szukajPrzeciekow(szuk, '_site/' + f, f + '\n' + fs.readFileSync(path.join(tmp, f), 'utf8')))];
  if (przec.length) { fs.rmSync(tmp, { recursive: true, force: true }); stop('Znaleziono dane osób, które mają być ograniczone:\n' + [...new Set(przec.map(p => `  ${p.plik}: ${p.id}, ${p.co}`))].slice(0, 30).join('\n') + '\nNajczęstsza przyczyna to nazwisko w tekstach z katalogu tresci.'); }

  const kopia = P('prywatne/drzewo.ged');
  if (path.resolve(kopia) !== zr) { if (fs.existsSync(kopia)) { fs.mkdirSync(P('prywatne/kopie'), { recursive: true }); fs.copyFileSync(kopia, P('prywatne/kopie', new Date().toISOString().replace(/[:.]/g, '-') + '.ged')); } fs.copyFileSync(zr, kopia); }
  fs.writeFileSync(P('dane/drzewo-publiczne.ged'), pub);
  fs.rmSync(P('_site'), { recursive: true, force: true }); fs.renameSync(tmp, P('_site'));

  console.log(`\nTryb dla osób żyjących: ${ust.trybZyjacych}\n${opisZyjacych(wynik.zyjacy)}`);
  const bezWieku = ust.ukryjNiepelnoletnich ? [...tryby].filter(([id, t]) => t === 'bez-szczegolow' || t === 'jawnie').map(([id]) => id).filter(id => zyjacy.has(id) && !wyj.has(id) && wiekOsoby(model.osoby.get(id), new Date().getFullYear()) === 'nieznany') : [];
  if (bezWieku.length) console.log(`Uwaga: możliwie żyjący bez daty urodzenia (${bezWieku.length}). Skrypt nie wie, czy to dzieci; dzieci dopisz do wyjątków:\n` + bezWieku.map(id => `  ${id}: ${pelneImie(model.osoby.get(id))}`).join('\n'));
  console.log(`Pominięto w wersji publicznej: przyczyny zgonu ${usuniete.przyczyny}, dane kontaktowe ${usuniete.kontakt}, odnośniki do zdjęć ${usuniete.zdjecia}, cudze drzewa Smart Match ${usuniete.zrodlaObce}, teksty wspominające osoby ograniczone ${usuniete.teksty.length}.`);
  if (usuniete.teksty.length) fs.writeFileSync(P('prywatne/pominiete-teksty.txt'), usuniete.teksty.join('\n') + '\n');
  if (szuk.imiennicy.size) console.log(`Uwaga: osoby ukryte, które mają imiennika wśród osób jawnych: ${[...szuk.imiennicy].join(', ')}. Dla nich automat nie sprawdzi imienia i nazwiska, obejrzyj stronę samodzielnie.`);
  console.log(`Kontrola przecieków: ${szuk.cele.length ? `sprawdzono ${szuk.cele.length} wzorców, nic nie znaleziono` : 'tryb jawny i brak wyjątków, nie ma czego szukać'}.`);
  console.log(`\nGotowe: ${wynik.osob} osób, ${wynik.rodzin} rodzin.\nOtwórz _site/index.html albo uruchom: node skrypty/podglad.mjs`);
} catch (e) { stop(e.message); }
