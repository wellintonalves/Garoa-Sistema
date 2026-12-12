// Cache limitado aos arquivos estáticos do build. Nunca incluir respostas da API.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const arquivos = readdirSync('dist/assets').sort()
  .filter(nome => /\.(js|css)$/.test(nome))
  .map(nome => '/assets/' + nome);
const modelo = readFileSync('scripts/sw.js', 'utf8');
const hash = createHash('sha256').update(modelo);
for (const arquivo of ['/index.html', '/manifest.webmanifest', ...arquivos]) {
  hash.update(arquivo).update(readFileSync('dist' + arquivo));
}
writeFileSync('dist/sw.js', modelo
  .replace('__VERSAO__', hash.digest('hex').slice(0, 20))
  .replace('/* ARQUIVOS */', JSON.stringify(arquivos)));
