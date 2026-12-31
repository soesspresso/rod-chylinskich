import { parsuj } from '../../src/gedcom.js';
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let dok = null, model = null, wybrana = '', nazwa = 'drzewo.ged', historia = [], czeka = null, brudny = false;

function odswiez() { model = zbudujModel(dok); $('osobyl').innerHTML = [...model.osoby.values()].map(o => `<option value="${esc(etyk(o))}">`).join(''); lista(); rodzina(); $('pobierz').disabled = !brudny; $('cofnij').disabled = !historia.length; }
const etyk = o => { const u = zdarzenie(o, 'BIRT', 'CHR', 'BAPM'); return `${pelneImie(o)}${u?.data ? ', ur. ' + dataPl(u.data) : ''} [${o.id}]`; };
function stan(t) { $('stan').textContent = t; }
function zmien(f, opis) { const przed = zapisz(dok); try { const w = f(); historia.push(przed); if (historia.length > 30) historia.shift(); brudny = true; $('blad').textContent = ''; odswiez(); stan(opis + ' Zmiana jest tylko w przeglądarce, dopóki nie pobierzesz pliku.'); return w; } catch (x) { dok = parsuj(przed); odswiez(); $('blad').textContent = x.message; stan(x.message); return null; } }

$('plik').onchange = async ev => {
  const p = ev.target.files[0]; if (!p) return;
  if (brudny && !confirm('Masz niepobrane zmiany. Otworzyć inny plik i je porzucić?')) { ev.target.value = ''; return; }
  try {
    const t = dekoduj(await p.arrayBuffer()), d = parsuj(t);
    if (zapisz(d) !== t) throw new Error('Nie udało się odczytać pliku bez strat. Plik nie został otwarty.');
    if (wartosc(d.rekordy[0], '_RODY_WARIANT')) throw new Error('To jest okrojony wariant publiczny. Otwórz pełny plik z MyHeritage albo z katalogu prywatne.');
    dok = d; nazwa = p.name; historia = []; brudny = false; wybrana = ''; $('praca').hidden = false; $('form').hidden = $('relacje').hidden = true; $('wynk').innerHTML = '';
    odswiez(); stan(`Otwarto ${p.name}. Osób: ${model.osoby.size}, rodzin: ${model.rodziny.size}.`);
  } catch (x) { stan(x.message); }
  ev.target.value = '';
};
$('pobierz').onclick = () => {
  const a = document.createElement('a'), d = new Date(), z = n => String(n).padStart(2, '0');
  a.href = URL.createObjectURL(new Blob([zapisz(dok)], { type: 'application/octet-stream' }));
  a.download = nazwa.replace(/\.ged(com)?$/i, '').replace(/-\d{8}-\d{4}$/, '') + `-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.ged`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); brudny = false; $('pobierz').disabled = true; stan(`Pobrano plik ${a.download}.`);
};
$('cofnij').onclick = () => { dok = parsuj(historia.pop()); brudny = true; if (!dok.rekordy.some(r => r.xref === `@${wybrana}@`)) wybrana = ''; odswiez(); wybrana ? wybierz(wybrana) : ($('form').hidden = $('relacje').hidden = true); stan('Cofnięto ostatnią zmianę.'); };
addEventListener('beforeunload', ev => { if (brudny) ev.preventDefault(); });

function lista() {
  const q = norm($('edq').value.trim()).split(/\s+/).filter(Boolean), l = [...model.osoby.values()].filter(o => { const t = norm(etyk(o)); return q.every(s => t.includes(s)); });
  $('edl').innerHTML = l.slice(0, 30).map(o => `<li><button data-id="${esc(o.id)}"${o.id === wybrana ? ' aria-current="true"' : ''}>${esc(etyk(o))}</button></li>`).join('') + (l.length > 30 ? `<li>i ${l.length - 30} innych, zawęź wyszukiwanie</li>` : '');
}
$('edq').oninput = lista;
$('edl').onclick = ev => { const b = ev.target.closest('[data-id]'); if (b) wybierz(b.dataset.id); };
function wybierz(id) {
  czeka = null; wybrana = id; const o = model.osoby.get(id), f = $('form').elements, u = o.zdarzenia.find(z => z.tag === 'BIRT'), d = o.zdarzenia.find(z => z.tag === 'DEAT');
  $('edt').textContent = pelneImie(o); f.imiona.value = o.imie; f.nazwisko.value = o.nazwisko; f.poMezu.value = o.nazwy[0]?.poMezu[0] || ''; f.plec.value = ['M', 'F', 'U'].includes(o.plec) ? o.plec : '';
  // Data trafia do pola w zapisie GEDCOM, żeby ponowny zapis jej nie zmienił.
  f.urData.value = u?.data?.raw || ''; f.urMiejsce.value = u?.miejsce || ''; f.zmarl.checked = !!d; f.zmData.value = d?.data?.raw || ''; f.zmMiejsce.value = d?.miejsce || '';
  f.notatka.value = tekst(dzieci(o.rek, 'NOTE').find(n => !czyWskaznik(n.value)));
  poczatek = wartosci(); $('form').hidden = false; $('relacje').hidden = false; $('blad').textContent = ''; lista(); rodzina();
}
let poczatek = {};
function wartosci() { const f = $('form').elements; return { imiona: f.imiona.value, nazwisko: f.nazwisko.value, poMezu: f.poMezu.value, plec: f.plec.value, urData: f.urData.value, urMiejsce: f.urMiejsce.value, zmarl: f.zmarl.checked, zmData: f.zmData.value, zmMiejsce: f.zmMiejsce.value, notatka: f.notatka.value }; }
function pusty(tytul) { wybrana = ''; $('form').reset(); $('edt').textContent = tytul; $('form').hidden = false; $('relacje').hidden = true; poczatek = {}; $('blad').textContent = ''; lista(); $('form').elements.imiona.focus(); }
$('nowa').onclick = () => { czeka = null; pusty('Nowa osoba'); };
$('form').onsubmit = ev => {
  ev.preventDefault(); const w = wartosci();
  if (w.zmData || w.zmMiejsce) w.zmarl = true;
  // Tylko naprawdę zmienione pola trafiają do pliku.
  const p = wybrana ? Object.fromEntries(Object.entries(w).filter(([k, v]) => v !== poczatek[k])) : w;
  if (wybrana) { if ('imiona' in p || 'nazwisko' in p || 'poMezu' in p) Object.assign(p, { imiona: w.imiona, nazwisko: w.nazwisko }); if ('zmData' in p || 'zmMiejsce' in p) Object.assign(p, { zmarl: true, zmData: w.zmData, zmMiejsce: w.zmMiejsce }); if ('urData' in p || 'urMiejsce' in p) Object.assign(p, { urData: w.urData, urMiejsce: w.urMiejsce }); if (!Object.keys(p).length) return stan('Nic się nie zmieniło.'); }
  const cel = czeka, id = zmien(() => { const i = zapiszOsobe(dok, wybrana, p); if (cel) polacz(cel, i); return i; }, 'Zapisano osobę.');
  if (id) wybierz(cel ? cel.id : id);
};
function polacz(c, i) { if (c.rodzaj === 'rodzic') dodajRodzica(dok, c.id, i); else if (c.rodzaj === 'malzonek') dodajMalzonka(dok, c.id, i); else dodajDziecko(dok, c.id, i, c.fam); }

function rodzina() {
  const o = wybrana && model.osoby.get(wybrana); if (!o) return;
  const im = i => (model.osoby.has(i) ? `<button data-id="${esc(i)}">${esc(etyk(model.osoby.get(i)))}</button>` : esc(i)), odl = (i, f, n) => ` <button class="odl" data-odl="${esc(i)}" data-fam="${esc(f)}">odłącz${n}</button>`;
  const rodz = o.famc.map(x => model.rodziny.get(x.id)).filter(Boolean).map(f => `<li>Rodzice: ${[...f.maz, ...f.zona].map(im).join(' i ') || 'nieznani'}${odl(o.id, f.id, ' od rodziców')}</li>`);
  const zw = o.fams.map(x => model.rodziny.get(x)).filter(Boolean).map(f => `<li>Związek: ${[...f.maz, ...f.zona].filter(i => i !== o.id).map(im).join('') || 'drugi rodzic nieznany'}${odl(o.id, f.id, ' od tej rodziny')}<ul>${f.dzieci.map(d => `<li>Dziecko: ${im(d)}</li>`).join('')}</ul></li>`);
  $('rel').innerHTML = `<ul class="lista">${[...rodz, ...zw].join('') || '<li>Brak powiązań</li>'}</ul>`;
  $('rfam').innerHTML = o.fams.map(x => model.rodziny.get(x)).filter(Boolean).map(f => `<option value="${esc(f.id)}">${esc([...f.maz, ...f.zona].filter(i => i !== o.id).map(i => model.osoby.get(i) ? pelneImie(model.osoby.get(i)) : i).join('') || 'nieznany')}</option>`).join('') + '<option value="">nowy związek, drugi rodzic nieznany</option>';
  $('rfaml').hidden = $('rrodz').value !== 'dziecko';
}
$('rrodz').onchange = () => { $('rfaml').hidden = $('rrodz').value !== 'dziecko'; };
$('rel').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.id) return wybierz(b.dataset.id); if (b.dataset.odl) zmien(() => odlacz(dok, b.dataset.odl, b.dataset.fam), 'Odłączono.'); };
$('rdodaj').onclick = () => {
  const c = { id: wybrana, rodzaj: $('rrodz').value, fam: $('rfam').value }, v = $('rkto').value.trim();
  if (!v) { const n = { rodzic: 'Nowy rodzic', malzonek: 'Nowy małżonek', dziecko: 'Nowe dziecko' }[c.rodzaj] + ', osoba: ' + pelneImie(model.osoby.get(wybrana)); pusty(n); czeka = c; return; }
  const i = (/\[([^\]]+)\]$/.exec(v) || [])[1];
  if (!model.osoby.has(i)) return stan('Wybierz osobę z podpowiadanej listy.');
  zmien(() => { polacz(c, i); return 1; }, 'Dodano powiązanie.'); $('rkto').value = '';
};
$('kontrola').onclick = () => { const w = sprawdzSpojnosc(dok); $('wynk').innerHTML = w.length ? `<ul class="lista">${w.map(x => `<li><strong>${POZIOMY[x.poziom]}.</strong> ${esc(x.opis)}</li>`).join('')}</ul>` : '<p>Nie znaleziono problemów.</p>'; };
