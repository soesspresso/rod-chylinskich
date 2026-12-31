// Daty GEDCOM: odczyt, zakres lat, zapis po polsku i zamiana polskiego zapisu na GEDCOM.
const MIES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DOP = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const MIAN = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

function punkt(s) {
  let kal = '';
  s = s.trim().replace(/^@#D([^@]+)@\s*/, (_, k) => { kal = k; return ''; }).trim();
  if (kal && !/^(GREGORIAN|JULIAN)$/.test(kal)) return { obcy: true, opis: s };
  const m = /^(?:(?:(\d{1,2})\s+)?([A-Z]{3})\s+)?(\d{1,4})(?:\/\d{2,4})?(\s*B\.?\s?C\.?)?$/i.exec(s);
  if (!m) return null;
  const mm = m[2] ? MIES.indexOf(m[2].toUpperCase()) + 1 : 0;
  if (m[2] && !mm) return null;
  const d = m[1] ? +m[1] : 0, r = m[4] ? -m[3] : +m[3];
  return { d, m: mm, r, jul: kal === 'JULIAN', zla: !!(d && (d < 1 || d > new Date(Date.UTC(2000 + (((r % 400) + 400) % 400), mm, 0)).getUTCDate())) };
}

// Zwraca {raw, typ, a, b}; rMin/rMax: skrajne możliwe lata (null = nieograniczone)
export function parsujDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const w = { raw: s, typ: '', a: null, b: null, rMin: null, rMax: null };
  let m;
  const u = s.toUpperCase();
  if ((m = /^(?:BET|BTW)\.?\s+(.+?)\s+AND\s+(.+)$/.exec(u))) { w.typ = 'BET'; w.a = punkt(m[1]); w.b = punkt(m[2]); }
  else if ((m = /^FROM\s+(.+?)\s+TO\s+(.+)$/.exec(u))) { w.typ = 'FROMTO'; w.a = punkt(m[1]); w.b = punkt(m[2]); }
  else if ((m = /^(FROM|TO|BEF|AFT|ABT|CAL|EST)\.?\s+(.+)$/.exec(u))) { w.typ = m[1]; w.a = punkt(m[2]); }
  else if ((m = /^INT\s+(.+?)\s*\((.*)\)$/i.exec(s))) { w.typ = 'INT'; w.a = punkt(m[1].toUpperCase()); w.fraza = m[2]; }
  else if ((m = /^\((.*)\)$/s.exec(s))) { w.typ = 'FRAZA'; w.fraza = m[1]; return w; }
  else w.a = punkt(u);
  const ok = p => p && !p.obcy;
  if (!w.a || (['BET', 'FROMTO'].includes(w.typ) && !w.b)) { w.typ = 'NIEZNANA'; return w; }
  if (!ok(w.a) || (w.b && !ok(w.b))) { w.typ = 'OBCY'; return w; }
  const A = w.a.r, B = w.b?.r;
  if (w.typ === 'BET' || w.typ === 'FROMTO') { w.rMin = A; w.rMax = B; }
  else if (w.typ === 'BEF' || w.typ === 'TO') w.rMax = A;
  else if (w.typ === 'AFT' || w.typ === 'FROM') w.rMin = A;
  else if (['ABT', 'CAL', 'EST'].includes(w.typ)) { w.rMin = A - 5; w.rMax = A + 5; }
  else { w.rMin = A; w.rMax = A; }
  w.dokladna = !w.typ && !!w.a.d;
  return w;
}

const pl = p => (p.d ? p.d + ' ' + DOP[p.m - 1] + ' ' : p.m ? MIAN[p.m - 1] + ' ' : '') + (p.r < 0 ? -p.r + ' p.n.e.' : p.r) + (p.jul ? ' (st. styl)' : '');

export function dataPl(d) {
  if (typeof d === 'string') d = parsujDate(d);
  if (!d) return '';
  switch (d.typ) {
    case 'BET': return `między ${pl(d.a)} a ${pl(d.b)}`;
    case 'FROMTO': return `od ${pl(d.a)} do ${pl(d.b)}`;
    case 'FROM': return `od ${pl(d.a)}`; case 'TO': return `do ${pl(d.a)}`;
    case 'BEF': return `przed ${pl(d.a)}`; case 'AFT': return `po ${pl(d.a)}`;
    case 'ABT': return `ok. ${pl(d.a)}`; case 'EST': return `szacunkowo ${pl(d.a)}`; case 'CAL': return `obliczone: ${pl(d.a)}`;
    case 'INT': return `${pl(d.a)} (${d.fraza})`;
    case 'FRAZA': return d.fraza;
    case 'NIEZNANA': case 'OBCY': return d.raw;
    default: return pl(d.a);
  }
}

export function rokPl(d) {
  if (!d || d.a?.r === undefined || d.a?.r === null) return '';
  const p = { ABT: 'ok. ', EST: 'ok. ', CAL: 'ok. ', BEF: 'przed ', TO: 'do ', AFT: 'po ', FROM: 'od ' }[d.typ] || '';
  return p + d.a.r + (d.typ === 'BET' ? '/' + d.b.r : '');
}

// „12.05.1919”, „12 maja 1919”, „ok. 1844”, „przed 1873”, „między 1840 a 1850” -> GEDCOM. null, gdy nie rozumiemy.
export function naGedcom(t) {
  const s = String(t).trim().replace(/\s+/g, ' ').replace(/\s*r\.?$/i, '');
  if (!s) return '';
  const p = x => {
    x = x.trim(); let m;
    if ((m = /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/.exec(x))) x = `${+m[1]} ${MIES[m[2] - 1]} ${m[3]}`;
    else if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(x))) x = `${+m[3]} ${MIES[m[2] - 1]} ${m[1]}`;
    else if ((m = /^(?:(\d{1,2}) )?(\p{L}+) (\d{3,4})$/u.exec(x))) {
      const n = m[2].toLowerCase(); let i = DOP.indexOf(n); if (i < 0) i = MIAN.indexOf(n); if (i < 0) i = MIES.indexOf(m[2].toUpperCase());
      if (i < 0) return null; x = (m[1] ? +m[1] + ' ' : '') + MIES[i] + ' ' + m[3];
    }
    const q = punkt(x.toUpperCase()); return q && !q.zla ? x.toUpperCase() : null;
  };
  const z = (pre, x) => { const q = p(x); return q && pre + ' ' + q; };
  let m;
  if ((m = /^(?:między|miedzy|bet) (.+) (?:a|i|and) (.+)$/i.exec(s))) { const a = p(m[1]), b = p(m[2]); return a && b && `BET ${a} AND ${b}`; }
  if ((m = /^(?:od|from) (.+) (?:do|to) (.+)$/i.exec(s))) { const a = p(m[1]), b = p(m[2]); return a && b && `FROM ${a} TO ${b}`; }
  if ((m = /^(?:ok\.?|około|okolo|abt\.?) ?(.+)$/i.exec(s))) return z('ABT', m[1]);
  if ((m = /^(?:przed|bef\.?) (.+)$/i.exec(s))) return z('BEF', m[1]);
  if ((m = /^(?:po|aft\.?) (.+)$/i.exec(s))) return z('AFT', m[1]);
  if ((m = /^(?:od|from) (.+)$/i.exec(s))) return z('FROM', m[1]);
  if ((m = /^(?:do|to) (.+)$/i.exec(s))) return z('TO', m[1]);
  return p(s) || (parsujDate(s).typ !== 'NIEZNANA' ? s : null);
}
