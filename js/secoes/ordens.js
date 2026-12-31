/* ==========================================================================
   Seção Ordens de serviço
     ordens                               quadro ou lista
     ordens/atrasadas, paradas, prontas   lista já filtrada
     ordens/nova, ordens/ID/editar        formulário
     ordens/ID                            uma OS

   1. Estado e endereços     4. Mudar o status       7. Detalhe
   2. Quadro                 5. Arrastar             8. Entregar, receber, cancelar
   3. Lista                  6. Formulário           9. Ligação com o App
   ========================================================================== */
(() => {
  const { campo, campoDinheiro, entrada, icone } = Componentes;

  /* ======================================================================
     1. Estado e endereços
     ====================================================================== */
  const MAIS_NOVAS = { campo: 'numero', sentido: 'desce' };
  const PRAZO_MAIS_PERTO = { campo: 'prazo', sentido: 'sobe' };

  const estado = {
    visao: null,              // 'quadro' ou 'lista'
    busca: '', filtros: {},   // { tecnicoId, status }
    ordem: MAIS_NOVAS, pagina: 1,
    endereco: null,           // a última lista aberta: null, 'atrasadas', 'paradas' ou 'prontas'
    statusNoCelular: null,    // o celular mostra uma coluna do quadro por vez
    colunaAlvo: null,         // coluna embaixo da etiqueta que está sendo arrastada
    focarOS: null,            // a etiqueta que mudou de coluna leva o foco junto
    rolagem: 0                // até onde o quadro estava rolado para o lado
  };

  /* Recebido até Pronto. Quem decide o que é "aberta" é a base. */
  const STATUS_ABERTOS = Object.keys(Listas.statusOS).filter(status => Calculos.ordemAberta({ status }));
  const ESPERANDO = ['aguardando-aprovacao', 'aguardando-peca'];

  /* Endereço → filtro de status que ele liga na lista. */
  const ATALHOS = { atrasadas: 'atrasadas', paradas: 'paradas', prontas: 'pronto' };

  /* Filtros que juntam mais de um status. */
  const GRUPOS = {
    abertas: { texto: 'Em aberto', tem: os => Calculos.ordemAberta(os) },
    atrasadas: { texto: 'Atrasadas', tem: os => Calculos.ordem(os).atrasada },
    paradas: { texto: 'Paradas, esperando cliente ou peça', tem: os => ESPERANDO.includes(os.status) }
  };

  /* 'nova' e 'ID/editar' são o formulário. 'ID' é uma OS. */
  function lerEndereco(endereco) {
    if (!endereco || ATALHOS[endereco]) return { tela: 'ordens', os: null };
    if (endereco === 'nova') return { tela: 'formulario', os: null };
    const [id, parte] = endereco.split('/');
    const os = Banco.buscar('ordens', id);
    if (!os) return { tela: 'nao-encontrada', os: null };
    return { tela: parte === 'editar' ? 'formulario' : 'detalhe', os };
  }

  const nomeDoCliente = os => Banco.nome('clientes', os.clienteId, 'Cliente não informado');

  function chegarNaLista(endereco, { visao, manterFiltros }) {
    const { tecnicoId } = estado.filtros;
    estado.visao = visao || estado.visao || Banco.lerPreferencia('ordens-visao', 'quadro');
    if (ATALHOS[endereco]) {
      /* Quem vem de um alerta precisa ver todas, e não só as do último filtro. */
      Object.assign(estado, {
        filtros: { status: ATALHOS[endereco], ...(manterFiltros && { tecnicoId }) },
        busca: manterFiltros ? estado.busca : '', ordem: PRAZO_MAIS_PERTO, pagina: 1
      });
    } else if (estado.endereco) {
      Object.assign(estado, { filtros: { tecnicoId }, ordem: MAIS_NOVAS, pagina: 1 });
    }
    estado.endereco = endereco;
    estado.statusNoCelular ||= statusMaisUrgente();
  }

  /* A busca e o técnico valem para o quadro e para a lista. */
  function procurarOrdens() {
    const { tecnicoId } = estado.filtros;
    return Banco.listar('ordens', os =>
      (!tecnicoId || (os.tecnicoId || 'nenhum') === tecnicoId) &&
      Texto.contem(`${os.numero} ${nomeDoCliente(os)} ${os.marca} ${os.modelo} ${os.imei}`, estado.busca));
  }

  /* Atrasadas primeiro, depois o prazo mais próximo. */
  const porUrgencia = (a, b) =>
    Calculos.ordem(b).atrasada - Calculos.ordem(a).atrasada ||
    (a.prazo || '').localeCompare(b.prazo || '') || a.numero - b.numero;

  /* No celular, a tela abre no status da OS que mais precisa de atenção. */
  const statusMaisUrgente = () =>
    procurarOrdens().filter(Calculos.ordemAberta).sort(porUrgencia)[0]?.status || STATUS_ABERTOS[0];

  /* ======================================================================
     Quadro ou lista: a parte de cima é a mesma
     ====================================================================== */
  function desenharOrdens(endereco) {
    if (!Banco.listar('ordens').length) return semNenhumaOS();
    const ordens = procurarOrdens();
    const visao = ATALHOS[endereco] ? 'lista' : estado.visao;
    return html`
      <div class="pilha ordens-geral">
        <div class="barra ordens-barra">
          ${Componentes.segmentos({ acao: 'trocar-visao', atual: visao, opcoes: { quadro: 'Quadro', lista: 'Lista' }, rotulo: 'Jeito de ver as OS' })}
          ${Componentes.busca({ rotulo: 'Número, cliente, modelo ou IMEI', valor: estado.busca })}
          ${Componentes.filtros({ valores: estado.filtros, campos: camposDoFiltro(visao) })}
          <div class="barra__fim">${botaoNovaOS()}</div>
        </div>
        ${situacao(ordens)}
        ${visao === 'quadro' ? desenharQuadro(ordens) : desenharLista(ordens)}
      </div>`;
  }

  const botaoNovaOS = () => html`
    <a class="botao botao--principal" href="${App.endereco('ordens', 'nova')}">${icone('mais')}Nova OS</a>`;

  function camposDoFiltro(visao) {
    const tecnico = { nome: 'tecnicoId', rotulo: 'Técnico', todos: 'Todos os técnicos', opcoes: [...opcoesDeTecnico(), ['nenhum', 'Sem técnico']] };
    const status = {
      nome: 'status', rotulo: 'Status', todos: 'Todos os status',
      opcoes: [...Object.entries(GRUPOS).map(([chave, grupo]) => [chave, grupo.texto]), ...Object.entries(Listas.statusOS)]
    };
    return visao === 'lista' ? [tecnico, status] : [tecnico];
  }

  /* Quem saiu da equipe continua na lista se a OS em edição ainda for dele. */
  const opcoesDeTecnico = (atualId = null) => Banco
    .listar('equipe', p => (p.ativo && p.funcao !== 'vendedor') || p.id === atualId)
    .map(p => [p.id, p.nome]);

  /* Os três números que o dono procura: o que atrasou, o que parou e o que já
     pode ser entregue. Tocar em um deles abre a lista só com essas OS. */
  function situacao(ordens) {
    const atrasadas = ordens.filter(GRUPOS.atrasadas.tem);
    const paradas = ordens.filter(GRUPOS.paradas.tem);
    const prontas = ordens.filter(os => os.status === 'pronto');
    const esperam = status => paradas.filter(os => os.status === status).length;
    const maiorAtraso = Math.max(0, ...atrasadas.map(os => Calculos.ordem(os).diasDeAtraso));
    const aReceber = Calculos.somar(prontas.map(os => Calculos.ordem(os).aPagar));
    /* Com busca ou técnico escolhido, zero não quer dizer que a loja está em dia. */
    const nenhuma = texto => (estado.busca || estado.filtros.tecnicoId ? 'Nenhuma nesta busca' : texto);

    const item = (endereco, rotulo, { length: quantas }, nota, tom = '') => html`
      <button type="button" class="faixa__item" data-acao="ver-grupo" data-endereco="${endereco}" data-chave="${endereco}">
        <span class="faixa__rotulo">${rotulo}</span>
        <span class="faixa__valor ${quantas > 0 && tom}">${quantas}</span>
        <span class="faixa__nota">${nota}</span>
      </button>`;
    return html`
      <div class="faixa ordens-situacao">
        ${item('atrasadas', 'Atrasadas', atrasadas, maiorAtraso ? `A mais antiga, há ${Texto.plural(maiorAtraso, 'dia', 'dias')}` : nenhuma('Tudo no prazo'), 'negativo')}
        ${item('paradas', 'Paradas', paradas, paradas.length
          ? `${esperam('aguardando-aprovacao')} por aprovação, ${esperam('aguardando-peca')} por peça`
          : nenhuma('Nada esperando cliente ou peça'))}
        ${item('prontas', 'Prontas', prontas, prontas.length ? `${Dinheiro.formatar(aReceber)} a receber na entrega` : nenhuma('Nenhuma para retirar'), 'positivo')}
      </div>`;
  }

  const semNenhumaOS = () => html`
    <div class="pilha">
      <div class="barra"><div class="barra__fim">${botaoNovaOS()}</div></div>
      <section class="painel">
        ${Componentes.vazio({
          icone: 'ferramenta', titulo: 'Nenhuma ordem de serviço ainda',
          texto: 'Chegou um aparelho para consertar? Abra a OS com o cliente, o modelo, o defeito e o prazo. Ela aparece aqui até a entrega.',
          botao: { texto: 'Abrir a primeira OS', endereco: App.endereco('ordens', 'nova') }
        })}
      </section>
    </div>`;

  /* ======================================================================
     2. Quadro: uma coluna por status aberto
     ====================================================================== */

  /* O botão da etiqueta faz o próximo passo. "entregue" abre a entrega. */
  const PROXIMO_PASSO = {
    'recebido': { texto: 'Iniciar análise', status: 'em-analise' },
    'em-analise': { texto: 'Pedir aprovação', status: 'aguardando-aprovacao' },
    'aguardando-aprovacao': { texto: 'Iniciar conserto', status: 'em-conserto' },
    'aguardando-peca': { texto: 'Iniciar conserto', status: 'em-conserto' },
    'em-conserto': { texto: 'Marcar como pronto', status: 'pronto' },
    'pronto': { texto: 'Entregar', status: 'entregue' }
  };

  function desenharQuadro(ordens) {
    const abertas = ordens.filter(Calculos.ordemAberta).sort(porUrgencia);
    const encerradas = ordens.length - abertas.length;
    if (!abertas.length) return html`<section class="painel">${quadroVazio(encerradas)}</section>`;
    const doStatus = status => abertas.filter(os => os.status === status);
    return html`
      ${estado.busca && encerradas > 0 && html`
        <p class="apoio">A busca também achou ${Texto.plural(encerradas, 'OS entregue ou cancelada', 'OS entregues ou canceladas')}.
          <button type="button" class="link" data-acao="ver-todas">Ver na lista</button></p>`}
      ${tiraDeStatus(doStatus)}
      <div class="ordens-quadro">${STATUS_ABERTOS.map(status => coluna(status, doStatus(status)))}</div>`;
  }

  function quadroVazio(encerradas) {
    const filtrando = estado.busca || estado.filtros.tecnicoId;
    if (!filtrando) {
      return Componentes.vazio({
        icone: 'certo', titulo: 'Nenhuma OS em aberto', texto: 'As entregues e as canceladas ficam na lista.',
        botao: { texto: 'Ver a lista', acao: 'ver-todas' }
      });
    }
    return Componentes.vazio({
      icone: 'busca', titulo: 'Nenhuma OS em aberto encontrada',
      texto: encerradas ? `Mas há ${Texto.plural(encerradas, 'OS entregue ou cancelada', 'OS entregues ou canceladas')} com essa busca.` : 'Confira a busca e o técnico escolhido.',
      botao: encerradas ? { texto: 'Ver na lista', acao: 'ver-todas' } : { texto: 'Limpar busca e filtros', acao: 'limpar-tudo' }
    });
  }

  /* Só no celular: escolhe qual coluna aparece. */
  const tiraDeStatus = doStatus => html`
    <div class="ordens-tira">
      ${Componentes.segmentos({
        acao: 'ver-status', atual: estado.statusNoCelular, rotulo: 'Status mostrado',
        opcoes: Object.fromEntries(STATUS_ABERTOS.map(status => [status, html`${Listas.statusOS[status]}${contagem(doStatus(status))}`]))
      })}
    </div>`;

  /* O número fica vermelho, com o ícone, quando há atrasada no meio. */
  function contagem(ordens) {
    const atrasadas = ordens.filter(GRUPOS.atrasadas.tem).length;
    if (!atrasadas) return html`<span class="contagem">${ordens.length}</span>`;
    return html`
      <span class="contagem contagem--urgente ordens-contagem" title="${Texto.plural(atrasadas, 'atrasada', 'atrasadas')}">${icone('relogio')}${ordens.length}</span>
      <span class="so-leitor">, ${Texto.plural(atrasadas, 'atrasada', 'atrasadas')}</span>`;
  }

  function coluna(status, ordens) {
    const classes = [
      'ordens-coluna',
      status === estado.statusNoCelular && 'ordens-coluna--no-celular',
      status === estado.colunaAlvo && 'ordens-coluna--alvo'
    ].filter(Boolean).join(' ');
    return html`
      <section class="${classes}" data-status="${status}" data-chave="${status}" aria-label="${Listas.statusOS[status]}">
        <h2 class="subtitulo ordens-coluna__titulo">${Listas.statusOS[status]}${contagem(ordens)}</h2>
        ${ordens.length
          ? html`<ul class="ordens-etiquetas">${ordens.map(cartao)}</ul>`
          : html`<p class="apoio ordens-coluna__vazia">Nenhuma OS aqui.</p>`}
      </section>`;
  }

  /* A etiqueta com os botões. Tocar no papel também abre a OS. No teclado, quem
     abre é o link do número. */
  function cartao(os) {
    const passo = PROXIMO_PASSO[os.status];
    const acoes = passo && html`
      <button type="button" class="botao" data-acao="avancar" data-id="${os.id}">${passo.texto}</button>
      <button type="button" class="botao ordens-outro-status" data-acao="escolher-status" data-id="${os.id}" aria-label="Mudar status da OS ${os.numero}" title="Mudar status">${icone('pontos')}</button>`;
    return html`
      <li class="ordens-cartao" data-chave="${os.id}" data-id="${os.id}" data-acao="abrir" draggable="${String(Boolean(passo) && usaMouse())}">
        ${Componentes.etiquetaOS(os, { acoes })}
        <p class="ordens-cartao__pe"><span>${nomeDoCliente(os)}</span>${detalheDoCartao(os)}</p>
      </li>`;
  }

  /* Uma OS parada mostra desde quando espera. As outras, quanto falta receber. */
  function detalheDoCartao(os) {
    if (ESPERANDO.includes(os.status)) return html`<span>desde ${Datas.curta(os.historico.at(-1)?.data)}</span>`;
    return html`<span class="valor">${Dinheiro.formatar(Calculos.ordem(os).total)}</span>`;
  }

  /* No celular, segurar o dedo na etiqueta não pode começar um arrasto. */
  const usaMouse = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ======================================================================
     3. Lista: todas as OS, inclusive entregues e canceladas
     ====================================================================== */
  const PARA_ORDENAR = {
    cliente: nomeDoCliente,
    aparelho: os => nomeDoAparelho(os),
    status: os => Listas.statusOS[os.status],
    tecnico: os => Banco.nome('equipe', os.tecnicoId, ''),
    valor: os => Calculos.ordem(os).total
  };

  const nomeDoAparelho = os => [os.marca, os.modelo].filter(Boolean).join(' ');

  function desenharLista(ordens) {
    const { status } = estado.filtros;
    const mostradas = ordens.filter(os => !status || (GRUPOS[status] ? GRUPOS[status].tem(os) : os.status === status));
    const paginas = Componentes.paginar(Componentes.ordenar(mostradas, estado.ordem, PARA_ORDENAR), estado.pagina);
    return html`
      <section class="painel painel--justo ordens-lista">
        <div class="painel__cabeca">
          <h2 class="titulo">${status ? nomeDoFiltro(status) : 'Todas as OS'} <span class="contagem">${Numeros.inteiro(mostradas.length)}</span></h2>
          ${status && html`<button type="button" class="botao" data-acao="ver-todas">Ver todas as OS</button>`}
        </div>
        ${tabelaDeOrdens(paginas.itens)}
        ${paginas.total > 0 && html`<ul class="ordens-etiquetas">${paginas.itens.map(cartao)}</ul>`}
        ${Componentes.paginacao(paginas)}
      </section>`;
  }

  const nomeDoFiltro = status => GRUPOS[status]?.texto || Listas.statusOS[status];

  /* No celular, a tabela dá lugar às etiquetas (veja ordens.css). */
  const tabelaDeOrdens = linhas => Componentes.tabela({
    titulo: 'Ordens de serviço', linhas, ordem: estado.ordem, endereco: os => App.endereco('ordens', os.id),
    colunas: [
      { titulo: 'OS', valor: os => os.numero, principal: true, ordenar: 'numero', data: true },
      { titulo: 'Cliente', valor: nomeDoCliente, ordenar: 'cliente' },
      { titulo: 'Aparelho', valor: nomeDoAparelho, ordenar: 'aparelho' },
      { titulo: 'Status', valor: os => Componentes.seloOS(os.status), ordenar: 'status' },
      { titulo: 'Prazo', valor: prazoNaLista, ordenar: 'prazo', data: true },
      { titulo: 'Técnico', valor: os => Banco.nome('equipe', os.tecnicoId), ordenar: 'tecnico' },
      { titulo: 'Valor', valor: os => Dinheiro.formatar(Calculos.ordem(os).total), ordenar: 'valor', direita: true }
    ],
    vazio: {
      icone: 'busca', titulo: 'Nenhuma OS encontrada', texto: 'Mude a busca ou os filtros para ver outras.',
      botao: { texto: 'Limpar busca e filtros', acao: 'limpar-tudo' }
    }
  });

  function prazoNaLista(os) {
    const { atrasada, aberta } = Calculos.ordem(os);
    if (!aberta) return Datas.formatar(os.prazo);
    const [, detalhe] = Componentes.prazoDaOS(os);
    const situacaoDoPrazo = os.status === 'pronto' ? `pronta ${detalhe}` : detalhe;
    return html`
      <span class="ordens-prazo">${Datas.formatar(os.prazo)}
        <span class="${atrasada ? 'negativo forte' : 'apoio'}">${atrasada && icone('relogio')}${situacaoDoPrazo}</span>
      </span>`;
  }

  /* ======================================================================
     4. Mudar o status
     ====================================================================== */

  function avancar(alvo) {
    const os = Banco.buscar('ordens', alvo.dataset.id);
    const { status } = PROXIMO_PASSO[os.status];
    if (status === 'entregue') irParaEntrega(os.id);
    else mudarStatus(os.id, status);
  }

  function mudarStatus(id, status, extras) {
    const os = Operacoes.mudarStatusOS(id, status, extras);
    estado.focarOS = id;
    avisarNovoStatus(os);
  }

  /* A mensagem usa o status da hora do toque: a OS pode ter avançado de novo
     enquanto este aviso ainda estava na tela. */
  function avisarNovoStatus(os, texto = `OS ${os.numero}: ${Listas.statusOS[os.status]}`) {
    Componentes.aviso(texto, {
      segundos: 8,
      acao: { texto: 'Avisar cliente', fazer: () => Mensagens.abrir({ tipo: Banco.buscar('ordens', os.id).status, ordemId: os.id }) }
    });
  }

  /* Qualquer status, com observação. Entregar e cancelar têm perguntas próprias,
     e por isso seguem para a janela delas. */
  function escolherStatus(id) {
    const os = Banco.buscar('ordens', id);
    let escolhido = PROXIMO_PASSO[os.status]?.status || STATUS_ABERTOS[0];
    const opcao = ([status, texto]) => {
      const atual = status === os.status;
      const impedido = atual || (status === 'entregue' && !Calculos.ordemAberta(os));
      return html`
        <label class="marcar">
          <input type="radio" name="status" value="${status}" data-ao-mudar="escolher" ${escolhido === status && 'checked'} ${impedido && 'disabled'}>
          <span class="${impedido && 'apoio'}">${texto}${atual && ' (agora)'}</span>
        </label>`;
    };
    Componentes.janela({
      titulo: `Mudar status da OS ${os.numero}`, largura: 'estreita', cancelar: 'Voltar',
      conteudo: () => html`
        <div class="pilha">
          <div role="radiogroup" aria-label="Novo status">${Object.entries(Listas.statusOS).map(opcao)}</div>
          ${escolhido !== 'entregue' && campo({
            nome: 'observacao', opcional: escolhido !== 'cancelado', atributos: { maxlength: 200 },
            rotulo: escolhido === 'cancelado' ? 'Motivo' : 'Observação para o histórico'
          })}
        </div>`,
      acoes: { escolher: alvo => { escolhido = alvo.value; } },
      botao: () => ({ entregue: 'Ir para a entrega', cancelado: 'Continuar' }[escolhido] || 'Mudar status'),
      aoEnviar: ({ status, observacao }) => {
        if (Calculos.ordemAberta({ status })) mudarStatus(id, status, { observacao });
        return { status, observacao };
      },
      depois: ({ status, observacao }) => {
        if (status === 'entregue') irParaEntrega(id);
        if (status === 'cancelado') abrirCancelamento(id, observacao);
      }
    });
  }

  /* A entrega acontece sempre na tela da OS, para o comprovante e a mensagem
     ficarem à mão depois. */
  const irParaEntrega = id => App.irPara('ordens', id, { entregar: true });

  /* ======================================================================
     5. Arrastar no computador: um extra, porque tudo está nos botões
     ====================================================================== */
  let arrastada = null;   // id da OS

  function ouvirArrasto(tela) {
    const mirar = status => {
      if (estado.colunaAlvo === status) return;
      estado.colunaAlvo = status;
      App.avisarMudanca();
    };
    const pararDeArrastar = () => { arrastada = null; mirar(null); };
    const colunaEm = evento => evento.target.closest?.('.ordens-coluna')?.dataset.status || null;

    tela.addEventListener('dragstart', evento => {
      arrastada = evento.target.closest?.('.ordens-cartao')?.dataset.id || null;
      if (!arrastada) return;
      evento.dataTransfer.effectAllowed = 'move';
      evento.dataTransfer.setData('text/plain', arrastada);
    });
    tela.addEventListener('dragover', evento => {
      if (!arrastada) return;
      const sobre = colunaEm(evento);
      if (sobre) evento.preventDefault();   // sem isto, o navegador não deixa soltar aqui
      mirar(sobre);
    });
    tela.addEventListener('drop', evento => {
      const id = arrastada;
      const status = colunaEm(evento);
      if (id) evento.preventDefault();   // o Firefox tentaria abrir a OS como um endereço
      pararDeArrastar();
      if (!id || !status) return;
      if (Banco.buscar('ordens', id).status !== status) Componentes.tentar(() => mudarStatus(id, status));
    });
    tela.addEventListener('dragend', pararDeArrastar);
  }

  /* ======================================================================
     6. Formulário: ordens/nova e ordens/ID/editar
     O que muda a conta ou a tela fica no rascunho. Os outros campos são lidos
     só na hora de salvar.
     ====================================================================== */
  let rascunho = null;   // { os, original, sinal, prazoCombinado, sugestoes, mudou, salvo, focar }

  const SINAL_VAZIO = { valor: null, forma: null, parcelas: 1, recebido: null };

  function abrirRascunho(os, { clienteId = null, garantiaDeId = null }) {
    const original = Banco.buscar('ordens', os?.garantiaDeId || garantiaDeId);
    rascunho = {
      /* A cópia deixa mudar sem mexer no que está salvo. */
      os: os ? structuredClone(os) : { ...osEmBranco(), clienteId, ...(original && copiarParaGarantia(original)) },
      original, sinal: { ...SINAL_VAZIO }, prazoCombinado: os?.prazo, sugestoes: aparelhosJaVistos(),
      mudou: false, salvo: false, focar: null
    };
  }

  const osEmBranco = () => ({
    clienteId: null, marca: '', modelo: '', imei: '', defeito: '', checklist: {}, acessorios: '',
    pecas: [], servicos: [], desconto: 0, prazo: null, tecnicoId: null,
    garantiaDias: Calculos.configuracoes().garantiaDias, observacoes: '', garantiaDeId: null
  });

  /* O mesmo aparelho, sem cobrança. O serviço de valor zero é o que vai para a
     venda na entrega: uma OS sem nenhum item não pode ser entregue. */
  const copiarParaGarantia = ({ id, clienteId, marca, modelo, imei, tecnicoId }) => ({
    clienteId, marca, modelo, imei, tecnicoId, garantiaDeId: id,
    servicos: [{ servicoId: null, nome: 'Retorno em garantia', preco: 0, custo: 0 }]
  });

  /* Marcas e modelos que já passaram pela loja, para completar a digitação. */
  function aparelhosJaVistos() {
    const semRepetir = nome => [...new Set(Banco.listar('ordens').map(os => os[nome]).filter(Boolean))].sort();
    return { marcas: semRepetir('marca'), modelos: semRepetir('modelo') };
  }

  function desenharFormulario() {
    const { os, original, mudou } = rascunho;
    if (os.id && !Calculos.ordemAberta(os)) return naoPodeEditar(os);
    const voltarPara = os.id ? [App.endereco('ordens', os.id), `OS ${os.numero}`] : [App.endereco('ordens', estado.endereco), 'Ordens de serviço'];
    return html`
      <form class="ordens-formulario" data-avisar-ao-sair="${mudou && 'sim'}" data-ao-enviar="salvar" novalidate>
        <div class="pilha">
          ${Componentes.voltar(...voltarPara)}
          ${original && notaDaOriginal(original)}
          <div class="dois dois--maior">
            <div class="pilha">
              ${camposDoCliente(os)}
              ${camposDoDefeito(os)}
              ${camposDosValores(os)}
            </div>
            ${camposDoCombinado(os)}
          </div>
        </div>
        ${barraDoTotal(os)}
      </form>`;
  }

  const naoPodeEditar = os => Componentes.vazio({
    icone: 'cadeado', titulo: `A OS ${os.numero} não pode mais ser editada`,
    texto: os.status === 'entregue' ? 'Ela já foi entregue. Para mudar algo, desfaça a entrega em "Cancelar OS", na tela dela.' : 'Ela está cancelada. Reabra a OS antes de editar.',
    botao: { texto: 'Ver a OS', endereco: App.endereco('ordens', os.id) }
  });

  const linkDaOS = (os, texto = `OS ${os.numero}`) => html`<a class="link" href="${App.endereco('ordens', os.id)}">${texto}</a>`;

  function notaDaOriginal(original) {
    const { garantiaAte } = Calculos.ordem(original);
    return Componentes.nota(html`
      <p><b>Retorno em garantia</b> da ${linkDaOS(original)}${original.entregueEm && `, entregue em ${Datas.formatar(original.entregueEm)}`}.</p>
      ${garantiaAte && html`<p class="apoio">A garantia vai até ${Datas.formatar(garantiaAte)}. O que você incluir entra sem cobrança.</p>`}`);
  }

  /* --- Cliente e aparelho --- */
  const camposDoCliente = ({ clienteId, marca, modelo, imei }) => html`
    <section class="painel">
      <h2 class="subtitulo ordens-assunto">Cliente e aparelho</h2>
      <div class="campos">
        ${Componentes.buscadorDeCliente({ id: 'ordens-cliente', clienteId, aoEscolher: escolherCliente })}
        ${campo({ nome: 'modelo', rotulo: 'Modelo', valor: modelo, obrigatorio: 'Digite o modelo do aparelho.', classe: 'c5', atributos: { list: 'ordens-modelos', maxlength: 60, placeholder: 'Galaxy A32' } })}
        ${campo({ nome: 'marca', rotulo: 'Marca', valor: marca, opcional: true, classe: 'c3', atributos: { list: 'ordens-marcas', maxlength: 40, placeholder: 'Samsung' } })}
        ${campo({ nome: 'imei', rotulo: 'IMEI', valor: imei, opcional: true, ajuda: 'No aparelho, digite *#06# para ver.', classe: 'c4', atributos: { inputmode: 'numeric', maxlength: 24 } })}
      </div>
      ${listaDeSugestoes('ordens-modelos', rascunho.sugestoes.modelos)}
      ${listaDeSugestoes('ordens-marcas', rascunho.sugestoes.marcas)}
    </section>`;

  const listaDeSugestoes = (id, textos) => html`<datalist id="${id}">${textos.map(texto => html`<option value="${texto}"></option>`)}</datalist>`;

  function escolherCliente(cliente) {
    rascunho.os.clienteId = cliente?.id || null;
    rascunho.mudou = true;
  }

  /* --- Defeito, checklist e acessórios --- */
  const camposDoDefeito = os => html`
    <section class="painel pilha">
      <h2 class="subtitulo">Defeito e estado do aparelho</h2>
      ${campo({ nome: 'defeito', rotulo: 'O que o cliente contou', tipo: 'texto-longo', valor: os.defeito, obrigatorio: 'Descreva o defeito.', atributos: { rows: 2, maxlength: 500, placeholder: 'Tela trincada após queda' } })}
      ${checklistParaMarcar(os.checklist)}
      ${campo({ nome: 'acessorios', rotulo: 'Acessórios deixados', valor: os.acessorios, opcional: true, atributos: { maxlength: 200, placeholder: 'Capinha, chip e cartão de memória' } })}
    </section>`;

  const ICONES_DO_CHECKLIST = { ok: 'certo', defeito: 'fechar', 'nao-testado': 'menos' };

  function checklistParaMarcar(respostas) {
    const semResposta = Object.keys(Listas.checklist).filter(item => !respostas[item]);
    const comecou = semResposta.length < Object.keys(Listas.checklist).length;
    return html`
      <div class="ordens-checklist">
        <div class="linha linha--entre">
          <p class="campo__rotulo">Como o aparelho chegou <span class="campo__opcional">(opcional)</span></p>
          <button type="button" class="botao" data-acao="tudo-funciona" ${!semResposta.length && 'disabled'}>${icone('certo')}${comecou ? 'O resto funciona' : 'Tudo funciona'}</button>
        </div>
        <div class="ordens-checklist__linha ordens-checklist__titulos" aria-hidden="true">
          <span></span>${Object.values(Listas.respostasChecklist).map(texto => html`<span>${texto}</span>`)}
        </div>
        ${Object.entries(Listas.checklist).map(([item, nome]) => linhaDoChecklist(item, nome, respostas[item]))}
      </div>`;
  }

  const linhaDoChecklist = (item, nome, resposta) => html`
    <div class="ordens-checklist__linha" role="radiogroup" aria-label="${nome}">
      <span>${nome}</span>
      ${Object.entries(Listas.respostasChecklist).map(([valor, texto]) => html`
        <label class="ordens-resposta ordens-resposta--${valor}" title="${texto}">
          <input type="radio" class="so-leitor" name="checklist-${item}" value="${valor}" data-item="${item}" data-ao-mudar="responder" ${resposta === valor && 'checked'}>
          ${icone(ICONES_DO_CHECKLIST[valor])}<span class="so-leitor">${texto}</span>
        </label>`)}
    </div>`;

  /* --- Peças e mão de obra --- */
  function camposDosValores(os) {
    const { pecas, maoDeObra, total } = Calculos.ordem(os);
    const temItens = os.pecas.length + os.servicos.length > 0;
    return html`
      <section class="painel pilha">
        <h2 class="subtitulo">Peças e mão de obra</h2>
        <div class="pilha pilha--p">
          ${Componentes.buscadorDeItem({ id: 'ordens-pecas', rotulo: 'Incluir peça', servicos: false, semEstoque: true, aoEscolher: incluirPeca })}
          ${os.pecas.length > 0 && html`<ul>${os.pecas.map(linhaDaPeca)}</ul>`}
          <p class="campo__erro" data-erro-de="pecas" hidden></p>
        </div>
        <div class="pilha pilha--p">
          ${Componentes.buscadorDeItem({
            id: 'ordens-servicos', rotulo: 'Incluir mão de obra', placeholder: 'Serviço cadastrado ou outro nome', produtos: false, aoEscolher: incluirServico,
            criar: { texto: texto => `Incluir "${texto}"`, fazer: (texto, escolher) => escolher({ item: { id: null, nome: Texto.maiuscula(texto), preco: 0, custo: 0 } }) }
          })}
          ${os.servicos.length > 0 && html`<ul>${os.servicos.map(linhaDoServico)}</ul>`}
        </div>
        ${temItens && html`
          <div class="ordens-fecho">
            ${campoDinheiro({ nome: 'desconto', rotulo: 'Desconto', valor: os.desconto || null, seVazio: 0, opcional: true, atributos: { 'data-ao-digitar': 'desconto' } })}
            <dl class="ficha">
              ${os.pecas.length > 0 && html`<div><dt>Peças</dt><dd>${Dinheiro.formatar(pecas)}</dd></div>`}
              ${os.servicos.length > 0 && html`<div><dt>Mão de obra</dt><dd>${Dinheiro.formatar(maoDeObra)}</dd></div>`}
              <div class="ficha__total"><dt>Total</dt><dd>${Dinheiro.formatar(total)}</dd></div>
            </dl>
          </div>`}
      </section>`;
  }

  const linhaDaPeca = (peca, i) => html`
    <li class="ordens-item" data-chave="${peca.produtoId}">
      <div class="lista__texto ordens-item__nome">
        <span>${peca.nome}</span>
        ${seloFaltaComprar(rascunho.os, peca)}
        ${peca.quantidade > 1 && html`<span class="apoio valor">${contaDaPeca(peca)}</span>`}
      </div>
      ${Componentes.quantidade({
        id: `ordens-quantidade-${peca.produtoId}`, rotulo: `Quantidade de ${peca.nome}`, valor: peca.quantidade,
        aoMudar: numero => { peca.quantidade = numero; rascunho.mudou = true; }
      })}
      ${precoDoItem('pecas', i, peca)}
    </li>`;

  const linhaDoServico = (servico, i) => html`
    <li class="ordens-item" data-chave="servico-${i}">
      <div class="lista__texto ordens-item__nome"><span>${servico.nome}</span></div>
      ${precoDoItem('servicos', i, servico)}
    </li>`;

  const precoDoItem = (lista, i, { nome, preco }) => html`
    <div class="ordens-item__preco">${entrada({
      tipo: 'dinheiro', valor: preco,
      atributos: { 'aria-label': `Preço de ${nome}`, 'data-ao-digitar': 'preco', 'data-ao-mudar': 'preco', 'data-lista': lista, 'data-indice': i }
    })}</div>
    <button type="button" class="botao botao--discreto botao--icone ordens-item__tirar" data-acao="tirar-item" data-lista="${lista}" data-indice="${i}" aria-label="Tirar ${nome}">${icone('fechar')}</button>`;

  const contaDaPeca = ({ quantidade, preco }) => `${quantidade} × ${Dinheiro.formatar(preco)} = ${Dinheiro.formatar(quantidade * preco)}`;

  function seloFaltaComprar(os, peca) {
    const falta = faltaComprar(os, peca);
    return falta > 0 && html`<span>${Componentes.selo(`Falta comprar ${falta}`, 'atencao', 'pacote')}</span>`;
  }

  /* O disponível já desconta o que esta OS reservou quando foi salva. Sem
     devolver essa parte, ela diria que falta a peça que ela mesma guardou. */
  function faltaComprar(os, { produtoId, quantidade }) {
    const salva = os.id && Banco.buscar('ordens', os.id);
    const reservadas = salva ? Calculos.somar(salva.pecas.filter(p => p.produtoId === produtoId).map(p => p.quantidade)) : 0;
    const paraEsta = Math.max(0, Calculos.estoqueDisponivel(produtoId) + reservadas);
    return Math.max(0, quantidade - paraEsta);
  }

  /* No retorno em garantia, tudo começa sem cobrança. */
  const precoInicial = preco => (rascunho.os.garantiaDeId ? 0 : preco);

  function incluirPeca({ id, nome, preco, custo }) {
    const { pecas } = rascunho.os;
    const repetida = pecas.find(peca => peca.produtoId === id);
    if (repetida) repetida.quantidade += 1;
    else pecas.push({ produtoId: id, nome, quantidade: 1, preco: precoInicial(preco), custo });
    rascunho.mudou = true;
  }

  function incluirServico({ id, nome, preco, custo }) {
    const { servicos } = rascunho.os;
    servicos.push({ servicoId: id, nome, preco: precoInicial(preco), custo });
    rascunho.mudou = true;
    /* Nome digitado na hora: falta o valor, então o cursor já vai para ele. */
    if (!id) rascunho.focar = `[data-ao-digitar="preco"][data-lista="servicos"][data-indice="${servicos.length - 1}"]`;
  }

  function mudarPreco(alvo) {
    const { lista, indice } = alvo.dataset;
    const preco = alvo.value.trim() ? Dinheiro.ler(alvo.value) : 0;
    if (preco === null || preco < 0) return;   // no meio da digitação
    rascunho.os[lista][indice].preco = preco;
  }

  function tirarItem({ dataset: { lista, indice } }) {
    const { os } = rascunho;
    os[lista].splice(Number(indice), 1);
    if (!os.pecas.length && !os.servicos.length) os.desconto = 0;
  }

  /* --- Prazo, técnico, garantia e sinal --- */
  const camposDoCombinado = os => html`
    <section class="painel pilha">
      <h2 class="subtitulo">Prazo e garantia</h2>
      <div class="pilha pilha--p">
        ${campo({ nome: 'prazo', rotulo: 'Prazo combinado', tipo: 'data', valor: os.prazo, obrigatorio: 'Informe o prazo combinado com o cliente.', atributos: { 'data-ao-mudar': 'prazo' } })}
        ${Componentes.segmentos({
          acao: 'prazo-em-dias', atual: os.prazo && Datas.diferenca(Datas.hoje(), os.prazo), rotulo: 'Atalhos do prazo',
          opcoes: { 0: 'Hoje', 1: 'Amanhã', 3: '3 dias', 7: '7 dias' }
        })}
      </div>
      ${campo({ nome: 'tecnicoId', rotulo: 'Técnico', tipo: 'escolha', valor: os.tecnicoId, opcoes: opcoesDeTecnico(os.tecnicoId), semEscolha: 'Definir depois' })}
      ${campo({ nome: 'garantiaDias', rotulo: 'Garantia em dias', tipo: 'inteiro', valor: os.garantiaDias, seVazio: 0, ajuda: 'Começa a contar na entrega. Use 0 para não dar garantia.' })}
      ${campo({ nome: 'observacoes', rotulo: 'Observações', tipo: 'texto-longo', valor: os.observacoes, opcional: true, ajuda: 'Aparecem na OS impressa.', atributos: { rows: 2, maxlength: 500 } })}
      ${!os.id && !os.garantiaDeId && camposDoSinal(os)}
    </section>`;

  /* Só na abertura. Depois, o sinal é recebido na tela da OS. */
  function camposDoSinal(os) {
    const { valor, forma, parcelas, recebido } = rascunho.sinal;
    const { fiado, ...formas } = Listas.formas;
    if (Calculos.ordem(os).total <= 0) {
      return html`
        <div class="pilha pilha--p ordens-sinal"><h2 class="subtitulo">Sinal</h2>
          <p class="apoio">Para receber um sinal agora, inclua antes as peças ou a mão de obra.</p></div>`;
    }
    return html`
      <div class="pilha ordens-sinal">
        <h2 class="subtitulo">Sinal <span class="campo__opcional">(opcional)</span></h2>
        ${campoDinheiro({ nome: 'valor', rotulo: 'Valor recebido agora', valor, atributos: { 'data-ao-digitar': 'sinal' } })}
        <div class="campo">
          <span class="campo__rotulo">Forma de pagamento</span>
          ${Componentes.segmentos({ acao: 'forma-do-sinal', atual: forma, opcoes: formas, rotulo: 'Forma de pagamento do sinal' })}
          <p class="campo__erro" data-erro-de="pagamentos" hidden></p>
        </div>
        ${forma === 'credito' && campo({
          nome: 'parcelas', rotulo: 'Parcelas', tipo: 'escolha', valor: parcelas, atributos: { 'data-ao-mudar': 'parcelas-do-sinal' },
          opcoes: Calculos.configuracoes().taxasCredito.map((_, i) => [i + 1, i ? `${i + 1}x` : 'À vista'])
        })}
        ${forma === 'dinheiro' && campoDinheiro({ nome: 'recebido', rotulo: 'Dinheiro recebido', valor: recebido, opcional: true, atributos: { 'data-ao-digitar': 'recebido-do-sinal' } })}
        ${forma === 'dinheiro' && valor > 0 && recebido > valor && html`
          <p class="linha linha--entre"><span>Troco</span><span class="numero-grande">${Dinheiro.formatar(recebido - valor)}</span></p>`}
      </div>`;
  }

  function barraDoTotal(os) {
    const { total, sinal: jaRecebido } = Calculos.ordem(os);
    const sinal = os.id ? jaRecebido : rascunho.sinal.valor;
    return html`
      <div class="barra-fixa">
        <div class="ordens-total">
          <span class="apoio">Total</span>
          <span class="numero-grande">${Dinheiro.formatar(total)}</span>
          ${total > 0 && sinal > 0 && html`<span class="apoio">Sinal de ${Dinheiro.formatar(sinal)}, falta ${Dinheiro.formatar(total - sinal)}</span>`}
        </div>
        <button class="botao botao--principal botao--grande">${os.id ? 'Salvar OS' : 'Abrir OS'}</button>
      </div>`;
  }

  /* --- Salvar --- */

  /* A OS e o sinal entram juntos: se o sinal falhar, a OS também não fica. */
  function salvarFormulario(formulario) {
    /* No clique duplo, o segundo chega antes de a tela mudar. */
    if (rascunho.salvo) return;
    const dados = conferirFormulario(formulario);
    const sinal = sinalParaReceber(dados);
    const ehNova = !dados.id;
    const os = Banco.transacao(() => {
      const salva = Operacoes.salvarOS(dados);
      if (sinal) Operacoes.registrarSinal(salva.id, sinal);
      return salva;
    });
    rascunho.salvo = true;
    App.tudoSalvo();
    App.irPara('ordens', os.id);
    if (ehNova) avisarNovoStatus(os, `OS ${os.numero} aberta`);
    else Componentes.aviso(`OS ${os.numero} salva`);
  }

  /* Junta todos os erros, na ordem da tela, para a pessoa corrigir de uma vez. */
  function conferirFormulario(formulario) {
    const { id, clienteId, checklist, pecas, servicos, desconto, prazo, garantiaDeId } = rascunho.os;
    const erros = clienteId ? {} : { clienteId: 'Escolha o cliente.' };
    let lidos = {};
    try {
      lidos = Componentes.lerFormulario(formulario);
    } catch (erro) {
      if (!erro.erros) throw erro;
      Object.assign(erros, erro.erros);
    }
    if (prazo && prazo !== rascunho.prazoCombinado && prazo < Datas.hoje()) erros.prazo = 'Este dia já passou. Escolha hoje ou outro dia.';
    if (Object.keys(erros).length) throw new ErroDeFormulario(erros);

    const { modelo, marca, defeito, acessorios, tecnicoId, garantiaDias, observacoes } = lidos;
    return {
      ...(id && { id }), clienteId, modelo, marca, imei: limparImei(lidos.imei), defeito, checklist, acessorios,
      pecas, servicos, desconto, prazo, tecnicoId, garantiaDias, observacoes, garantiaDeId
    };
  }

  /* "35 694810 123456 7" → só os números, para a busca encontrar. */
  const limparImei = imei => (/^[\d\s./-]+$/.test(imei) ? Texto.digitos(imei) : imei);

  function sinalParaReceber(dados) {
    const { valor, forma } = rascunho.sinal;
    if (dados.id || Calculos.ordem(dados).total <= 0 || (!valor && !forma)) return null;
    if (!valor) throw new ErroDeRegra('Digite o valor do sinal, ou desmarque a forma de pagamento.', 'valor');
    return { ...rascunho.sinal, recebido: rascunho.sinal.recebido || 0 };
  }

  /* Toda ação daqui mexe no que ainda não foi salvo. */
  const alterar = mudanca => (alvo, evento) => {
    rascunho.mudou = true;
    mudanca(alvo, evento);
  };

  const ACOES_DO_FORMULARIO = {
    salvar: salvarFormulario,
    'tudo-funciona': alterar(() => {
      const { checklist } = rascunho.os;
      Object.keys(Listas.checklist).forEach(item => { checklist[item] ||= 'ok'; });
    }),
    responder: alterar(alvo => { rascunho.os.checklist[alvo.dataset.item] = alvo.value; }),
    preco: alterar(mudarPreco),
    'tirar-item': alterar(tirarItem),
    desconto: alterar(alvo => { rascunho.os.desconto = Math.max(0, Dinheiro.ler(alvo.value) || 0); }),
    prazo: alterar(alvo => { rascunho.os.prazo = alvo.value || null; }),
    'prazo-em-dias': alterar(alvo => { rascunho.os.prazo = Datas.somarDias(Datas.hoje(), Number(alvo.dataset.valor)); }),
    sinal: alterar(alvo => { rascunho.sinal.valor = Dinheiro.ler(alvo.value); }),
    'recebido-do-sinal': alterar(alvo => { rascunho.sinal.recebido = Dinheiro.ler(alvo.value); }),
    'parcelas-do-sinal': alterar(alvo => { rascunho.sinal.parcelas = Number(alvo.value); }),
    /* Tocar de novo na forma escolhida desmarca. */
    'forma-do-sinal': alterar(({ dataset: { valor } }) => {
      const { sinal } = rascunho;
      Object.assign(sinal, { forma: sinal.forma === valor ? null : valor, parcelas: 1, recebido: null });
    })
  };

  /* ======================================================================
     7. Detalhe: ordens/ID
     ====================================================================== */
  function desenharOS(os) {
    return html`
      <div class="pilha pilha--g">
        ${Componentes.voltar(App.endereco('ordens', estado.endereco), 'Ordens de serviço')}
        <div class="ordens-destaque">
          <div class="pilha">${Componentes.etiquetaOS(os)}${valorEmDestaque(os)}</div>
          ${painelDoPasso(os)}
        </div>
        <div class="dois dois--maior">
          <div class="pilha pilha--g">${painelDoAparelho(os)}${painelDosValores(os)}</div>
          <div class="pilha pilha--g">${painelDoChecklist(os)}${painelDoHistorico(os)}</div>
        </div>
      </div>`;
  }

  /* Embaixo da etiqueta, como o preço anotado nela. */
  function valorEmDestaque(os) {
    const { total, sinal, aPagar, aberta } = Calculos.ordem(os);
    if (!total) return null;
    return html`
      <p class="ordens-valor">
        <span class="apoio">${aberta ? 'Falta pagar' : 'Total'}</span>
        <span class="numero-chave">${Dinheiro.formatar(aberta ? aPagar : total)}</span>
        ${aberta && sinal > 0 && html`<span class="apoio">Total de ${Dinheiro.formatar(total)}, com sinal de ${Dinheiro.formatar(sinal)}</span>`}
      </p>`;
  }

  /* --- O que fazer agora --- */
  function painelDoPasso(os) {
    const [titulo, texto] = situacaoDaOS(os);
    const retornos = Banco.listar('ordens', { garantiaDeId: os.id });
    const original = Banco.buscar('ordens', os.garantiaDeId);
    return html`
      <section class="painel pilha">
        <div><h2 class="titulo">${titulo}</h2><p class="apoio">${texto}</p></div>
        ${Calculos.ordemAberta(os) && listaDoQueComprar(os)}
        ${original && Componentes.nota(html`Retorno em garantia da ${linkDaOS(original)}${original.entregueEm && `, entregue em ${Datas.formatar(original.entregueEm)}`}.`)}
        ${retornos.map(retorno => Componentes.nota(html`Voltou em garantia na ${linkDaOS(retorno)}: ${Listas.statusOS[retorno.status].toLowerCase()}.`))}
        <div class="ordens-acoes">${botoesDaOS(os, retornos)}</div>
      </section>`;
  }

  /* [título, explicação] conforme o status. */
  function situacaoDaOS(os) {
    const { total, faltaPecas } = Calculos.ordem(os);
    const { data, observacao } = os.historico.at(-1);
    const desde = Datas.relativa(Datas.dia(data));
    const frases = {
      'recebido': ['Esperando a análise', `Recebida em ${Datas.completa(os.data)}.`],
      'em-analise': ['Em análise', total ? 'O orçamento está pronto para o cliente aprovar.' : 'Inclua as peças e a mão de obra para passar o orçamento.'],
      'aguardando-aprovacao': ['Esperando o cliente aprovar', `Aguardando desde ${Datas.formatar(data)}.`],
      'aguardando-peca': ['Esperando a peça', faltaPecas.length ? `Aguardando desde ${Datas.formatar(data)}.` : 'As peças já estão no estoque. O conserto pode começar.'],
      'em-conserto': ['Em conserto', `Entrou em conserto ${desde}.`],
      'pronto': ['Pronta para entregar', `Ficou pronta ${desde}. Avise o cliente.`],
      'entregue': [`Entregue em ${Datas.formatar(os.entregueEm)}`, textoDaGarantia(os)],
      'cancelado': [`Cancelada em ${Datas.formatar(data)}`, observacao ? `Motivo: ${observacao}` : 'As peças reservadas foram liberadas.']
    };
    return frases[os.status];
  }

  function textoDaGarantia(os) {
    if (!os.garantiaDias) return 'Foi entregue sem garantia.';
    const { garantiaAte, emGarantia } = Calculos.ordem(os);
    return `${emGarantia ? 'Em garantia até' : 'A garantia terminou em'} ${Datas.formatar(garantiaAte)}.`;
  }

  function listaDoQueComprar(os) {
    const faltas = os.pecas.map(peca => [peca, faltaComprar(os, peca)]).filter(([, falta]) => falta > 0);
    return faltas.length > 0 && Componentes.nota(html`
      <p class="forte">Falta comprar</p>
      <ul>${faltas.map(([peca, falta]) => html`
        <li>${falta} × <a class="link" href="${App.endereco('estoque', peca.produtoId)}">${peca.nome}</a></li>`)}</ul>`, 'atencao');
  }

  /* Principal primeiro, comuns depois, e o que cancela por último. */
  function botoesDaOS(os, retornos) {
    const { aberta, aPagar } = Calculos.ordem(os);
    const botao = (acao, nome, texto, classe = '') => html`
      <button type="button" class="botao ${classe}" data-acao="${acao}" data-id="${os.id}">${icone(nome)}${texto}</button>`;
    const impressao = botao('imprimir', 'imprimir', 'Imprimir ou salvar PDF');
    const mensagem = botao('mensagem', 'mensagem', 'Avisar no WhatsApp');
    const cancelar = botao('cancelar', 'desligar', 'Cancelar OS', 'botao--discreto negativo');
    if (os.status === 'entregue') return html`${botoesDaEntregue(os, retornos, botao)}${impressao}${mensagem}${cancelar}`;
    if (!aberta) return html`${botao('escolher-status', 'desfazer', 'Reabrir OS', 'botao--principal')}${impressao}${mensagem}`;
    return html`
      <button type="button" class="botao botao--principal botao--grande" data-acao="avancar" data-id="${os.id}">${PROXIMO_PASSO[os.status].texto}</button>
      ${botao('escolher-status', 'pontos', 'Mudar status')}
      ${aPagar > 0 && botao('receber-sinal', 'dinheiro', 'Receber sinal')}
      <a class="botao" href="${App.endereco('ordens', `${os.id}/editar`)}">${icone('editar')}Editar</a>
      ${impressao}${mensagem}${cancelar}`;
  }

  /* No dia da entrega, o que se usa é o comprovante. Depois, quem volta com o
     aparelho vem pela garantia. */
  function botoesDaEntregue(os, retornos, botao) {
    const podeRetornar = Calculos.ordem(os).emGarantia && !retornos.some(Calculos.ordemAberta);
    const hoje = Datas.dia(os.entregueEm) === Datas.hoje();
    const comprovante = botao('comprovante', 'recibo', 'Ver comprovante', (hoje || !podeRetornar) && 'botao--principal');
    const retorno = podeRetornar && botao('retorno', 'garantia', 'Abrir retorno em garantia', !hoje && 'botao--principal');
    return hoje ? [comprovante, retorno] : [retorno, comprovante];
  }

  /* --- Dados da OS --- */
  function painelDoAparelho(os) {
    const cliente = Banco.buscar('clientes', os.clienteId);
    const dados = [
      ['Cliente', cliente ? html`<a class="link" href="${App.endereco('clientes', cliente.id)}">${cliente.nome}</a>` : 'Não informado'],
      ['WhatsApp', Texto.telefone(cliente?.whatsapp) || 'Não informado'],
      ['Aparelho', nomeDoAparelho(os)],
      ['IMEI', os.imei || 'Não informado'],
      ['Técnico', Banco.nome('equipe', os.tecnicoId, 'A definir')],
      ['Recebida em', Datas.completa(os.data)],
      ['Prazo combinado', Datas.formatar(os.prazo)],
      ['Garantia', os.garantiaDias ? `${Texto.plural(os.garantiaDias, 'dia', 'dias')} após a entrega` : 'Sem garantia']
    ];
    const textos = [['Defeito', os.defeito], ['Acessórios deixados', os.acessorios || 'Nenhum informado'], ['Observações', os.observacoes]];
    const linha = classe => ([rotulo, valor]) => valor && html`<div class="${classe}"><dt>${rotulo}</dt><dd>${valor}</dd></div>`;
    return html`
      <section class="painel pilha">
        <h2 class="titulo">Cliente e aparelho</h2>
        <dl class="ordens-dados">${dados.map(linha(''))}${textos.map(linha('ordens-dados__texto'))}</dl>
      </section>`;
  }

  function painelDosValores(os) {
    if (!os.pecas.length && !os.servicos.length) {
      return html`
        <section class="painel">${Componentes.vazio({
          icone: 'pacote', titulo: 'Sem peças e sem mão de obra', texto: 'O orçamento aparece aqui quando você incluir os valores.',
          botao: Calculos.ordemAberta(os) && { texto: 'Incluir os valores', endereco: App.endereco('ordens', `${os.id}/editar`) }
        })}</section>`;
    }
    const { pecas, maoDeObra, total } = Calculos.ordem(os);
    const linha = ({ nome, detalhe, valor }) => html`
      <li><div class="lista__texto"><span>${nome}</span>${detalhe}</div><span class="valor">${Dinheiro.formatar(valor)}</span></li>`;
    return html`
      <section class="painel pilha">
        <h2 class="titulo">Peças e serviços</h2>
        <ul class="lista">
          ${os.pecas.map(peca => linha({ nome: peca.nome, valor: peca.preco * peca.quantidade, detalhe: detalheDaPeca(os, peca) }))}
          ${os.servicos.map(servico => linha({ nome: servico.nome, valor: servico.preco, detalhe: html`<span class="apoio">Mão de obra</span>` }))}
        </ul>
        <dl class="ficha ordens-totais">
          ${os.desconto > 0 && html`
            <div><dt>Subtotal</dt><dd>${Dinheiro.formatar(pecas + maoDeObra)}</dd></div>
            <div><dt>Desconto</dt><dd>− ${Dinheiro.formatar(os.desconto)}</dd></div>`}
          <div class="ficha__total"><dt>Total</dt><dd>${Dinheiro.formatar(total)}</dd></div>
          ${pagamentosDaOS(os)}
        </dl>
      </section>`;
  }

  const detalheDaPeca = (os, { quantidade, preco, ...peca }) => html`
    <span class="apoio">${quantidade > 1 ? `Peça, ${quantidade} × ${Dinheiro.formatar(preco)}` : 'Peça'}</span>
    ${Calculos.ordemAberta(os) && seloFaltaComprar(os, { ...peca, quantidade })}`;

  /* Aberta: os sinais e o que falta. Entregue: a venda, que tem os pagamentos. */
  function pagamentosDaOS(os) {
    const { aPagar, sinal, aberta } = Calculos.ordem(os);
    if (os.status === 'entregue') {
      const venda = Banco.buscar('vendas', os.vendaId);
      return venda && html`
        <div><dt><a class="link" href="${App.endereco('historico', venda.id)}">Venda ${venda.numero}</a></dt><dd>${Componentes.formasDaVenda(venda.id)}</dd></div>`;
    }
    return aberta && sinal > 0 && html`
      ${Calculos.sinaisDaOrdem(os.id).map(pagamento => html`
        <div data-chave="${pagamento.id}">
          <dt>Sinal em ${Datas.formatar(pagamento.data)}, ${Componentes.nomeDaForma(pagamento)}
            <button type="button" class="link" data-acao="estornar-sinal" data-id="${pagamento.id}">Estornar</button></dt>
          <dd>− ${Dinheiro.formatar(pagamento.valor)}</dd>
        </div>`)}
      <div class="ficha__total"><dt>Falta pagar</dt><dd>${Dinheiro.formatar(aPagar)}</dd></div>`;
  }

  /* O que chegou com defeito vem primeiro: é o que evita discussão na entrega. */
  function painelDoChecklist(os) {
    const respostas = Object.entries(Listas.checklist).map(([item, nome]) => ({ nome, resposta: os.checklist[item] || 'nao-testado' }));
    const respondeu = respostas.some(({ resposta }) => resposta !== 'nao-testado');
    const ordem = ['defeito', 'ok', 'nao-testado'];
    respostas.sort((a, b) => ordem.indexOf(a.resposta) - ordem.indexOf(b.resposta));
    return html`
      <section class="painel pilha">
        <h2 class="titulo">Como o aparelho chegou</h2>
        ${respondeu ? html`
          <ul class="ordens-conferido">
            ${respostas.map(({ nome, resposta }) => html`
              <li class="ordens-conferido__${resposta}"><span>${nome}</span>
                <span>${icone(ICONES_DO_CHECKLIST[resposta])}${Listas.respostasChecklist[resposta]}</span></li>`)}
          </ul>` : html`<p class="apoio">O checklist de entrada não foi preenchido.</p>`}
      </section>`;
  }

  const painelDoHistorico = os => html`
    <section class="painel pilha">
      <h2 class="titulo">Histórico</h2>
      <ol class="ordens-historico">
        ${[...os.historico].reverse().map(({ status, data, observacao }) => html`
          <li><span class="forte">${Listas.statusOS[status]}</span><span class="apoio">${Datas.completa(data)}</span>
            ${observacao && html`<span>${observacao}</span>`}</li>`)}
      </ol>
    </section>`;

  /* ======================================================================
     8. Entregar, receber sinal, estornar e cancelar
     ====================================================================== */

  /* A venda nasce aqui. entregarOS devolve a mesma venda se for chamada de novo. */
  function abrirEntrega(id) {
    const os = Banco.buscar('ordens', id);
    if (!Calculos.ordemAberta(os)) return;
    const { aPagar, total, sinal, faltaPecas } = Calculos.ordem(os);
    if (faltaPecas.length) return avisarFaltaDePeca(os, faltaPecas);
    if (!os.pecas.length && !os.servicos.length) return avisarSemValores(os);

    let pagamentos = [];
    const completos = () => Calculos.completarPagamentos(pagamentos, aPagar);
    const recebeAgora = () => aPagar - Calculos.somar(completos().filter(p => p.forma === 'fiado').map(p => p.valor));
    Componentes.janela({
      titulo: `Entregar OS ${os.numero}`, cancelar: 'Voltar',
      conteudo: () => html`
        <div class="pilha">
          <p>${nomeDoAparelho(os)}, de ${nomeDoCliente(os)}</p>
          <dl class="ficha">
            <div><dt>Total</dt><dd>${Dinheiro.formatar(total)}</dd></div>
            ${sinal > 0 && html`<div><dt>Sinal já recebido</dt><dd>− ${Dinheiro.formatar(sinal)}</dd></div>`}
            <div class="ficha__total"><dt>Falta pagar</dt><dd>${Dinheiro.formatar(aPagar)}</dd></div>
          </dl>
          ${aPagar > 0
            ? Componentes.pagamento({ id: 'ordens-entrega', total: aPagar, pagamentos, temCliente: true, aoMudar: novos => { pagamentos = novos; } })
            : Componentes.nota(total ? 'O sinal já cobriu o valor todo. É só entregar.' : 'Esta OS não tem cobrança. É só entregar.')}
        </div>`,
      botao: () => (recebeAgora() > 0 ? `Receber ${Dinheiro.formatar(recebeAgora())} e entregar` : 'Entregar OS'),
      aoEnviar: () => Operacoes.entregarOS(id, { pagamentos: completos() }),
      depois: venda => avisarNovoStatus(Banco.buscar('ordens', id), `OS ${os.numero} entregue, venda ${venda.numero}`)
    });
  }

  function avisarFaltaDePeca(os, faltas) {
    Componentes.janela({
      titulo: `Falta peça para entregar a OS ${os.numero}`, largura: 'estreita',
      conteudo: html`
        <div class="pilha">
          <p>Dê entrada no estoque e volte para entregar.</p>
          <ul class="lista">${faltas.map(({ produtoId, nome, precisa, tem }) => html`
            <li><span class="lista__texto"><a class="link" href="${App.endereco('estoque', produtoId)}">${nome}</a>
              <span class="apoio">Precisa de ${precisa}, e no estoque há ${tem}</span></span></li>`)}</ul>
        </div>`,
      rodape: html`<button type="button" class="botao" data-acao="fechar-janela">Entendi</button>`
    });
  }

  function avisarSemValores(os) {
    Componentes.janela({
      titulo: `A OS ${os.numero} ainda não tem valores`, largura: 'estreita',
      conteudo: html`<p>Inclua as peças ou a mão de obra antes de entregar. Se não vai cobrar, use o valor zero.</p>`,
      rodape: html`
        <button type="button" class="botao" data-acao="fechar-janela">Voltar</button>
        <a class="botao botao--principal" href="${App.endereco('ordens', `${os.id}/editar`)}">Incluir os valores</a>`
    });
  }

  function receberSinal(id) {
    const os = Banco.buscar('ordens', id);
    const { total, aPagar } = Calculos.ordem(os);
    Dialogos.valor({
      titulo: `Receber sinal da OS ${os.numero}`, rotulo: 'Valor do sinal',
      descricao: `Total de ${Dinheiro.formatar(total)}. Falta pagar ${Dinheiro.formatar(aPagar)}. O sinal é abatido na entrega.`,
      aoConfirmar: sinal => Operacoes.registrarSinal(id, sinal),
      sucesso: ({ valor }) => `Sinal de ${Dinheiro.formatar(valor)} recebido`
    });
  }

  /* Devolver em dinheiro pode pedir mais do que há na gaveta. */
  const ERRO_DA_GAVETA = html`<p class="campo__erro" data-erro-de="valor" hidden></p>`;

  function estornarSinal(pagamentoId) {
    const pagamento = Banco.buscar('pagamentos', pagamentoId);
    Componentes.janela({
      titulo: 'Estornar sinal', largura: 'estreita', perigo: true, botao: 'Estornar sinal', cancelar: 'Voltar',
      conteudo: html`
        <div class="pilha">
          <p>O sinal de <b>${Dinheiro.formatar(pagamento.valor)}</b> (${Componentes.nomeDaForma(pagamento)}) volta para o cliente e deixa de ser abatido desta OS.</p>
          ${ERRO_DA_GAVETA}
          ${campo({ nome: 'motivo', rotulo: 'Motivo', obrigatorio: 'Escreva o motivo do estorno.', atributos: { maxlength: 200 } })}
        </div>`,
      aoEnviar: ({ motivo }) => Operacoes.estornarPagamento(pagamentoId, { motivo }),
      sucesso: 'Sinal estornado'
    });
  }

  /* Depois da entrega já existe uma venda, e é ela que precisa ser desfeita. */
  function abrirCancelamento(id, motivo = '') {
    const os = Banco.buscar('ordens', id);
    if (os.status === 'entregue') {
      Dialogos.cancelarVenda(os.vendaId, { pelaOS: true, depois: () => avisarNovoStatus(Banco.buscar('ordens', id)) });
      return;
    }
    const { sinal } = Calculos.ordem(os);
    const { fiado, ...formas } = Listas.formas;
    Componentes.janela({
      titulo: `Cancelar OS ${os.numero}?`, largura: 'estreita', perigo: true, botao: 'Cancelar OS', cancelar: 'Voltar',
      conteudo: html`
        <div class="pilha">
          <p>${nomeDoAparelho(os)}, de ${nomeDoCliente(os)}.
            ${os.pecas.length > 0 && 'As peças reservadas ficam livres para outra OS.'}</p>
          ${sinal > 0 && html`
            ${Componentes.nota(html`O sinal de <b>${Dinheiro.formatar(sinal)}</b> volta para o cliente.`, 'atencao')}
            ${campo({ nome: 'formaDevolucao', rotulo: 'Como o sinal vai ser devolvido', tipo: 'escolha', opcoes: formas, semEscolha: 'Do mesmo jeito que foi pago' })}
            ${ERRO_DA_GAVETA}`}
          ${campo({ nome: 'motivo', rotulo: 'Motivo', valor: motivo, obrigatorio: 'Escreva o motivo do cancelamento.', atributos: { maxlength: 200, placeholder: 'O cliente não aprovou o orçamento' } })}
        </div>`,
      aoEnviar: dados => mudarStatus(id, 'cancelado', { observacao: dados.motivo, formaDevolucao: dados.formaDevolucao })
    });
  }

  const ACOES_DO_DETALHE = {
    'receber-sinal': alvo => receberSinal(alvo.dataset.id),
    'estornar-sinal': alvo => estornarSinal(alvo.dataset.id),
    cancelar: alvo => abrirCancelamento(alvo.dataset.id),
    imprimir: alvo => Documentos.ordem(alvo.dataset.id),
    comprovante: alvo => Documentos.comprovante(Banco.buscar('ordens', alvo.dataset.id).vendaId),
    mensagem: alvo => Mensagens.abrir({ tipo: Banco.buscar('ordens', alvo.dataset.id).status, ordemId: alvo.dataset.id }),
    retorno: alvo => App.irPara('ordens', 'nova', { garantiaDeId: alvo.dataset.id })
  };

  /* ======================================================================
     9. Ligação com o App
     ====================================================================== */
  const ACOES_DA_LISTA = {
    /* Em "atrasadas" só existe a lista: o quadro fica em outro endereço. */
    'trocar-visao': alvo => {
      estado.visao = alvo.dataset.valor;
      Banco.guardarPreferencia('ordens-visao', estado.visao);
      if (App.secaoAtual().id) App.irPara('ordens');
    },
    'ver-grupo': alvo => App.irPara('ordens', alvo.dataset.endereco, { manterFiltros: true }),
    'ver-todas': () => App.irPara('ordens', null, { visao: 'lista' }),
    'ver-status': alvo => { estado.statusNoCelular = alvo.dataset.valor; },
    buscar: alvo => {
      Object.assign(estado, { busca: alvo.value, pagina: 1 });
      estado.statusNoCelular = statusMaisUrgente();
    },
    filtrar: alvo => Object.assign(estado, { filtros: { ...estado.filtros, [alvo.name]: alvo.value }, pagina: 1 }),
    'limpar-filtros': () => Object.assign(estado, { filtros: {}, pagina: 1 }),
    'limpar-tudo': () => Object.assign(estado, { busca: '', filtros: {}, pagina: 1 }),
    ordenar: alvo => { estado.ordem = Componentes.proximaOrdem(estado.ordem, alvo); },
    pagina: alvo => { estado.pagina = Number(alvo.dataset.pagina); },
    abrir: alvo => App.irPara('ordens', alvo.dataset.id),
    'escolher-status': alvo => escolherStatus(alvo.dataset.id),
    avancar
  };

  const naoEncontrada = () => Componentes.vazio({
    icone: 'ferramenta', titulo: 'OS não encontrada', texto: 'O endereço pode estar errado, ou esta OS foi feita em outro aparelho.',
    botao: { texto: 'Ver as ordens de serviço', endereco: App.endereco('ordens') }
  });

  function tituloDaTela(id) {
    const { tela, os } = lerEndereco(id);
    if (tela === 'formulario') return os ? `Editar OS ${os.numero}` : 'Nova OS';
    return tela === 'detalhe' ? `OS ${os.numero}` : 'Ordens de serviço';
  }

  function entrar(id, opcoes) {
    const { tela, os } = lerEndereco(id);
    if (tela === 'ordens') chegarNaLista(id, opcoes);
    if (tela === 'formulario') abrirRascunho(os, opcoes);
    /* A janela só pode abrir depois que a tela da OS estiver pintada. */
    if (tela === 'detalhe' && opcoes.entregar) queueMicrotask(() => abrirEntrega(os.id));
  }

  function desenhar(id) {
    const { tela, os } = lerEndereco(id);
    if (tela === 'ordens') return desenharOrdens(id);
    if (tela === 'formulario') return desenharFormulario();
    return os ? desenharOS(os) : naoEncontrada();
  }

  /* Roda a cada pintura. "tela" é nova a cada endereço aberto. */
  function depois(tela, id) {
    if (!tela.ouvindo) {
      tela.ouvindo = true;
      prepararTela(tela, id);
    }
    mostrarStatusEscolhido(tela);
    const focar = estado.focarOS ? `.ordens-cartao[data-id="${estado.focarOS}"] a` : rascunho?.focar;
    if (focar) tela.querySelector(focar)?.focus({ preventScroll: true });
    estado.focarOS = null;
    if (rascunho) rascunho.focar = null;
  }

  function prepararTela(tela, id) {
    ouvirArrasto(tela);
    /* Voltando de uma OS, o quadro continua na coluna em que estava. */
    const quadro = tela.querySelector('.ordens-quadro');
    if (quadro) quadro.scrollLeft = estado.rolagem;
    tela.addEventListener('scroll', evento => {
      if (evento.target.classList?.contains('ordens-quadro')) estado.rolagem = evento.target.scrollLeft;
    }, true);
    /* OS nova: já dá para digitar o nome. No celular o teclado cobriria a tela. */
    if (id === 'nova' && usaMouse()) {
      tela.querySelector(rascunho.os.clienteId ? '[name="modelo"]' : '#ordens-cliente input')?.focus({ preventScroll: true });
    }
  }

  /* A tira do celular rola sozinha até o status escolhido, mas só quando ele muda. */
  function mostrarStatusEscolhido(tela) {
    const tira = tela.querySelector('.ordens-tira .segmentos');
    const escolhido = tira?.querySelector('[aria-pressed="true"]');
    if (!escolhido || tela.statusMostrado === estado.statusNoCelular) return;
    tela.statusMostrado = estado.statusNoCelular;
    tira.scrollLeft = escolhido.offsetLeft - (tira.clientWidth - escolhido.offsetWidth) / 2;
  }

  App.registrarSecao('ordens', {
    titulo: tituloDaTela, entrar, desenhar, depois,
    acoes: { ...ACOES_DA_LISTA, ...ACOES_DO_FORMULARIO, ...ACOES_DO_DETALHE }
  });
})();
