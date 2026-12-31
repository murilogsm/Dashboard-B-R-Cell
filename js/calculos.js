/* ==========================================================================
   Cálculos: todas as contas da loja. Aqui nada muda os dados nem a tela.
   Se um número aparece em duas seções, ele sai da mesma função, e por isso
   Visão geral, Histórico e Relatórios nunca mostram valores diferentes.
   ========================================================================== */
const Calculos = (() => {
  const somar = numeros => numeros.reduce((total, numero) => total + numero, 0);

  /* Guarda o resultado de uma conta pesada até algum registro mudar.
     Não use para nada que dependa da data de hoje. */
  function guardarAteMudar(calcular) {
    let validade = -1;
    let resultado;
    return () => {
      if (validade !== Banco.alteracoes()) {
        resultado = calcular();
        validade = Banco.alteracoes();
      }
      return resultado;
    };
  }

  /* [{ vendaId: 1 }, { vendaId: 1 }] → Map { 1 → [ambos] } */
  function indexar(registros, campo) {
    const indice = new Map();
    for (const registro of registros) {
      if (!indice.has(registro[campo])) indice.set(registro[campo], []);
      indice.get(registro[campo]).push(registro);
    }
    return indice;
  }

  const configuracoes = () => Banco.buscar('configuracoes', 'loja') || Modelos.preparar('configuracoes', CONFIGURACAO_INICIAL);

  /* ======================================================================
     Períodos
     ====================================================================== */
  function periodo(tipo, de, ate) {
    const hoje = Datas.hoje();
    const primeiroDia = Datas.inicioDoMes(hoje);
    const intervalos = {
      'hoje': () => [hoje, hoje],
      'ontem': () => [Datas.somarDias(hoje, -1), Datas.somarDias(hoje, -1)],
      'esta-semana': () => [segundaFeira(hoje), hoje],
      '7-dias': () => [Datas.somarDias(hoje, -6), hoje],
      '30-dias': () => [Datas.somarDias(hoje, -29), hoje],
      'este-mes': () => [primeiroDia, hoje],
      'mes-passado': () => [Datas.somarMeses(primeiroDia, -1), Datas.somarDias(primeiroDia, -1)],
      'este-semestre': () => [`${hoje.slice(0, 4)}-${hoje.slice(5, 7) <= '06' ? '01' : '07'}-01`, hoje],
      'este-ano': () => [`${hoje.slice(0, 4)}-01-01`, hoje],
      'personalizado': () => (de <= ate ? [de, ate] : [ate, de])
    };
    const [inicio, fim] = intervalos[tipo]();
    return { periodo: tipo, inicio, fim };
  }

  /* A comparação usa sempre a mesma quantidade de dias, contados do começo do
     mês, semestre ou ano anterior. Quando ele é mais curto (31 de março contra
     fevereiro), vai até o último dia dele. */
  const MESES_ATE_O_ANTERIOR = { 'este-mes': 1, 'mes-passado': 1, 'este-semestre': 6, 'este-ano': 12 };

  function periodoAnterior({ periodo: tipo, inicio, fim }) {
    const dias = Datas.diferenca(inicio, fim) + 1;
    const vespera = Datas.somarDias(inicio, -1);
    if (MESES_ATE_O_ANTERIOR[tipo]) {
      const comeco = Datas.somarMeses(inicio, -MESES_ATE_O_ANTERIOR[tipo]);
      const termino = Datas.somarDias(comeco, dias - 1);
      return { inicio: comeco, fim: termino < vespera ? termino : vespera };
    }
    /* De segunda a quarta se compara com segunda a quarta, e não com sexta a domingo. */
    if (tipo === 'esta-semana') return { inicio: Datas.somarDias(inicio, -7), fim: Datas.somarDias(fim, -7) };
    return { inicio: Datas.somarDias(inicio, -dias), fim: vespera };
  }

  /* "25/12/2026" ou "01/12/2026 a 25/12/2026" */
  function descreverPeriodo({ inicio, fim }) {
    return inicio === fim ? Datas.formatar(inicio) : `${Datas.formatar(inicio)} a ${Datas.formatar(fim)}`;
  }

  /* ======================================================================
     Venda: descontos, taxas e lucro
     ====================================================================== */

  /* Divide um valor em partes proporcionais aos pesos. O arredondamento é para
     baixo e a sobra de centavos vai para a última parte que consiga recebê-la
     (um brinde de R$ 0,00 no fim da lista não tem de onde descontar). */
  function ratear(valor, pesos) {
    const soma = somar(pesos);
    if (!soma) return pesos.map(() => 0);
    const partes = pesos.map(peso => Math.floor(valor * peso / soma));
    let sobra = valor - somar(partes);
    for (let i = partes.length - 1; i >= 0 && sobra > 0; i--) {
      const cabe = Math.min(sobra, pesos[i] - partes[i]);
      partes[i] += cabe;
      sobra -= cabe;
    }
    return partes;
  }

  /* itens: [{ preco, quantidade, desconto, custo }] · desconto: o do total */
  function totalizar(itens, desconto = 0) {
    const liquidos = itens.map(item => item.preco * item.quantidade - (item.desconto || 0));
    const subtotal = somar(liquidos);
    const rateio = ratear(Math.min(desconto, subtotal), liquidos);
    return {
      itens: itens.map((item, i) => ({ ...item, descontoRateado: rateio[i], total: liquidos[i] - rateio[i] })),
      subtotal,
      desconto,
      total: subtotal - desconto,
      custo: somar(itens.map(item => item.custo * item.quantidade))
    };
  }

  /* Percentual cobrado pela maquininha, em centésimos de % (3,5% = 350). */
  function percentualDaTaxa(forma, parcelas = 1) {
    const { taxaDebito, taxasCredito } = configuracoes();
    if (forma === 'debito') return taxaDebito;
    if (forma === 'credito') return taxasCredito[(parcelas || 1) - 1] ?? taxasCredito.at(-1) ?? 0;
    return 0;
  }

  const valorDaTaxa = (valor, forma, parcelas) => Math.round(valor * percentualDaTaxa(forma, parcelas) / 10000);

  /* Um pagamento com valor null quer dizer "o restante". Assim, ao mudar o
     carrinho, o Pix de uma venda paga de um jeito só acompanha o total. */
  function completarPagamentos(pagamentos, total) {
    const definido = somar(pagamentos.map(p => p.valor ?? 0));
    return pagamentos.map(p => ({ ...p, valor: p.valor ?? Math.max(0, total - definido) }));
  }

  /* Mostra o resultado antes de fechar a venda. "falta" é quanto ainda não
     foi coberto pelos pagamentos (negativo quando passou). */
  function simularVenda({ itens, desconto = 0, pagamentos = [] }) {
    const totais = totalizar(itens, desconto);
    const taxas = somar(pagamentos.map(p => valorDaTaxa(p.valor, p.forma, p.parcelas)));
    const lucro = totais.total - totais.custo - taxas;
    return {
      ...totais, taxas, lucro,
      margem: totais.total ? lucro / totais.total : null,
      falta: totais.total - somar(pagamentos.map(p => p.valor))
    };
  }

  /* O desconto pode ser digitado em R$ ou em %. O que se guarda são centavos:
       valorDoDesconto(13000, { tipo: 'porcento', valor: 1000 }) → 1300
       valorDoDesconto(13000, { tipo: 'valor', valor: 500 })     → 500 */
  const valorDoDesconto = (base, { tipo, valor }) => (tipo === 'porcento' ? Math.round(base * valor / 10000) : valor);

  /* De um produto ou serviço, antes de taxas. Sem preço não há margem. */
  const margem = (preco, custo) => (preco ? (preco - custo) / preco : null);

  /* ----------------------------------------------------------------------
     Itens e pagamentos de cada venda
     ---------------------------------------------------------------------- */
  const indiceDeItens = guardarAteMudar(() => indexar(Banco.listar('itens'), 'vendaId'));
  const indiceDePagamentos = guardarAteMudar(() => indexar(Banco.listar('pagamentos'), 'vendaId'));

  const itensDaVenda = id => indiceDeItens().get(id) || [];
  const pagamentosDaVenda = id => (indiceDePagamentos().get(id) || []).filter(p => p.tipo !== 'devolucao');
  const devolucoesDaVenda = id => (indiceDePagamentos().get(id) || []).filter(p => p.tipo === 'devolucao');

  /* Custo, taxas e lucro de uma venda só (também serve para as canceladas). */
  function contasDaVenda(vendaId) {
    const venda = Banco.buscar('vendas', vendaId);
    const custo = somar(itensDaVenda(vendaId).map(item => item.custo * item.quantidade));
    const taxas = somar(pagamentosDaVenda(vendaId).map(p => p.taxa));
    const lucro = venda.total - custo - taxas;
    return { total: venda.total, custo, taxas, lucro, margem: venda.total ? lucro / venda.total : null };
  }

  /* Cada item na hora em que foi vendido, pelo preço cobrado por ele. O desconto
     dado no total da venda vem separado, em uma linha própria depois dos itens
     dela: dividido entre eles, uma capa de R$ 30,00 apareceria por R$ 28,93.
     A soma de "valor" é igual ao faturamento.
     [{ venda, item, valor }], e no desconto da venda não há "item". */
  function itensVendidos({ inicio, fim }) {
    const doPeriodo = Banco.listar('vendas', ({ status, data }) =>
      status === 'concluida' && Datas.dia(data) >= inicio && Datas.dia(data) <= fim);
    doPeriodo.sort((a, b) => (a.data === b.data ? a.numero - b.numero : a.data < b.data ? -1 : 1));
    return doPeriodo.flatMap(venda => {
      const itens = itensDaVenda(venda.id).map(item => ({ venda, item, valor: item.total + item.descontoRateado }));
      return venda.desconto > 0 ? [...itens, { venda, item: null, valor: -venda.desconto }] : itens;
    });
  }

  /* ----------------------------------------------------------------------
     Pedaços: cada venda é cortada em "item × forma de pagamento".
     Uma capinha paga metade no Pix e metade no crédito vira dois pedaços.
     Assim, qualquer filtro (categoria, forma) e qualquer agrupamento soma os
     mesmos pedaços, e a soma das partes é sempre igual ao total.
     ---------------------------------------------------------------------- */
  const pedacos = guardarAteMudar(() =>
    Banco.listar('vendas', { status: 'concluida' }).flatMap(pedacosDaVenda));

  function pedacosDaVenda(venda) {
    const itens = itensDaVenda(venda.id);
    const pagos = pagamentosDaVenda(venda.id);
    const totais = itens.map(item => item.total);
    const valores = pagos.length ? pagos.map(p => p.valor) : [0];
    const faturamento = cruzar(totais, valores, venda.total);
    const custo = cruzar(itens.map(item => item.custo * item.quantidade), valores, venda.total);
    const taxa = cruzar(totais, pagos.length ? pagos.map(p => p.taxa) : [0], venda.total);

    return itens.flatMap((item, i) => valores.map((_, p) => ({
      venda,
      item,
      forma: pagos[p]?.forma || 'gratis',
      dia: Datas.dia(venda.data),
      faturamento: faturamento[i][p],
      custo: custo[i][p],
      taxa: taxa[i][p]
    })));
  }

  /* Monta a tabela item × pagamento sem perder centavos: arredonda os valores
     acumulados e tira a diferença entre vizinhos. Cada linha e cada coluna
     continuam somando exatamente o valor original. */
  function cruzar(linhas, colunas, total) {
    const acumulado = (l, c) => {
      const ateLinha = somar(linhas.slice(0, l));
      /* Venda sem valor (retorno em garantia) tem custo, mas não tem pagamento. */
      if (!total) return c ? ateLinha : 0;
      return Math.round(ateLinha * somar(colunas.slice(0, c)) / total);
    };
    return linhas.map((_, l) => colunas.map((_, c) =>
      acumulado(l + 1, c + 1) - acumulado(l, c + 1) - acumulado(l + 1, c) + acumulado(l, c)));
  }

  /* ======================================================================
     Indicadores
     filtros: { inicio, fim, vendedorId, tecnicoId, clienteId, categoria,
                forma, tipo ("produto" ou "servico"), produtoId, vendaIds, itemIds }
     Todos são opcionais. "nenhum" em vendedorId traz as vendas sem vendedor.
     vendaIds e itemIds são Set: servem para somar o resultado de uma busca. Em
     itemIds vão as chaves que agrupar(filtros, 'produto') devolve.
     ====================================================================== */
  function filtrar(filtros = {}) {
    const igual = (procurado, valor) => !procurado || (procurado === 'nenhum' ? !valor : procurado === valor);
    return pedacos().filter(({ venda, item, forma, dia }) =>
      (!filtros.inicio || dia >= filtros.inicio) &&
      (!filtros.fim || dia <= filtros.fim) &&
      igual(filtros.vendedorId, venda.vendedorId) &&
      igual(filtros.tecnicoId, venda.tecnicoId) &&
      igual(filtros.clienteId, venda.clienteId) &&
      igual(filtros.categoria, item.categoria) &&
      igual(filtros.forma, forma) &&
      igual(filtros.tipo, item.tipo) &&
      igual(filtros.produtoId, item.produtoId) &&
      (!filtros.vendaIds || filtros.vendaIds.has(venda.id)) &&
      (!filtros.itemIds || filtros.itemIds.has(chaveDoItem(item))));
  }

  /* Um item sem cadastro (mão de obra digitada na OS) é reconhecido pelo nome. */
  const chaveDoItem = item => item.produtoId || item.servicoId || item.nome;

  function resumirPedacos(lista) {
    const vendas = new Set();
    const itens = new Set();
    const r = { faturamento: 0, custo: 0, taxas: 0, lucro: 0, produtos: 0, servicos: 0, quantidade: 0 };
    for (const pedaco of lista) {
      r.faturamento += pedaco.faturamento;
      r.custo += pedaco.custo;
      r.taxas += pedaco.taxa;
      r[pedaco.item.tipo === 'servico' ? 'servicos' : 'produtos'] += pedaco.faturamento;
      vendas.add(pedaco.venda.id);
      /* Um item pago em duas formas aparece duas vezes, mas é um item só. */
      if (!itens.has(pedaco.item.id)) r.quantidade += pedaco.item.quantidade;
      itens.add(pedaco.item.id);
    }
    r.lucro = r.faturamento - r.custo - r.taxas;
    r.margem = r.faturamento ? r.lucro / r.faturamento : null;
    r.vendas = vendas.size;
    r.ticket = r.vendas ? Math.round(r.faturamento / r.vendas) : 0;
    return r;
  }

  /* { faturamento, custo, taxas, lucro, margem, vendas, ticket, produtos,
       servicos, quantidade } — "produtos" e "servicos" são faturamento. */
  const resumo = filtros => resumirPedacos(filtrar(filtros));

  /* Variação em fração (0.12 = 12%). Sem valor anterior não há comparação. */
  const variar = (atual, anterior) => (anterior ? (atual - anterior) / Math.abs(anterior) : null);

  /* { atual, anterior, variacao: { faturamento, lucro, … }, periodoAnterior }
     A variação da margem é a diferença entre as duas (pontos percentuais). */
  function comparar(filtros) {
    const antes = periodoAnterior(filtros);
    const atual = resumo(filtros);
    const anterior = resumo({ ...filtros, ...antes });
    const campos = ['faturamento', 'lucro', 'vendas', 'ticket', 'produtos', 'servicos', 'quantidade'];
    const variacao = Object.fromEntries(campos.map(campo => [campo, variar(atual[campo], anterior[campo])]));
    const temMargens = atual.margem !== null && anterior.margem !== null;
    variacao.margem = temMargens ? atual.margem - anterior.margem : null;
    return { atual, anterior, variacao, periodoAnterior: antes };
  }

  /* ----------------------------------------------------------------------
     Agrupamentos
     ---------------------------------------------------------------------- */
  const GRUPOS = {
    produto: ({ item }) => [chaveDoItem(item), item.nome],
    categoria: ({ item }) => [item.categoria, Listas.categoriasDeVenda[item.categoria]],
    tipo: ({ item }) => [item.tipo, item.tipo === 'servico' ? 'Serviços' : 'Produtos'],
    vendedor: ({ venda }) => [venda.vendedorId, Banco.nome('equipe', venda.vendedorId, 'Sem vendedor')],
    tecnico: ({ venda }) => [venda.tecnicoId, Banco.nome('equipe', venda.tecnicoId, 'Sem técnico')],
    cliente: ({ venda }) => [venda.clienteId, Banco.nome('clientes', venda.clienteId, 'Cliente não informado')],
    pagamento: ({ forma }) => [forma, Listas.formas[forma] || 'Sem cobrança'],
    diaDaSemana: ({ dia }) => [Datas.diaDaSemana(dia), Datas.DIAS_DA_SEMANA[Datas.diaDaSemana(dia)]],
    hora: ({ venda }) => [Number(Datas.hora(venda.data).slice(0, 2)), rotuloDaHora(Datas.hora(venda.data).slice(0, 2))],
    dia: ({ dia }) => [dia, Datas.formatar(dia)],
    semana: ({ dia }) => [segundaFeira(dia), `Semana de ${Datas.curta(segundaFeira(dia))}`],
    mes: ({ dia }) => [Datas.mes(dia), Texto.maiuscula(Datas.nomeDoMes(dia))]
  };
  const EM_ORDEM_DE_TEMPO = ['dia', 'semana', 'mes'];

  const segundaFeira = dia => Datas.somarDias(dia, -((Datas.diaDaSemana(dia) + 6) % 7));

  /* Cada grupo: { chave, rotulo, ...os mesmos campos de resumo() }.
     Vem do maior faturamento para o menor. Datas e horários vêm em ordem, e
     os dias da semana e as horas sem venda aparecem com zero. */
  function agrupar(filtros, campo) {
    const grupos = new Map();
    for (const pedaco of filtrar(filtros)) {
      const [chave, rotulo] = GRUPOS[campo](pedaco);
      if (!grupos.has(chave)) grupos.set(chave, { rotulo, pedacos: [] });
      grupos.get(chave).pedacos.push(pedaco);
    }
    const lista = [...grupos].map(([chave, g]) => ({ chave, rotulo: g.rotulo, ...resumirPedacos(g.pedacos) }));
    if (campo === 'diaDaSemana') return completarGrupos(lista, SEGUNDA_A_DOMINGO, dia => Datas.DIAS_DA_SEMANA[dia]);
    if (campo === 'hora') return completarGrupos(lista, horasDaLoja(lista.map(g => g.chave)), rotuloDaHora);
    if (EM_ORDEM_DE_TEMPO.includes(campo)) return lista.sort((a, b) => (a.chave < b.chave ? -1 : 1));
    return lista.sort((a, b) => b.faturamento - a.faturamento || b.quantidade - a.quantidade);
  }

  const SEGUNDA_A_DOMINGO = [1, 2, 3, 4, 5, 6, 0];
  const rotuloDaHora = hora => `${String(hora).padStart(2, '0')}h`;

  function completarGrupos(lista, chaves, rotular) {
    const encontrados = new Map(lista.map(grupo => [grupo.chave, grupo]));
    return chaves.map(chave => encontrados.get(chave) || { chave, rotulo: rotular(chave), ...resumirPedacos([]) });
  }

  /* Das 8h às 18h, esticando quando houve venda fora desse horário. */
  function horasDaLoja(comVenda) {
    const primeira = Math.min(8, ...comVenda);
    const ultima = Math.max(18, ...comVenda);
    return Array.from({ length: ultima - primeira + 1 }, (_, i) => primeira + i);
  }

  /* ----------------------------------------------------------------------
     Série no tempo: um ponto por hora, dia, semana ou mês, conforme o tamanho
     do período. Dias sem venda aparecem com zero, para o gráfico não mentir.
     ---------------------------------------------------------------------- */
  function passoDaSerie({ inicio, fim }) {
    const dias = Datas.diferenca(inicio, fim) + 1;
    if (dias === 1) return 'hora';
    if (dias <= 45) return 'dia';
    return dias <= 180 ? 'semana' : 'mes';
  }

  /* [{ chave, rotulo, passo, faturamento, lucro, vendas, … }] */
  function serie(filtros) {
    const passo = passoDaSerie(filtros);
    const grupos = agrupar(filtros, passo);
    const completos = passo === 'hora' ? grupos : completarGrupos(grupos, chavesDaSerie(passo, filtros), String);
    return completos.map(grupo => ({ ...grupo, passo, rotulo: rotuloDaSerie(passo, grupo.chave) }));
  }

  function chavesDaSerie(passo, { inicio, fim }) {
    const avancar = {
      dia: chave => Datas.somarDias(chave, 1),
      semana: chave => Datas.somarDias(chave, 7),
      mes: chave => Datas.mes(Datas.somarMeses(`${chave}-01`, 1))
    }[passo];
    const primeira = { dia: inicio, semana: segundaFeira(inicio), mes: Datas.mes(inicio) }[passo];
    const limite = passo === 'mes' ? Datas.mes(fim) : fim;
    const chaves = [];
    for (let chave = primeira; chave <= limite; chave = avancar(chave)) chaves.push(chave);
    return chaves;
  }

  function rotuloDaSerie(passo, chave) {
    if (passo === 'hora') return rotuloDaHora(chave);
    return passo === 'mes' ? Datas.mesCurto(chave) : Datas.curta(chave);
  }

  /* Meta do mês: conta os dias que faltam incluindo hoje. */
  function meta() {
    const hoje = Datas.hoje();
    const alvo = configuracoes().metaMensal;
    const vendido = resumo({ inicio: Datas.inicioDoMes(hoje), fim: hoje }).faturamento;
    const falta = Math.max(0, alvo - vendido);
    const diasRestantes = Datas.diferenca(hoje, Datas.fimDoMes(hoje)) + 1;
    return {
      alvo, vendido, falta, diasRestantes,
      progresso: alvo ? vendido / alvo : null,
      porDia: Math.ceil(falta / diasRestantes)
    };
  }

  /* ======================================================================
     Ordens de serviço
     ====================================================================== */
  const ENCERRADAS = ['entregue', 'cancelado'];
  const ordemAberta = ordem => !ENCERRADAS.includes(ordem.status);

  const indiceDeSinais = guardarAteMudar(() =>
    indexar(Banco.listar('pagamentos', p => p.tipo === 'sinal' && !p.devolvidoEm), 'ordemId'));
  const sinaisDaOrdem = id => indiceDeSinais().get(id) || [];

  /* Aceita o registro da OS, o id, ou o rascunho de um formulário. */
  function ordem(ordemOuId) {
    const os = typeof ordemOuId === 'string' ? Banco.buscar('ordens', ordemOuId) : ordemOuId;
    const hoje = Datas.hoje();
    const pecas = somar(os.pecas.map(p => p.preco * p.quantidade));
    const maoDeObra = somar(os.servicos.map(s => s.preco));
    const sinal = somar(sinaisDaOrdem(os.id).map(p => p.valor));
    const total = pecas + maoDeObra - (os.desconto || 0);
    const aberta = ordemAberta(os);
    const atrasada = aberta && os.status !== 'pronto' && Boolean(os.prazo) && os.prazo < hoje;
    const garantiaAte = os.entregueEm ? Datas.somarDias(os.entregueEm, os.garantiaDias) : null;
    return {
      pecas, maoDeObra, total, sinal,
      aPagar: total - sinal,
      custo: somar(os.pecas.map(p => p.custo * p.quantidade)) + somar(os.servicos.map(s => s.custo)),
      aberta,
      atrasada,
      diasDeAtraso: atrasada ? Datas.diferenca(os.prazo, hoje) : 0,
      diasPronta: os.status === 'pronto' && os.prontoEm ? Datas.diferenca(os.prontoEm, hoje) : 0,
      garantiaAte,
      emGarantia: Boolean(garantiaAte) && os.status === 'entregue' && garantiaAte >= hoje,
      faltaPecas: aberta ? pecasEmFalta(os) : []
    };
  }

  /* Peças que a OS precisa e que não estão na prateleira.
     [{ produtoId, nome, precisa, tem }] */
  function pecasEmFalta(os) {
    const precisa = new Map();
    os.pecas.forEach(p => precisa.set(p.produtoId, (precisa.get(p.produtoId) || 0) + p.quantidade));
    return [...precisa]
      .map(([produtoId, quantidade]) => {
        const produto = Banco.buscar('produtos', produtoId);
        return { produtoId, nome: produto?.nome || 'Peça', precisa: quantidade, tem: produto?.estoque || 0 };
      })
      .filter(falta => falta.tem < falta.precisa);
  }

  /* ======================================================================
     Estoque
     ====================================================================== */

  /* Reservado não é guardado: é a soma das peças das OS que ainda não foram
     entregues nem canceladas. Assim ele nunca fica desatualizado. */
  const reservas = guardarAteMudar(() => {
    const mapa = new Map();
    Banco.listar('ordens', ordemAberta).forEach(os => os.pecas.forEach(peca =>
      mapa.set(peca.produtoId, (mapa.get(peca.produtoId) || 0) + peca.quantidade)));
    return mapa;
  });

  const estoqueReservado = id => reservas().get(id) || 0;

  /* Pode ficar negativo: é uma peça prometida em OS que ainda precisa chegar. */
  const estoqueDisponivel = id => (Banco.buscar('produtos', id)?.estoque || 0) - estoqueReservado(id);

  /* Mínimo zero significa "não me avise sobre este produto". */
  function estoqueEstaBaixo(produto) {
    const disponivel = estoqueDisponivel(produto.id);
    return produto.ativo && (disponivel < 0 || (produto.minimo > 0 && disponivel <= produto.minimo));
  }

  const ultimasVendas = guardarAteMudar(() => {
    const mapa = new Map();
    pedacos().forEach(({ item, venda }) => {
      if (item.produtoId && venda.data > (mapa.get(item.produtoId) || '')) mapa.set(item.produtoId, venda.data);
    });
    return mapa;
  });

  /* { reservado, disponivel, baixo, margem, ultimaVenda, diasParado } */
  function produto(id) {
    const p = Banco.buscar('produtos', id);
    const ultimaVenda = ultimasVendas().get(id) || null;
    return {
      reservado: estoqueReservado(id),
      disponivel: estoqueDisponivel(id),
      baixo: estoqueEstaBaixo(p),
      margem: margem(p.preco, p.custo),
      ultimaVenda,
      /* Quem nunca vendeu conta desde o cadastro. */
      diasParado: Datas.diferenca(ultimaVenda || p.criadoEm, Datas.hoje())
    };
  }

  const produtosAtivos = () => Banco.listar('produtos', { ativo: true });
  const estoqueBaixo = () => produtosAtivos().filter(estoqueEstaBaixo);
  const estoqueParado = (dias = 60) => produtosAtivos().filter(p => p.estoque > 0 && produto(p.id).diasParado >= dias);

  /* { custo, venda, unidades } de tudo que está na prateleira. */
  function valorEmEstoque() {
    const produtos = produtosAtivos().filter(p => p.estoque > 0);
    return {
      custo: somar(produtos.map(p => p.custo * p.estoque)),
      venda: somar(produtos.map(p => p.preco * p.estoque)),
      unidades: somar(produtos.map(p => p.estoque))
    };
  }

  /* Procura produtos e serviços ativos por nome ou código. O código exato vem
     primeiro, para o leitor de código de barras acertar de primeira.
     [{ tipo, id, nome, codigo, preco, custo, categoria, disponivel }] */
  function procurarItens(texto, { produtos = true, servicos = true, limite = 8 } = {}) {
    const lista = [
      ...(produtos ? produtosAtivos().map(p => ({ ...p, tipo: 'produto', disponivel: estoqueDisponivel(p.id) })) : []),
      ...(servicos ? Banco.listar('servicos', { ativo: true }).map(s => ({
        ...s, tipo: 'servico', codigo: '', categoria: 'servicos', disponivel: null
      })) : [])
    ];
    return maisParecidos(lista, texto, item => [item.codigo, item.nome]).slice(0, limite);
  }

  /* Procura clientes ativos por nome ou por parte do telefone. */
  function procurarClientes(texto, limite = 8) {
    return maisParecidos(Banco.listar('clientes', { ativo: true }), texto, c => [c.whatsapp, c.nome]).slice(0, limite);
  }

  /* Ordem: código igual, nome que começa com o texto, nome que contém. */
  function maisParecidos(lista, texto, camposDe) {
    const busca = Texto.normalizar(texto);
    const numeros = /^[\d\s().+-]+$/.test(busca) ? Texto.digitos(busca) : '';
    const nota = item => {
      const [codigo, nome] = camposDe(item);
      if (codigo && Texto.normalizar(codigo) === busca) return 3;
      if (Texto.normalizar(nome).startsWith(busca)) return 2;
      if (Texto.contem(nome, busca)) return 1;
      return codigo && ((numeros.length > 3 && codigo.includes(numeros)) || Texto.normalizar(codigo).startsWith(busca)) ? 1 : 0;
    };
    return lista
      .map(item => ({ item, pontos: nota(item) }))
      .filter(({ pontos }) => pontos > 0)
      .sort((a, b) => b.pontos - a.pontos || a.item.nome.localeCompare(b.item.nome, 'pt-BR'))
      .map(({ item }) => item);
  }

  /* ======================================================================
     Contas a pagar e a receber
     ====================================================================== */

  /* { aberto, vencida, diasDeAtraso, situacao }
     situacao: "aberta", "parcial", "vencida", "paga" ou "cancelada" */
  function conta(contaOuId) {
    const c = typeof contaOuId === 'string' ? Banco.buscar('contas', contaOuId) : contaOuId;
    const aberto = c.status === 'aberta' ? c.valor - c.valorPago : 0;
    const vencida = aberto > 0 && Boolean(c.vencimento) && c.vencimento < Datas.hoje();
    let situacao = c.status;
    if (vencida) situacao = 'vencida';
    else if (aberto > 0 && c.valorPago > 0) situacao = 'parcial';
    return { aberto, vencida, situacao, diasDeAtraso: vencida ? Datas.diferenca(c.vencimento, Datas.hoje()) : 0 };
  }

  /* tipo: "receber" ou "pagar" */
  const totalEmAberto = (tipo, filtro = () => true) =>
    somar(Banco.listar('contas', { tipo, status: 'aberta' }).filter(filtro).map(c => c.valor - c.valorPago));

  /* ======================================================================
     Clientes
     ====================================================================== */
  const contasPorCliente = guardarAteMudar(() => indexar(Banco.listar('contas', { tipo: 'receber', status: 'aberta' }), 'clienteId'));
  const saldoCliente = id => somar((contasPorCliente().get(id) || []).map(c => c.valor - c.valorPago));

  const vendasPorCliente = guardarAteMudar(() => indexar(Banco.listar('vendas', { status: 'concluida' }), 'clienteId'));
  const ordensPorCliente = guardarAteMudar(() => indexar(Banco.listar('ordens'), 'clienteId'));

  /* { compras, consertos, totalGasto, ultimaCompra, diasSemComprar, emAberto }
     Um conserto entregue também é uma venda, mas conta só como conserto. */
  function cliente(id) {
    const vendas = vendasPorCliente().get(id) || [];
    const datas = vendas.map(v => v.data).sort();
    const ultimaCompra = datas.at(-1) || null;
    return {
      compras: vendas.filter(v => !v.ordemId).length,
      consertos: (ordensPorCliente().get(id) || []).filter(os => os.status !== 'cancelado').length,
      totalGasto: somar(vendas.map(v => v.total)),
      ultimaCompra,
      diasSemComprar: ultimaCompra ? Datas.diferenca(ultimaCompra, Datas.hoje()) : null,
      emAberto: saldoCliente(id)
    };
  }

  /* Outro cliente com o mesmo número, ou null. Procura também nos desativados,
     mas dá preferência a um ativo. */
  function clienteComTelefone(telefone, ignorarId = null) {
    const numero = Texto.lerTelefone(telefone);
    if (numero.length < 10) return null;
    const iguais = Banco.listar('clientes', c => c.id !== ignorarId && c.whatsapp === numero);
    return iguais.find(c => c.ativo) || iguais[0] || null;
  }

  /* "2026-12-25". Quem nasceu em 29 de fevereiro comemora no dia 28 quando o ano
     não tem o dia 29. */
  function aniversarioNesteAno({ aniversario }) {
    const dia = `${Datas.hoje().slice(0, 4)}-${aniversario}`;
    return Datas.valido(dia) ? dia : dia.replace('02-29', '02-28');
  }

  /* mes: "12". Vêm em ordem de dia. */
  const aniversariantes = (mes = Datas.hoje().slice(5, 7)) =>
    Banco.listar('clientes', c => c.ativo && c.aniversario.startsWith(`${mes}-`))
      .sort((a, b) => (a.aniversario < b.aniversario ? -1 : 1));

  /* ======================================================================
     Caixa: só o dinheiro em espécie. Pix e cartão ficam em recebimentos().
     ====================================================================== */
  const ENTRADAS = ['venda', 'sinal', 'recebimento', 'estorno'];
  const entra = pagamento => ENTRADAS.includes(pagamento.tipo);

  const caixaAberto = () => Banco.listar('caixa', { status: 'aberto' })[0] || null;

  /* { inicial, entradas, saidas, reforcos, sangrias, esperado, movimentos }
     movimentos: [{ data, tipo, descricao, valor }], negativo quando sai. */
  function caixa(caixaOuId) {
    const c = typeof caixaOuId === 'string' ? Banco.buscar('caixa', caixaOuId) : caixaOuId;
    const pagamentos = Banco.listar('pagamentos', { caixaId: c.id }).map(p => ({
      data: p.data, tipo: p.tipo, descricao: descreverPagamento(p), valor: entra(p) ? p.valor : -p.valor
    }));
    const avulsos = c.movimentos.map(m => ({
      data: m.data, tipo: m.tipo, descricao: m.motivo, valor: m.tipo === 'reforco' ? m.valor : -m.valor
    }));
    const soma = (lista, teste) => Math.abs(somar(lista.filter(teste).map(m => m.valor)));
    const entradas = soma(pagamentos, m => m.valor > 0);
    const saidas = soma(pagamentos, m => m.valor < 0);
    const reforcos = soma(avulsos, m => m.valor > 0);
    const sangrias = soma(avulsos, m => m.valor < 0);
    return {
      inicial: c.valorInicial, entradas, saidas, reforcos, sangrias,
      esperado: c.valorInicial + entradas - saidas + reforcos - sangrias,
      movimentos: [...pagamentos, ...avulsos].sort((a, b) => (a.data < b.data ? 1 : -1))
    };
  }

  /* "Venda 123", "Sinal da OS 1042", "Aluguel"… */
  function descreverPagamento(p) {
    const venda = p.vendaId && Banco.buscar('vendas', p.vendaId);
    const os = p.ordemId && Banco.buscar('ordens', p.ordemId);
    const contaPaga = p.contaId && Banco.buscar('contas', p.contaId);
    const origem = contaPaga?.descricao || (os && `OS ${os.numero}`) || (venda && `Venda ${venda.numero}`) || 'Movimento';
    const modelos = {
      venda: venda ? `Venda ${venda.numero}` : origem,
      sinal: `Sinal da ${origem}`,
      recebimento: `Recebimento: ${origem}`,
      pagamento: `Pagamento: ${origem}`,
      devolucao: `Devolução: ${origem}`,
      estorno: `Estorno: ${origem}`
    };
    return modelos[p.tipo];
  }

  /* Dinheiro que entrou de verdade no período, por forma. Fiado não conta: o
     cliente ainda não pagou. [{ forma, rotulo, entradas, devolucoes, total }] */
  function recebimentos({ inicio, fim }) {
    const doPeriodo = Banco.listar('pagamentos', p => {
      const dia = Datas.dia(p.data);
      return p.forma !== 'fiado' && p.tipo !== 'pagamento' && p.tipo !== 'estorno' && dia >= inicio && dia <= fim;
    });
    return Object.entries(Listas.formas).filter(([forma]) => forma !== 'fiado').map(([forma, rotulo]) => {
      const daForma = doPeriodo.filter(p => p.forma === forma);
      const entradas = somar(daForma.filter(entra).map(p => p.valor));
      const devolucoes = somar(daForma.filter(p => !entra(p)).map(p => p.valor));
      return { forma, rotulo, entradas, devolucoes, total: entradas - devolucoes };
    });
  }

  /* O que volta para o cliente se a venda for cancelada agora.
     O sinal fica na OS, porque ela volta para Pronto e continua valendo. Com
     cancelarOS, a OS é cancelada junto e o sinal também volta para o cliente.
     { total, sinal, pagamentos: [{ forma, valor }], fiadoEmAberto } */
  function devolucaoPrevista(vendaId, { cancelarOS = false } = {}) {
    const pagos = pagamentosDaVenda(vendaId);
    const contas = Banco.listar('contas', c => c.vendaId === vendaId && c.status !== 'cancelada');
    const recebidosDepois = contas.flatMap(c => Banco.listar('pagamentos', { contaId: c.id, tipo: 'recebimento' }))
      .filter(p => !p.devolvidoEm);
    const sinais = pagos.filter(p => p.tipo === 'sinal');
    const noAto = pagos.filter(p => p.tipo === 'venda' && p.forma !== 'fiado');
    const pagamentos = [...(cancelarOS ? sinais : []), ...noAto, ...recebidosDepois]
      .map(({ id, forma, valor, contaId }) => ({ id, forma, valor, contaId }));
    return {
      total: somar(pagamentos.map(p => p.valor)),
      sinal: somar(sinais.map(p => p.valor)),
      pagamentos,
      fiadoEmAberto: somar(contas.map(c => conta(c).aberto))
    };
  }

  /* ======================================================================
     Resultado do mês e comissões
     ====================================================================== */

  /* mes: "2026-12". A despesa entra no mês do vencimento, paga ou não.
     Compra de estoque fica fora: o custo já é descontado em cada venda. */
  function resultadoDoMes(mes = Datas.mes(Datas.hoje())) {
    const inicio = `${mes}-01`;
    const fim = Datas.fimDoMes(inicio);
    const vendas = resumo({ inicio, fim });
    const contas = Banco.listar('contas', c =>
      c.tipo === 'pagar' && c.status !== 'cancelada' && c.categoria !== 'compra-estoque' &&
      c.vencimento >= inicio && c.vencimento <= fim);
    const despesas = [...indexar(contas, 'categoria')]
      .map(([categoria, lista]) => ({ categoria, rotulo: Listas.despesas[categoria] || categoria, valor: somar(lista.map(c => c.valor)) }))
      .sort((a, b) => b.valor - a.valor);

    /* Fiado recebido no cartão paga taxa, mas a venda já foi contada antes. */
    const taxasDeRecebimento = somar(Banco.listar('pagamentos', p =>
      p.tipo === 'recebimento' && !p.devolvidoEm && Datas.mes(p.data) === mes).map(p => p.taxa));

    const totalDespesas = somar(despesas.map(d => d.valor)) + taxasDeRecebimento;
    return {
      mes, faturamento: vendas.faturamento, lucroBruto: vendas.lucro,
      despesas, taxasDeRecebimento, totalDespesas,
      resultado: vendas.lucro - totalDespesas
    };
  }

  /* Vendedor ganha sobre o total das vendas de balcão que fez. Técnico ganha
     sobre a mão de obra das OS que entregou.
     [{ membro, base, valor, pago, aPagar, vendaIds }] */
  function comissoes({ inicio, fim }) {
    const porPessoa = new Map();
    const doPeriodo = Banco.listar('vendas', v =>
      v.status === 'concluida' && Datas.dia(v.data) >= inicio && Datas.dia(v.data) <= fim);

    for (const venda of doPeriodo) {
      const parte = comissaoDaVenda(venda);
      if (!parte) continue;
      const linha = porPessoa.get(parte.membro.id) ||
        { membro: parte.membro, base: 0, valor: 0, pago: 0, aPagar: 0, vendaIds: [] };
      const pagaAntes = Boolean(venda.comissaoContaId);
      const valor = pagaAntes ? venda.comissaoPaga : parte.valor;
      linha.base += parte.base;
      linha.valor += valor;
      linha[pagaAntes ? 'pago' : 'aPagar'] += valor;
      if (!pagaAntes && valor > 0) linha.vendaIds.push(venda.id);
      porPessoa.set(parte.membro.id, linha);
    }
    return [...porPessoa.values()].sort((a, b) => b.valor - a.valor);
  }

  /* { membro, base, percentual, valor } ou null se ninguém ganha comissão. */
  function comissaoDaVenda(venda) {
    const config = configuracoes();
    const deOrdem = Boolean(venda.ordemId);
    const membro = Banco.buscar('equipe', deOrdem ? venda.tecnicoId : venda.vendedorId);
    if (!membro) return null;
    const percentual = deOrdem
      ? membro.comissaoTecnico ?? config.comissaoTecnico
      : membro.comissaoVendedor ?? config.comissaoVendedor;
    const base = deOrdem
      ? somar(itensDaVenda(venda.id).filter(item => item.tipo === 'servico').map(item => item.total))
      : venda.total;
    return { membro, base, percentual, valor: Math.round(base * percentual / 10000) };
  }

  /* ======================================================================
     Situação atual e alertas (sempre de agora, sem filtro de período)
     ====================================================================== */
  function situacaoAtual() {
    return {
      ordensAbertas: Banco.listar('ordens', ordemAberta).length,
      ordensAtrasadas: Banco.listar('ordens', os => ordem(os).atrasada).length,
      valorAReceber: totalEmAberto('receber'),
      estoqueBaixo: estoqueBaixo().length
    };
  }

  /* [{ id, tipo, gravidade, titulo, detalhe, secao, registroId, mensagem }]
     gravidade: "urgente", "atencao" ou "info", já nesta ordem.
     mensagem (opcional) é o que passar para Mensagens.abrir. */
  function alertas() {
    const ordem = ['urgente', 'atencao', 'info'];
    return [...alertasDeOrdens(), ...alertasDeContas(), ...alertasDeEstoque(), ...alertasDaLoja()]
      .sort((a, b) => ordem.indexOf(a.gravidade) - ordem.indexOf(b.gravidade));
  }

  function alertasDeOrdens() {
    return Banco.listar('ordens', ordemAberta).flatMap(os => {
      const { diasDeAtraso, diasPronta } = ordem(os);
      const base = {
        id: `os-${os.id}`, secao: 'ordens', registroId: os.id,
        detalhe: `${os.modelo}, ${Banco.nome('clientes', os.clienteId, 'cliente não informado')}`
      };
      if (diasDeAtraso) {
        return { ...base, tipo: 'os-atrasada', gravidade: 'urgente', titulo: `OS ${os.numero} atrasada há ${Texto.plural(diasDeAtraso, 'dia', 'dias')}` };
      }
      if (diasPronta > 7) {
        return {
          ...base, tipo: 'os-pronta', gravidade: 'atencao', mensagem: { tipo: 'pronto', ordemId: os.id },
          titulo: `OS ${os.numero} pronta há ${diasPronta} dias sem retirada`
        };
      }
      return [];
    });
  }

  function alertasDeContas() {
    return Banco.listar('contas', { status: 'aberta' }).flatMap(c => {
      const { aberto, vencida, diasDeAtraso } = conta(c);
      if (!vencida && c.vencimento !== Datas.hoje()) return [];
      const quando = vencida ? `venceu ${Datas.relativa(c.vencimento)}` : 'vence hoje';
      const quem = c.tipo === 'receber' ? Banco.nome('clientes', c.clienteId, c.descricao) : c.descricao;
      return {
        id: `conta-${c.id}`, tipo: c.tipo === 'pagar' ? 'conta-a-pagar' : 'conta-a-receber',
        gravidade: vencida ? 'urgente' : 'atencao', secao: 'financeiro', registroId: c.id,
        titulo: c.tipo === 'receber' ? `${quem} deve ${Dinheiro.formatar(aberto)}` : `Pagar ${quem}: ${Dinheiro.formatar(aberto)}`,
        detalhe: Texto.maiuscula(quando),
        diasDeAtraso,
        mensagem: c.tipo === 'receber' && c.clienteId ? { tipo: 'cobranca', contaId: c.id } : undefined
      };
    });
  }

  function alertasDeEstoque() {
    return estoqueBaixo().map(p => {
      const disponivel = estoqueDisponivel(p.id);
      return {
        id: `estoque-${p.id}`, tipo: 'estoque-baixo', gravidade: disponivel <= 0 ? 'urgente' : 'atencao',
        secao: 'estoque', registroId: p.id,
        titulo: `${p.nome}: ${descreverEstoque(disponivel)}`,
        detalhe: `Mínimo de ${p.minimo}${p.fornecedor ? `, fornecedor ${p.fornecedor}` : ''}`
      };
    });
  }

  function descreverEstoque(disponivel) {
    if (disponivel < 0) return `${disponivel === -1 ? 'falta 1' : `faltam ${-disponivel}`} para as OS`;
    if (disponivel === 0) return 'acabou';
    return disponivel === 1 ? 'resta 1' : `restam ${disponivel}`;
  }

  function alertasDaLoja() {
    const lista = [];
    const aberto = caixaAberto();
    if (aberto && Datas.dia(aberto.abertoEm) < Datas.hoje()) {
      lista.push({
        id: 'caixa', tipo: 'caixa', gravidade: 'atencao', secao: 'financeiro', registroId: 'caixa',
        titulo: `Caixa aberto desde ${Datas.curta(aberto.abertoEm)}`, detalhe: 'Conte a gaveta e feche o caixa'
      });
    }
    const dias = diasSemBackup();
    if (dias > 7) {
      lista.push({
        id: 'backup', tipo: 'backup', gravidade: 'atencao', secao: 'configuracoes', registroId: 'backup',
        titulo: configuracoes().ultimoBackupEm ? `Último backup há ${dias} dias` : `Nenhum backup em ${dias} dias de uso`,
        detalhe: 'Baixe uma cópia para não perder os dados'
      });
    }
    /* A taxa fica gravada em cada venda: preencher depois não corrige as antigas. */
    if (configuracoes().pendentes.includes('taxas') && Banco.listar('produtos').length) {
      lista.push({
        id: 'taxas', tipo: 'taxas', gravidade: 'atencao', secao: 'configuracoes', registroId: 'taxas',
        titulo: 'Taxas da maquininha em branco', detalhe: 'O lucro das vendas no cartão sai maior do que é'
      });
    }
    if (Banco.espacoUsado() > 0.8) {
      lista.push({
        id: 'espaco', tipo: 'espaco', gravidade: 'urgente', secao: 'configuracoes', registroId: 'backup',
        titulo: `Espaço do navegador ${Numeros.porcentagem(Banco.espacoUsado(), 0)} cheio`,
        detalhe: 'Baixe um backup antes que não caiba mais'
      });
    }
    aniversariantes().filter(c => aniversarioNesteAno(c) === Datas.hoje()).forEach(c => lista.push({
      id: `aniversario-${c.id}`, tipo: 'aniversario', gravidade: 'info', secao: 'clientes', registroId: c.id,
      titulo: `Aniversário de ${c.nome}`, detalhe: 'Mande os parabéns pelo WhatsApp',
      mensagem: { tipo: 'aniversario', clienteId: c.id }
    }));
    return lista;
  }

  /* Quem nunca fez backup conta desde o primeiro uso. */
  function diasSemBackup() {
    const { ultimoBackupEm, criadoEm } = configuracoes();
    const referencia = ultimoBackupEm || criadoEm;
    return referencia ? Datas.diferenca(referencia, Datas.hoje()) : 0;
  }

  return {
    somar, configuracoes,
    periodo, periodoAnterior, descreverPeriodo,
    ratear, totalizar, completarPagamentos, simularVenda, valorDoDesconto, margem, percentualDaTaxa, valorDaTaxa,
    itensDaVenda, itensVendidos, pagamentosDaVenda, devolucoesDaVenda, contasDaVenda, devolucaoPrevista,
    resumo, comparar, agrupar, serie, meta,
    ordem, ordemAberta, sinaisDaOrdem, pecasEmFalta,
    produto, estoqueReservado, estoqueDisponivel, estoqueBaixo, estoqueParado, valorEmEstoque,
    procurarItens, procurarClientes,
    conta, totalEmAberto,
    saldoCliente, cliente, clienteComTelefone, aniversariantes, aniversarioNesteAno,
    caixaAberto, caixa, entra, descreverPagamento, recebimentos,
    resultadoDoMes, comissoes, comissaoDaVenda,
    situacaoAtual, alertas, diasSemBackup
  };
})();
