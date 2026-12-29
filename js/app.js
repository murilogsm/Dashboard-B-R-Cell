/* ==========================================================================
   App: menu, navegação, tema e período. É quem chama as seções.
   Uma seção se apresenta assim:

     App.registrarSecao('clientes', {
       titulo: 'Clientes',              // texto, ou função (id) => texto
       entrar(id, opcoes) {},           // ao chegar: prepara o estado (opcional)
       desenhar(id) { return html`…`; },// devolve o HTML da tela inteira
       acoes: { salvar(alvo) {} },      // botões com data-acao="salvar"
       depois(tela, id) {},             // depois de pintar (opcional)
       sair() {}                        // ao deixar a seção (opcional)
     });

   Depois de cada ação e de cada mudança nos dados, o App chama desenhar() de
   novo. A seção só muda o próprio estado: nunca precisa mandar se atualizar.
   ========================================================================== */
const App = (() => {
  const { icone } = Componentes;

  const MENU = [
    { secao: 'inicio', texto: 'Visão geral', curto: 'Início', icone: 'painel' },
    { secao: 'venda', texto: 'Nova venda', curto: 'Vender', icone: 'carrinho', acao: true },
    { secao: 'historico', texto: 'Histórico de vendas', icone: 'recibo' },
    { secao: 'ordens', texto: 'Ordens de serviço', curto: 'OS', icone: 'ferramenta' },
    { secao: 'estoque', texto: 'Produtos e estoque', curto: 'Estoque', icone: 'pacote' },
    { secao: 'clientes', texto: 'Clientes', icone: 'pessoas' },
    { secao: 'financeiro', texto: 'Financeiro', icone: 'carteira' },
    { secao: 'relatorios', texto: 'Relatórios', icone: 'grafico' },
    { secao: 'configuracoes', texto: 'Configurações', icone: 'engrenagem' }
  ];

  const secoes = {};
  let atual = null;             // { nome, id, secao, tela, endereco }
  let opcoesDaVisita = null;    // o que irPara mandou junto
  let escolhaDePeriodo = { tipo: 'hoje', de: null, ate: null };

  const parte = seletor => document.querySelector(seletor);

  /* ======================================================================
     Seções e navegação
     O endereço fica depois do #: "#/ordens/ord_123". Assim o botão voltar
     funciona, e cada registro tem um link próprio, sem servidor.
     ====================================================================== */
  function registrarSecao(nome, secao) {
    secoes[nome] = secao;
  }

  const endereco = (secao, id = null) => `#/${secao}${id ? `/${encodeURIComponent(id)}` : ''}`;

  /* App.irPara('ordens', os.id)   App.irPara('venda', null, { clienteId }) */
  const irPara = (secao, id = null, opcoes = null) => seguir(endereco(secao, id), opcoes);

  let navegando = false;        // a mudança de endereço partiu de um clique
  let ignorarMudanca = false;   // a mudança foi só para desfazer a anterior

  function seguir(destino, opcoes = null) {
    opcoesDaVisita = opcoes;
    Componentes.fecharTodas();
    /* Já está lá: recomeça a tela, a não ser que haja algo sem salvar nela. */
    if (location.hash === destino) return temAlgoSemSalvar() ? undefined : abrirEndereco();
    navegando = true;
    location.hash = destino;    // dispara aoMudarEndereco
  }

  async function aoMudarEndereco() {
    if (ignorarMudanca) {
      ignorarMudanca = false;
      return;
    }
    const janela = Componentes.janelaDaFrente();
    const veioDeClique = navegando;
    navegando = false;
    if (!veioDeClique) opcoesDaVisita = null;
    /* Botão voltar com uma janela aberta: fecha a janela e continua na tela. */
    if (janela && !veioDeClique) {
      voltarAoEndereco();
      return janela.pedirParaFechar();
    }
    if (temAlgoSemSalvar()) {
      const destino = location.hash;
      const opcoes = opcoesDaVisita;
      voltarAoEndereco();
      const sair = await Componentes.confirmar({
        titulo: 'Sair sem salvar?', texto: 'O que você mudou nesta tela ainda não foi salvo.',
        botao: 'Sair sem salvar', cancelar: 'Continuar aqui'
      });
      if (!sair) return;
      tudoSalvo();
      return seguir(destino, opcoes);
    }
    abrirEndereco(veioDeClique);
  }

  function voltarAoEndereco() {
    ignorarMudanca = true;
    location.hash = atual.endereco;
  }

  /* Formulários grandes, direto na tela, marcados com data-avisar-ao-sair. Com
     o valor "sim", a mudança está no estado da seção (uma peça incluída, por
     exemplo), onde não dá para percebê-la olhando os campos. */
  const formulariosProtegidos = () => (atual ? [...atual.tela.querySelectorAll('form[data-avisar-ao-sair]')] : []);
  const mudou = formulario => formulario.dataset.avisarAoSair === 'sim' || Tela.temAlteracoes(formulario);
  const temAlgoSemSalvar = () => !podeSair && formulariosProtegidos().some(mudou);

  /* Chame depois de salvar um desses formulários e antes de mudar de tela, para
     o App não perguntar "Sair sem salvar?". O próximo clique ou a próxima letra
     volta a proteger. */
  let podeSair = false;
  const tudoSalvo = () => { podeSair = true; };

  const rolagens = new Map();   // onde a pessoa estava em cada endereço

  function abrirEndereco(doComeco = true) {
    const [nome, ...resto] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    const id = resto.join('/');   // "ID/editar" é um endereço só para a seção
    const existe = Boolean(secoes[nome]);
    sairDaAtual();
    const secao = secoes[existe ? nome : 'inicio'];
    /* tabIndex -1: quando o botão que tinha o foco some, o foco fica na tela, e
       não no começo da página. */
    const tela = Object.assign(document.createElement('div'), { className: `tela tela-${existe ? nome : 'inicio'}`, tabIndex: -1 });
    atual = { nome: existe ? nome : 'inicio', id: (existe && id) || null, secao, tela, endereco: location.hash || '#/inicio' };
    parte('#tela').replaceChildren(tela);
    podeSair = false;
    ['click', 'input'].forEach(tipo => tela.addEventListener(tipo, () => { podeSair = false; }, true));
    Tela.eventos(tela, secao.acoes || {}, avisarMudanca);

    secao.entrar?.(atual.id, opcoesDaVisita || {});
    opcoesDaVisita = null;
    desenharMoldura();
    pintarSecao();
    mostrarAbaAtual(tela);
    window.scrollTo(0, doComeco ? 0 : rolagens.get(atual.endereco) || 0);
    Tela.apareceu();
    /* O leitor de tela continua daqui, e não do menu. */
    if (!tela.contains(document.activeElement)) parte('#tela').focus({ preventScroll: true });
  }

  /* No celular as abas rolam para o lado, e quem chega por um link direto para uma
     das últimas não veria qual está aberta. */
  function mostrarAbaAtual(tela) {
    tela.querySelector('.aba[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function sairDaAtual() {
    if (!atual) return;
    rolagens.set(atual.endereco, window.scrollY);
    atual.secao.sair?.();
  }

  function pintarSecao() {
    const { secao, id, tela } = atual;
    try {
      Tela.pintar(tela, secao.desenhar(id));
      secao.depois?.(tela, id);
    } catch (erro) {
      console.error(erro);
      Tela.pintar(tela, Componentes.vazio({
        icone: 'alerta', titulo: 'Esta tela não abriu',
        texto: 'Seus dados estão guardados. Atualize a página e, se continuar, baixe um backup em Configurações.'
      }));
    }
  }

  /* Junta várias mudanças seguidas em uma pintura só. */
  let agendado = false;
  function avisarMudanca() {
    if (agendado || !atual) return;
    agendado = true;
    queueMicrotask(() => Tela.quandoSoltar(() => {
      agendado = false;
      desenharMoldura();
      pintarSecao();
      Componentes.atualizarJanelas();
    }));
  }

  /* ======================================================================
     Moldura: menus, topo e recados
     ====================================================================== */
  function desenharMoldura() {
    const { secao, id } = atual;
    const titulo = typeof secao.titulo === 'function' ? secao.titulo(id) : secao.titulo;
    document.title = `${titulo} | ${Calculos.configuracoes().nomeLoja}`;
    Tela.pintar(parte('.lateral'), menuLateral());
    Tela.pintar(parte('.inferior'), menuInferior());
    Tela.pintar(parte('.topo'), topo(titulo));
    Tela.pintar(parte('#recados'), recados());
  }

  const marcarAtual = ativo => ativo && htmlConfiavel(' aria-current="page"');
  const outroTema = () => (tema() === 'escuro' ? 'claro' : 'escuro');

  function menuLateral() {
    const { nomeLoja, logo } = Calculos.configuracoes();
    const abertas = Calculos.situacaoAtual().ordensAbertas;
    const item = ({ secao, texto, icone: nome }) => html`
      <a class="menu__item" href="${endereco(secao)}"${marcarAtual(atual.nome === secao)}>
        ${icone(nome)}<span class="menu__texto">${texto}</span>
        ${secao === 'ordens' && abertas > 0 && html`<span class="contagem" title="OS abertas">${abertas}</span>`}
      </a>`;
    return html`
      <a class="marca" href="${endereco('inicio')}" aria-label="${nomeLoja}: ir para a Visão geral">
        ${logo ? html`<img class="marca__logo" src="${logo}" alt="${nomeLoja}">` : html`<span class="marca__nome">${nomeLoja}</span>`}
      </a>
      <div class="lateral__acoes">
        <button type="button" class="botao" data-acao="nova-venda"${marcarAtual(atual.nome === 'venda')}>${icone('mais')}Nova venda<span class="tecla">F2</span></button>
        <button type="button" class="botao" data-acao="nova-os">${icone('mais')}Nova OS<span class="tecla">F4</span></button>
      </div>
      <nav aria-label="Menu principal">${MENU.filter(m => !m.acao && m.secao !== 'configuracoes').map(item)}</nav>
      <div class="lateral__fim">
        ${item(MENU.at(-1))}
        <button type="button" class="menu__item" data-acao="trocar-tema">${icone(outroTema() === 'claro' ? 'sol' : 'lua')}Usar tema ${outroTema()}</button>
      </div>`;
  }

  function menuInferior() {
    const principais = MENU.filter(m => m.curto);
    const emMais = !principais.some(m => m.secao === atual.nome);
    return html`
      ${principais.map(({ secao, curto, icone: nome }) => html`
        <a class="inferior__item" href="${endereco(secao)}"${marcarAtual(atual.nome === secao)}>${icone(nome)}${curto}</a>`)}
      <button type="button" class="inferior__item" data-acao="mais"${marcarAtual(emMais)}>${icone('menu')}Mais</button>`;
  }

  function topo(titulo) {
    const alertas = Calculos.alertas().filter(alerta => alerta.gravidade !== 'info');
    const urgente = alertas.some(alerta => alerta.gravidade === 'urgente');
    return html`
      <h1 class="topo__titulo">${titulo}</h1>
      <button type="button" class="topo__busca so-computador" data-acao="buscar">
        ${icone('busca')}<span class="topo__busca-texto">Cliente, produto, venda, OS ou IMEI</span><span class="tecla">Ctrl K</span>
      </button>
      <button type="button" class="botao botao--discreto botao--icone so-celular" data-acao="buscar" aria-label="Buscar">${icone('busca')}</button>
      <button type="button" class="botao botao--discreto botao--icone topo__sino" data-acao="alertas" aria-label="Alertas: ${alertas.length}">
        ${icone('sino')}${alertas.length > 0 && html`<span class="contagem ${urgente && 'contagem--urgente'}" aria-hidden="true">${alertas.length}</span>`}
      </button>
      <button type="button" class="botao botao--discreto botao--icone so-celular" data-acao="criar" aria-label="Nova venda ou nova OS">${icone('mais')}</button>`;
  }

  function recados() {
    return Banco.situacao() !== 'ok' && html`
      <div class="recado recado--urgente" role="alert">${icone('urgente')}
        <span class="recado__texto">${Banco.mensagemDaSituacao()}</span>
        <a class="botao" href="${endereco('configuracoes', 'backup')}">Ver backup</a>
      </div>`;
  }

  /* No celular: o que não cabe no menu de baixo. */
  function abrirMais() {
    const outras = MENU.filter(m => !m.curto);
    const janela = Componentes.janela({
      titulo: 'Mais', largura: 'estreita',
      conteudo: html`
        <nav aria-label="Mais telas">
          ${outras.map(({ secao, texto, icone: nome }) => html`
            <a class="menu__item" href="${endereco(secao)}"${marcarAtual(atual.nome === secao)}>${icone(nome)}<span class="menu__texto">${texto}</span></a>`)}
          <button type="button" class="menu__item" data-acao="trocar-tema">${icone(outroTema() === 'claro' ? 'sol' : 'lua')}Usar tema ${outroTema()}</button>
        </nav>`,
      acoes: { 'trocar-tema': () => { trocarTema(); janela.fechar(); } }
    });
  }

  function abrirCriar() {
    Componentes.janela({
      titulo: 'O que você quer criar?', largura: 'estreita',
      conteudo: html`
        <div class="pilha">
          <button type="button" class="botao botao--grande" data-acao="nova-venda">${icone('carrinho')}Nova venda</button>
          <button type="button" class="botao botao--grande" data-acao="nova-os">${icone('ferramenta')}Nova OS</button>
        </div>`,
      acoes: acoesGerais
    });
  }

  const acoesGerais = {
    'nova-venda': () => irPara('venda'),
    'nova-os': () => irPara('ordens', 'nova'),
    'buscar': () => Busca.abrir(),
    'alertas': () => Alertas.abrir(),
    'criar': abrirCriar,
    'mais': abrirMais,
    'trocar-tema': trocarTema
  };

  /* ======================================================================
     Tema e período
     ====================================================================== */
  const tema = () => document.documentElement.dataset.tema;

  function trocarTema() {
    document.documentElement.dataset.tema = outroTema();
    Banco.guardarPreferencia('tema', tema());
    avisarMudanca();
  }

  /* { periodo: 'este-mes', inicio: '2026-12-01', fim: '2026-12-25' }
     Pode ir direto para Calculos.resumo, comparar, agrupar e serie. */
  function periodo() {
    const { tipo, de, ate } = escolhaDePeriodo;
    return Calculos.periodo(tipo, de, ate);
  }

  function definirPeriodo(tipo, de = null, ate = null) {
    /* "Personalizado" começa com as datas que já estavam na tela. */
    const antes = periodo();
    escolhaDePeriodo = { tipo, de: de || antes.inicio, ate: ate || antes.fim };
    avisarMudanca();
  }

  /* O seletor aparece em várias seções, então o App cuida dele. */
  function aoTocarNoPeriodo({ type, target }) {
    const botao = type === 'click' && target.closest('[data-periodo]');
    if (botao) return definirPeriodo(botao.dataset.periodo);
    if (type !== 'change') return;
    if ('periodoEscolha' in target.dataset) return definirPeriodo(target.value);
    if (!target.dataset.periodoData || !target.value) return;
    const { inicio, fim } = { ...periodo(), [target.dataset.periodoData]: target.value };
    definirPeriodo('personalizado', inicio, fim);
  }

  /* ======================================================================
     Começo
     ====================================================================== */
  function ouvirPagina() {
    window.addEventListener('hashchange', aoMudarEndereco);
    /* Fechar ou recarregar a página: quem pergunta é o próprio navegador. */
    window.addEventListener('beforeunload', evento => { if (temAlgoSemSalvar()) evento.preventDefault(); });
    history.scrollRestoration = 'manual';
    ['.lateral', '.topo', '.inferior'].forEach(seletor => Tela.eventos(parte(seletor), acoesGerais));
    document.addEventListener('click', aoTocarNoPeriodo);
    document.addEventListener('change', aoTocarNoPeriodo);
    document.addEventListener('click', aoTocarEmLink);
    document.querySelector('.pular').addEventListener('click', pularParaConteudo);
    document.addEventListener('keydown', atalhos);
    document.addEventListener('visibilitychange', conferirDia);
    setInterval(conferirDia, 60000);
  }

  /* O endereço depois do "#" diz qual seção está aberta, e não pode virar "#tela". */
  function pularParaConteudo(evento) {
    evento.preventDefault();
    document.getElementById('tela').focus();
  }

  function aoTocarEmLink(evento) {
    const link = evento.target.closest?.('a[href^="#/"]');
    if (!link || evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
    evento.preventDefault();
    seguir(link.getAttribute('href'));
  }

  function atalhos(evento) {
    const teclas = { F2: 'nova-venda', F4: 'nova-os' };
    const acao = (evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k' ? 'buscar' : teclas[evento.key];
    if (!acao || Componentes.janelaDaFrente()) return;
    evento.preventDefault();
    acoesGerais[acao]();
  }

  /* O computador do balcão fica dias ligado: à meia-noite, "hoje" muda. */
  let diaMostrado = Datas.hoje();
  function conferirDia() {
    if (diaMostrado === Datas.hoje()) return;
    diaMostrado = Datas.hoje();
    Componentes.tentar(Operacoes.gerarRecorrentes);
    avisarMudanca();
  }

  /* No site, guarda os arquivos do sistema neste computador, para ele abrir
     mesmo sem internet. Aberto por dois cliques, os arquivos já estão aqui. */
  function prepararSemInternet() {
    if (location.protocol === 'file:') return;
    window.navigator.serviceWorker?.register('sem-internet.js').catch(() => {});
  }

  async function iniciar() {
    const { vazio, situacao } = await Banco.iniciar();
    document.documentElement.dataset.tema = Banco.lerPreferencia('tema', 'escuro');
    if (vazio && situacao === 'ok') Banco.salvar('configuracoes', CONFIGURACAO_INICIAL);
    ouvirPagina();
    Banco.aoMudar(avisarMudanca);
    abrirEndereco();
    if (situacao === 'ok') Componentes.tentar(Operacoes.gerarRecorrentes);
    prepararSemInternet();
  }

  return {
    iniciar, registrarSecao, irPara, seguir, endereco, avisarMudanca, tudoSalvo,
    periodo, definirPeriodo, tema, trocarTema,
    secaoAtual: () => atual && { nome: atual.nome, id: atual.id }
  };
})();

document.addEventListener('DOMContentLoaded', App.iniciar);
