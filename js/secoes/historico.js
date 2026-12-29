/* ==========================================================================
   Histórico de vendas
     #/historico      a lista: achar uma venda, conferir o dia
     #/historico/ID   uma venda: ver, reimprimir o comprovante, cancelar
   ========================================================================== */
(() => {
  const { campo, icone } = Componentes;

  /* O que a pessoa escolheu na lista. clienteId vem da tela de Clientes. */
  const estado = {};
  const comecarDoZero = (clienteId = null) => Object.assign(estado, {
    busca: '', filtros: {}, clienteId, ordem: { campo: 'data', sentido: 'desce' }, pagina: 1, periodoDaPagina: ''
  });

  /* Toda mudança na busca, nos filtros ou na ordem volta para a primeira página. */
  const mudar = novidades => Object.assign(estado, { pagina: 1, ...novidades });

  const cancelada = venda => venda.status === 'cancelada';

  /* Cada forma no meio de uma frase: "R$ 57,00 no Pix e R$ 60,00 em dinheiro". */
  const NA_FORMA = { pix: 'no Pix', dinheiro: 'em dinheiro', debito: 'no débito', credito: 'no crédito', fiado: 'no fiado' };
  const emLista = new Intl.ListFormat('pt-BR');

  function descreverPorForma(pagamentos) {
    const somas = new Map();
    pagamentos.forEach(({ forma, valor }) => somas.set(forma, (somas.get(forma) || 0) + valor));
    return emLista.format([...somas].map(([forma, valor]) => `${Dinheiro.formatar(valor)} ${NA_FORMA[forma]}`));
  }

  /* ----------------------------------------------------------------------
     Achar as vendas
     ---------------------------------------------------------------------- */

  /* O texto em que a busca procura, sem acentos, de cada venda. Montar isto a
     cada letra digitada ficaria lento com milhares de vendas. Por isso fica
     guardado, e só é refeito quando algum registro muda. */
  let textos = new Map();
  let validadeDosTextos = -1;

  function textosDasVendas() {
    if (validadeDosTextos !== Banco.alteracoes()) {
      validadeDosTextos = Banco.alteracoes();
      textos = new Map(Banco.listar('vendas').map(venda => [venda.id, Texto.normalizar(textoDaVenda(venda))]));
    }
    return textos;
  }

  const textoDaVenda = venda => [
    `Venda ${venda.numero}`,
    venda.ordemId && `OS ${Banco.buscar('ordens', venda.ordemId).numero}`,
    Banco.nome('clientes', venda.clienteId, ''),
    Banco.nome('equipe', venda.vendedorId, ''),
    ...Calculos.itensDaVenda(venda.id).map(item => item.nome)
  ].join(' ');

  const palavrasDaBusca = () => Texto.normalizar(estado.busca).split(/\s+/).filter(Boolean);

  /* Concluídas e canceladas, da mais recente para a mais antiga. Uma venda entra
     no filtro "Pix" se teve algum pagamento em Pix, e em "Capinhas" se levou
     alguma. Sem inicio e fim, procura em todas as datas. */
  function acharVendas({ inicio, fim }) {
    const { vendedorId, categoria, forma, status } = estado.filtros;
    const palavras = palavrasDaBusca();
    const texto = textosDasVendas();
    const noPeriodo = dia => !inicio || (dia >= inicio && dia <= fim);
    const doVendedor = venda => (vendedorId === 'nenhum' ? !venda.vendedorId : venda.vendedorId === vendedorId);

    return Banco.listar('vendas', venda =>
      noPeriodo(Datas.dia(venda.data)) &&
      (!estado.clienteId || venda.clienteId === estado.clienteId) &&
      (!status || venda.status === status) &&
      (!vendedorId || doVendedor(venda)) &&
      (!categoria || Calculos.itensDaVenda(venda.id).some(item => item.categoria === categoria)) &&
      (!forma || Calculos.pagamentosDaVenda(venda.id).some(pagamento => pagamento.forma === forma)) &&
      palavras.every(palavra => texto.get(venda.id).includes(palavra))).reverse();
  }

  /* O período do sistema. As vendas de um cliente aparecem em qualquer data. */
  const periodoDaLista = () => (estado.clienteId ? {} : App.periodo());

  /* ----------------------------------------------------------------------
     Lista
     ---------------------------------------------------------------------- */
  function desenharLista() {
    if (!Banco.listar('vendas').length) return semVendas();
    const vendas = acharVendas(periodoDaLista());
    return html`
      <div class="pilha pilha--g">
        ${estado.clienteId ? filtroDoCliente() : Componentes.seletorPeriodo()}
        <div class="barra historico-barra">
          ${Componentes.busca({ rotulo: 'Número, cliente, produto, vendedor ou OS', valor: estado.busca })}
          ${Componentes.filtros({ valores: estado.filtros, campos: camposDosFiltros() })}
        </div>
        ${totais(vendas)}
        ${tabelaDeVendas(vendas)}
      </div>`;
  }

  const semVendas = () => Componentes.vazio({
    icone: 'recibo', titulo: 'Nenhuma venda ainda', texto: 'Cada venda finalizada aparece aqui, com itens, pagamento e lucro.',
    botao: { texto: 'Fazer uma venda', endereco: App.endereco('venda') }
  });

  const filtroDoCliente = () => html`
    <div class="historico-cliente">
      <p class="com-icone">${icone('pessoa')}<span>Vendas de <b>${Banco.nome('clientes', estado.clienteId)}</b> em todas as datas</span></p>
      <button type="button" class="botao" data-acao="tirar-cliente">${icone('fechar')}Tirar este filtro</button>
    </div>`;

  const camposDosFiltros = () => [
    { nome: 'vendedorId', rotulo: 'Vendedor', todos: 'Todos os vendedores', opcoes: opcoesDeVendedor() },
    { nome: 'categoria', rotulo: 'Categoria', todos: 'Todas as categorias', opcoes: Listas.categoriasDeVenda },
    { nome: 'forma', rotulo: 'Forma de pagamento', todos: 'Todas as formas', opcoes: Listas.formas },
    { nome: 'status', rotulo: 'Situação', todos: 'Todas as situações', opcoes: { concluida: 'Concluídas', cancelada: 'Canceladas' } }
  ];

  /* Quem já vendeu, mesmo que não esteja mais na equipe. */
  function opcoesDeVendedor() {
    const comVendas = new Set(Banco.listar('vendas').map(venda => venda.vendedorId));
    const pessoas = Banco.listar('equipe', pessoa => comVendas.has(pessoa.id));
    return [...pessoas.map(({ id, nome }) => [id, nome]), ['nenhum', 'Sem vendedor']];
  }

  /* As contas vêm de Calculos, com os mesmos filtros da Visão geral e dos
     Relatórios. Por isso os três mostram sempre o mesmo valor. */
  function totais(vendas) {
    const { vendedorId, categoria, forma } = estado.filtros;
    const periodo = periodoDaLista();
    const resumo = Calculos.resumo({ ...periodo, vendedorId, categoria, forma, vendaIds: new Set(vendas.map(venda => venda.id)) });
    const item = (rotulo, valor) => html`
      <div class="faixa__item"><span class="faixa__rotulo">${rotulo}</span><span class="faixa__valor">${valor}</span></div>`;
    return html`
      <section class="historico-totais" aria-label="Totais das vendas encontradas">
        <div class="pilha pilha--p">
          <p class="apoio">Faturamento ${periodo.inicio ? `de ${Calculos.descreverPeriodo(periodo)}` : 'em todas as datas'}</p>
          <p class="numero-chave">${Dinheiro.formatar(resumo.faturamento)}</p>
        </div>
        <div class="faixa">
          ${item('Vendas', Numeros.inteiro(resumo.vendas))}
          ${item('Ticket médio', Dinheiro.formatar(resumo.ticket))}
          ${item('Lucro', Dinheiro.formatar(resumo.lucro))}
        </div>
        ${explicarTotais(vendas, resumo)}
      </section>`;
  }

  /* Por que o faturamento pode ser menor que a soma da coluna Total. */
  function explicarTotais(vendas, { faturamento }) {
    const soma = lista => Calculos.somar(lista.map(venda => venda.total));
    const canceladas = vendas.filter(cancelada);
    const contaSoUmaParte = faturamento !== soma(vendas) - soma(canceladas);
    return html`
      ${contaSoUmaParte && html`<p class="apoio">Soma só a parte ${parteFiltrada()} de cada venda. Na lista, o total é o da venda inteira.</p>`}
      ${canceladas.length > 0 && html`
        <p class="apoio">Fora da conta: ${Texto.plural(canceladas.length, 'venda cancelada', 'vendas canceladas')}, no valor de ${Dinheiro.formatar(soma(canceladas))}.</p>`}`;
  }

  /* "de Capinhas no Pix" */
  function parteFiltrada() {
    const { categoria, forma } = estado.filtros;
    return [categoria && `de ${Listas.categoriasDeVenda[categoria]}`, NA_FORMA[forma]].filter(Boolean).join(' ');
  }

  function tabelaDeVendas(vendas) {
    const paginas = Componentes.paginar(Componentes.ordenar(vendas, estado.ordem, {
      /* Comparar números é bem mais rápido do que comparar textos. */
      data: venda => Number(Texto.digitos(venda.data)),
      cliente: venda => Banco.nome('clientes', venda.clienteId, ''),
      vendedor: venda => Banco.nome('equipe', venda.vendedorId, '')
    }), paginaAtual());
    return html`
      <section class="painel painel--justo historico-lista" aria-label="Vendas encontradas">
        ${vendas.length ? Componentes.tabela({
          titulo: 'Vendas encontradas', ordem: estado.ordem, linhas: paginas.itens,
          endereco: venda => App.endereco('historico', venda.id), colunas: COLUNAS
        }) : nadaEncontrado()}
        ${Componentes.paginacao(paginas)}
      </section>`;
  }

  /* A cancelada continua na lista, riscada, porque o registro não se apaga. */
  const riscar = (venda, texto) => (cancelada(venda) ? html`<span class="riscado">${texto}</span>` : texto);

  /* O traço preenche a célula da tabela. No celular ele só ocuparia lugar. */
  const SEM_CLIENTE = html`<span class="historico-sem-cliente">—</span>`;

  const COLUNAS = [
    { titulo: 'Venda', principal: true, valor: venda => html`Venda ${venda.numero}${cancelada(venda) && html`<br>${Componentes.seloVenda(venda)}`}` },
    { titulo: 'Data', ordenar: 'data', data: true, valor: venda => html`<span class="valor">${Datas.completa(venda.data)}</span>` },
    { titulo: 'Cliente', ordenar: 'cliente', valor: venda => (venda.clienteId ? Banco.nome('clientes', venda.clienteId) : SEM_CLIENTE) },
    { titulo: 'Itens', valor: resumoDosItens },
    { titulo: 'Pagamento', some: true, valor: venda => Componentes.formasDaVenda(venda.id) },
    { titulo: 'Vendedor', ordenar: 'vendedor', some: true, valor: venda => Banco.nome('equipe', venda.vendedorId) },
    { titulo: 'Total', ordenar: 'total', direita: true, valor: venda => Dinheiro.formatar(venda.total) }
  ].map(coluna => ({ ...coluna, valor: venda => riscar(venda, coluna.valor(venda)) }));

  /* "Película 3D iPhone 11 e mais 2 itens". O item procurado vem na frente:
     senão, buscar "película" traria linhas que só mostram a capinha. */
  function resumoDosItens(venda) {
    const itens = Calculos.itensDaVenda(venda.id);
    const { nome, quantidade } = itens.find(foiProcurado) || itens[0];
    const outros = itens.length - 1;
    return [
      venda.ordemId && `OS ${Banco.buscar('ordens', venda.ordemId).numero}: `,
      quantidade > 1 && `${quantidade} × `,
      nome,
      /* O espaço que não quebra evita uma linha só com a palavra "item". */
      outros > 0 && ` e mais ${Texto.plural(outros, 'item', 'itens').replace(' ', '\u00a0')}`
    ];
  }

  const foiProcurado = item => item.categoria === estado.filtros.categoria ||
    palavrasDaBusca().some(palavra => Texto.normalizar(item.nome).includes(palavra));

  /* Quem muda o período é o App, sem passar pelas ações daqui. A página 3 de
     "Este mês" não serve para "Hoje", então cada página lembra o seu período. */
  const periodoEmTexto = () => Calculos.descreverPeriodo(App.periodo());
  const paginaAtual = () => (estado.periodoDaPagina === periodoEmTexto() ? estado.pagina : 1);

  function mudarDePagina(alvo) {
    Object.assign(estado, { pagina: Number(alvo.dataset.pagina), periodoDaPagina: periodoEmTexto() });
  }

  /* Diz o que fazer agora. A busca vale só para o período escolhido, e quem
     procura um recibo antigo pode não perceber isso. */
  function nadaEncontrado() {
    const outrasDatas = acharVendas({}).length;
    if (outrasDatas) {
      return Componentes.vazio({
        icone: 'calendario', titulo: 'Nenhuma venda neste período',
        texto: `${filtrou() ? 'Com esta busca, há' : 'Há'} ${Texto.plural(outrasDatas, 'venda', 'vendas')} em outras datas.`,
        botao: { texto: 'Ver em todas as datas', acao: 'todas-as-datas' }
      });
    }
    if (filtrou()) {
      return Componentes.vazio({
        icone: 'busca', titulo: 'Nenhuma venda encontrada', texto: 'Confira o que foi digitado ou tire algum filtro.',
        botao: { texto: 'Limpar busca e filtros', acao: 'limpar-tudo' }
      });
    }
    return Componentes.vazio({
      icone: 'recibo', titulo: 'Este cliente ainda não comprou', texto: 'As vendas para ele aparecem aqui.',
      botao: { texto: 'Vender para este cliente', acao: 'vender-ao-cliente' }
    });
  }

  const filtrou = () => palavrasDaBusca().length > 0 || Object.values(estado.filtros).some(Boolean);

  /* Da venda mais antiga até hoje. */
  function abrirTodasAsDatas() {
    const dias = acharVendas({}).map(venda => Datas.dia(venda.data)).sort();
    App.definirPeriodo('personalizado', dias[0], Datas.hoje());
  }

  /* ----------------------------------------------------------------------
     Detalhe: #/historico/ID
     ---------------------------------------------------------------------- */
  function desenharVenda(id) {
    const venda = Banco.buscar('vendas', id);
    if (!venda) return naoEncontrada();
    return html`
      <div class="pilha pilha--g">
        ${Componentes.voltar(App.endereco('historico'), 'Histórico de vendas')}
        ${cancelada(venda) && notaDoCancelamento(venda)}
        ${cabecalho(venda)}
        <div class="dois dois--maior">
          <div class="pilha pilha--g">
            ${painelDosItens(venda)}
            ${painelDosPagamentos(venda)}
          </div>
          ${painelDoResumo(venda)}
        </div>
      </div>`;
  }

  const naoEncontrada = () => Componentes.vazio({
    icone: 'recibo', titulo: 'Venda não encontrada', texto: 'O endereço pode estar errado, ou esta venda foi feita em outro aparelho.',
    botao: { texto: 'Ver o histórico de vendas', endereco: App.endereco('historico') }
  });

  function notaDoCancelamento(venda) {
    const devolucoes = Calculos.devolucoesDaVenda(venda.id);
    const temProduto = Calculos.itensDaVenda(venda.id).some(item => item.produtoId);
    return Componentes.nota(html`
      <p class="forte">Cancelada em ${Datas.completa(venda.canceladaEm)}</p>
      <p>Motivo: ${venda.motivoCancelamento}</p>
      <p>${devolucoes.length ? `Devolvido ao cliente: ${descreverPorForma(devolucoes)}.` : 'Não houve valor para devolver.'}
        ${temProduto && 'Os produtos voltaram ao estoque.'}
        ${venda.ordemId && `A OS ${Banco.buscar('ordens', venda.ordemId).numero} voltou para Pronto.`}</p>`, 'negativo');
  }

  function cabecalho(venda) {
    return html`
      <section class="painel">
        <div class="historico-cabeca">
          <div class="pilha pilha--p">
            <div class="linha">
              <h2 class="titulo historico-numero">Venda ${venda.numero}</h2>
              ${Componentes.seloVenda(venda)}
            </div>
            <p class="${cancelada(venda) ? 'numero-grande riscado' : 'numero-chave'}">${Dinheiro.formatar(venda.total)}</p>
          </div>
          <div class="linha historico-acoes">
            <button type="button" class="botao ${!cancelada(venda) && 'botao--principal'}" data-acao="imprimir" data-id="${venda.id}">${icone('imprimir')}Imprimir comprovante</button>
            <button type="button" class="botao" data-acao="mandar-mensagem" data-id="${venda.id}">${icone('mensagem')}Enviar no WhatsApp</button>
            ${!cancelada(venda) && html`
              <button type="button" class="botao botao--discreto negativo" data-acao="cancelar" data-id="${venda.id}">${icone('desligar')}Cancelar venda</button>`}
          </div>
        </div>
        <dl class="historico-dados">
          ${dadosDaVenda(venda).map(([rotulo, valor, classe = '']) => html`<div class="${classe}"><dt>${rotulo}</dt><dd>${valor}</dd></div>`)}
        </dl>
      </section>`;
  }

  /* [['Data', '25/12/2026 às 14:32'], …] */
  function dadosDaVenda(venda) {
    const os = venda.ordemId && Banco.buscar('ordens', venda.ordemId);
    const ligar = (secao, id, texto) => html`<a class="link" href="${App.endereco(secao, id)}">${texto}</a>`;
    return [
      ['Data', Datas.completa(venda.data)],
      ['Cliente', venda.clienteId ? ligar('clientes', venda.clienteId, Banco.nome('clientes', venda.clienteId)) : 'Não informado'],
      ['Vendedor', Banco.nome('equipe', venda.vendedorId, 'Sem vendedor')],
      ...(os ? [
        ['Ordem de serviço', ligar('ordens', os.id, `OS ${os.numero}, ${os.modelo}`)],
        ['Técnico', Banco.nome('equipe', venda.tecnicoId, 'Sem técnico')]
      ] : []),
      ...(venda.observacao ? [['Observação', venda.observacao, 'historico-dados__inteiro']] : [])
    ];
  }

  function painelDosItens(venda) {
    const itens = Calculos.itensDaVenda(venda.id);
    return html`
      <section class="painel painel--justo">
        <div class="painel__cabeca"><h2 class="titulo">Itens</h2></div>
        ${Componentes.tabela({
          titulo: 'Itens da venda', linhas: itens,
          colunas: [
            { titulo: 'Item', valor: item => item.nome, principal: true },
            { titulo: 'Quantidade', valor: item => Numeros.inteiro(item.quantidade), direita: true },
            { titulo: 'Preço', valor: item => Dinheiro.formatar(item.preco), direita: true },
            { titulo: 'Desconto', valor: item => (item.desconto ? menos(item.desconto) : '—'), direita: true, some: !itens.some(item => item.desconto) },
            /* Sem o desconto dado no total da venda, que está no Resumo. Assim
               a soma desta coluna é o Subtotal de lá. */
            { titulo: 'Total', valor: item => Dinheiro.formatar(item.total + item.descontoRateado), direita: true }
          ]
        })}
      </section>`;
  }

  const menos = valor => (valor ? `− ${Dinheiro.formatar(valor)}` : Dinheiro.formatar(0));

  function painelDosPagamentos(venda) {
    const pagamentos = Calculos.pagamentosDaVenda(venda.id);
    /* Ao cancelar a venda de uma OS, o sinal volta a ser só da OS. Sem esta
       linha, os pagamentos não somariam o total da venda. */
    const sinalDevolvidoAOS = venda.total - Calculos.somar(pagamentos.map(pagamento => pagamento.valor));
    return html`
      <section class="painel">
        <div class="painel__cabeca"><h2 class="titulo">Pagamento</h2></div>
        ${venda.total > 0 ? html`
          <ul class="lista">
            ${sinalDevolvidoAOS > 0 && html`
              <li><span class="lista__texto">Sinal, que voltou para a OS</span><span class="valor">${Dinheiro.formatar(sinalDevolvidoAOS)}</span></li>`}
            ${pagamentos.map(linhaDoPagamento)}
          </ul>` : html`<p class="apoio">Esta venda não teve cobrança.</p>`}
      </section>`;
  }

  function linhaDoPagamento(pagamento) {
    const conta = pagamento.contaId && Banco.buscar('contas', pagamento.contaId);
    return html`
      <li class="historico-pagamento">
        <div class="lista__texto">
          <span>${pagamento.tipo === 'sinal' && 'Sinal da OS, '}${Componentes.nomeDaForma(pagamento)}</span>
          ${conta ? situacaoDoFiado(conta) : detalheDoPagamento(pagamento)}
        </div>
        <span class="valor">${Dinheiro.formatar(pagamento.valor)}</span>
      </li>`;
  }

  function detalheDoPagamento({ tipo, data, recebido, troco, taxa }) {
    const partes = [
      tipo === 'sinal' && `Recebido em ${Datas.formatar(data)}`,
      recebido > 0 && `Entregou ${Dinheiro.formatar(recebido)}`,
      troco > 0 && `Troco de ${Dinheiro.formatar(troco)}`,
      taxa > 0 && `Taxa de ${Dinheiro.formatar(taxa)}`
    ].filter(Boolean);
    return partes.length > 0 && html`<span class="apoio">${partes.join('. ')}</span>`;
  }

  function situacaoDoFiado(conta) {
    const { aberto } = Calculos.conta(conta);
    return html`
      <span class="linha">${Componentes.seloConta(conta)}
        ${aberto > 0 && html`<span>Falta receber ${Dinheiro.formatar(aberto)}, com vencimento em ${Datas.formatar(conta.vencimento)}</span>`}</span>
      <span class="linha">
        <a class="botao" href="${App.endereco('financeiro', conta.id)}">Ver conta</a>
        ${aberto > 0 && html`<button type="button" class="botao" data-acao="receber" data-id="${conta.id}">Receber</button>`}
      </span>`;
  }

  function painelDoResumo(venda) {
    const { custo, taxas, lucro, margem } = Calculos.contasDaVenda(venda.id);
    const linha = (rotulo, valor, classe = '') => html`<div class="${classe}"><dt>${rotulo}</dt><dd>${valor}</dd></div>`;
    return html`
      <section class="painel">
        <div class="painel__cabeca"><h2 class="titulo">Resumo</h2></div>
        <dl class="ficha">
          ${linha('Subtotal', Dinheiro.formatar(venda.subtotal))}
          ${linha('Desconto', menos(venda.desconto))}
          ${linha('Total', Dinheiro.formatar(venda.total), 'ficha__total')}
          ${!cancelada(venda) && html`
            ${linha('Custo dos itens', menos(custo))}
            ${linha('Taxas de cartão', menos(taxas))}
            ${linha('Lucro', Dinheiro.formatar(lucro), 'ficha__total')}
            ${linha('Margem', Numeros.porcentagem(margem))}`}
        </dl>
        ${cancelada(venda) && html`<p class="apoio historico-fora-da-conta">Por ter sido cancelada, esta venda não entra no faturamento nem no lucro.</p>`}
      </section>`;
  }

  /* ----------------------------------------------------------------------
     Cancelar
     ---------------------------------------------------------------------- */
  function abrirCancelamento(id) {
    const venda = Banco.buscar('vendas', id);
    let forma = '';   // vazio: do mesmo jeito que pagou
    Componentes.janela({
      titulo: `Cancelar a venda ${venda.numero}?`,
      conteudo: () => html`
        <div class="pilha">
          ${devolucao(venda, forma)}
          ${outrasConsequencias(venda)}
          ${campo({ nome: 'motivo', rotulo: 'Motivo do cancelamento', obrigatorio: 'Escreva o motivo do cancelamento.', atributos: { maxlength: 200 } })}
        </div>`,
      acoes: { 'escolher-forma': alvo => { forma = alvo.dataset.valor; } },
      botao: 'Cancelar venda', cancelar: 'Voltar', perigo: true,
      aoEnviar: ({ motivo }) => Operacoes.cancelarVenda(id, { motivo, formaDevolucao: forma }),
      sucesso: `Venda ${venda.numero} cancelada`
    });
  }

  function devolucao(venda, forma) {
    const { total, pagamentos, sinal } = Calculos.devolucaoPrevista(venda.id);
    if (!total) return html`<p>Nada a devolver: ${semDevolucao(venda, sinal)}.</p>`;
    const naForma = forma ? pagamentos.map(pagamento => ({ ...pagamento, forma })) : pagamentos;
    return html`
      <div class="pilha pilha--p">
        <p>Devolver ao cliente</p>
        <p class="numero-grande">${Dinheiro.formatar(total)}</p>
        <p class="apoio">${descreverPorForma(naForma)}</p>
      </div>
      <div class="campo">
        <span class="campo__rotulo">Forma da devolução</span>
        ${Componentes.segmentos({
          acao: 'escolher-forma', atual: forma, rotulo: 'Forma da devolução',
          opcoes: { '': 'Como pagou', pix: 'Pix', dinheiro: 'Dinheiro' }
        })}
        <p class="campo__erro" data-erro-de="valor" hidden></p>
      </div>`;
  }

  function semDevolucao(venda, sinal) {
    if (!venda.total) return 'esta venda não teve cobrança';
    return sinal ? 'o cliente só pagou o sinal da OS' : 'o cliente ainda não pagou esta venda';
  }

  function outrasConsequencias(venda) {
    const { sinal, fiadoEmAberto } = Calculos.devolucaoPrevista(venda.id);
    const produtos = Calculos.itensDaVenda(venda.id).filter(item => item.produtoId).map(item => `${item.quantidade} × ${item.nome}`);
    const os = venda.ordemId && Banco.buscar('ordens', venda.ordemId);
    const linha = (nomeDoIcone, texto) => html`<li class="com-icone">${icone(nomeDoIcone)}<span>${texto}</span></li>`;
    return html`
      <ul class="pilha pilha--p historico-consequencias">
        ${fiadoEmAberto > 0 && linha('fiado', `O fiado de ${Dinheiro.formatar(fiadoEmAberto)} deixa de ser cobrado.`)}
        ${produtos.length > 0 && linha('pacote', `Voltam ao estoque: ${emLista.format(produtos)}.`)}
        ${os && linha('ferramenta', [
          `A OS ${os.numero} volta para Pronto${produtos.length ? ', com as peças reservadas' : ''}.`,
          sinal > 0 && ` O sinal de ${Dinheiro.formatar(sinal)} continua nela.`
        ])}
        ${venda.comissaoPaga > 0 && linha('dinheiro', `A comissão de ${Dinheiro.formatar(venda.comissaoPaga)} já foi paga e continua nas despesas.`)}
        ${linha('recibo', 'A venda sai do faturamento e continua no histórico, como cancelada.')}
      </ul>`;
  }

  /* ----------------------------------------------------------------------
     Voltar do detalhe para o mesmo lugar da lista. Chegando de outra seção, a
     lista começa limpa: um filtro esquecido faria parecer que faltam vendas.
     ---------------------------------------------------------------------- */
  let rolagem = 0;
  let vendaQueEstavaAberta = null;

  function sair() {
    const { id } = App.secaoAtual();
    if (!id) rolagem = window.scrollY;
    vendaQueEstavaAberta = id;
    /* entrar() vem logo em seguida, antes desta linha. Se a pessoa foi para
       outra seção, o recado não pode valer para a próxima visita. */
    queueMicrotask(() => { vendaQueEstavaAberta = null; });
  }

  function entrar(id, { clienteId }) {
    if (id) return;
    if (clienteId || !vendaQueEstavaAberta) comecarDoZero(clienteId);
    else continuarNaLinha(vendaQueEstavaAberta);
  }

  /* O App mostra toda tela nova pelo começo. Esperamos ele terminar. */
  function continuarNaLinha(vendaId) {
    queueMicrotask(() => {
      window.scrollTo(0, rolagem);
      document.querySelector(`.historico-lista [data-chave="${vendaId}"] a`)?.focus({ preventScroll: true });
    });
  }

  /* ---------------------------------------------------------------------- */
  comecarDoZero();
  App.registrarSecao('historico', {
    titulo: id => (id ? 'Detalhes da venda' : 'Histórico de vendas'),
    entrar,
    sair,
    desenhar: id => (id ? desenharVenda(id) : desenharLista()),
    acoes: {
      buscar: alvo => mudar({ busca: alvo.value }),
      filtrar: alvo => mudar({ filtros: { ...estado.filtros, [alvo.name]: alvo.value } }),
      'limpar-filtros': () => mudar({ filtros: {} }),
      'limpar-tudo': () => mudar({ busca: '', filtros: {} }),
      'tirar-cliente': () => mudar({ clienteId: null }),
      'todas-as-datas': abrirTodasAsDatas,
      ordenar: alvo => mudar({ ordem: Componentes.proximaOrdem(estado.ordem, alvo) }),
      pagina: mudarDePagina,
      'vender-ao-cliente': () => App.irPara('venda', null, { clienteId: estado.clienteId }),

      imprimir: alvo => Documentos.comprovante(alvo.dataset.id),
      'mandar-mensagem': alvo => Mensagens.abrir({ tipo: 'comprovante', vendaId: alvo.dataset.id }),
      receber: alvo => Dialogos.baixarConta(alvo.dataset.id),
      cancelar: alvo => abrirCancelamento(alvo.dataset.id)
    }
  });
})();
