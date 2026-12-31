// Buduje _site wyłącznie z dane/drzewo-publiczne.ged. Tego używa GitHub Actions.
import fs from 'node:fs';
import path from 'node:path';
import { KAT, budujStrone, opisZyjacych } from '../src/budowa.js';
import { dekoduj } from '../src/gedcom.js';
try {
  const ust = JSON.parse(fs.readFileSync(path.join(KAT, 'ustawienia.json'), 'utf8'));
  const w = budujStrone(dekoduj(fs.readFileSync(path.join(KAT, 'dane/drzewo-publiczne.ged'))), ust, path.join(KAT, '_site'));
  console.log(`Zbudowano _site: ${w.osob} osób, ${w.rodzin} rodzin.${w.fikcja ? ' DANE FIKCYJNE.' : ''}\nTryb: ${ust.trybZyjacych}\n${opisZyjacych(w.zyjacy)}`);
  if (process.argv.includes('--publikacja') && w.fikcja) throw new Error('Drzewo zawiera dane fikcyjne. Najpierw wczytaj prawdziwy plik.');
} catch (e) { console.error('ZATRZYMANO: ' + e.message); process.exit(1); }
