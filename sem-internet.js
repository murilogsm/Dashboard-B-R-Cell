/* ==========================================================================
   Sem internet: guarda uma cópia dos arquivos do site neste computador, para a
   loja continuar vendendo quando a internet cair. Os dados da loja não passam
   por aqui: eles já ficam no navegador (veja js/banco.js).

   É um "service worker": o navegador o coloca entre a página e a rede. Fica na
   raiz do projeto porque só pode cuidar do que está na mesma pasta ou abaixo.

   Com internet, tudo vem da rede, e a cópia é renovada. Por isso uma versão
   nova do site aparece logo ao abrir, sem trocar nenhum número aqui.
   ========================================================================== */
const COPIA = 'br-cell';
const ESPERA = 5000;   // milissegundos: depois disso, vale a cópia
const GRAFICOS = 'https://cdn.jsdelivr.net/npm/chart.js@';
/* Só entram na página quando alguém pede um PDF. */
const DO_PDF = ['js/bibliotecas/jspdf.umd.min.js', 'js/bibliotecas/fontes-do-pdf.js'];

/* Decidido a cada abertura da página e mantido nos arquivos dela, para não
   misturar arquivos novos com antigos quando a internet falha no meio. */
let usarCopia = false;

self.addEventListener('install', evento => evento.waitUntil(copiarTudo().then(() => self.skipWaiting())));
self.addEventListener('activate', evento => evento.waitUntil(self.clients.claim()));

self.addEventListener('fetch', evento => {
  const { method, url, mode } = evento.request;
  if (method !== 'GET' || !(url.startsWith(self.registration.scope) || url.startsWith(GRAFICOS))) return;
  if (mode !== 'navigate') return evento.respondWith(buscarArquivo(evento.request));
  if (ehOSistema(url)) evento.respondWith(abrirPagina(evento.request));
});

/* O sistema é uma página só, que abre por "/" e por "/index.html". */
const PAGINA = './';
const ehOSistema = url => new URL(url.replace(/index\.html(?=$|[?#])/, '')).pathname === new URL(self.registration.scope).pathname;

/* A lista de arquivos sai do próprio index.html. Assim, um arquivo novo no
   projeto não precisa ser lembrado aqui. */
async function copiarTudo() {
  const copia = await caches.open(COPIA);
  const pagina = await (await fetch(PAGINA)).text();
  const citados = [...pagina.matchAll(/(?:src|href)="([^"#]+)"/g)].map(achado => achado[1]).filter(endereco => !endereco.startsWith('data:'));
  const doSite = citados.filter(endereco => !endereco.startsWith('https:'));
  await copia.addAll([PAGINA, 'fontes/encode-sans.woff2', ...DO_PDF, ...doSite]);
  /* Sem os gráficos, o sistema funciona com tabelas: não vale falhar por eles. */
  await copia.addAll(citados.filter(endereco => endereco.startsWith(GRAFICOS))).catch(() => {});
}

async function abrirPagina(pedido) {
  try {
    const resposta = await Promise.race([daRede(pedido, PAGINA), demorou()]);
    usarCopia = false;
    return resposta;
  } catch {
    usarCopia = true;
    return await daCopia(PAGINA) || fetch(pedido);
  }
}

async function buscarArquivo(pedido) {
  if (usarCopia) return await daCopia(pedido) || daRede(pedido);
  try {
    return await daRede(pedido);
  } catch (erro) {
    const copia = await daCopia(pedido);
    if (!copia) throw erro;
    return copia;
  }
}

const daCopia = pedido => caches.match(pedido, { ignoreVary: true });

/* nome: com que nome a cópia é guardada. */
async function daRede(pedido, nome = pedido) {
  const resposta = await fetch(pedido);
  /* Sem espaço para a cópia, a página abre do mesmo jeito. */
  if (resposta.ok) await guardar(nome, resposta.clone()).catch(() => {});
  return resposta;
}

const guardar = async (nome, resposta) => (await caches.open(COPIA)).put(nome, resposta);

const demorou = () => new Promise((_, rejeitar) => { setTimeout(rejeitar, ESPERA, new Error('A internet demorou')); });
