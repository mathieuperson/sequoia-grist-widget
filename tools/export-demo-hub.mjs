// Exporte une page autonome à partir de l'interface et des fixtures de test.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildMockScript } from '../tests/browser/mock-grist.mjs';
import { NOW, tablesFictives } from '../tests/hub/donnees-fictives.mjs';

const entree = new URL('../hub/index.html', import.meta.url);
const sortie = process.argv[2] || 'sequoia-hub-demo.html';
const apiGrist = 'https://docs.getgrist.com/grist-plugin-api.js';
const scripts = [];
const lireAsset = (src) => readFileSync(new URL(src, entree), 'utf8');
const mock = buildMockScript({ widgetTableId: 'Taches', tables: tablesFictives() });
const demarrageDemo = `
${mock}
delete window.grist.docApi.getAccessToken;
window.Hub = { horloge: () => ${NOW} };
`;

const page = readFileSync(entree, 'utf8')
  .replace('<title>SequoIA Hub — Cluster SequoIA</title>', '<title>SequoIA Hub — Démonstration</title>')
  .replace(/<link rel="stylesheet" href="([^"]+)">/, (_, src) => `<style>\n${lireAsset(src)}\n</style>`)
  .replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
    const code = src === apiGrist ? demarrageDemo : lireAsset(src);
    const contenu = `\n${code.replace(/<\/script/gi, '<\\/script').replace(/\r\n?/g, '\n')}\n`;
    const hash = createHash('sha256').update(contenu).digest('base64');
    scripts.push(`'sha256-${hash}'`);
    return `<script>${contenu}</script>`;
  })
  .replace(/content="default-src[^"]+"/, () => `content="default-src 'none'; script-src ${scripts.join(' ')}; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"`)
  .replace('<div id="hub"></div>', '<div id="hub" data-demo></div>');

writeFileSync(sortie, page, { flag: 'wx' });
console.log(sortie);
