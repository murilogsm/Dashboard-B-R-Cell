/* Abre o sistema no Chromium para testar uma seção. Precisa do Node e do
   Playwright. Uso rápido, pela linha de comando:

     node navegador.js ordens              confere e fotografa a seção em
     node navegador.js ordens nova         360 e 1440 px, nos dois temas

   Ou dentro de um teste seu:

     const { abrir, conferir } = require('.../navegador.js');
     const { pagina, erros, fechar } = await abrir({ secao: 'venda', largura: 360 });
     await pagina.getByRole('button', { name: 'Finalizar venda' }).click();

   A seção "documentos" não tem tela própria: ela abre por cima da Visão geral.

   Variáveis opcionais:
     FOTOS                     pasta das fotos
     SITE                      endereço, como http://localhost:4173, para testar
                               com os cabeçalhos da Vercel (veja servidor.js).
                               Sem ela, abre o arquivo do computador
     CHART_LOCAL e AXE_LOCAL   cópias de chart.umd.min.js e axe.min.js, para
                               testar sem internet e conferir a acessibilidade
     ISOLAR=1                  só a seção testada é carregada, e as outras viram
                               telas vazias. Serve para quando várias pessoas
                               mexem no projeto ao mesmo tempo. */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '../../../..');
const FOTOS = process.env.FOTOS || path.join(require('os').tmpdir(), 'br-cell-fotos');

/* O sistema abre vazio. Aqui ele recebe a loja fictícia de testes/, a não ser
   com vazia: true. internet: false testa sem o Chart.js. semInternet: true liga
   o sem-internet.js, que nos outros testes só atrapalharia. pagina de outro teste pode
   ser reaproveitada: os dados ficam no contexto, como no navegador de verdade. */
async function abrir({
  secao = 'inicio', id = null, largura = 1440, altura = largura < 720 ? 740 : 900, tema = 'escuro',
  agora = '2026-12-25T16:40:00', internet = true, escala = 1, arquivo = 'index.html', vazia = false, semInternet = false
} = {}) {
  /* O Chromium completo, igual ao Chrome de quem usa: a versão reduzida que o
     Playwright abre por padrão às vezes esquece o localStorage de arquivos
     abertos com dois cliques. Em português, para as datas saírem dd/mm/aaaa. */
  const navegador = await chromium.launch({ channel: 'chromium', args: ['--lang=pt-BR'], env: { ...process.env, LANGUAGE: 'pt_BR' } });
  const celular = largura < 720;
  const contexto = await navegador.newContext({
    viewport: { width: largura, height: altura }, deviceScaleFactor: escala, isMobile: celular, hasTouch: celular,
    timezoneId: 'America/Cuiaba', locale: 'pt-BR', acceptDownloads: true, serviceWorkers: semInternet ? 'allow' : 'block'
  });
  await contexto.addInitScript(prepararPagina, { agora, tema });
  if (process.env.ISOLAR) await isolar(contexto, secao);
  await contexto.route(/cdn\.jsdelivr\.net/, rota => {
    if (!internet) return rota.abort();
    if (!process.env.CHART_LOCAL) return rota.continue();
    return rota.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(process.env.CHART_LOCAL) });
  });

  const pagina = await contexto.newPage();
  pagina.setDefaultTimeout(8000);   // um botão que não existe falha logo, e não em 30 segundos
  const erros = [];
  pagina.on('pageerror', erro => erros.push(`Erro: ${erro.message}`));
  pagina.on('console', mensagem => {
    const doCdn = mensagem.location().url.includes('cdn.jsdelivr.net');
    if (mensagem.type() === 'error' && !doCdn) erros.push(`Console: ${mensagem.text()}`);
  });
  const tela = secao === 'documentos' ? 'inicio' : secao;
  const endereco = arquivo === 'index.html' ? `#/${tela}${id ? `/${id}` : ''}` : '';
  await pagina.goto(`${process.env.SITE || `file://${RAIZ}`}/${arquivo}${endereco}`);
  if (arquivo === 'index.html') await pagina.waitForSelector('.tela');
  if (arquivo === 'index.html' && !vazia) await carregarLoja(pagina);
  if (secao === 'equipe') await carregarExemplo(pagina, id);
  /* Sem esta conferência, um teste do tema claro poderia rodar no escuro sem ninguém notar. */
  const temaAberto = await pagina.evaluate(() => document.documentElement.dataset.tema);
  if (temaAberto !== tema) throw new Error(`Pedi o tema ${tema}, e a página abriu no ${temaAberto}.`);
  await assentar(pagina);
  return { pagina, contexto, erros, fechar: () => navegador.close() };
}

/* Recarrega depois, para a seção nascer com os dados, como em um dia comum. */
async function carregarLoja(pagina) {
  await pagina.evaluate(fs.readFileSync(path.join(RAIZ, 'testes/dados-exemplo.js'), 'utf8'));
  await pagina.evaluate(() => { window.DadosExemplo.carregar(); });
  await pagina.reload();
  await pagina.waitForSelector('.tela');
}

/* Troca os arquivos das outras seções por uma tela vazia com o nome delas. */
function isolar(contexto, secao) {
  return contexto.route(/\/secoes\/[^/]+\.(js|css)$/, rota => {
    const { name: nome, ext } = path.parse(new URL(rota.request().url()).pathname);
    if (nome === secao) return rota.continue();
    const vazia = `App.registrarSecao('${nome}', { titulo: '${nome}', desenhar: id => html\`<p>Tela ${nome} \${id}</p>\` });`;
    const semTela = ext === '.css' || nome === 'documentos';
    return rota.fulfill({ contentType: ext === '.css' ? 'text/css' : 'text/javascript', body: semTela ? '' : vazia });
  });
}

/* Espera a letra e a última pintura, para a foto não sair pela metade. */
async function assentar(pagina) {
  await pagina.evaluate(() => document.fonts.ready);
  await pagina.waitForTimeout(150);
}

/* A seção de exemplo mora na skill e não faz parte do sistema. */
async function carregarExemplo(pagina, id) {
  const pasta = path.join(__dirname, '../assets/exemplo');
  await pagina.addStyleTag({ path: path.join(pasta, 'equipe.css') });
  await pagina.addScriptTag({ path: path.join(pasta, 'equipe.js') });
  await pagina.evaluate(destino => App.irPara('equipe', destino), id);
}

/* Relógio que parte de "agora" e continua andando, e tema já escolhido. */
function prepararPagina({ agora, tema }) {
  const DataReal = Date;
  const diferenca = agora ? new DataReal(agora).getTime() - DataReal.now() : 0;
  window.Date = class extends DataReal {
    constructor(...partes) { super(...(partes.length ? partes : [DataReal.now() + diferenca])); }
    static now() { return DataReal.now() + diferenca; }
  };
  try {
    if (!localStorage.getItem('brcell.preferencias')) localStorage.setItem('brcell.preferencias', `1|${JSON.stringify({ tema })}`);
  } catch { /* armazenamento bloqueado: segue sem tema */ }
}

/* Procura problemas na tela aberta. Devolve uma lista de textos; vazia é bom. */
async function conferir(pagina) {
  const problemas = await pagina.evaluate(() => {
    const achados = [];
    const visivel = e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 0;
    const nome = e => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} "${(e.getAttribute('aria-label') || e.innerText || e.value || '').trim().slice(0, 40)}"`;
    const largura = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth > largura) {
      const culpados = [...document.querySelectorAll('.app *')].filter(e => visivel(e) && e.getBoundingClientRect().right > largura + 1).slice(0, 4);
      achados.push(`A página rola para o lado (${document.documentElement.scrollWidth} px em ${largura}): ${culpados.map(nome).join(' | ')}`);
    }
    const cortadas = [...document.querySelectorAll('.tabela-area')].filter(e => visivel(e) && e.scrollWidth > e.clientWidth + 1);
    if (cortadas.length) achados.push(`Tabela cortada, só aparece inteira rolando para o lado: ${cortadas.map(e => `${e.scrollWidth} px em ${e.clientWidth}, "${e.innerText.slice(0, 40)}"`).join(' | ')}`);
    if (largura < 720) {
      const alvos = document.querySelectorAll('button, .botao, input:not([type=checkbox]):not([type=radio]), select, textarea, .menu__item, .aba, .marcar');
      [...alvos].filter(e => visivel(e) && !e.closest('.so-leitor') && !e.classList.contains('link') && e.getBoundingClientRect().height < 43.5)
        .slice(0, 6).forEach(e => achados.push(`Menor que 44 px (${Math.round(e.getBoundingClientRect().height)}): ${nome(e)}`));
    }
    const principais = [...document.querySelectorAll('.tela .botao--principal')].filter(visivel);
    if (principais.length > 1) achados.push(`Mais de um botão dourado na tela: ${principais.map(nome).join(' | ')}`);
    const chaves = [...document.querySelectorAll('.tela .numero-chave')].filter(visivel);
    if (chaves.length > 1) achados.push(`Mais de um número dourado na tela: ${chaves.map(nome).join(' | ')}`);
    if (/\b(undefined|NaN|null|\[object)\b/.test(document.body.innerText)) {
      achados.push(`Texto quebrado: ${document.body.innerText.match(/.{0,30}\b(undefined|NaN|null|\[object).{0,20}/)?.[0]}`);
    }
    return achados;
  });
  return [...problemas, ...await conferirAcessibilidade(pagina)];
}

async function conferirAcessibilidade(pagina) {
  if (!process.env.AXE_LOCAL) return [];
  await pagina.evaluate(fs.readFileSync(process.env.AXE_LOCAL, 'utf8'));
  const { violations } = await pagina.evaluate(() => window.axe.run(document, {
    runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'], rules: { region: { enabled: false } }, preload: false
  }));
  return violations.map(v => `Acessibilidade (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map(n => `${n.target.join(' ')} ${n.failureSummary?.match(/contrast of [\d.]+/)?.[0] || ''}`).join(' | ')}`);
}

async function fotografar(pagina, nome, { inteira = true } = {}) {
  fs.mkdirSync(FOTOS, { recursive: true });
  const arquivo = path.join(FOTOS, `${nome}.png`);
  /* "disabled" põe cada animação no fim: sem isso, a janela sai transparente. */
  await pagina.screenshot({ path: arquivo, fullPage: inteira, animations: 'disabled' });
  return arquivo;
}

module.exports = { abrir, conferir, fotografar, assentar, RAIZ, FOTOS };

if (require.main === module) {
  (async () => {
    const [secao = 'inicio', id = null] = process.argv.slice(2);
    let total = 0;
    for (const largura of [1440, 360]) {
      for (const tema of ['escuro', 'claro']) {
        const { pagina, erros, fechar } = await abrir({ secao, id, largura, tema });
        const problemas = [...erros, ...await conferir(pagina)];
        const foto = await fotografar(pagina, `${secao}${id ? `-${id}` : ''}-${largura}-${tema}`);
        console.log(`${largura} px, tema ${tema}: ${problemas.length ? `${problemas.length} problema(s)` : 'ok'}  ${foto}`);
        problemas.forEach(problema => console.log(`   - ${problema}`));
        total += problemas.length;
        await fechar();
      }
    }
    process.exit(total ? 1 : 0);
  })();
}
