// Buduje statyczną stronę wyłącznie z publicznego wariantu GEDCOM.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { wartosc } from './gedcom.js';
import { zbudujModel, ustalZyjacych, ZDARZENIA, norm, pelneImie } from './model.js';
import { dataPl, rokPl } from './daty.js';
import { sprawdzPubliczny, podsumujZyjacych } from './prywatnosc.js';

export const KAT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const e = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const czytaj = p => fs.readFileSync(path.join(KAT, p), 'utf8');
const jesli = p => (fs.existsSync(path.join(KAT, p)) ? czytaj(p) : '');

// Bardzo prosty zapis tekstu: ## nagłówek, - lista, **pogrubienie**, [opis](adres)
export const kotwica = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function markdown(t) {
  const w = s => e(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\((https?:[^)\s]+|[\w./#-]+)\)/g, '<a href="$2">$1</a>');
  return t.replace(/\r/g, '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(b => {
    const h = /^(#{2,3}) (.*)$/.exec(b); if (h) return `<h${h[1].length} id="${kotwica(h[2])}">${w(h[2])}</h${h[1].length}>`;
    if (/^\|.*\|$/m.test(b) && /^\|[-| :]+\|$/m.test(b)) {
      const [gl, , ...w2] = b.split('\n').map(l => l.replace(/^\||\|$/g, '').split('|').map(k => w(k.trim())));
      return `<div class="tabela"><table><thead><tr>${gl.map(k => `<th>${k}</th>`).join('')}</tr></thead><tbody>${w2.map(r => `<tr>${r.map(k => `<td>${k}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    if (/^- /.test(b)) return '<ul>' + b.split(/\n(?=- )/).map(l => `<li>${w(l.slice(2).replace(/\n/g, ' '))}</li>`).join('') + '</ul>';
    if (/^> /.test(b)) return `<p class="uwaga">${w(b.replace(/^> ?/gm, '').replace(/\n/g, ' '))}</p>`;
    return `<p>${w(b.replace(/\n/g, ' '))}</p>`;
  }).join('\n');
}

const KOLEJ = { BIRT: 0, CHR: 1, BAPM: 1, DEAT: 8, BURI: 9, CREM: 9 };
const klucz = s => norm(s).replace(/[^a-z]/g, '').replace(/(sk|ck|dzk)a$/, '$1i');

function dane(model) {
  // „DIV N” znaczy, że zdarzenia nie było
  const ev = l => l.filter(z => !/^N$/i.test(z.wartosc)).sort((x, y) => (KOLEJ[x.tag] ?? 5) - (KOLEJ[y.tag] ?? 5)).map(z => {
    const o = { t: (z.tag === 'EVEN' || z.tag === 'FACT') && z.typ ? z.typ : ZDARZENIA[z.tag] };
    if (z.data) { o.d = dataPl(z.data); if (z.data.rMin ?? z.data.rMax) o.r = z.data.a?.r; }
    if (z.miejsce) o.m = z.miejsce;
    if (z.wartosc && !/^Y$/i.test(z.wartosc)) o.v = z.wartosc;
    if (z.wiek) o.w = z.wiek; if (z.przyczyna) o.p = z.przyczyna;
    if (z.notatki.length) o.n = z.notatki; if (z.cytaty.length) o.s = cyt(z.cytaty);
    return o;
  });
  const cyt = l => l.map(c => Object.fromEntries(Object.entries({ i: c.id, o: c.opis, g: c.strona, q: c.jakosc, d: c.data && dataPl(c.data), t: c.tekst, n: c.notatki.length ? c.notatki : '' }).filter(([, v]) => v)));
  const osoby = {}, rodziny = {}, zrodla = {};
  for (const o of model.osoby.values()) {
    const b = o.zdarzenia.find(z => z.tag === 'BIRT' && z.data) || o.zdarzenia.find(z => ['CHR', 'BAPM'].includes(z.tag) && z.data), d = o.zdarzenia.find(z => z.tag === 'DEAT' && z.data) || o.zdarzenia.find(z => z.tag === 'BURI' && z.data);
    const x = { i: o.imie, n: o.nazwisko, p: o.plec };
    const ur = rokPl(b?.data), zm = rokPl(d?.data);
    const niezyje = o.zdarzenia.some(z => (z.tag === 'DEAT' || z.tag === 'BURI') && !/^N(O|IE)?$/i.test(z.wartosc));
    x.l = ur && zm ? `${ur}–${zm}` : ur ? `ur. ${ur}${niezyje ? ', nie żyje' : ''}` : zm ? `zm. ${zm}` : niezyje ? 'nie żyje' : '';
    if (b?.data) x.r = b.data.a?.r ?? undefined;
    const po = [...new Set(o.nazwy.flatMap(n => n.poMezu))]; if (po.length) x.po = po;
    const inne = [...new Set(o.nazwy.slice(1).map(n => [n.imiona, n.nazwisko].filter(Boolean).join(' ') + (n.typ ? ` (${{ married: 'po mężu', aka: 'inaczej', birth: 'rodowe', maiden: 'panieńskie' }[n.typ.toLowerCase()] || n.typ})` : '')))].filter(Boolean); if (inne.length) x.in = inne;
    if (o.nazwy[0]?.przydomek) x.k = o.nazwy[0].przydomek;
    if (o.ukryta) x.u = o.imie === 'osoba żyjąca' ? 2 : 1;
    if (o.famc.length) x.fc = o.famc.filter(f => model.rodziny.has(f.id)).map(f => (f.rodzaj && !/birth/i.test(f.rodzaj) ? [f.id, f.rodzaj] : [f.id]));
    const fs_ = o.fams.filter(f => model.rodziny.has(f)); if (fs_.length) x.fs = fs_;
    if (o.zdarzenia.length) x.e = ev(o.zdarzenia); if (o.notatki.length) x.nt = o.notatki; if (o.cytaty.length) x.s = cyt(o.cytaty);
    osoby[o.id] = x;
  }
  for (const f of model.rodziny.values()) {
    const jest = l => l.filter(i => model.osoby.has(i)), x = { r: [...jest(f.maz), ...jest(f.zona)], c: jest(f.dzieci) };
    if (f.zdarzenia.length) x.e = ev(f.zdarzenia); if (f.notatki.length) x.nt = f.notatki; if (f.cytaty.length) x.s = cyt(f.cytaty);
    rodziny[f.id] = x;
  }
  // związki po kolei: według ślubu, a bez jego daty według najstarszego dziecka
  const rokZw = f => rodziny[f].e?.find(z => z.t === ZDARZENIA.MARR)?.r ?? Math.min(9999, ...rodziny[f].c.map(c => osoby[c].r).filter(Boolean));
  for (const o of Object.values(osoby)) if (o.fs?.length > 1) o.fs.sort((a, c) => rokZw(a) - rokZw(c));
  for (const z of model.zrodla.values()) zrodla[z.id] = Object.fromEntries(Object.entries({ t: z.tytul, a: z.autor, p: z.publikacja, x: z.tekst, n: z.notatki.length ? z.notatki : '' }).filter(([, v]) => v));
  return { osoby, rodziny, zrodla };
}

const js = o => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export function pakujEdytor() {
  const mod = ['src/gedcom.js', 'src/daty.js', 'src/model.js', 'src/spojnosc.js', 'src/edycja.js', 'strona/js/edytor.js'];
  return '(()=>{"use strict";\n' + mod.map(m => czytaj(m).replace(/^import .*;\r?\n/gm, '').replace(/^export (?=(const|function|class|let) )/gm, '')).join('\n') + '\n})();\n';
}

export function budujStrone(tekstPubliczny, ustawienia, cel) {
  const dok = sprawdzPubliczny(tekstPubliczny, ustawienia), model = zbudujModel(dok), zyjacy = ustalZyjacych(model);
  const fikcja = !!wartosc(dok.rekordy[0], '_RODY_FIKCYJNE');
  const rody = JSON.parse(czytaj('tresci/rody.json'));
  const d = dane(model), O = d.osoby;

  // przydział osób do rodów według nazwiska rodowego
  const poKluczu = new Map(); for (const r of rody) for (const n of r.nazwiska) poKluczu.set(klucz(n), r.slug);
  const czl = Object.fromEntries(rody.map(r => [r.slug, []]));
  for (const [id, o] of Object.entries(O)) { const s = o.n && poKluczu.get(klucz(o.n)); if (s) { o.g = s; czl[s].push(id); } }

  const potomkow = (() => { const p = new Map(); return id => { if (p.has(id)) return p.get(id); const z = new Set(), st = [id]; while (st.length) for (const f of O[st.pop()].fs || []) for (const c of d.rodziny[f].c) if (!z.has(c)) { z.add(c); st.push(c); } p.set(id, z.size); return z.size; }; })();
  const przodkow = id => { const z = new Set(), st = [id]; while (st.length) for (const [f] of O[st.pop()].fc || []) for (const c of d.rodziny[f].r) if (!z.has(c)) { z.add(c); st.push(c); } return z.size; };
  const ids = Object.keys(O), start0 = String(ustawienia.osobaStartowa || '').replace(/@/g, '');
  if (start0 && !O[start0]) throw new Error(`ustawienia.json: nie ma w drzewie osoby startowej ${start0}.`);
  // bez wskazania zaczynamy od osoby zmarłej, a nie np. od najmłodszego dziecka
  const doStartu = ids.filter(i => !zyjacy.has(i)).length ? ids.filter(i => !zyjacy.has(i)) : ids;
  const start = start0 || doStartu.reduce((a, b) => { const n = przodkow(b); return n > a[1] ? [b, n] : a; }, [doStartu[0] || '', -1])[0];

  const seniorRodu = r => czl[r.slug].reduce((a, b) => (potomkow(b) > a[1] ? [b, potomkow(b)] : a), [czl[r.slug][0], -1])[0];
  const mig = jesli('tresci/migracje.json');
  const DANE = ['dane/drzewo.js', 'js/wspolne.js'];
  const seo = ustawienia.indeksowanieWWyszukiwarkach;
  // Znacznik wersji w adresach plików: po aktualizacji przeglądarka nie użyje starej kopii z pamięci.
  const wersja = () => { const h = crypto.createHash('sha256'); for (const k of ['css', 'js', 'dane']) for (const f of fs.readdirSync(path.join(cel, k)).sort()) h.update(fs.readFileSync(path.join(cel, k, f))); return h.digest('hex').slice(0, 8); };
  let wer = '';
  const strona = (plik, tytul, tresc, { js: skrypty = [], klasa = '', opis = '', dzial = plik, szukajka = false, osm = false } = {}) => {
    const b = plik.includes('/') ? '../' : '', nav = [['index.html', 'Rody'], ['skad-przyszlismy.html', 'Opowieść'], ['drzewo.html', 'Drzewo'], ['osoby.html', 'Osoby'], ['mapa.html', 'Mapa']];
    if (szukajka) skrypty = [...new Set([...DANE, ...skrypty])];
    const html = `<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:${osm ? ' https://tile.openstreetmap.org' : ''}; connect-src 'none'; base-uri 'none'; form-action 'none'">
${seo ? '' : '<meta name="robots" content="noindex, nofollow">\n'}<meta name="referrer" content="${osm ? 'strict-origin-when-cross-origin' : 'no-referrer'}">${opis ? `<meta name="description" content="${e(opis)}">` : ''}
<title>${e(tytul)}</title><link rel="icon" href="${b}css/znak.svg" type="image/svg+xml">${osm ? `<link rel="stylesheet" href="${b}css/leaflet.css?v=${wer}">` : ''}<link rel="stylesheet" href="${b}css/strona.css?v=${wer}"></head>
<body class="${klasa}" data-baza="${b}"><a class="skok" href="#tresc">Przejdź do treści</a>
${fikcja ? '<p class="fikcja" role="note">Wersja pokazowa: wszystkie osoby w drzewie są zmyślone.</p>\n' : ''}<nav class="menu" aria-label="Główne"><a class="marka" href="${b}index.html">Nasze rody</a>${szukajka ? '<div class="szukaj w-menu" data-szukaj><label class="ukryj-wzrok" for="qm">Znajdź osobę</label><input id="qm" type="search" autocomplete="off" placeholder="Znajdź osobę"></div>' : ''}<div class="dzialy">${nav.map(([h, n]) => `<a href="${b}${h}"${h === dzial ? ` aria-current="${h === plik ? 'page' : 'true'}"` : ''}>${n}</a>`).join('')}</div></nav>
<main id="tresc">${tresc}</main>
<footer class="pas az"><div class="in"><p>Drzewo pochodzi z pliku GEDCOM zgodnego z MyHeritage. Stan z dnia ${new Date().toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}.</p><p><a href="${b}druk/wszystkie-rody.html">Wydrukuj całą księgę</a> <a href="${b}edytor.html">Edytor drzewa</a></p></div></footer>
${skrypty.map(s => `<script src="${b}${s}?v=${wer}"></script>`).join('\n')}</body></html>\n`;
    const p = path.join(cel, plik); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, html);
  };
  const szukaj = '<div class="szukaj" data-szukaj><label for="q">Znajdź osobę</label><input id="q" type="search" autocomplete="off" placeholder="Nazwisko, imię, miejscowość lub rok"></div>';
  const lat = l => { const r = l.map(i => O[i].r).filter(Boolean); return r.length ? Math.min(...r) : null; };
  const osob = n => { const j = n % 10, s = n % 100; return n + (n === 1 ? ' osoba' : j > 1 && j < 5 && (s < 12 || s > 14) ? ' osoby' : ' osób'); };

  fs.rmSync(cel, { recursive: true, force: true }); fs.mkdirSync(path.join(cel, 'dane'), { recursive: true });
  for (const k of ['css', 'js']) fs.cpSync(path.join(KAT, 'strona', k), path.join(cel, k), { recursive: true, filter: s => !s.endsWith('edytor.js') });
  fs.writeFileSync(path.join(cel, 'js/edytor.js'), pakujEdytor());
  fs.writeFileSync(path.join(cel, 'dane/drzewo.js'), `window.RODY=${js({ ...d, start, rody: Object.fromEntries(rody.map(r => [r.slug, r.nazwa])), seniorzy: Object.fromEntries(rody.filter(r => czl[r.slug].length).map(r => [r.slug, seniorRodu(r)])) })};\n`);
  fs.writeFileSync(path.join(cel, 'dane/migracje.js'), `window.MIGRACJE=${mig ? js(JSON.parse(mig)) : 'null'};\n`);
  fs.writeFileSync(path.join(cel, '.nojekyll'), '');
  wer = wersja();

  const glowne = rody.filter(r => r.glowny), bok = rody.filter(r => !r.glowny);
  const kafel = r => { const l = czl[r.slug], od = lat(l); return `<li><a href="rody/${r.slug}.html"><b>${e(r.nazwa)}</b><span>${e(r.opis)}</span><small>${l.length ? osob(l.length) + (od ? `, najstarszy zapis ${od} r.` : '') : 'jeszcze bez osób w drzewie'}</small></a></li>`; };
  const wstep = jesli('tresci/wstep.md'), opowiesc = jesli('tresci/skad-przyszlismy.md');
  strona('index.html', 'Nasze rody', `
<header class="pas az glowa"><div class="in"><h1>Chylińscy, Królowie, Mrozowie, Gajewscy i Midakowie</h1>
<p>Rody, z których wyrosła nasza rodzina. W drzewie jest ${osob(ids.length)}.</p>${szukaj}
<p><a class="guzik" href="drzewo.html">Otwórz drzewo</a> ${opowiesc ? '<a class="guzik obrys" href="skad-przyszlismy.html">Skąd przyszliśmy</a>' : ''}</p></div></header>
<section class="pas"><div class="in"><h2>Rody</h2><ul class="rody">${glowne.map(kafel).join('')}</ul>
<h3>Rodziny spokrewnione</h3><ul class="rody male">${bok.map(kafel).join('')}</ul></div></section>
${wstep ? `<section class="pas pole"><div class="in proza">${markdown(wstep)}</div></section>` : ''}`, { js: DANE, opis: 'Strona rodowa z interaktywnym drzewem genealogicznym.' });

  const spis = t => [...t.matchAll(/^## (.+)$/gm)].map(x => `<li><a href="#${kotwica(x[1])}">${e(x[1])}</a></li>`).join('');
  strona('skad-przyszlismy.html', 'Skąd przyszliśmy. Nasze rody', `
<header class="pas az glowa"><div class="in"><h1>Skąd przyszliśmy</h1><p>Opowieść o Chylińskich, Królach, Mrozach, Gajewskich i Midakach</p>
<p class="akcje"><a class="guzik" href="mapa.html">Zobacz mapę wędrówek</a><a class="guzik obrys" href="druk/opowiesc.html">Drukuj lub zapisz PDF</a></p></div></header>
<section class="pas"><div class="in dwie ze-spisem"><nav class="spis" aria-label="Spis treści"><h2>W tej opowieści</h2><ol>${spis(opowiesc)}</ol></nav><div class="proza opowiesc">${opowiesc ? markdown(opowiesc) : '<p>Tekst jest w przygotowaniu.</p>'}</div></div></section>`, { opis: 'Skąd pochodzą nasze rody i dlaczego się przenosiły.', szukajka: true });

  const M = mig ? JSON.parse(mig) : { rody: [] }, maMape = r => M.rody.some(x => x.slug === r.slug);
  const nazwa = i => pelneImie({ imie: O[i].i, nazwisko: O[i].n }), wgWieku = (a, b) => (O[a].r ?? 9999) - (O[b].r ?? 9999) || O[a].i.localeCompare(O[b].i, 'pl');
  for (const [nr, r] of rody.entries()) {
    const l = czl[r.slug].sort(wgWieku), t = jesli(`tresci/rody/${r.slug}.md`), senior = l.length ? seniorRodu(r) : '';
    const sp = r.spokrewnione.map(s => rody.find(x => x.slug === s)).filter(Boolean), pop = rody[(nr + rody.length - 1) % rody.length], nas = rody[(nr + 1) % rody.length];
    strona(`rody/${r.slug}.html`, `${r.nazwa}. Nasze rody`, `
<header class="pas az glowa"><div class="in"><nav class="okruszki" aria-label="Położenie strony"><a href="../index.html">Rody</a> <span aria-hidden="true">›</span> ${e(r.nazwa)}</nav><h1>${e(r.nazwa)}</h1><p>${e(r.opis)}</p>
<p class="akcje">${senior ? `<a class="guzik" href="../drzewo.html#${senior}/potomkowie">Pokaż ród w drzewie</a>` : ''}<a class="guzik obrys" href="../druk/${r.slug}.html">Drukuj lub zapisz PDF</a></p></div></header>
<nav class="zakladki" aria-label="Na tej stronie"><a href="#historia">Historia</a>${maMape(r) ? '<a href="#wedrowka">Wędrówka</a>' : ''}<a href="#osoby">Osoby <small>${l.length}</small></a></nav>
<section class="pas" id="historia"><div class="in dwie"><div class="proza">${t ? markdown(t) : '<h2>Historia rodu</h2><p>Tekst jest w przygotowaniu.</p>'}</div>
<aside>${sp.length ? `<h2>Połączone rody</h2><ul class="lista">${sp.map(x => `<li><a href="${x.slug}.html">${e(x.nazwa)}</a><br><span>${e(x.opis)}</span></li>`).join('')}</ul>` : ''}${t.includes('\n## ') || t.startsWith('## ') ? `<h2>W tej historii</h2><ul class="lista">${spis(t)}</ul>` : ''}</aside></div></section>
${maMape(r) ? `<section class="pas pole" id="wedrowka"><div class="in"><h2>Wędrówka rodu</h2><div data-mapa="${r.slug}"></div><p><a href="../mapa.html#${r.slug}">Porównaj z innymi rodami na dużej mapie</a></p></div></section>` : ''}
<section class="pas" id="osoby"><div class="in"><h2>Osoby w drzewie</h2>${l.length ? `<ul class="lista szeroka">${l.map(i => `<li><a href="../osoba.html#${i}">${e(nazwa(i))}</a> <span>${e(O[i].l || (O[i].u ? 'bez szczegółów' : ''))}</span></li>`).join('')}</ul>` : '<p>W drzewie nie ma jeszcze osób o tym nazwisku.</p>'}</div></section>
<nav class="pas pole sasiedzi" aria-label="Inne rody"><div class="in"><a href="${pop.slug}.html"><small>Poprzedni ród</small>${e(pop.nazwa)}</a><a href="${nas.slug}.html"><small>Następny ród</small>${e(nas.nazwa)}</a></div></nav>`, { opis: `${r.nazwa}: historia rodu i lista osób.`, dzial: 'index.html', szukajka: true, js: maMape(r) ? ['dane/migracje.js', 'js/leaflet.js', 'js/mapa.js'] : [], osm: maMape(r) });
  }

  // Wydruki: osobne strony złożone jak dokument A4; przeglądarka zapisuje je jako PDF.
  const fakt = (i, t) => { const z = (O[i].e || []).find(x => x.t === t); return z ? [z.d, z.m].filter(Boolean).join(', ') : ''; };
  const nawias = i => { const x = O[i].l.replace(/,? ?nie żyje$/, ''); return x ? ` (${x})` : ''; }, UR = ZDARZENIA.BIRT, ZM = ZDARZENIA.DEAT;
  const pokolenia = r => {
    const w = new Set(czl[r.slug]), g = new Map(), licz = (i, dr = new Set()) => { if (g.has(i)) return g.get(i); if (dr.has(i)) return 0; dr.add(i); const p = (O[i].fc || []).flatMap(([f]) => d.rodziny[f].r).filter(x => w.has(x)), n = p.length ? 1 + Math.max(...p.map(x => licz(x, dr))) : 0; g.set(i, n); return n; };
    const wyn = []; for (const i of w) (wyn[licz(i)] ||= []).push(i); return wyn.filter(Boolean);
  };
  // przesuwa poziom nagłówków tekstu i usuwa kotwice, które w księdze by się powtarzały
  const obniz = (x, o) => x.replace(/<(\/?)h([2-4])(?: id="[^"]*")?>/g, (_, k, n) => `<${k}h${+n + o}>`);
  const rejestr = (r, h) => {
    const byly = new Set(); let nr = 0;
    const osoba = i => {
      const zw = (O[i].fs || []).filter(f => !byly.has(f)); if (!zw.length) return ''; zw.forEach(f => byly.add(f));
      const zyc = [fakt(i, UR) && `ur. ${fakt(i, UR)}`, fakt(i, ZM) && `zm. ${fakt(i, ZM)}`].filter(Boolean).join('; ');
      return `<article class="rodzina"><h${h}>${++nr}. ${e(nazwa(i))}</h${h}>${zyc ? `<p>${e(zyc)}</p>` : ''}${zw.map(f => { const F = d.rodziny[f], m = F.r.filter(x => x !== i), sl = (F.e || []).find(z => z.t === ZDARZENIA.MARR), kiedy = sl ? [sl.d, sl.m].filter(Boolean).join(', ') : ''; const dz = F.c.filter(x => O[x].u !== 2).sort(wgWieku); return `<p>${m.length ? `${sl ? 'Ślub' : 'Związek'}${kiedy ? ` (${e(kiedy)})` : ''}: <b>${m.map(x => e(nazwa(x) + nawias(x))).join(', ')}</b>` : 'Drugi rodzic nieznany'}</p>${dz.length ? `<p class="dzieci">Dzieci: ${dz.map(x => e(nazwa(x) + nawias(x))).join('; ')}</p>` : ''}`; }).join('')}</article>`;
    };
    return pokolenia(r).map(l => l.sort(wgWieku).map(osoba).join('')).join('');
  };
  const czescRodu = (r, n = 2) => {
    const h = 'h' + n;
    const l = czl[r.slug].filter(i => O[i].u !== 2).sort(wgWieku), t = jesli(`tresci/rody/${r.slug}.md`), rj = rejestr(r, n + 1);
    return `<section data-czesc="historia"><${h}>Historia</${h}>${t ? obniz(markdown(t), n - 1) : '<p>Tekst jest w przygotowaniu.</p>'}</section>
${maMape(r) ? `<section data-czesc="mapa" class="k-mapa"><${h}>Wędrówka</${h}><div data-mapa="${r.slug}"></div></section>` : ''}
${rj ? `<section data-czesc="rodziny"><${h}>Rodziny</${h}>${rj}</section>` : ''}
${l.length ? `<section data-czesc="osoby"><${h}>Osoby</${h}><table><thead><tr><th>Imię i nazwisko</th><th>Urodzenie</th><th>Śmierć</th></tr></thead><tbody>${l.map(i => `<tr><td>${e(nazwa(i))}</td>${O[i].u ? '<td colspan="2">osoba żyjąca, bez szczegółów</td>' : `<td>${e(fakt(i, UR))}</td><td>${e(fakt(i, ZM) || (/nie żyje/.test(O[i].l) ? 'data nieznana' : ''))}</td>`}</tr>`).join('')}</tbody></table></section>` : ''}`;
  };
  const dzis = new Date().toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
  const wydruk = (plik, tytul, podtytul, tresc, { powrot, czesci = [], js: sk = [] }) => strona(`druk/${plik}.html`, `${tytul}. Nasze rody`, `
<div class="druk-pasek"><a href="../${powrot[0]}">‹ ${e(powrot[1])}</a>${czesci.length > 1 ? `<fieldset><legend>Co wydrukować</legend>${czesci.map(([k, n]) => `<label><input type="checkbox" data-pokaz="${k}" checked> ${n}</label>`).join('')}</fieldset>` : ''}
<div><button class="guzik ciemny" id="drukuj">Drukuj lub zapisz PDF</button><p class="mala">Aby dostać plik, w oknie drukowania wybierz „Zapisz jako PDF”.</p></div></div>
<article class="kartka"><header><p>Nasze rody</p><h1>${e(tytul)}</h1><p>${e(podtytul)}</p></header>${tresc}<footer class="stopka-druku"><p>Zdania z „prawdopodobnie” i „według rodziny” oznaczają trop bez dokumentu. Osoby żyjące są podane bez dat i miejsc.</p><p>Stan z dnia ${dzis}. ${e(ustawienia.adres)}</p></footer></article>`, { klasa: 'str-druk', dzial: '', js: [...sk, 'js/druk.js'], opis: `${tytul}: wersja do druku.` });
  const CZ = [['historia', 'Historia'], ['mapa', 'Mapa wędrówki'], ['rodziny', 'Rodziny'], ['osoby', 'Lista osób']], JM = ['dane/migracje.js', 'js/mapa.js'];
  for (const r of rody) { const c = czescRodu(r); wydruk(r.slug, r.nazwa, r.opis, c, { powrot: [`rody/${r.slug}.html`, r.nazwa], czesci: CZ.filter(([k]) => c.includes(`data-czesc="${k}"`)), js: maMape(r) ? JM : [] }); }
  if (opowiesc) wydruk('opowiesc', 'Skąd przyszliśmy', 'Opowieść o Chylińskich, Królach, Mrozach, Gajewskich i Midakach', markdown(opowiesc).replace(/<a href="rody\/[^"]*">(.*?)<\/a>/g, '$1'), { powrot: ['skad-przyszlismy.html', 'Opowieść'] });
  wydruk('wszystkie-rody', 'Księga rodów', 'Chylińscy, Królowie, Mrozowie, Gajewscy, Midakowie i rodziny spokrewnione', `<section class="tresc-ksiegi"><h2>Spis treści</h2><ol>${opowiesc ? '<li>Skąd przyszliśmy</li>' : ''}${rody.map(r => `<li>${e(r.nazwa)}</li>`).join('')}</ol></section>${opowiesc ? `<section class="rozdzial"><h2 class="tytul">Skąd przyszliśmy</h2>${obniz(markdown(opowiesc), 1).replace(/<a href="rody\/[^"]*">(.*?)<\/a>/g, '$1')}</section>` : ''}${rody.map(r => `<section class="rozdzial"><h2 class="tytul">${e(r.nazwa)}</h2><p class="lata">${e(r.opis)}</p>${czescRodu(r, 3)}</section>`).join('')}`, { powrot: ['index.html', 'Strona główna'], czesci: CZ, js: JM });

  strona('drzewo.html', 'Drzewo. Nasze rody', `<h1 class="ukryj-wzrok">Drzewo rodzinne</h1>
<div class="pasek">${szukaj}<label>Widok <select id="widok"><option value="rodzina">Cała rodzina</option><option value="przodkowie">Przodkowie</option><option value="potomkowie">Potomkowie</option></select></label>
<label>Ród <select id="rod"><option value="">wybierz</option>${rody.filter(r => czl[r.slug].length).map(r => `<option value="${r.slug}">${e(r.nazwa)}</option>`).join('')}</select></label>
<label>Pokolenia <select id="pokolenia"><option>2</option><option selected>3</option><option>5</option><option>8</option><option value="99">wszystkie</option></select></label></div>
<div class="scena"><div id="plotno" tabindex="0" role="application" aria-label="Drzewo rodzinne" aria-describedby="pomoc"></div>
<div class="lupa"><button id="plus" aria-label="Przybliż">+</button><button id="minus" aria-label="Oddal">−</button><button id="calosc">Całość</button></div>
<aside id="panel" aria-label="Wybrana osoba"></aside></div>
<p id="glos" class="ukryj-wzrok" aria-live="polite"></p>
<p class="pomoc" id="pomoc">Kliknij osobę, aby zobaczyć jej dane. Podwójne kliknięcie ustawia ją w centrum. Z klawiatury: strzałki wybierają osobę, Enter ustawia ją w centrum, + i − zmieniają wielkość, 0 pokazuje całość.</p>`, { js: [...DANE, 'js/drzewo.js'], klasa: 'str-drzewo' });
  strona('osoba.html', 'Karta osoby. Nasze rody', '<div class="pas"><div class="in" id="karta"><p>Wybierz osobę z <a href="osoby.html">listy</a>.</p></div></div>', { js: [...DANE, 'js/osoba.js'], dzial: 'osoby.html', szukajka: true });
  strona('osoby.html', 'Osoby. Nasze rody', `<header class="pas az glowa"><div class="in"><h1>Wszystkie osoby</h1><div class="szukaj"><label for="filtr">Nazwisko, imię, miejscowość lub rok</label><input id="filtr" type="search" autocomplete="off"></div>
<div class="filtry"><label>Ród <select id="rod"><option value="">wszystkie</option>${rody.map(r => `<option value="${r.slug}">${e(r.nazwa)}</option>`).join('')}</select></label></div></div></header>
<section class="pas"><div class="in"><p id="ile" aria-live="polite"></p><ul class="lista szeroka" id="wyniki"></ul><button id="wiecej" class="guzik ciemny" hidden>Pokaż następne</button></div></section>`, { js: [...DANE, 'js/osoby.js'] });
  strona('mapa.html', 'Mapa wędrówek. Nasze rody', `<section class="pas az mapa"><div class="in"><h1>Jak rodziny wędrowały</h1><div id="mapa"><p>Mapa czeka na dane o miejscach. Dodaj je w pliku tresci/migracje.json.</p></div></div></section>`, { js: ['dane/migracje.js', 'js/leaflet.js', 'js/mapa.js'], szukajka: true, osm: true });
  strona('edytor.html', 'Edytor. Nasze rody', czytaj('strona/edytor.html'), { js: ['js/edytor.js'], klasa: 'str-edytor' });
  strona('404.html', 'Nie ma takiej strony', '<div class="pas"><div class="in"><h1>Nie ma takiej strony</h1><p>Wróć do <a href="index.html">listy rodów</a>.</p></div></div>');

  fs.writeFileSync(path.join(cel, 'robots.txt'), seo ? `User-agent: *\nAllow: /\nSitemap: ${ustawienia.adres}sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
  // Mapa strony wymienia tylko strony ogólne, nigdy pojedyncze osoby.
  if (seo) fs.writeFileSync(path.join(cel, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', 'skad-przyszlismy.html', 'drzewo.html', 'osoby.html', 'mapa.html', ...rody.map(r => `rody/${r.slug}.html`)].map(p => `<url><loc>${e(ustawienia.adres + p)}</loc></url>`).join('')}</urlset>\n`);
  return { osob: ids.length, rodzin: model.rodziny.size, zyjacy: podsumujZyjacych(model, zyjacy), fikcja };
}

export function opisZyjacych(z) {
  if (!z.razem) return 'Osoby możliwie żyjące na stronie: 0.';
  return [`Osoby możliwie żyjące na stronie: ${z.razem}`,
    `  z pełnymi danymi: ${z.jawnie} (data urodzenia: ${z.zDataUrodzenia}, w tym dokładna: ${z.zDokladnaData}; miejsca: ${z.zMiejscem}; notatki: ${z.zNotatka}; wiek do 18 lat: ${z.niepelnoletnie})`,
    `  tylko imię, nazwisko i relacje: ${z.bezSzczegolow}`, `  jako „osoba żyjąca”: ${z.ukryte}`].join('\n');
}

export function plikiW(kat, baza = kat) {
  return fs.readdirSync(kat, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? plikiW(path.join(kat, d.name), baza) : [path.relative(baza, path.join(kat, d.name))]));
}
