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
export function markdown(t) {
  const w = s => e(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\((https?:[^)\s]+|[\w./#-]+)\)/g, '<a href="$2">$1</a>');
  return t.replace(/\r/g, '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean).map(b => {
    const h = /^(#{2,3}) (.*)$/.exec(b); if (h) return `<h${h[1].length}>${w(h[2])}</h${h[1].length}>`;
    if (/^- /.test(b)) return '<ul>' + b.split(/\n(?=- )/).map(l => `<li>${w(l.slice(2).replace(/\n/g, ' '))}</li>`).join('') + '</ul>';
    if (/^> /.test(b)) return `<p class="uwaga">${w(b.replace(/^> ?/gm, '').replace(/\n/g, ' '))}</p>`;
    return `<p>${w(b.replace(/\n/g, ' '))}</p>`;
  }).join('\n');
}

const klucz = s => norm(s).replace(/[^a-z]/g, '').replace(/(sk|ck|dzk)a$/, '$1i');

function dane(model) {
  // „DIV N” znaczy, że zdarzenia nie było
  const ev = l => l.filter(z => !/^N$/i.test(z.wartosc)).map(z => {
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

  const mig = jesli('tresci/migracje.json');
  const seo = ustawienia.indeksowanieWWyszukiwarkach;
  // Znacznik wersji w adresach plików: po aktualizacji przeglądarka nie użyje starej kopii z pamięci.
  const wersja = () => { const h = crypto.createHash('sha256'); for (const k of ['css', 'js', 'dane']) for (const f of fs.readdirSync(path.join(cel, k)).sort()) h.update(fs.readFileSync(path.join(cel, k, f))); return h.digest('hex').slice(0, 8); };
  let wer = '';
  const strona = (plik, tytul, tresc, { js: skrypty = [], klasa = '', opis = '' } = {}) => {
    const b = plik.includes('/') ? '../' : '', nav = [['index.html', 'Rody'], ['skad-przyszlismy.html', 'Skąd przyszliśmy'], ['drzewo.html', 'Drzewo'], ['osoby.html', 'Osoby'], ['mapa.html', 'Mapa'], ['edytor.html', 'Edytor']];
    const html = `<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'">
${seo ? '' : '<meta name="robots" content="noindex, nofollow">\n'}<meta name="referrer" content="no-referrer">${opis ? `<meta name="description" content="${e(opis)}">` : ''}
<title>${e(tytul)}</title><link rel="icon" href="${b}css/znak.svg" type="image/svg+xml"><link rel="stylesheet" href="${b}css/strona.css?v=${wer}"></head>
<body class="${klasa}" data-baza="${b}"><a class="skok" href="#tresc">Przejdź do treści</a>
${fikcja ? '<p class="fikcja" role="note">Wersja pokazowa: wszystkie osoby w drzewie są zmyślone.</p>\n' : ''}<nav class="menu" aria-label="Główne"><a class="marka" href="${b}index.html">Nasze rody</a>${nav.map(([h, n]) => `<a href="${b}${h}"${h === plik ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>
<main id="tresc">${tresc}</main>
<footer class="pas az"><div class="in"><p>Drzewo pochodzi z pliku GEDCOM zgodnego z MyHeritage. Stan z dnia ${new Date().toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}.</p></div></footer>
${skrypty.map(s => `<script src="${b}${s}?v=${wer}"></script>`).join('\n')}</body></html>\n`;
    const p = path.join(cel, plik); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, html);
  };
  const DANE = ['dane/drzewo.js', 'js/wspolne.js'];
  const szukaj = '<div class="szukaj" data-szukaj><label for="q">Znajdź osobę</label><input id="q" type="search" autocomplete="off" placeholder="Nazwisko, imię, miejscowość lub rok"></div>';
  const lat = l => { const r = l.map(i => O[i].r).filter(Boolean); return r.length ? Math.min(...r) : null; };
  const osob = n => { const j = n % 10, s = n % 100; return n + (n === 1 ? ' osoba' : j > 1 && j < 5 && (s < 12 || s > 14) ? ' osoby' : ' osób'); };

  fs.rmSync(cel, { recursive: true, force: true }); fs.mkdirSync(path.join(cel, 'dane'), { recursive: true });
  for (const k of ['css', 'js']) fs.cpSync(path.join(KAT, 'strona', k), path.join(cel, k), { recursive: true, filter: s => !s.endsWith('edytor.js') });
  fs.writeFileSync(path.join(cel, 'js/edytor.js'), pakujEdytor());
  fs.writeFileSync(path.join(cel, 'dane/drzewo.js'), `window.RODY=${js({ ...d, start, rody: Object.fromEntries(rody.map(r => [r.slug, r.nazwa])) })};\n`);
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

  strona('skad-przyszlismy.html', 'Skąd przyszliśmy. Nasze rody', `
<header class="pas az glowa"><div class="in"><h1>Skąd przyszliśmy</h1><p>Opowieść o Chylińskich, Królach, Mrozach, Gajewskich i Midakach</p>
<p><a class="guzik" href="mapa.html">Zobacz mapę wędrówek</a></p></div></header>
<section class="pas"><div class="in proza opowiesc">${opowiesc ? markdown(opowiesc) : '<p>Tekst jest w przygotowaniu.</p>'}</div></section>`, { opis: 'Skąd pochodzą nasze rody i dlaczego się przenosiły.' });

  for (const r of rody) {
    const l = czl[r.slug].sort((a, b) => (O[a].r ?? 9999) - (O[b].r ?? 9999) || O[a].i.localeCompare(O[b].i, 'pl')), t = jesli(`tresci/rody/${r.slug}.md`);
    const senior = l.reduce((a, b) => (potomkow(b) > a[1] ? [b, potomkow(b)] : a), [l[0], -1])[0];
    const sp = r.spokrewnione.map(s => rody.find(x => x.slug === s)).filter(Boolean);
    strona(`rody/${r.slug}.html`, `${r.nazwa}. Nasze rody`, `
<header class="pas az glowa"><div class="in"><h1>${e(r.nazwa)}</h1><p>${e(r.opis)}</p>
${senior ? `<p><a class="guzik" href="../drzewo.html#${senior}/potomkowie">Pokaż ród w drzewie</a></p>` : ''}</div></header>
<section class="pas"><div class="in dwie"><div class="proza">${t ? markdown(t) : '<h2>Historia rodu</h2><p>Tekst jest w przygotowaniu.</p>'}</div>
<aside><h2>Osoby w drzewie</h2>${l.length ? `<ul class="lista">${l.map(i => `<li><a href="../osoba.html#${i}">${e(pelneImie({ imie: O[i].i, nazwisko: O[i].n }))}</a> <span>${e(O[i].l)}</span></li>`).join('')}</ul>` : '<p>W drzewie nie ma jeszcze osób o tym nazwisku.</p>'}
${sp.length ? `<h2>Połączone rody</h2><ul class="lista">${sp.map(x => `<li><a href="${x.slug}.html">${e(x.nazwa)}</a></li>`).join('')}</ul>` : ''}</aside></div></section>`, { opis: `${r.nazwa}: historia rodu i lista osób.` });
  }

  strona('drzewo.html', 'Drzewo. Nasze rody', `<h1 class="ukryj-wzrok">Drzewo rodzinne</h1>
<div class="pasek">${szukaj}<label>Widok <select id="widok"><option value="rodzina">Przodkowie i potomkowie</option><option value="przodkowie">Przodkowie</option><option value="potomkowie">Potomkowie</option></select></label>
<label>Pokolenia <select id="pokolenia"><option>2</option><option selected>3</option><option>5</option><option>8</option><option value="99">wszystkie</option></select></label></div>
<div class="scena"><div id="plotno" tabindex="0" role="application" aria-label="Drzewo rodzinne" aria-describedby="pomoc"></div>
<div class="lupa"><button id="plus" aria-label="Przybliż">+</button><button id="minus" aria-label="Oddal">−</button><button id="calosc">Całość</button></div>
<aside id="panel" aria-label="Wybrana osoba"></aside></div>
<p id="glos" class="ukryj-wzrok" aria-live="polite"></p>
<p class="pomoc" id="pomoc">Kliknij osobę, aby zobaczyć jej dane. Podwójne kliknięcie ustawia ją w centrum. Z klawiatury: strzałki wybierają osobę, Enter ustawia ją w centrum, + i − zmieniają wielkość, 0 pokazuje całość.</p>`, { js: [...DANE, 'js/drzewo.js'], klasa: 'str-drzewo' });
  strona('osoba.html', 'Karta osoby. Nasze rody', '<div class="pas"><div class="in" id="karta"><p>Wybierz osobę z <a href="osoby.html">listy</a>.</p></div></div>', { js: [...DANE, 'js/osoba.js'] });
  strona('osoby.html', 'Osoby. Nasze rody', `<header class="pas az glowa"><div class="in"><h1>Wszystkie osoby</h1><div class="szukaj"><label for="filtr">Nazwisko, imię, miejscowość lub rok</label><input id="filtr" type="search" autocomplete="off"></div>
<div class="filtry"><label>Ród <select id="rod"><option value="">wszystkie</option>${rody.map(r => `<option value="${r.slug}">${e(r.nazwa)}</option>`).join('')}</select></label></div></div></header>
<section class="pas"><div class="in"><p id="ile" aria-live="polite"></p><ul class="lista szeroka" id="wyniki"></ul><button id="wiecej" class="guzik ciemny" hidden>Pokaż następne</button></div></section>`, { js: [...DANE, 'js/osoby.js'] });
  strona('mapa.html', 'Mapa wędrówek. Nasze rody', `<section class="pas az mapa"><div class="in"><h1>Jak rodziny wędrowały</h1><div id="mapa"><p>Mapa czeka na dane o miejscach. Dodaj je w pliku tresci/migracje.json.</p></div></div></section>`, { js: ['dane/migracje.js', 'js/mapa.js'] });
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
