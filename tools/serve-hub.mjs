// Serveur de développement local de SequoIA Hub, indépendant du widget
// historique publié par GitHub Pages.
//
//   npm run serve:hub              -> http://localhost:8787/hub/
//   PORT=9000 npm run serve:hub
//
// Dans Grist (document DEV ou TEST uniquement) : ajouter un widget
// personnalisé, « URL personnalisée » = http://localhost:8787/hub/ , accès
// complet. Le serveur n'écoute que sur la machine locale et ne sert que le
// dossier hub/ et les bibliothèques vendorisées : ni node_modules, ni docs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8787);
const AUTORISES = ['/hub/', '/vendor/'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

http.createServer((req, res) => {
  let chemin = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (chemin === '/' || chemin === '/hub') chemin = '/hub/';
  if (chemin.endsWith('/')) chemin += 'index.html';
  const fichier = path.normalize(path.join(REPO, chemin));
  const autorise = AUTORISES.some((p) => fichier.startsWith(path.join(REPO, p)));
  if (!autorise || !fs.existsSync(fichier) || !fs.statSync(fichier).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Introuvable');
    return;
  }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(fichier)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  });
  fs.createReadStream(fichier).pipe(res);
}).listen(PORT, '127.0.0.1', () => {
  console.log(`SequoIA Hub (développement) : http://localhost:${PORT}/hub/`);
});
