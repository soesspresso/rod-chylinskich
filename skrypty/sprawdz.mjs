// Kontrola przed wysłaniem do GitHuba: jakie pliki .ged zna git i czy w plikach, _site lub historii git są dane osób ograniczonych.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { KAT, plikiW } from '../src/budowa.js';
import { dekoduj, parsuj } from '../src/gedcom.js';
import { zbudujModel } from '../src/model.js';
import { ustalTryby, sprawdzPubliczny } from '../src/prywatnosc.js';
import { przygotujSzukanie, szukajPrzeciekow } from '../src/przecieki.js';
const P = (...a) => path.join(KAT, ...a), bl = [], git = (...a) => execFileSync('git', a, { cwd: KAT, maxBuffer: 2 ** 30, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8');
try {
  const ust = JSON.parse(fs.readFileSync(P('ustawienia.json'), 'utf8')), pub = dekoduj(fs.readFileSync(P('dane/drzewo-publiczne.ged')));
  sprawdzPubliczny(pub, ust);
  let sledzone = [], hist = '';
  if (fs.existsSync(P('.git'))) {
    sledzone = git('ls-files', '-z').split('\0').filter(Boolean);
    let wszystkie = sledzone; try { wszystkie = [...new Set([...sledzone, ...git('log', '--all', '--name-only', '--format=', '-z').split(/[\0\n]/).filter(Boolean)])]; hist = git('log', '--all', '-p', '--no-color', '--no-ext-diff', '--text'); } catch { /* brak commitów */ }
    for (const f of wszystkie) if ((/\.(ged|gedcom)$/i.test(f) && f !== 'dane/drzewo-publiczne.ged' && !f.startsWith('testy/fikcyjne/')) || (f.startsWith('prywatne/') && f !== 'prywatne/CZYTAJ.txt')) bl.push(`Git zna plik, którego nie powinien: ${f}`);
  }
  const pelny = P('prywatne/drzewo.ged');
  if (fs.existsSync(pelny)) {
    const m = zbudujModel(parsuj(dekoduj(fs.readFileSync(pelny)))), { tryby } = ustalTryby(m, ust), s = przygotujSzukanie(m, tryby);
    const pliki = [...sledzone.filter(f => fs.existsSync(P(f))), ...(fs.existsSync(P('_site')) ? plikiW(P('_site')).map(f => '_site/' + f) : [])];
    for (const f of pliki) for (const x of szukajPrzeciekow(s, f, f + '\n' + fs.readFileSync(P(f), 'utf8'))) bl.push(`${x.plik}: ${x.id}, ${x.co}`);
    // wiersze zapisu zmian rozdzielone, żeby nie łączyć imienia z jednego z nazwiskiem z drugiego
    for (const x of hist ? szukajPrzeciekow(s, 'historia git', hist.replace(/\n/g, '\n########## ')) : []) bl.push(`historia git: ${x.id}, ${x.co}`);
    console.log(`Sprawdzono plików: ${pliki.length}${hist ? ' oraz historię git' : ''}, wzorców: ${s.cele.length}.`);
  } else console.log('Brak pełnego pliku w katalogu prywatne: sprawdzono tylko rodzaj plików i oznaczenia wariantu publicznego.');
  if (bl.length) throw new Error('\n' + [...new Set(bl)].slice(0, 40).join('\n'));
  console.log('Kontrola przed publikacją: w porządku.');
} catch (e) { console.error('ZATRZYMANO: ' + e.message); process.exit(1); }
