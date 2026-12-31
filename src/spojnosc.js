// Kontrola spójności drzewa. Każde znalezisko: {poziom, rodzaj, opis}
import { dzieci, wartosc, czyWskaznik } from './gedcom.js';
import { zbudujModel, zdarzenie, pelneImie, kid, norm } from './model.js';
import { parsujDate, dataPl } from './daty.js';

export const POZIOMY = { blad: 'Błąd', ostrzezenie: 'Do sprawdzenia', info: 'Informacja' };

export function sprawdzSpojnosc(dok, rokTeraz = new Date().getFullYear()) {
  const wyn = [];
  const dodaj = (poziom, rodzaj, opis) => wyn.push({ poziom, rodzaj, opis });
  const m = zbudujModel(dok);
  const { osoby, rodziny } = m;
  const kto = id => { const o = osoby.get(id); if (!o) return id; const u = zdarzenie(o, 'BIRT', 'CHR', 'BAPM'); return `${pelneImie(o)} [${id}${u?.data ? ', ur. ' + dataPl(u.data) : ''}]`; };

  for (const u of dok.uwagi) dodaj('info', 'Zapis pliku', `Wiersz ${u.linia}: ${u.opis}.`);
  if (dok.rekordy.at(-1)?.tag !== 'TRLR') dodaj('blad', 'Zapis pliku', 'Brak zakończenia TRLR. Plik mógł zostać ucięty podczas pobierania.');
  const wersja = wartosc(dzieci(dok.rekordy[0], 'GEDC')[0], 'VERS');
  if (wersja && !/^5\.5/.test(wersja)) dodaj('ostrzezenie', 'Zapis pliku', `Wersja GEDCOM to ${wersja}, a strona jest przygotowana dla 5.5.1.`);

  // identyfikatory i odwołania
  const widziane = new Set();
  for (const r of dok.rekordy) if (r.xref) { if (widziane.has(r.xref)) dodaj('blad', 'Identyfikatory', `Identyfikator ${r.xref} występuje więcej niż raz.`); widziane.add(r.xref); }
  const oczek = { FAMC: 'FAM', FAMS: 'FAM', HUSB: 'INDI', WIFE: 'INDI', CHIL: 'INDI' };
  for (const r of dok.rekordy) {
    const idz = w => {
      for (const c of w.children) {
        if (czyWskaznik(c.value) && !['CONC', 'CONT'].includes(c.tag)) {
          const cel = m.rek.get(c.value.trim());
          // _ALBUM i podobne: MyHeritage eksportuje odwołania do albumów bez samych albumów
          if (!cel) dodaj(c.tag.startsWith('_') || c.tag === 'OBJE' ? 'info' : 'blad', 'Brakujące odwołania', `${r.tag} ${kid(r.xref)}: pole ${c.tag} wskazuje na ${c.value.trim()}, którego nie ma w pliku.`);
          else if (oczek[c.tag] && cel.tag !== oczek[c.tag]) dodaj('blad', 'Brakujące odwołania', `${r.tag} ${kid(r.xref)}: pole ${c.tag} wskazuje na rekord innego rodzaju (${cel.tag}).`);
        }
        idz(c);
      }
    };
    idz(r);
  }

  // zgodność w obie strony
  for (const o of osoby.values()) {
    for (const f of o.famc) { const r = rodziny.get(f.id); if (r && !r.dzieci.includes(o.id)) dodaj('blad', 'Powiązania rodzinne', `${kto(o.id)} ma wpisaną rodzinę rodziców ${f.id}, ale ta rodzina nie wymienia tej osoby wśród dzieci.`); }
    for (const f of o.fams) { const r = rodziny.get(f); if (r && !r.maz.includes(o.id) && !r.zona.includes(o.id)) dodaj('blad', 'Powiązania rodzinne', `${kto(o.id)} ma wpisany związek ${f}, ale ta rodzina nie wymienia tej osoby jako małżonka.`); }
    if (o.famc.length > 1) dodaj('info', 'Powiązania rodzinne', `${kto(o.id)} ma więcej niż jedną rodzinę rodziców (np. biologiczną i przybraną).`);
    if (!o.famc.length && !o.fams.length) dodaj('info', 'Powiązania rodzinne', `${kto(o.id)} nie jest z nikim połączony(-a).`);
  }
  for (const f of rodziny.values()) {
    for (const d of f.dzieci) if (osoby.has(d) && !osoby.get(d).famc.some(x => x.id === f.id)) dodaj('blad', 'Powiązania rodzinne', `Rodzina ${f.id} wymienia dziecko ${kto(d)}, ale ta osoba nie wskazuje tej rodziny.`);
    for (const s of [...f.maz, ...f.zona]) if (osoby.has(s) && !osoby.get(s).fams.includes(f.id)) dodaj('blad', 'Powiązania rodzinne', `Rodzina ${f.id} wymienia małżonka ${kto(s)}, ale ta osoba nie wskazuje tej rodziny.`);
    if (new Set(f.dzieci).size !== f.dzieci.length) dodaj('ostrzezenie', 'Powiązania rodzinne', `Rodzina ${f.id} wymienia to samo dziecko dwa razy.`);
    if ([...f.maz, ...f.zona].some(s => f.dzieci.includes(s))) dodaj('blad', 'Powiązania rodzinne', `W rodzinie ${f.id} ta sama osoba jest rodzicem i dzieckiem.`);
    for (const s of f.maz) if (osoby.get(s)?.plec === 'F') dodaj('ostrzezenie', 'Powiązania rodzinne', `${kto(s)} jest w rodzinie ${f.id} mężem, ale ma płeć żeńską.`);
    for (const s of f.zona) if (osoby.get(s)?.plec === 'M') dodaj('ostrzezenie', 'Powiązania rodzinne', `${kto(s)} jest w rodzinie ${f.id} żoną, ale ma płeć męską.`);
    if (f.maz.length + f.zona.length + f.dzieci.length < 2) dodaj('info', 'Powiązania rodzinne', `Rodzina ${f.id} ma tylko jedną osobę lub jest pusta.`);
  }

  // własny przodek (przeszukiwanie z kolorowaniem, bez rekurencji)
  const rodzice = id => (osoby.get(id)?.famc || []).flatMap(f => [...(rodziny.get(f.id)?.maz || []), ...(rodziny.get(f.id)?.zona || [])]);
  const kolor = new Map();
  for (const start of osoby.keys()) {
    if (kolor.has(start)) continue;
    const st = [[start, rodzice(start)]]; kolor.set(start, 1);
    while (st.length) {
      const [id, r] = st.at(-1);
      if (!r.length) { kolor.set(id, 2); st.pop(); continue; }
      const n = r.pop();
      if (kolor.get(n) === 1) dodaj('blad', 'Powiązania rodzinne', `${kto(n)} jest w drzewie własnym przodkiem (pętla).`);
      else if (!kolor.has(n)) { kolor.set(n, 1); st.push([n, rodzice(n)]); }
    }
  }

  // daty: rekordy z datą, której nie da się zrozumieć lub nie istnieje
  const pytajDate = (opis, r) => {
    const idz = w => { for (const c of w.children) { if (c.tag === 'DATE' && !['CHAN', '_UPD'].includes(w.tag)) { const d = parsujDate(c.value);
      if (d?.typ === 'NIEZNANA') dodaj('ostrzezenie', 'Zapis dat', `${opis}: data „${c.value}” nie jest zapisana w standardzie GEDCOM (zostaje bez zmian).`);
      else if (d?.a?.zla || d?.b?.zla) dodaj('blad', 'Niemożliwe daty', `${opis}: dzień „${c.value}” nie istnieje w kalendarzu.`);
      else if (d && d.rMin !== null && d.rMin > rokTeraz) dodaj('blad', 'Niemożliwe daty', `${opis}: data „${c.value}” jest w przyszłości.`);
      else if (d?.b && d.rMin > d.rMax) dodaj('blad', 'Niemożliwe daty', `${opis}: zakres „${c.value}” kończy się przed początkiem.`); } idz(c); } };
    idz(r);
  };
  for (const o of osoby.values()) pytajDate(kto(o.id), o.rek);
  for (const f of rodziny.values()) pytajDate(`Rodzina ${f.id}`, f.rek);

  const liczba = p => p.r * 10000 + p.m * 100 + p.d;
  // czy a na pewno wypada przed b
  const przed = (a, b) => {
    if (!a || !b || a.rMax === null || b.rMin === null) return false;
    if (a.rMax !== b.rMin) return a.rMax < b.rMin;
    return a.dokladna && b.dokladna && a.a.jul === b.a.jul && liczba(a.a) < liczba(b.a);
  };
  for (const o of osoby.values()) {
    const ur = zdarzenie(o, 'BIRT')?.data, ch = zdarzenie(o, 'CHR', 'BAPM')?.data, zg = zdarzenie(o, 'DEAT')?.data, po = zdarzenie(o, 'BURI')?.data;
    if (przed(zg, ur)) dodaj('blad', 'Niemożliwe daty', `${kto(o.id)}: śmierć (${dataPl(zg)}) przed urodzeniem.`);
    if (przed(ch, ur)) dodaj('blad', 'Niemożliwe daty', `${kto(o.id)}: chrzest (${dataPl(ch)}) przed urodzeniem.`);
    if (przed(po, zg)) dodaj('blad', 'Niemożliwe daty', `${kto(o.id)}: pochówek (${dataPl(po)}) przed śmiercią (${dataPl(zg)}).`);
    if (ur && zg && ur.rMax !== null && zg.rMin !== null && zg.rMin - ur.rMax > 110) dodaj('ostrzezenie', 'Mało prawdopodobne daty', `${kto(o.id)}: z dat wynika wiek ponad 110 lat.`);
    for (const e of o.zdarzenia) if (!['BIRT', 'DEAT', 'BURI', 'CREM', 'PROB', 'CHR', 'BAPM', 'WILL', 'EVEN', 'FACT'].includes(e.tag)) {
      if (przed(e.data, ur)) dodaj('blad', 'Niemożliwe daty', `${kto(o.id)}: zdarzenie „${e.typ || e.tag}” (${dataPl(e.data)}) przed urodzeniem.`);
      if (przed(zg, e.data)) dodaj('blad', 'Niemożliwe daty', `${kto(o.id)}: zdarzenie „${e.typ || e.tag}” (${dataPl(e.data)}) po śmierci.`);
    }
  }
  const urD = id => { const o = osoby.get(id); return o && (zdarzenie(o, 'BIRT')?.data || zdarzenie(o, 'CHR', 'BAPM')?.data); };
  const zgD = id => { const o = osoby.get(id); return o && zdarzenie(o, 'DEAT')?.data; };
  for (const f of rodziny.values()) {
    const sl = f.zdarzenia.find(e => e.tag === 'MARR')?.data;
    for (const s of [...f.maz, ...f.zona]) {
      const u = urD(s);
      if (przed(sl, u)) dodaj('blad', 'Niemożliwe daty', `${kto(s)}: ślub (${dataPl(sl)}) przed urodzeniem.`);
      else if (sl && u && sl.rMax !== null && u.rMin !== null && sl.rMax - u.rMin < 14) dodaj('ostrzezenie', 'Mało prawdopodobne daty', `${kto(s)}: ślub (${dataPl(sl)}) przed 14. rokiem życia.`);
      if (przed(zgD(s), sl)) dodaj('blad', 'Niemożliwe daty', `${kto(s)}: ślub (${dataPl(sl)}) po śmierci.`);
      for (const d of f.dzieci) {
        const ud = urD(d); if (!ud || !osoby.has(d)) continue;
        if (/adopt|foster/i.test(osoby.get(d).famc.find(x => x.id === f.id)?.rodzaj || '')) continue;
        if (u && ud.rMax !== null && u.rMin !== null && ud.rMax - u.rMin < 13) dodaj('blad', 'Niemożliwe daty', `${kto(s)} miałby(-aby) mniej niż 13 lat przy narodzinach dziecka: ${kto(d)}.`);
        const matka = f.zona.includes(s);
        if (u && ud.rMin !== null && u.rMax !== null && ud.rMin - u.rMax > (matka ? 55 : 80)) dodaj('ostrzezenie', 'Mało prawdopodobne daty', `${kto(s)} miałby(-aby) ponad ${matka ? 55 : 80} lat przy narodzinach dziecka: ${kto(d)}.`);
        const zg = zgD(s);
        if (zg?.rMax != null && ud.rMin !== null && ud.rMin > zg.rMax + (matka ? 0 : 1)) dodaj('blad', 'Niemożliwe daty', `${kto(d)} urodził(a) się po śmierci rodzica: ${kto(s)}.`);
      }
    }
  }

  // możliwe duplikaty: podobne imię i nazwisko, zbliżony rok, brak sprzeczności
  const rdzN = s => norm(s).replace(/[^a-z]/g, '').replace(/(sk|ck|dzk)[ia]$/, '$1');
  const grupy = new Map();
  for (const o of osoby.values()) {
    if (!o.imie || !o.nazwisko) continue;
    const k = norm(o.imie).split(' ')[0] + '|' + rdzN(o.nazwisko);
    (grupy.get(k) || grupy.set(k, []).get(k)).push(o);
  }
  const roznaData = (a, b) => a && b && (przed(a, b) || przed(b, a)) && !(Math.abs((a.rMin ?? a.rMax) - (b.rMin ?? b.rMax)) <= 2);
  for (const g of grupy.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
    const [a, b] = [g[i], g[j]], ua = urD(a.id), ub = urD(b.id);
    if (roznaData(ua, ub) || roznaData(zgD(a.id), zgD(b.id))) continue;
    const wspolni = rodzice(a.id).some(x => rodzice(b.id).includes(x));
    const wspolmalz = a.fams.flatMap(f => [...(rodziny.get(f)?.maz || []), ...(rodziny.get(f)?.zona || [])]).filter(x => x !== a.id).some(x => b.fams.some(f => [...(rodziny.get(f)?.maz || []), ...(rodziny.get(f)?.zona || [])].includes(x)));
    if ((ua && ub) || wspolni || wspolmalz) dodaj('ostrzezenie', 'Możliwe duplikaty', `${kto(a.id)} i ${kto(b.id)} mogą być tą samą osobą${wspolni ? ' (wspólni rodzice)' : wspolmalz ? ' (ten sam małżonek)' : ''}.`);
  }
  const kol = { blad: 0, ostrzezenie: 1, info: 2 };
  return wyn.sort((a, b) => kol[a.poziom] - kol[b.poziom] || a.rodzaj.localeCompare(b.rodzaj, 'pl'));
}

export function raportHtml(wyniki, opis) {
  const e = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const grupy = Object.groupBy ? Object.groupBy(wyniki, w => w.poziom + '|' + w.rodzaj) : wyniki.reduce((g, w) => { (g[w.poziom + '|' + w.rodzaj] ||= []).push(w); return g; }, {});
  return `<!DOCTYPE html><html lang="pl"><meta charset="utf-8"><title>Raport spójności</title><style>body{font:16px/1.5 Georgia,serif;max-width:60rem;margin:2rem auto;padding:0 1rem;color:#14213d}h2{border-bottom:2px solid #9db4da}</style>
<h1>Raport spójności drzewa</h1><p>${e(opis)}</p><p><strong>Plik prywatny: zawiera nazwiska, nie publikuj go.</strong> Strona niczego nie poprawia sama; zmiany wprowadź w MyHeritage albo w edytorze.</p>
${Object.entries(grupy).map(([k, l]) => { const [p, r] = k.split('|'); return `<h2>${POZIOMY[p]}: ${e(r)} (${l.length})</h2><ul>${l.map(x => `<li>${e(x.opis)}</li>`).join('')}</ul>`; }).join('') || '<p>Nie znaleziono problemów.</p>'}</html>`;
}
