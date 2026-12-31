/* ==========================================================================
   Seção Relatórios: o que deu lucro, quem vendeu, as comissões e a planilha
   para o contador.

   Cada relatório é uma descrição só, com título, colunas, linhas e total. Dela
   saem a tabela da tela, a planilha e o papel, e por isso os três nunca mostram
   números diferentes. Para criar outro relatório, escreva uma função que devolva
   a descrição ("categorias" é a mais curta) e inclua-a em RELATORIOS.

   1. Estado       3. Relatórios    5. Planilha    7. Pagar comissão
   2. Colunas      4. Tela          6. Papel
   ========================================================================== */
(() => {
  const { icone } = Componentes;

  /* ----------------------------------------------------------------------
     1. Estado: o que a pessoa escolheu na aba aberta
     ---------------------------------------------------------------------- */
  const estado = { aba: null, periodo: '' };

  const comecarDoZero = aba => Object.assign(estado, {
    aba, ordem: RELATORIOS[aba].ordem, pagina: 1, passo: null, visao: 'horario', busca: '', filtros: {}
  });

  /* Outro período é outra lista: volta para a primeira página e para a divisão
     sugerida (dia, semana ou mês). */
  function recomecarSeMudouPeriodo({ inicio, fim }) {
    const agora = `${inicio} a ${fim}`;
    if (agora !== estado.periodo) Object.assign(estado, { periodo: agora, pagina: 1, passo: null });
  }

  /* ----------------------------------------------------------------------
     2. Colunas: { campo, titulo, tipo, ordenar }
     "campo" é o nome do valor na linha, e o tipo diz como ele é escrito.
     "ordenar" só é preciso quando a ordem vem de outro campo, ou false para a
     coluna que não se ordena.
     ---------------------------------------------------------------------- */
  const ESCRITA = {
    texto: texto => texto,
    inteiro: numero => Numeros.inteiro(numero),
    dinheiro: centavos => Dinheiro.formatar(centavos),
    porcento: fracao => Numeros.porcentagem(fracao)
  };

  const MEDIDAS = {
    vendas: ['Vendas', 'inteiro'],
    quantidade: ['Quantidade', 'inteiro'],
    faturamento: ['Faturamento', 'dinheiro'],
    participacao: ['Participação', 'porcento'],
    custo: ['Custo', 'dinheiro'],
    taxas: ['Taxas', 'dinheiro'],
    taxaMedia: ['Taxa média', 'porcento'],
    lucro: ['Lucro', 'dinheiro'],
    margem: ['Margem', 'porcento'],
    ticket: ['Ticket médio', 'dinheiro'],
    servicos: ['Mão de obra', 'dinheiro'],
    base: ['Base', 'dinheiro'],
    valor: ['Comissão', 'dinheiro'],
    pago: ['Já pago', 'dinheiro'],
    aPagar: ['A pagar', 'dinheiro']
  };

  /* O nome da linha. É ele que leva o link, e no celular é o título. */
  const nome = titulo => ({ campo: 'rotulo', titulo, tipo: 'texto', principal: true });
  const medidas = (...campos) => campos.map(campo => ({ campo, titulo: MEDIDAS[campo][0], tipo: MEDIDAS[campo][1] }));

  /* Um valor que não existe (a base das comissões não tem total) fica em branco. */
  const escrever = ({ campo, tipo }, linha) => (linha[campo] === undefined ? undefined : ESCRITA[tipo](linha[campo]));

  /* ----------------------------------------------------------------------
     3. Relatórios
     Cada função recebe o período e devolve:
       arquivo                  começo do nome da planilha
       titulo, colunas, linhas, total
       destaque                 [rótulo, número principal, frase de apoio]
       explicacao               como ler os números, na tela e no papel
     E, só para a tela:
       faixa                    outros totais: [[rótulo, valor], …]
       grafico                  { titulo, linhas, campos, … }
       controles, busca         o que fica logo acima do gráfico e da tabela
       acao, endereco           botão e link de cada linha
       soNoComputador           colunas que não cabem na lista do celular
       porPagina                linhas por página, se não forem 20
       classe                   para o CSS da tabela
       semDados                 [título, texto] da tela vazia
       temDados                 false mostra a tela vazia. Sem ele, vale ter linhas
     ---------------------------------------------------------------------- */

  /* O total vem de Calculos.resumo, e não da soma das linhas: uma venda paga de
     duas formas está em duas linhas, mas é uma venda só. */
  function agrupar(filtros, campo) {
    const total = Calculos.resumo(filtros);
    const parte = (valor, todo) => (todo ? valor / todo : null);
    const completar = grupo => ({
      ...grupo,
      participacao: parte(grupo.faturamento, total.faturamento),
      taxaMedia: parte(grupo.taxas, grupo.faturamento)
    });
    return {
      /* "nenhum" é como Calculos chama as vendas sem vendedor ou sem técnico. */
      linhas: Calculos.agrupar(filtros, campo).map(grupo => completar({ ...grupo, id: grupo.chave ?? 'nenhum' })),
      total: completar({ ...total, rotulo: 'Total do período' })
    };
  }

  const contarVendas = ({ vendas: quantas, ticket }) =>
    `${Texto.plural(quantas, 'venda', 'vendas')}, com ticket médio de ${Dinheiro.formatar(ticket)}`;

  const umDiaSo = ({ inicio, fim }) => inicio === fim;

  /* --- Vendas por dia, semana ou mês ---
     Um dia só seria uma tabela de uma linha. No lugar dela vai o que foi vendido
     no dia, com o valor e a forma de pagamento. */
  const PASSOS = { dia: 'dia', semana: 'semana', mes: 'mês' };

  function vendas(periodo) {
    const total = Calculos.resumo(periodo);
    return {
      destaque: ['Faturamento', Dinheiro.formatar(total.faturamento), contarVendas(total)],
      faixa: medidas('custo', 'taxas', 'lucro', 'margem').map(coluna => [coluna.titulo, escrever(coluna, total)]),
      ...(umDiaSo(periodo)
        ? { ...itensPorHorario(periodo), arquivo: 'vendas do dia', titulo: 'Vendas do dia' }
        : vendasDivididas(periodo))
    };
  }

  function vendasDivididas(periodo) {
    const passo = passoAtual(periodo);
    const { linhas, total } = agrupar(periodo, passo);
    const rotuladas = passo === 'semana' ? linhas.map(linha => ({ ...linha, rotulo: diasDaSemana(linha.chave, periodo) })) : linhas;
    const quando = { ...nome(Texto.maiuscula(PASSOS[passo])), ordenar: 'chave', data: true };
    return {
      arquivo: `vendas por ${PASSOS[passo]}`,
      titulo: `Vendas por ${PASSOS[passo]}`,
      colunas: [quando, ...medidas('vendas', 'faturamento', 'custo', 'taxas', 'lucro', 'margem', 'ticket')],
      linhas: rotuladas, total,
      grafico: {
        titulo: `Faturamento e lucro por ${PASSOS[passo]}`, tipo: 'barras', nomeDaColuna: quando.titulo,
        linhas: linhas.length > 1 ? pontosNoTempo(linhas, passo, periodo) : []
      },
      controles: Componentes.segmentos({
        acao: 'dividir', atual: passo, rotulo: 'Dividir as vendas', opcoes: { dia: 'Por dia', semana: 'Por semana', mes: 'Por mês' }
      }),
      soNoComputador: ['custo', 'taxas', 'ticket'],
      porPagina: 31   // um mês inteiro cabe em uma página
    };
  }

  /* A sugestão é a mesma do gráfico da Visão geral. */
  const passoAtual = periodo => estado.passo || Calculos.serie(periodo)[0].passo;

  /* A primeira e a última semana podem estar cortadas pelo período. Mostrar os
     dias de verdade evita comparar 3 dias com 7 sem perceber. */
  function diasDaSemana(segunda, { inicio, fim }) {
    const domingo = Datas.somarDias(segunda, 6);
    return Calculos.descreverPeriodo({ inicio: segunda < inicio ? inicio : segunda, fim: domingo > fim ? fim : domingo });
  }

  /* No gráfico, os dias sem venda aparecem com zero: sem eles, o sábado
     encostaria na segunda e um dia parado passaria despercebido. */
  function pontosNoTempo(linhas, passo, { fim }) {
    const proximo = {
      dia: chave => Datas.somarDias(chave, 1),
      semana: chave => Datas.somarDias(chave, 7),
      mes: chave => Datas.mes(Datas.somarMeses(`${chave}-01`, 1))
    }[passo];
    const limite = fim < Datas.hoje() ? fim : Datas.hoje();
    const comVenda = new Map(linhas.map(linha => [linha.chave, linha]));
    const pontos = [];
    for (let chave = linhas[0].chave; chave <= limite; chave = proximo(chave)) {
      const rotulo = passo === 'mes' ? Datas.mesCurto(chave) : Datas.curta(chave);
      pontos.push({ faturamento: 0, lucro: 0, ...comVenda.get(chave), rotulo });
    }
    return pontos;
  }

  /* --- Produtos e serviços ---
     São duas visões das mesmas vendas: cada item na hora em que saiu, ou a soma
     de cada produto. A busca e a categoria mudam só a lista. O número e o
     gráfico continuam sendo os do período. */
  const VISOES = {
    horario: { texto: 'Por horário', montar: porHorario, ordem: { campo: 'chave', sentido: 'sobe' } },
    produto: { texto: 'Por produto', montar: porProduto, ordem: { campo: 'lucro', sentido: 'desce' } }
  };

  function produtos(periodo) {
    const { busca, filtros: { categoria } } = estado;
    return {
      ...VISOES[estado.visao].montar(periodo, busca, categoria),
      controles: Componentes.segmentos({
        acao: 'mudar-visao', atual: estado.visao, rotulo: 'Mostrar os produtos',
        opcoes: Object.fromEntries(Object.entries(VISOES).map(([id, { texto }]) => [id, texto]))
      }),
      busca: html`
        ${Componentes.busca({ rotulo: 'Buscar por nome', valor: busca })}
        ${Componentes.filtros({
          valores: estado.filtros,
          campos: [{ nome: 'categoria', rotulo: 'Categoria', todos: 'Todas as categorias', opcoes: Listas.categoriasDeVenda }]
        })}`
    };
  }

  const nomeDaCategoria = categoria => (categoria ? Listas.categoriasDeVenda[categoria] : '');
  const tituloDosProdutos = (comeco, busca, categoria) =>
    `${comeco}${categoria ? `: ${nomeDaCategoria(categoria)}` : ''}${busca ? `, com "${busca}" no nome` : ''}`;
  const rotuloDoTotal = (busca, categoria) => {
    if (busca) return 'Total da busca';
    return categoria ? `Total de ${nomeDaCategoria(categoria)}` : 'Total do período';
  };

  /* Os números de cima são os do período. A lista vem de itensPorHorario. */
  function porHorario(periodo, busca, categoria) {
    const vendidos = Calculos.itensVendidos(periodo);
    const { faturamento, quantidade, vendas: quantas } = Calculos.resumo(periodo);
    const descontoNosItens = Calculos.somar(vendidos.map(({ item }) => item?.desconto || 0));
    const descontoNasVendas = -Calculos.somar(vendidos.filter(({ item }) => !item).map(({ valor }) => valor));
    return {
      ...itensPorHorario(periodo, busca, categoria),
      destaque: ['Faturamento', Dinheiro.formatar(faturamento),
        `${Texto.plural(quantidade, 'item', 'itens')} em ${Texto.plural(quantas, 'venda', 'vendas')}`],
      faixa: [
        ['Itens pelo preço cheio', Dinheiro.formatar(faturamento + descontoNosItens + descontoNasVendas)],
        ['Descontos nos itens', Dinheiro.formatar(descontoNosItens)],
        ['Descontos na venda toda', Dinheiro.formatar(descontoNasVendas)]
      ],
      temDados: vendidos.length > 0
    };
  }

  /* Cada item na hora em que foi vendido. O desconto dado na venda toda é uma
     linha, depois dos itens dela. Na busca ele não aparece: não é de nenhum dos
     produtos procurados. */
  function itensPorHorario(periodo, busca = '', categoria = '') {
    const buscando = Boolean(busca || categoria);
    const vendidos = Calculos.itensVendidos(periodo);
    const linhas = vendidos
      .filter(({ item }) => (item ? Texto.contem(item.nome, busca) && (!categoria || item.categoria === categoria) : !buscando))
      .map(linhaDoHorario);
    const soma = campo => Calculos.somar(linhas.map(linha => linha[campo] || 0));
    const coluna = (campo, titulo, tipo) => ({ campo, titulo, tipo, ordenar: false });
    const quando = { ordenar: 'chave', data: true };
    return {
      arquivo: `produtos por horario ${nomeDaCategoria(categoria)} ${busca}`,
      titulo: tituloDosProdutos('Produtos e serviços por horário', busca, categoria),
      colunas: [
        ...(umDiaSo(periodo) ? [] : [{ ...coluna('dia', 'Data', 'texto'), ...quando }]),
        { ...coluna('hora', 'Hora', 'texto'), ...(umDiaSo(periodo) && quando) },
        { ...nome('Produto ou serviço'), ordenar: false },
        coluna('responsavel', 'Responsável', 'texto'),
        coluna('venda', 'Venda', 'texto'),
        coluna('pagamento', 'Pagamento', 'texto'),
        coluna('quantidade', 'Quantidade', 'inteiro'),
        coluna('preco', 'Preço', 'dinheiro'),
        ...(vendidos.some(({ item }) => item?.desconto) ? [coluna('desconto', 'Desconto no item', 'dinheiro')] : []),
        coluna('valor', 'Total', 'dinheiro')
      ],
      linhas,
      total: { rotulo: rotuloDoTotal(busca, categoria), quantidade: soma('quantidade'), desconto: soma('desconto'), valor: soma('valor') },
      explicacao: vendidos.some(({ item }) => !item) && (buscando
        ? 'Os descontos dados na venda toda ficam fora da busca.'
        : 'O desconto dado na venda toda aparece em uma linha só dele, depois dos itens da venda.'),
      endereco: linha => App.endereco('historico', linha.vendaId),
      soNoComputador: ['venda'],
      porPagina: 50,
      classe: 'relatorios-horario'
    };
  }

  /* Em uma venda de balcão, o responsável é o vendedor. Em uma OS, é o técnico.
     O pagamento é o da venda, e por isso se repete em cada item dela. A linha do
     desconto também leva a forma: somar só as linhas de "Pix" na planilha dá o
     que entrou no Pix. */
  function linhaDoHorario({ venda, item, valor }) {
    const os = venda.ordemId && Banco.buscar('ordens', venda.ordemId);
    return {
      id: item ? item.id : `desconto-${venda.id}`,
      vendaId: venda.id,
      chave: venda.data, dia: Datas.formatar(venda.data), hora: Datas.hora(venda.data),
      rotulo: item ? item.nome : `Desconto na venda ${venda.numero}`,
      responsavel: Banco.nome('equipe', venda.vendedorId || venda.tecnicoId, 'Não informado'),
      venda: os ? `${venda.numero} (OS ${os.numero})` : String(venda.numero),
      pagamento: Componentes.formasDaVenda(venda.id, { comValores: true }),
      quantidade: item?.quantidade, preco: item?.preco, desconto: item?.desconto ? -item.desconto : undefined, valor
    };
  }

  /* A soma de cada produto, com o custo e o lucro. */
  const NO_GRAFICO = 10;

  function porProduto(periodo, busca, categoria) {
    const todos = agrupar(periodo, 'produto');
    const lista = categoria ? agrupar({ ...periodo, categoria }, 'produto') : todos;
    const linhas = lista.linhas.filter(linha => Texto.contem(linha.rotulo, busca));
    const porLucro = Componentes.ordenar(todos.linhas, { campo: 'lucro', sentido: 'desce' });
    const houveDesconto = Calculos.itensVendidos(periodo).some(({ item }) => !item);
    return {
      arquivo: `produtos ${nomeDaCategoria(categoria)} ${busca}`,
      titulo: tituloDosProdutos('Produtos e serviços vendidos', busca, categoria),
      colunas: [nome('Produto ou serviço'), ...medidas('quantidade', 'faturamento', 'custo', 'taxas', 'lucro', 'margem')],
      linhas,
      total: {
        ...(busca ? Calculos.resumo({ ...periodo, itemIds: new Set(linhas.map(linha => linha.chave)), categoria }) : lista.total),
        rotulo: rotuloDoTotal(busca, categoria)
      },
      destaque: ['Lucro', Dinheiro.formatar(todos.total.lucro), parteDoFaturamento(todos.total.margem, todos.total)],
      explicacao: `O lucro já desconta o custo e as taxas do cartão.${houveDesconto
        ? ' O desconto dado na venda toda está dividido entre os itens dela.' : ''}`,
      grafico: {
        titulo: porLucro.length > NO_GRAFICO ? `Os ${NO_GRAFICO} que mais deram lucro` : 'Lucro por produto ou serviço',
        nomeDaColuna: 'Produto ou serviço', linhas: porLucro.slice(0, NO_GRAFICO), campos: ['lucro']
      },
      temDados: todos.linhas.length > 0,
      endereco: ({ chave }) => {
        if (Banco.buscar('produtos', chave)) return App.endereco('estoque', chave);
        return Banco.buscar('servicos', chave) ? App.endereco('estoque', 'servicos') : undefined;
      },
      soNoComputador: ['custo', 'taxas']
    };
  }

  const parteDoFaturamento = (fracao, { faturamento }) =>
    `${Numeros.porcentagem(fracao)} do faturamento, que foi de ${Dinheiro.formatar(faturamento)}`;

  /* --- Categorias --- */
  function categorias(periodo) {
    const { linhas, total } = agrupar(periodo, 'categoria');
    return {
      arquivo: 'categorias', titulo: 'Vendas por categoria',
      colunas: [nome('Categoria'), ...medidas('quantidade', 'faturamento', 'participacao', 'custo', 'taxas', 'lucro', 'margem')],
      linhas, total,
      destaque: ['Faturamento', Dinheiro.formatar(total.faturamento), `Lucro de ${Dinheiro.formatar(total.lucro)}, margem de ${Numeros.porcentagem(total.margem)}`],
      grafico: { titulo: 'Faturamento e lucro por categoria', nomeDaColuna: 'Categoria', linhas },
      soNoComputador: ['custo', 'taxas']
    };
  }

  /* --- Vendedores --- */
  function vendedores(periodo) {
    const { linhas, total } = agrupar(periodo, 'vendedor');
    return {
      arquivo: 'vendedores', titulo: 'Vendas por vendedor',
      colunas: [nome('Vendedor'), ...medidas('vendas', 'faturamento', 'participacao', 'lucro', 'margem', 'ticket')],
      linhas, total,
      destaque: ['Faturamento', Dinheiro.formatar(total.faturamento), contarVendas(total)],
      grafico: { titulo: 'Faturamento e lucro por vendedor', nomeDaColuna: 'Vendedor', linhas }
    };
  }

  /* --- Formas de pagamento --- */
  function pagamentos(periodo) {
    const { linhas, total } = agrupar(periodo, 'pagamento');
    const houveDividida = Calculos.somar(linhas.map(linha => linha.vendas)) > total.vendas;
    return {
      arquivo: 'pagamentos', titulo: 'Vendas por forma de pagamento',
      colunas: [nome('Forma'), ...medidas('vendas', 'faturamento', 'participacao', 'taxas', 'taxaMedia')],
      linhas, total,
      destaque: ['Taxas da maquininha', Dinheiro.formatar(total.taxas), parteDoFaturamento(total.taxaMedia, total)],
      explicacao: houveDividida && 'Uma venda paga de duas formas aparece nas duas linhas. No total, ela conta uma vez só.',
      grafico: { titulo: 'Faturamento por forma de pagamento', nomeDaColuna: 'Forma', linhas, campos: ['faturamento'] }
    };
  }

  /* --- Serviços por técnico --- */
  function tecnicos(periodo) {
    const filtros = { ...periodo, tipo: 'servico' };
    const { linhas, total } = agrupar(filtros, 'tecnico');
    const listarServicos = tecnicoId => Calculos.agrupar({ ...filtros, tecnicoId }, 'produto')
      .map(servico => `${Numeros.inteiro(servico.quantidade)} × ${servico.rotulo}`).join(', ');
    return {
      arquivo: 'tecnicos', titulo: 'Serviços por técnico',
      colunas: [nome('Técnico'), { campo: 'feitos', titulo: 'Serviços feitos', tipo: 'texto', ordenar: false }, ...medidas('quantidade', 'servicos', 'participacao')],
      linhas: linhas.map(linha => ({ ...linha, feitos: listarServicos(linha.id) })), total,
      destaque: ['Mão de obra', Dinheiro.formatar(total.servicos), Texto.plural(total.quantidade, 'serviço feito', 'serviços feitos')],
      explicacao: linhas.some(linha => linha.id === 'nenhum') && 'Sem técnico: serviços vendidos no balcão ou de uma OS sem técnico escolhido.',
      grafico: { titulo: 'Mão de obra por técnico', nomeDaColuna: 'Técnico', linhas, campos: ['servicos'] },
      semDados: ['Nenhum serviço neste período', 'Aparecem aqui os serviços das OS entregues e os vendidos no balcão.']
    };
  }

  /* --- Comissões --- */
  function comissoes(periodo) {
    const linhas = Calculos.comissoes(periodo).map(({ membro, ...valores }) => ({ ...valores, id: membro.id, rotulo: membro.nome }));
    const soma = campo => Calculos.somar(linhas.map(linha => linha[campo]));
    /* Sem total da base: vendas de balcão mais mão de obra daria um número que
       não é o faturamento, e parece ser. */
    const total = { rotulo: 'Total do período', valor: soma('valor'), pago: soma('pago'), aPagar: soma('aPagar') };
    return {
      arquivo: 'comissoes', titulo: 'Comissões da equipe',
      colunas: [nome('Pessoa'), ...medidas('base', 'valor', 'pago', 'aPagar')],
      linhas, total,
      destaque: ['Comissões a pagar', Dinheiro.formatar(total.aPagar),
        `De ${Dinheiro.formatar(total.valor)} no período, ${total.pago ? `${Dinheiro.formatar(total.pago)} já pagos` : 'nada foi pago ainda'}`],
      explicacao: 'A base do vendedor são as vendas de balcão. A do técnico é a mão de obra das OS entregues. A comissão só vira despesa quando é paga.',
      acao: linha => (linha.aPagar
        ? html`<button type="button" class="botao" data-acao="pagar-comissao" data-id="${linha.id}"
            aria-label="Pagar comissão de ${linha.rotulo}">Pagar comissão</button>`
        : linha.pago > 0 && Componentes.selo('Paga', 'positivo', 'certo')),
      semDados: ['Nenhuma comissão neste período', 'Ela vem das vendas de balcão com vendedor e das OS entregues com técnico.']
    };
  }

  /* O nome de cada um é a parte do endereço: #/relatorios/produtos. */
  const maior = campo => ({ campo, sentido: 'desce' });
  const RELATORIOS = {
    '': { aba: 'Vendas', montar: vendas, ordem: { campo: 'chave', sentido: 'sobe' } },
    produtos: { aba: 'Produtos', montar: produtos, ordem: VISOES.horario.ordem },
    categorias: { aba: 'Categorias', montar: categorias, ordem: maior('faturamento') },
    vendedores: { aba: 'Vendedores', montar: vendedores, ordem: maior('faturamento') },
    pagamentos: { aba: 'Pagamentos', montar: pagamentos, ordem: maior('faturamento') },
    tecnicos: { aba: 'Técnicos', montar: tecnicos, ordem: maior('servicos') },
    comissoes: { aba: 'Comissões', montar: comissoes, ordem: maior('aPagar') }
  };
  const ABAS = Object.fromEntries(Object.entries(RELATORIOS).map(([id, { aba }]) => [id, aba]));

  function montar(periodo) {
    const relatorio = RELATORIOS[estado.aba].montar(periodo);
    return { temDados: relatorio.linhas.length > 0, ...relatorio, periodo };
  }

  /* O que está na tela agora, com todas as páginas. */
  function relatorioAtual() {
    const relatorio = montar(App.periodo());
    return { ...relatorio, linhas: Componentes.ordenar(relatorio.linhas, estado.ordem) };
  }

  /* ----------------------------------------------------------------------
     4. Tela
     ---------------------------------------------------------------------- */
  function desenhar(id) {
    if (!Object.hasOwn(RELATORIOS, id || '')) return naoEncontrado();
    recomecarSeMudouPeriodo(App.periodo());
    const relatorio = relatorioAtual();
    return html`
      <div class="pilha pilha--g">
        ${Componentes.abas('relatorios', estado.aba, ABAS)}
        <div class="barra">
          ${Componentes.seletorPeriodo()}
          ${relatorio.linhas.length > 0 && html`
            <div class="barra__fim">
              <button type="button" class="botao" data-acao="baixar">${icone('baixar')}Baixar planilha</button>
              <button type="button" class="botao" data-acao="imprimir" title="Imprimir ou salvar em PDF">${icone('imprimir')}Imprimir</button>
            </div>`}
        </div>
        ${relatorio.temDados ? corpo(relatorio) : semDados(relatorio)}
      </div>`;
  }

  function corpo(relatorio) {
    const { controles, busca } = relatorio;
    return html`
      ${numeros(relatorio)}
      ${controles && html`<div class="barra">${controles}</div>`}
      ${grafico(relatorio.grafico)}
      ${busca && html`<div class="barra">${busca}</div>`}
      ${tabela(relatorio)}`;
  }

  function numeros({ titulo, destaque: [rotulo, valor, apoio], faixa }) {
    return html`
      <section class="pilha" aria-label="Resumo: ${titulo}">
        <div class="pilha pilha--p">
          <p class="apoio">${rotulo}</p>
          <p class="numero-chave">${valor}</p>
          <p class="apoio">${apoio}</p>
        </div>
        ${faixa && html`<div class="faixa">${faixa.map(([nomeDoTotal, total]) => html`
          <div class="faixa__item"><span class="faixa__rotulo">${nomeDoTotal}</span><span class="faixa__valor">${total}</span></div>`)}</div>`}
      </section>`;
  }

  /* Uma barra sozinha não compara nada. */
  function grafico(opcoes) {
    if (!opcoes || opcoes.linhas.length < 2) return '';
    const { linhas, campos = ['faturamento', 'lucro'], tipo = 'deitado', titulo, nomeDaColuna } = opcoes;
    return html`<div class="painel">${Componentes.grafico({
      id: 'relatorios-grafico', titulo, tipo, nomeDaColuna,
      rotulos: linhas.map(linha => linha.rotulo),
      series: campos.map(campo => ({ nome: MEDIDAS[campo][0], valores: linhas.map(linha => linha[campo]), destaque: campo === 'lucro' }))
    })}</div>`;
  }

  function tabela(relatorio) {
    const { titulo, explicacao, linhas, total, acao, endereco, soNoComputador = [], porPagina, classe } = relatorio;
    const paginas = Componentes.paginar(linhas, estado.pagina, porPagina);
    const colunas = relatorio.colunas.map(coluna => ({
      titulo: coluna.titulo, principal: coluna.principal, direita: coluna.tipo !== 'texto', data: coluna.data,
      ordenar: coluna.ordenar ?? coluna.campo,
      some: soNoComputador.includes(coluna.campo),
      valor: linha => escrever(coluna, linha),
      total: total ? escrever(coluna, total) : undefined
    }));
    return html`
      <section class="painel painel--justo">
        <div class="painel__cabeca">
          <div>
            <h2 class="titulo">${titulo}</h2>
            ${explicacao && html`<p class="apoio">${explicacao}</p>`}
          </div>
        </div>
        ${Componentes.tabela({
          titulo, linhas: paginas.itens, ordem: estado.ordem, endereco, classe,
          colunas: acao ? [...colunas, { acoes: true, valor: acao }] : colunas,
          vazio: {
            icone: 'busca', titulo: 'Nada encontrado', texto: 'Nenhuma venda do período combina com a busca e a categoria.',
            botao: { texto: 'Mostrar todos', acao: 'mostrar-todos' }
          }
        })}
        ${Componentes.paginacao(paginas)}
      </section>`;
  }

  /* ---- Telas vazias ---- */
  const SUGESTOES = { '7-dias': 'Ver os últimos 7 dias', '30-dias': 'Ver os últimos 30 dias', 'este-ano': 'Ver este ano' };

  /* O botão da tela vazia não pode levar a outra tela vazia. */
  const periodoComDados = () => Object.keys(SUGESTOES).find(tipo => montar(Calculos.periodo(tipo)).temDados);

  function semDados({ semDados: [titulo, texto] = ['Nenhuma venda neste período', ''] }) {
    if (!Banco.listar('vendas', { status: 'concluida' }).length) {
      return Componentes.vazio({
        icone: 'grafico', titulo: 'Nenhuma venda ainda', texto: 'Os relatórios são feitos das vendas. Registre a primeira para vê-los aqui.',
        botao: { texto: 'Nova venda', endereco: App.endereco('venda') }
      });
    }
    const sugestao = periodoComDados();
    return Componentes.vazio({
      icone: 'grafico', titulo, texto: `${texto} Escolha outro período para ver o relatório.`.trim(),
      botao: sugestao && { texto: SUGESTOES[sugestao], acao: 'mudar-periodo' }
    });
  }

  const naoEncontrado = () => Componentes.vazio({
    icone: 'grafico', titulo: 'Relatório não encontrado', texto: 'O endereço pode ter sido digitado errado.',
    botao: { texto: 'Ver os relatórios', endereco: App.endereco('relatorios') }
  });

  /* ----------------------------------------------------------------------
     5. Planilha (CSV para o Excel em português)
     ---------------------------------------------------------------------- */
  function baixar() {
    const relatorio = relatorioAtual();
    const { inicio, fim } = relatorio.periodo;
    const arquivo = Texto.normalizar(`br-cell ${relatorio.arquivo} ${inicio} a ${fim}`).replace(/[^a-z0-9]+/g, '-');
    Componentes.baixar(`${arquivo}.csv`, planilha(relatorio), 'text/csv;charset=utf-8');
    Componentes.aviso('Planilha baixada');
  }

  function planilha({ colunas, linhas, total }) {
    const UNIDADES = { dinheiro: ' (R$)', porcento: ' (%)' };
    const titulos = colunas.map(({ titulo, tipo }) => titulo + (UNIDADES[tipo] || ''));
    const valores = [...linhas, total].filter(Boolean).map(linha => colunas.map(coluna => celula(coluna, linha)));
    /* Sem o \ufeff do começo, o Excel troca os acentos por símbolos. */
    return `\ufeff${[titulos, ...valores].map(partes => partes.map(entreAspas).join(';')).join('\r\n')}`;
  }

  /* Os números saem do mesmo texto da tela, sem R$, sem % e sem ponto de milhar:
     "R$ 1.284,50" → "1284,50". O traço de "sem margem" vira célula vazia. Nos
     textos, o espaço que não quebra (\u00a0) vira um comum: com ele, procurar
     "Pix R$ 40,00" no Excel não acharia nada. */
  function celula(coluna, linha) {
    const texto = escrever(coluna, linha) ?? '';
    return coluna.tipo === 'texto' ? semFormula(texto.replaceAll('\u00a0', ' ')) : texto.replace(/[^\d,-]/g, '');
  }

  /* Um produto chamado "=1+1" viraria uma conta ao abrir no Excel. O apóstrofo
     faz a célula ser lida como texto. */
  const semFormula = texto => (/^\s*[=+\-@]|^[\t\r\n]/.test(texto) ? `'${texto}` : texto);

  const entreAspas = texto => (/[;"\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto);

  /* ----------------------------------------------------------------------
     6. Papel (ou PDF, pela janela de impressão)
     ---------------------------------------------------------------------- */
  const imprimir = () => Documentos.imprimir(papel(relatorioAtual()), { formato: 'a4' });

  function papel({ titulo, periodo, colunas, linhas, total, explicacao }) {
    const lado = coluna => coluna.tipo !== 'texto' && 'direita';
    const celulas = linha => colunas.map(coluna => html`<td class="${lado(coluna)}">${escrever(coluna, linha)}</td>`);
    return html`
      <div class="relatorios-papel">
        <header>
          <h1>${Calculos.configuracoes().nomeLoja}</h1>
          <h2>${titulo}</h2>
          <p>Período: ${Calculos.descreverPeriodo(periodo)}</p>
          <p>Emitido em ${Datas.completa(Datas.agora())}</p>
        </header>
        <table>
          <thead><tr>${colunas.map(coluna => html`<th scope="col" class="${lado(coluna)}">${coluna.titulo}</th>`)}</tr></thead>
          <tbody>
            ${linhas.map(linha => html`<tr>${celulas(linha)}</tr>`)}
            ${total && html`<tr class="relatorios-papel__total">${celulas(total)}</tr>`}
          </tbody>
        </table>
        ${explicacao && html`<p class="relatorios-papel__explicacao">${explicacao}</p>`}
      </div>`;
  }

  /* ----------------------------------------------------------------------
     7. Pagar comissão
     Paga tudo o que está em aberto no período. O valor é lido na hora, porque
     uma venda pode ter sido cancelada em outra aba.
     ---------------------------------------------------------------------- */
  function abrirPagamento(alvo) {
    const equipeId = alvo.dataset.id;
    const { inicio, fim } = App.periodo();
    const { fiado, ...formas } = Listas.formas;
    const pessoa = Banco.nome('equipe', equipeId);
    const aPagar = () => Calculos.comissoes({ inicio, fim }).find(linha => linha.membro.id === equipeId)?.aPagar || 0;
    let forma = 'pix';

    Componentes.janela({
      titulo: `Pagar comissão de ${pessoa}`, largura: 'estreita',
      conteudo: () => html`
        <div class="pilha">
          <div class="pilha pilha--p">
            <p class="apoio">Vendas de ${Calculos.descreverPeriodo({ inicio, fim })}</p>
            <p class="numero-grande">${Dinheiro.formatar(aPagar())}</p>
          </div>
          <div class="campo">
            <span class="campo__rotulo">Forma de pagamento</span>
            ${Componentes.segmentos({ acao: 'escolher-forma', atual: forma, opcoes: formas, rotulo: 'Forma de pagamento' })}
            <p class="campo__erro" data-erro-de="valor" hidden></p>
          </div>
          <p class="apoio">O valor entra como despesa de hoje no Financeiro.</p>
        </div>`,
      acoes: { 'escolher-forma': botao => { forma = botao.dataset.valor; } },
      botao: () => `Pagar ${Dinheiro.formatar(aPagar())}`,
      aoEnviar: () => Operacoes.pagarComissao({ equipeId, inicio, fim, forma }),
      sucesso: conta => `Comissão de ${pessoa} paga: ${Dinheiro.formatar(conta.valor)}`
    });
  }

  /* ---------------------------------------------------------------------- */
  App.registrarSecao('relatorios', {
    titulo: 'Relatórios',
    /* Voltar de um produto para a lista mantém a busca e a página. Trocar de aba
       recomeça. */
    entrar: id => {
      const aba = id || '';
      if (aba !== estado.aba && Object.hasOwn(RELATORIOS, aba)) comecarDoZero(aba);
    },
    desenhar,
    acoes: {
      baixar,
      imprimir,
      dividir: alvo => Object.assign(estado, { passo: alvo.dataset.valor, pagina: 1 }),
      'mudar-visao': alvo => Object.assign(estado, { visao: alvo.dataset.valor, ordem: VISOES[alvo.dataset.valor].ordem, pagina: 1 }),
      buscar: alvo => Object.assign(estado, { busca: alvo.value.trim(), pagina: 1 }),
      filtrar: alvo => Object.assign(estado, { filtros: { ...estado.filtros, [alvo.name]: alvo.value }, pagina: 1 }),
      'limpar-filtros': () => Object.assign(estado, { filtros: {}, pagina: 1 }),
      'mostrar-todos': () => Object.assign(estado, { busca: '', filtros: {}, pagina: 1 }),
      ordenar: alvo => Object.assign(estado, { ordem: Componentes.proximaOrdem(estado.ordem, alvo), pagina: 1 }),
      pagina: alvo => { estado.pagina = Number(alvo.dataset.pagina); },
      'mudar-periodo': () => App.definirPeriodo(periodoComDados()),
      'pagar-comissao': abrirPagamento
    }
  });
})();
