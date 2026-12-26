/* ==========================================================================
   Clientes: achar alguém pelo nome ou telefone, ver o que já comprou ou
   consertou, cobrar um fiado e lembrar de quem sumiu.
     #/clientes                    todos
     #/clientes/aniversariantes    #/clientes/devedores    #/clientes/sumidos
     #/clientes/ID                 um cliente
   ========================================================================== */
(() => {
  const { icone, selo } = Componentes;
  const DIAS_PARA_SUMIR = 90;
  const POR_BLOCO = 6;   // compras e consertos no detalhe: cabem os dois sem rolar demais

  /* As partes da lista. A chave é o fim do endereço, e "Todos" não tem um. */
  const PARTES = {
    '': {
      nome: 'Todos', ordem: { campo: 'nome', sentido: 'sobe' },
      listar: () => todosOsClientes().filter(c => c.ativo), desenhar: desenharTodos
    },
    aniversariantes: { nome: 'Aniversariantes', listar: () => Calculos.aniversariantes(), desenhar: desenharAniversariantes },
    /* Inclui os desativados: tirar alguém da lista não pode esconder a dívida. */
    devedores: {
      nome: 'Devedores', ordem: { campo: 'vencimento', sentido: 'sobe' },
      listar: () => todosOsClientes().filter(c => c.emAberto > 0), desenhar: desenharDevedores
    },
    /* Começa por quem sumiu há menos tempo: é quem tem mais chance de voltar. */
    sumidos: {
      nome: `Sem comprar há ${DIAS_PARA_SUMIR} dias`, ordem: { campo: 'ultimaCompra', sentido: 'desce' },
      listar: () => todosOsClientes().filter(c => c.ativo && c.sumiu), desenhar: desenharSumidos
    }
  };
  const ehParte = id => Object.hasOwn(PARTES, id || '');

  /* parte, busca, ordem e pagina são da lista. "paginas" é do detalhe, onde
     compras e consertos têm cada um a sua. */
  const estado = { clienteId: null, paginas: {} };
  const comecarLista = (parte, busca = '') => Object.assign(estado, { parte, busca, ordem: PARTES[parte].ordem, pagina: 1 });

  /* Voltar de um cliente para a lista mantém a busca e a página. Trocar de aba
     começa de novo: quem toca em "Devedores (9)" espera ver os nove. */
  function entrar(id, { busca }) {
    if (ehParte(id)) {
      if (estado.parte !== (id || '') || busca) comecarLista(id || '', busca);
    } else if (estado.clienteId !== id) {
      Object.assign(estado, { clienteId: id, paginas: {} });
    }
  }

  /* ----------------------------------------------------------------------
     Cadastro e números de cada cliente
     ---------------------------------------------------------------------- */

  /* A tela é pintada a cada letra da busca. Refazer as contas de milhares de
     clientes a cada letra travaria a digitação, então o resultado fica guardado
     até algum dado mudar ou o dia virar. */
  let guardado = { validade: null, linhas: [] };
  function todosOsClientes() {
    const validade = `${Banco.alteracoes()} ${Datas.hoje()}`;
    if (guardado.validade !== validade) guardado = { validade, linhas: juntarNumeros() };
    return guardado.linhas;
  }

  function juntarNumeros() {
    const comAparelhoNaLoja = new Set(Banco.listar('ordens', Calculos.ordemAberta).map(os => os.clienteId));
    return Banco.listar('clientes').map(cliente => {
      const numeros = Calculos.cliente(cliente.id);
      const contas = numeros.emAberto > 0 ? contasEmAberto(cliente.id) : [];
      return {
        ...cliente, ...numeros, contas,
        vencimento: contas[0]?.vencimento,
        vencido: contas.length ? totalVencido([cliente]) : 0,
        sumiu: diasParado({ ...cliente, ...numeros }) >= DIAS_PARA_SUMIR && !comAparelhoNaLoja.has(cliente.id)
      };
    });
  }

  /* Conserto entregue conta como compra (a base já faz assim). Quem nunca
     comprou conta desde o cadastro. */
  const diasParado = ({ diasSemComprar, criadoEm }) => diasSemComprar ?? Datas.diferenca(criadoEm, Datas.hoje());

  /* A que vence primeiro vem primeiro. */
  const contasEmAberto = clienteId =>
    Componentes.ordenar(Banco.listar('contas', { tipo: 'receber', status: 'aberta', clienteId }), { campo: 'vencimento', sentido: 'sobe' });

  function totalAReceber(clientes, filtro = () => true) {
    const ids = new Set(clientes.map(c => c.id));
    return Calculos.totalEmAberto('receber', conta => ids.has(conta.clienteId) && filtro(conta));
  }
  const totalVencido = clientes => totalAReceber(clientes, conta => Calculos.conta(conta).vencida);

  /* "maria", "(65) 90000-0101", "65900000101" ou só "0101". */
  function procurar(clientes, busca) {
    const numeros = /^[\d\s().+-]+$/.test(busca) ? Texto.lerTelefone(busca) : null;
    return clientes.filter(({ nome, whatsapp, observacoes }) =>
      (numeros !== null && whatsapp.includes(numeros)) || Texto.contem(`${nome} ${whatsapp} ${observacoes}`, busca));
  }

  /* ----------------------------------------------------------------------
     Lista
     ---------------------------------------------------------------------- */
  function desenharLista(parte) {
    const { listar, desenhar } = PARTES[parte];
    /* A busca em Todos também acha os desativados: é o caminho para reativar. */
    const lista = parte === '' && estado.busca ? todosOsClientes() : listar();
    const encontrados = procurar(lista, estado.busca);
    return html`
      <div class="pilha pilha--g">
        ${Componentes.abas('clientes', parte, nomesDasAbas())}
        <div class="barra">
          ${Componentes.busca({ rotulo: 'Nome, telefone ou observação', valor: estado.busca })}
          <div class="barra__fim">
            <button type="button" class="botao botao--principal" data-acao="cadastrar">${icone('mais')}Cadastrar cliente</button>
          </div>
        </div>
        ${encontrados.length ? desenhar(encontrados) : html`<section class="painel">${ninguem(parte)}</section>`}
      </div>`;
  }

  const nomesDasAbas = () => Object.fromEntries(Object.entries(PARTES).map(([parte, { nome, listar }]) =>
    [parte, `${nome} (${Numeros.inteiro(listar().length)})`]));

  function ninguem(parte) {
    if (estado.busca) return ninguemComEstaBusca(parte);
    const verTodos = { texto: 'Ver todos os clientes', endereco: App.endereco('clientes') };
    return Componentes.vazio({
      '': {
        icone: 'pessoas', titulo: 'Nenhum cliente cadastrado',
        texto: 'Cadastre quem deixa aparelho para conserto ou compra fiado. Com o WhatsApp, você avisa e cobra por aqui.',
        botao: { texto: 'Cadastrar o primeiro cliente', acao: 'cadastrar' }
      },
      aniversariantes: {
        icone: 'bolo', titulo: `Nenhum aniversário em ${mesAtual()}`,
        texto: 'Anote o aniversário no cadastro de cada cliente para lembrar de dar os parabéns.', botao: verTodos
      },
      devedores: {
        icone: 'certo', titulo: 'Ninguém está devendo',
        texto: 'Quem comprar no fiado aparece aqui até pagar tudo.', botao: verTodos
      },
      sumidos: {
        icone: 'certo', titulo: 'Ninguém sumiu',
        texto: `Quem ficar ${DIAS_PARA_SUMIR} dias sem comprar nem consertar nada aparece aqui.`, botao: verTodos
      }
    }[parte]);
  }

  const ninguemComEstaBusca = parte => Componentes.vazio(parte === ''
    ? {
      icone: 'busca', titulo: `Nenhum cliente com "${estado.busca}"`,
      texto: 'Confira o nome ou o telefone. Se for alguém novo, cadastre agora.',
      botao: { texto: 'Cadastrar cliente novo', acao: 'cadastrar' }
    }
    : {
      icone: 'busca', titulo: `Ninguém com "${estado.busca}" nesta lista`,
      texto: 'A pessoa pode estar cadastrada e não fazer parte deste grupo.',
      botao: { texto: 'Procurar em todos os clientes', acao: 'procurar-em-todos' }
    });

  /* ----------------------------------------------------------------------
     Colunas usadas em mais de uma parte
     ---------------------------------------------------------------------- */
  const COLUNAS = {
    cliente: { titulo: 'Cliente', principal: true, ordenar: 'nome', valor: nomeETelefone },
    ultimaCompra: { titulo: 'Última compra', data: true, ordenar: 'ultimaCompra', valor: descreverUltimaCompra },
    compras: { titulo: 'Compras', direita: true, some: true, ordenar: 'compras', valor: c => Numeros.inteiro(c.compras) },
    consertos: { titulo: 'Consertos', direita: true, some: true, ordenar: 'consertos', valor: c => Numeros.inteiro(c.consertos) },
    totalGasto: { titulo: 'Total gasto', direita: true, ordenar: 'totalGasto', valor: c => Dinheiro.formatar(c.totalGasto) }
  };

  /* Quem não tem telefone fica só com o nome, sem linha vazia. */
  function nomeETelefone({ nome, whatsapp, ativo }) {
    const linhas = [whatsapp && Texto.telefone(whatsapp), !ativo && selo('Desativado', 'neutro', 'desligar')].filter(Boolean);
    return html`${nome}${linhas.map(linha => html`<br>${apoio(linha)}`)}`;
  }

  /* Segunda linha de uma célula. */
  const apoio = (texto, tom = '') => html`<span class="apoio clientes-apoio ${tom}">${texto}</span>`;

  function descreverUltimaCompra({ ultimaCompra, criadoEm }) {
    if (!ultimaCompra) return html`nunca comprou<br>${apoio(`cadastro ${Datas.relativa(criadoEm)}`)}`;
    return html`${Datas.relativa(ultimaCompra)}<br>${apoio(Datas.formatar(ultimaCompra))}`;
  }

  /* "venceu há 3 dias", "vence hoje", "vence em 5 dias" */
  const descreverVencimento = dia => `${dia < Datas.hoje() ? 'venceu' : 'vence'} ${Datas.relativa(dia)}`;

  function tabelaComPaginas(clientes, { titulo, colunas }) {
    const paginas = Componentes.paginar(Componentes.ordenar(clientes, estado.ordem), estado.pagina);
    return html`
      <section class="painel painel--justo">
        ${Componentes.tabela({
          titulo, colunas, linhas: paginas.itens, ordem: estado.ordem, classe: 'clientes-tabela',
          endereco: cliente => App.endereco('clientes', cliente.id)
        })}
        ${Componentes.paginacao(paginas)}
      </section>`;
  }

  /* ----------------------------------------------------------------------
     Cada parte da lista
     ---------------------------------------------------------------------- */
  function desenharTodos(clientes) {
    const { cliente, ultimaCompra, compras, consertos, totalGasto } = COLUNAS;
    return tabelaComPaginas(clientes, {
      titulo: 'Clientes',
      colunas: [cliente, ultimaCompra, compras, consertos, totalGasto, { titulo: 'Em aberto', direita: true, ordenar: 'emAberto', valor: dividaDe }]
    });
  }

  /* O zero fica apagado, para o olho cair em quem deve. */
  function dividaDe({ emAberto, vencido, vencimento }) {
    if (!emAberto) return html`<span class="clientes-zero">${Dinheiro.formatar(0)}</span>`;
    const tom = vencido > 0 ? 'negativo' : '';
    return html`<span class="forte ${tom}">${Dinheiro.formatar(emAberto)}</span><br>${apoio(descreverVencimento(vencimento), tom)}`;
  }

  /* Hoje vem separado e no alto: na lista em ordem do mês, quem faz aniversário
     dia 25 ficaria no fim da página, justo no dia de dar os parabéns. */
  function desenharAniversariantes(clientes) {
    const deHoje = clientes.filter(ehHoje);
    const paginas = Componentes.paginar(clientes.filter(c => !ehHoje(c)), estado.pagina);
    return html`
      ${deHoje.length > 0 && html`
        <section class="painel painel--justo">
          <div class="painel__cabeca"><h2 class="titulo com-icone">${icone('bolo')}Aniversário hoje</h2></div>
          <ul class="lista clientes-lista">${deHoje.map(aniversariante)}</ul>
        </section>`}
      ${paginas.total > 0 && html`
        <section class="painel painel--justo">
          <div class="painel__cabeca"><h2 class="titulo">${deHoje.length ? `Outros dias de ${mesAtual()}` : Texto.maiuscula(mesAtual())}</h2></div>
          <ul class="lista clientes-lista">${paginas.itens.map(aniversariante)}</ul>
          ${Componentes.paginacao(paginas)}
        </section>`}`;
  }

  /* O botão aparece no dia e depois dele. Antes, o "feliz aniversário" sairia adiantado. */
  function aniversariante(cliente) {
    const dia = Calculos.aniversarioNesteAno(cliente);
    return html`
      <li class="clientes-aniversario" data-chave="${cliente.id}">
        <span class="clientes-dia"><span class="forte valor">${Datas.curta(dia)}</span>${apoio(Datas.relativa(dia))}</span>
        <a class="lista__texto clientes-registro" href="${App.endereco('clientes', cliente.id)}">
          <span class="link">${cliente.nome}</span>
          ${cliente.whatsapp && apoio(Texto.telefone(cliente.whatsapp))}
        </a>
        ${dia <= Datas.hoje() && botaoDeParabens(cliente)}
      </li>`;
  }

  const ehHoje = cliente => Calculos.aniversarioNesteAno(cliente) === Datas.hoje();
  const mesAtual = () => Datas.nomeDoMes(Datas.hoje()).split(' ')[0];
  const botaoDeParabens = ({ id, nome }) => html`
    <button type="button" class="botao" data-acao="parabens" data-id="${id}" aria-label="Dar parabéns a ${nome}">${icone('mensagem')}Dar parabéns</button>`;

  function desenharDevedores(clientes) {
    const vencido = totalVencido(clientes);
    return html`
      <section class="pilha pilha--p" aria-label="Total a receber">
        <p class="apoio">A receber de ${Texto.plural(clientes.length, 'cliente', 'clientes')}</p>
        <p class="numero-chave">${Dinheiro.formatar(totalAReceber(clientes))}</p>
        ${vencido > 0
          ? html`<p class="com-icone negativo">${icone('urgente')}${Dinheiro.formatar(vencido)} já vencidos</p>`
          : html`<p class="com-icone positivo">${icone('certo')}Nada vencido</p>`}
      </section>
      ${tabelaComPaginas(clientes, {
        titulo: 'Clientes que devem',
        colunas: [
          COLUNAS.cliente,
          { titulo: 'Vencimento', data: true, ordenar: 'vencimento', valor: vencimentoDe },
          { titulo: 'Vencido', direita: true, some: true, ordenar: 'vencido', valor: vencidoDe },
          { titulo: 'Em aberto', direita: true, ordenar: 'emAberto', valor: c => html`<span class="forte">${Dinheiro.formatar(c.emAberto)}</span>` },
          { acoes: true, valor: acoesDoDevedor }
        ]
      })}`;
  }

  /* Com várias contas, vale a que vence primeiro. */
  const vencimentoDe = ({ vencimento, vencido }) =>
    html`${Datas.formatar(vencimento)}<br>${apoio(descreverVencimento(vencimento), vencido > 0 && 'negativo')}`;

  const vencidoDe = ({ vencido }) => html`<span class="${vencido > 0 ? 'negativo' : 'clientes-zero'}">${Dinheiro.formatar(vencido)}</span>`;

  /* Com mais de uma conta, é no detalhe que se escolhe qual receber ou cobrar. */
  function acoesDoDevedor({ id, nome, contas }) {
    if (contas.length === 1) return acoesDaConta(contas[0], nome);
    return html`<a class="botao" href="${App.endereco('clientes', id)}">Ver ${Texto.plural(contas.length, 'conta', 'contas')}</a>`;
  }

  const acoesDaConta = (conta, nome) => html`
    <button type="button" class="botao" data-acao="receber" data-id="${conta.id}" aria-label="Receber de ${nome}: ${conta.descricao}">${icone('dinheiro')}Receber</button>
    <button type="button" class="botao" data-acao="cobrar" data-id="${conta.id}" aria-label="Cobrar ${nome}: ${conta.descricao}">${icone('mensagem')}Cobrar</button>`;

  function desenharSumidos(clientes) {
    const { cliente, ultimaCompra, compras, consertos, totalGasto } = COLUNAS;
    return html`
      <p class="apoio clientes-regra">Vale a última compra ou o último conserto entregue. Quem nunca comprou conta desde o cadastro. Quem está com aparelho na loja fica de fora.</p>
      ${tabelaComPaginas(clientes, { titulo: 'Clientes que sumiram', colunas: [cliente, ultimaCompra, compras, consertos, totalGasto] })}`;
  }

  /* ----------------------------------------------------------------------
     Detalhe: #/clientes/ID
     ---------------------------------------------------------------------- */
  function desenharCliente(id) {
    const cliente = Banco.buscar('clientes', id);
    if (!cliente) return naoEncontrado();
    const contas = contasEmAberto(id);
    const compras = Banco.listar('vendas', v => v.clienteId === id && !v.ordemId).reverse();
    const consertos = Banco.listar('ordens', { clienteId: id }).reverse();
    return html`
      <div class="pilha pilha--g">
        ${Componentes.voltar(App.endereco('clientes', estado.parte), estado.parte ? PARTES[estado.parte].nome : 'Clientes')}
        <section class="painel">
          <div class="painel__cabeca">
            <h2 class="titulo clientes-nome">${cliente.nome}</h2>
            <div class="linha">${acoesDoCliente(cliente)}</div>
          </div>
          <div class="pilha">
            ${!cliente.ativo && Componentes.nota('Cadastro desativado: não aparece na lista nem na hora de vender. O histórico continua aqui.', 'atencao')}
            ${dadosDoCliente(cliente)}
            ${numerosDoCliente(cliente, { compras, consertos, contas })}
          </div>
        </section>
        ${contas.length > 0 && tabelaDeContas(contas, cliente)}
        ${historico(compras, consertos)}
      </div>`;
  }

  const naoEncontrado = () => Componentes.vazio({
    icone: 'pessoa', titulo: 'Cliente não encontrado', texto: 'O cadastro pode ter sido apagado, ou o endereço está incompleto.',
    botao: { texto: 'Ver todos os clientes', endereco: App.endereco('clientes') }
  });

  function acoesDoCliente({ id, ativo }) {
    const botao = (acao, texto, nomeDoIcone, classe = '') =>
      html`<button type="button" class="botao ${classe}" data-acao="${acao}" data-id="${id}">${icone(nomeDoIcone)}${texto}</button>`;
    if (!ativo) return html`${botao('reativar', 'Reativar cadastro', 'desfazer', 'botao--principal')}${botao('editar', 'Editar', 'editar')}`;
    return html`
      ${botao('nova-venda', 'Nova venda', 'mais', 'botao--principal')}
      ${botao('nova-os', 'Nova OS', 'mais')}
      ${botao('editar', 'Editar', 'editar')}
      ${botao('excluir', 'Excluir cliente', 'lixeira', 'botao--discreto negativo')}`;
  }

  /* Só entra o que foi preenchido. */
  function dadosDoCliente(cliente) {
    const { whatsapp, aniversario, observacoes } = cliente;
    if (!whatsapp && !aniversario && !observacoes) return null;
    return html`
      <dl class="clientes-dados">
        ${whatsapp && html`<div><dt class="apoio">WhatsApp</dt><dd class="valor">${Texto.telefone(whatsapp)}</dd></div>`}
        ${aniversario && html`
          <div><dt class="apoio">Aniversário</dt>
            <dd class="linha">${Datas.curta(`2024-${aniversario}`)}${ehHoje(cliente) && html`${selo('Hoje', 'positivo', 'bolo')}${botaoDeParabens(cliente)}`}</dd></div>`}
        ${observacoes && html`<div class="clientes-observacoes"><dt class="apoio">Observações</dt><dd>${observacoes}</dd></div>`}
      </dl>`;
  }

  function numerosDoCliente(cliente, { compras, consertos, contas }) {
    const numeros = Calculos.cliente(cliente.id);
    const vencido = totalVencido([cliente]);
    const item = (rotulo, valor, nota, tom = '') => html`
      <div class="faixa__item">
        <span class="faixa__rotulo">${rotulo}</span>
        <span class="faixa__valor ${tom}">${valor}</span>
        ${nota && html`<span class="faixa__nota ${tom}">${nota}</span>`}
      </div>`;
    /* As canceladas aparecem no histórico, mas não entram na conta. */
    const canceladas = (lista, contadas) => lista.length > contadas && `mais ${Texto.plural(lista.length - contadas, 'cancelada', 'canceladas')}`;
    return html`
      <div class="faixa">
        ${item('Compras', Numeros.inteiro(numeros.compras), canceladas(compras, numeros.compras))}
        ${item('Consertos', Numeros.inteiro(numeros.consertos), canceladas(consertos, numeros.consertos))}
        ${item('Total gasto', Dinheiro.formatar(numeros.totalGasto))}
        ${numeros.ultimaCompra
          ? item('Última compra', Texto.maiuscula(Datas.relativa(numeros.ultimaCompra)), Datas.formatar(numeros.ultimaCompra))
          : item('Última compra', 'Nenhuma')}
        ${item('Em aberto', Dinheiro.formatar(numeros.emAberto), contas.length > 0 && (vencido > 0
          ? `${Dinheiro.formatar(vencido)} vencidos` : Texto.maiuscula(descreverVencimento(contas[0].vencimento))), vencido > 0 && 'negativo')}
      </div>`;
  }

  function tabelaDeContas(contas, { nome }) {
    return html`
      <section class="painel painel--justo">
        <div class="painel__cabeca"><h2 class="titulo">Contas em aberto</h2></div>
        ${Componentes.tabela({
          titulo: 'Contas em aberto', linhas: contas, classe: 'clientes-tabela', endereco: conta => App.endereco('financeiro', conta.id),
          colunas: [
            { titulo: 'Conta', valor: c => c.descricao, principal: true },
            { titulo: 'Vencimento', valor: c => html`${Datas.formatar(c.vencimento)}<br>${apoio(descreverVencimento(c.vencimento), Calculos.conta(c).vencida && 'negativo')}` },
            { titulo: 'Situação', valor: c => Componentes.seloConta(c) },
            { titulo: 'Falta receber', direita: true, valor: faltaReceber },
            { acoes: true, valor: c => acoesDaConta(c, nome) }
          ]
        })}
      </section>`;
  }

  const faltaReceber = conta => html`
    <span class="forte">${Dinheiro.formatar(Calculos.conta(conta).aberto)}</span>${conta.valorPago > 0 && html`<br>${apoio(`de ${Dinheiro.formatar(conta.valor)}`)}`}`;

  /* Só aparece o que existe: quem nunca consertou nada não vê um quadro vazio. */
  function historico(compras, consertos) {
    if (!compras.length && !consertos.length) {
      return html`<section class="painel">${Componentes.vazio({
        icone: 'historico', titulo: 'Ainda sem histórico', texto: 'As compras e os consertos desta pessoa aparecem aqui.'
      })}</section>`;
    }
    return html`
      <div class="${compras.length && consertos.length ? 'dois' : 'pilha'}">
        ${bloco('compras', 'Compras', compras, compra)}
        ${bloco('consertos', 'Consertos', consertos, conserto)}
      </div>`;
  }

  /* data-bloco diz à ação "pagina" qual das duas listas virou a página. */
  function bloco(nome, titulo, registros, desenharLinha) {
    if (!registros.length) return null;
    const paginas = Componentes.paginar(registros, estado.paginas[nome], POR_BLOCO);
    return html`
      <section class="painel painel--justo" data-bloco="${nome}">
        <div class="painel__cabeca"><h2 class="titulo">${titulo}</h2></div>
        <ul class="lista clientes-lista">${paginas.itens.map(desenharLinha)}</ul>
        ${Componentes.paginacao(paginas)}
      </section>`;
  }

  const compra = venda => linhaDoHistorico({
    id: venda.id, endereco: App.endereco('historico', venda.id),
    titulo: Calculos.itensDaVenda(venda.id).map(i => (i.quantidade > 1 ? `${i.quantidade} × ${i.nome}` : i.nome)).join(', '),
    detalhe: `Venda ${venda.numero}, ${Datas.formatar(venda.data)}`,
    situacao: venda.status === 'cancelada' && Componentes.seloVenda(venda),
    valor: venda.total, cancelado: venda.status === 'cancelada'
  });

  const conserto = os => linhaDoHistorico({
    id: os.id, endereco: App.endereco('ordens', os.id),
    titulo: `${os.modelo}: ${os.defeito}`,
    detalhe: `OS ${os.numero}, ${Datas.formatar(os.data)}`,
    situacao: Componentes.seloOS(os.status),
    valor: Calculos.ordem(os).total, cancelado: os.status === 'cancelado'
  });

  const linhaDoHistorico = ({ id, endereco, titulo, detalhe, situacao, valor, cancelado }) => html`
    <li data-chave="${id}">
      <a class="lista__texto clientes-registro" href="${endereco}">
        <span class="link clientes-resumo">${titulo}</span>
        <span class="apoio">${detalhe}</span>
      </a>
      <span class="lista__fim clientes-fim">
        <span class="valor ${cancelado && 'riscado'}">${Dinheiro.formatar(valor)}</span>${situacao}
      </span>
    </li>`;

  /* ----------------------------------------------------------------------
     Ações
     ---------------------------------------------------------------------- */

  /* Com o telefone repetido, "depois" recebe o cliente que já existia: nos dois
     casos a pessoa termina na tela dele. */
  function cadastrar() {
    Dialogos.cliente({ texto: comecoDoCadastro(estado.busca), depois: cliente => App.irPara('clientes', cliente.id) });
  }

  /* O que foi digitado na busca já começa o cadastro. Um pedaço de telefone
     ("0101") não serve nem como nome nem como número. */
  const comecoDoCadastro = busca => (/[a-z]/.test(Texto.normalizar(busca)) || Texto.digitos(busca).length >= 10 ? busca : '');

  async function excluir(alvo) {
    const cliente = Banco.buscar('clientes', alvo.dataset.id);
    /* Quem decide entre apagar e desativar é o Banco. */
    const vaiDesativar = Banco.ensaiar(() => Banco.excluir('clientes', cliente.id)) === 'desativado';
    if (!await Componentes.confirmar(vaiDesativar ? avisoDeDesativar(cliente) : avisoDeApagar(cliente))) return;
    /* Desativado continua aberto na tela, com o botão de reativar à vista. */
    const resultado = Banco.excluir('clientes', cliente.id);
    if (resultado === 'excluido') App.irPara('clientes', estado.parte);
    Componentes.aviso(`${cliente.nome}: cadastro ${resultado === 'excluido' ? 'excluído' : 'desativado'}`);
  }

  const avisoDeApagar = ({ nome }) => ({
    titulo: `Excluir ${nome}?`, texto: 'O cadastro será apagado e não dá para recuperar depois.', botao: 'Excluir cliente'
  });

  function avisoDeDesativar({ id, nome }) {
    const divida = Calculos.saldoCliente(id);
    return {
      titulo: `Desativar ${nome}?`, botao: 'Desativar cliente',
      texto: html`
        <p>Este cliente já tem histórico na loja, então o cadastro não é apagado. Ele sai da lista e da hora de vender, e as vendas e OS antigas continuam com o nome.</p>
        <p>Você pode reativar quando quiser.</p>
        ${divida > 0 && Componentes.nota(html`Ainda deve <b>${Dinheiro.formatar(divida)}</b>. A dívida continua em Devedores até ser paga.`, 'atencao')}`
    };
  }

  function reativar(alvo) {
    const { nome } = Banco.salvar('clientes', { id: alvo.dataset.id, ativo: true });
    Componentes.aviso(`${nome}: cadastro reativado`);
  }

  function trocarPagina(alvo) {
    const { bloco: nome } = alvo.closest('[data-bloco]')?.dataset || {};
    const pagina = Number(alvo.dataset.pagina);
    if (nome) estado.paginas = { ...estado.paginas, [nome]: pagina };
    else estado.pagina = pagina;
  }

  /* ---------------------------------------------------------------------- */
  comecarLista('');
  App.registrarSecao('clientes', {
    titulo: id => (ehParte(id) ? 'Clientes' : 'Cliente'),
    entrar,
    desenhar: id => (ehParte(id) ? desenharLista(id || '') : desenharCliente(id)),
    acoes: {
      cadastrar, excluir, reativar,
      editar: alvo => Dialogos.cliente({ id: alvo.dataset.id }),
      'nova-venda': alvo => App.irPara('venda', null, { clienteId: alvo.dataset.id }),
      'nova-os': alvo => App.irPara('ordens', 'nova', { clienteId: alvo.dataset.id }),
      receber: alvo => Dialogos.baixarConta(alvo.dataset.id),
      cobrar: alvo => Mensagens.abrir({ tipo: 'cobranca', contaId: alvo.dataset.id }),
      parabens: alvo => Mensagens.abrir({ tipo: 'aniversario', clienteId: alvo.dataset.id }),
      'procurar-em-todos': () => App.irPara('clientes', null, { busca: estado.busca }),
      buscar: alvo => Object.assign(estado, { busca: alvo.value, pagina: 1 }),
      ordenar: alvo => Object.assign(estado, { ordem: Componentes.proximaOrdem(estado.ordem, alvo), pagina: 1 }),
      pagina: trocarPagina
    }
  });
})();
