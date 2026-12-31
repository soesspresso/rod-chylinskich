// Deterministyczne, zmyślone drzewo do testu wydajności.
export function duzeDrzewo(ile = 2400) {
  let z = 7; const los = n => (z = (z * 1103515245 + 12345) % 2147483648) % n;
  const N = ['Chyliński', 'Król', 'Mróz', 'Gajewski', 'Midak', 'Testowski', 'Próbny'], kob = n => n.replace(/ski$/, 'ska').replace(/ny$/, 'na');
  const os = [], ro = []; const dod = (n, k, r) => { const o = { id: os.length + 1, n, k, r, fs: [] }; os.push(o); return o; };
  let pok = [dod('Chyliński', 0, 1700)];
  while (os.length < ile) {
    const nast = [];
    for (const o of pok) { if (os.length >= ile) break;
      const p = dod(N[los(N.length)], 1 - o.k, o.r + los(6)), f = { id: ro.length + 1, h: o.k ? p : o, w: o.k ? o : p, c: [], r: o.r + 24 }; ro.push(f); o.fs.push(f.id); p.fs.push(f.id);
      for (let i = 0, l = 2 + los(3); i < l && os.length < ile; i++) { const c = dod(f.h.n, los(2), f.r + 1 + i * 2); c.fc = f.id; f.c.push(c); nast.push(c); } }
    if (!nast.length) break; pok = nast;
  }
  const L = ['0 HEAD', '1 SOUR TEST', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8', '1 _RODY_FIKCYJNE Y'];
  for (const o of os) { L.push(`0 @I${o.id}@ INDI`, `1 NAME Test${o.id} /${o.k ? kob(o.n) : o.n}/`, `1 SEX ${o.k ? 'F' : 'M'}`, '1 BIRT', `2 DATE ${o.r}`, `2 PLAC Wieś ${los(60)}`, '1 DEAT', `2 DATE ${o.r + 60}`, `1 NOTE Zmyślona notatka numer ${o.id}.`); if (o.fc) L.push(`1 FAMC @F${o.fc}@`); for (const f of o.fs) L.push(`1 FAMS @F${f}@`); }
  for (const f of ro) { L.push(`0 @F${f.id}@ FAM`, `1 HUSB @I${f.h.id}@`, `1 WIFE @I${f.w.id}@`, ...f.c.map(c => `1 CHIL @I${c.id}@`), '1 MARR', `2 DATE ${f.r}`); }
  return L.join('\n') + '\n0 TRLR\n';
}
