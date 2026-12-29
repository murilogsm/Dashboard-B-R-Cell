/* Imita a Vercel no computador: serve a pasta do projeto com os cabeçalhos do
   vercel.json e sem o que está no .vercelignore. Serve para descobrir, antes de
   publicar, se a CSP bloqueou um gráfico, uma fonte ou uma imagem.

     node servidor.js 4173
     SITE=http://localhost:4173 node navegador.js inicio

   Entende só o que o projeto usa: regras de cabeçalho para "/(.*)". */
const fs = require('fs');
const http = require('http');
const path = require('path');

const RAIZ = path.resolve(__dirname, '../../../..');
const PORTA = Number(process.argv[2] || 4173);
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8'
};

const regras = JSON.parse(fs.readFileSync(path.join(RAIZ, 'vercel.json'), 'utf8')).headers;
const estranha = regras.find(regra => regra.source !== '/(.*)');
if (estranha) throw new Error(`servidor.js não entende a regra "${estranha.source}".`);
const cabecalhos = Object.fromEntries(regras.flatMap(regra => regra.headers.map(({ key, value }) => [key, value])));

const ignorados = fs.readFileSync(path.join(RAIZ, '.vercelignore'), 'utf8').split('\n').filter(linha => linha.startsWith('/'));
const publicado = caminho => !['/vercel.json', '/.vercelignore'].includes(caminho) && !ignorados.some(pasta => caminho === pasta || caminho.startsWith(`${pasta}/`));

http.createServer((pedido, resposta) => {
  const { pathname } = new URL(pedido.url, 'http://localhost');
  const caminho = path.posix.normalize(decodeURIComponent(pathname)).replace(/\/$/, '/index.html');
  const arquivo = path.join(RAIZ, caminho);
  const existe = publicado(caminho) && fs.existsSync(arquivo) && fs.statSync(arquivo).isFile();
  resposta.writeHead(existe ? 200 : 404, {
    ...cabecalhos, 'Content-Type': existe ? TIPOS[path.extname(arquivo)] || 'application/octet-stream' : 'text/plain; charset=utf-8',
    'Cache-Control': 'public, max-age=0, must-revalidate'
  });
  resposta.end(existe ? fs.readFileSync(arquivo) : 'Não encontrado');
}).listen(PORTA, '127.0.0.1', () => console.log(`http://localhost:${PORTA}`));
