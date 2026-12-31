// Podgląd strony na własnym komputerze; adres jest dostępny tylko lokalnie.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { KAT } from '../src/budowa.js';
const S = path.join(KAT, '_site'), T = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8', xml: 'application/xml' }, BAZA = '/rod-chylinskich/';
const port = +process.env.PORT || 8123;
http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (!u.startsWith(BAZA)) { r.writeHead(302, { location: BAZA }); return r.end(); }
  let f = path.join(S, u.slice(BAZA.length)); if (u.endsWith('/')) f = path.join(f, 'index.html');
  if (!f.startsWith(S) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, { 'content-type': T.html }); return r.end(fs.readFileSync(path.join(S, '404.html'))); }
  r.writeHead(200, { 'content-type': T[f.split('.').pop()] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(port, '127.0.0.1', () => console.log(`Podgląd: http://localhost:${port}${BAZA}  (koniec: Ctrl+C)`));
