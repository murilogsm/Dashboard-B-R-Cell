/* ==========================================================================
   Testes das regras da loja. Abra testes/contas.html para rodar.
   Usa um armazenamento de mentira, na memória: os dados da loja não mudam.
   ========================================================================== */
const Testes = (() => {
  const resultados = [];
  let grupoAtual = '';

  function grupo(nome, testar) {
    grupoAtual = nome;
    recomecar();
    try {
      testar();
    } catch (erro) {
      resultados.push({ grupo: nome, nome: 'O teste parou no meio', passou: false, obtido: erro.message, esperado: 'nenhum erro' });
    }
  }

  function conferir(nome, obtido, esperado) {
    const passou = JSON.stringify(obtido) === JSON.stringify(esperado);
    resultados.push({ grupo: grupoAtual, nome, passou, obtido, esperado });
  }

  /* Confere se a ação é recusada com uma mensagem que contém o trecho. */
  function conferirErro(nome, acao, trecho) {
    let mensagem = 'nenhum erro';
    try { acao(); } catch (erro) { mensagem = erro.message; }
    resultados.push({ grupo: grupoAtual, nome, passou: mensagem.includes(trecho), obtido: mensagem, esperado: `mensagem com "${trecho}"` });
  }

  /* ---------------------------------------------------------------------- */
  let memoria;
  let capinha, pelicula, tela, mao, cliente, vendedor, tecnico;

  function criarMemoria() {
    const guardado = new Map();
    return {
      getItem: chave => (guardado.has(chave) ? guardado.get(chave) : null),
      setItem: (chave, valor) => {
        if (memoria?.cheia) { const erro = new Error('sem espaço'); erro.name = 'QuotaExceededError'; throw erro; }
        guardado.set(chave, String(valor));
      },
      removeItem: chave => guardado.delete(chave)
    };
  }

  /* Uma loja nova e pequena antes de cada grupo, em 10/12/2026 às 10h. */
  function recomecar() {
    relogio('2026-12-10T10:00:00');
    memoria = criarMemoria();
    Banco.abrir(memoria);
    Banco.apagarTudo();
    Banco.salvar('configuracoes', { ...CONFIGURACAO_INICIAL, taxasCredito: [350, 500, 600], taxaDebito: 200, comissaoVendedor: 300, comissaoTecnico: 1000 });
    capinha = Operacoes.salvarProduto({ nome: 'Capinha', categoria: 'capinhas', codigo: '1', custo: 2000, preco: 5000, estoque: 10, minimo: 2 }).id;
    pelicula = Operacoes.salvarProduto({ nome: 'Película', categoria: 'peliculas', codigo: '2', custo: 800, preco: 3000, estoque: 10, minimo: 2 }).id;
    tela = Operacoes.salvarProduto({ nome: 'Tela', categoria: 'pecas', codigo: '3', custo: 14000, preco: 26000, estoque: 2, minimo: 1 }).id;
    mao = Banco.salvar('servicos', { nome: 'Troca de tela', preco: 12000 }).id;
    cliente = Banco.salvar('clientes', { nome: 'Maria', whatsapp: '65900000101' }).id;
    vendedor = Banco.salvar('equipe', { nome: 'Carla', funcao: 'vendedor' }).id;
    tecnico = Banco.salvar('equipe', { nome: 'Diego', funcao: 'tecnico' }).id;
    Operacoes.abrirCaixa({ valorInicial: 10000 });
  }

  const relogio = texto => { Datas.relogio = () => Datas.paraDate(texto); };
  const hoje = () => Calculos.periodo('hoje');
  const naGaveta = () => Calculos.caixa(Calculos.caixaAberto()).esperado;
  const estoque = id => Banco.buscar('produtos', id).estoque;
  const reais = centavos => Dinheiro.numero(centavos);

  const vendaDoTeste = (extras = {}) => ({
    itens: [{ produtoId: capinha, quantidade: 2, preco: 5000 }, { produtoId: pelicula, quantidade: 1, preco: 3000 }],
    desconto: 1300, vendedorId: vendedor,
    pagamentos: [{ forma: 'pix', valor: 5700 }, { forma: 'credito', valor: 6000, parcelas: 1 }],
    ...extras
  });
  const vendaSimples = (extras = {}) => ({
    itens: [{ produtoId: capinha, quantidade: 1 }], pagamentos: [{ forma: 'dinheiro', valor: 5000 }], ...extras
  });
  const novaOS = (extras = {}) => Operacoes.salvarOS({
    clienteId: cliente, tecnicoId: tecnico, marca: 'Apple', modelo: 'iPhone 11', defeito: 'Tela trincada', prazo: '2026-12-13',
    pecas: [{ produtoId: tela, quantidade: 1 }], servicos: [{ servicoId: mao, nome: 'Troca de tela', preco: 12000, custo: 0 }], ...extras
  }).id;

  /* ---------------------------------------------------------------------- */
  function rodar() {
    resultados.length = 0;
    const relogioDeVerdade = Datas.relogio;

    grupo('Teste das contas', () => {
      const venda = Operacoes.finalizarVenda(vendaDoTeste());
      const r = Calculos.resumo(hoje());
      const [capinhas, peliculas] = Calculos.itensDaVenda(venda.id);
      conferir('Faturamento R$ 117,00', reais(r.faturamento), '117,00');
      conferir('Custo R$ 48,00', reais(r.custo), '48,00');
      conferir('Taxa R$ 2,10', reais(r.taxas), '2,10');
      conferir('Lucro R$ 66,90', reais(r.lucro), '66,90');
      conferir('Margem 57,2%', Numeros.porcentagem(r.margem), '57,2%');
      conferir('Desconto de R$ 10,00 nas capinhas', reais(capinhas.descontoRateado), '10,00');
      conferir('Desconto de R$ 3,00 na película', reais(peliculas.descontoRateado), '3,00');
      conferir('Estoque baixou 2 capinhas e 1 película', [estoque(capinha), estoque(pelicula)], [8, 9]);
      conferir('Ticket médio', reais(r.ticket), '117,00');
    });

    grupo('Filtros e agrupamentos somam igual', () => {
      Operacoes.finalizarVenda(vendaDoTeste());
      Operacoes.finalizarVenda(vendaDoTeste({ desconto: 777, pagamentos: [{ forma: 'debito', valor: 3333 }, { forma: 'credito', valor: 8890, parcelas: 3 }] }));
      const total = Calculos.resumo(hoje());
      for (const campo of ['produto', 'categoria', 'pagamento', 'vendedor', 'hora', 'diaDaSemana', 'dia']) {
        const grupos = Calculos.agrupar(hoje(), campo);
        const soma = c => Calculos.somar(grupos.map(g => g[c]));
        conferir(`Por ${campo}`, [soma('faturamento'), soma('custo'), soma('taxas'), soma('lucro')], [total.faturamento, total.custo, total.taxas, total.lucro]);
      }
      const pix = Calculos.resumo({ ...hoje(), forma: 'pix' });
      conferir('Filtro Pix traz só a parte paga no Pix', reais(pix.faturamento), '57,00');
      conferir('Série por hora soma igual', Calculos.somar(Calculos.serie(hoje()).map(p => p.faturamento)), total.faturamento);
    });

    grupo('Sobra de centavos do desconto', () => {
      conferir('R$ 0,10 em 3 itens iguais: sobra no último', Calculos.ratear(10, [1000, 1000, 1000]), [3, 3, 4]);
      conferir('Brinde de R$ 0,00 no fim não fica negativo', Calculos.ratear(1301, [5000, 3000, 0]), [813, 488, 0]);
      conferir('Desconto igual ao total', Calculos.ratear(3, [1, 1, 1]), [1, 1, 1]);
    });

    grupo('Comparação de períodos', () => {
      const anterior = (tipo, de, ate) => { const p = Calculos.periodoAnterior(Calculos.periodo(tipo, de, ate)); return `${p.inicio} a ${p.fim}`; };
      conferir('Este mês até dia 10 compara com 1 a 10 do mês passado', anterior('este-mes'), '2026-11-01 a 2026-11-10');
      conferir('Mês passado (30 dias) compara com 30 dias de outubro', anterior('mes-passado'), '2026-10-01 a 2026-10-30');
      conferir('7 dias', anterior('7-dias'), '2026-11-27 a 2026-12-03');
      conferir('Personalizado', anterior('personalizado', '2026-12-05', '2026-12-08'), '2026-12-01 a 2026-12-04');
      conferir('Este ano', anterior('este-ano'), '2025-01-01 a 2025-12-10');
      relogio('2027-03-31T10:00:00');
      conferir('31 de março para no fim de fevereiro', anterior('este-mes'), '2027-02-01 a 2027-02-28');
      conferir('Sem valor anterior não há comparação', Calculos.comparar(hoje()).variacao.faturamento, null);
    });

    grupo('Itens vendidos por horário', () => {
      Operacoes.finalizarVenda(vendaDoTeste({ desconto: 777, pagamentos: [{ forma: 'debito', valor: 3333 }, { forma: 'credito', valor: 8890, parcelas: 3 }] }));
      relogio('2026-12-10T11:30:00');
      Operacoes.finalizarVenda({ itens: [{ produtoId: pelicula, quantidade: 2, preco: 3000, desconto: 500 }], pagamentos: [{ forma: 'pix', valor: 5500 }] });
      const cancelada = Operacoes.finalizarVenda(vendaSimples());
      Operacoes.cancelarVenda(cancelada.id, { motivo: 'Lançada errada' });
      const linhas = Calculos.itensVendidos(hoje());
      conferir('Cada item pelo preço cobrado, e o desconto da venda separado',
        linhas.map(({ venda, item, valor }) => [Datas.hora(venda.data), item ? item.nome : 'desconto', reais(valor)]),
        [['10:00', 'Capinha', '100,00'], ['10:00', 'Película', '30,00'], ['10:00', 'desconto', '-7,77'], ['11:30', 'Película', '55,00']]);
      conferir('A soma é o faturamento', Calculos.somar(linhas.map(linha => linha.valor)), Calculos.resumo(hoje()).faturamento);
      conferir('Fora do período não aparece', Calculos.itensVendidos(Calculos.periodo('ontem')), []);
    });

    grupo('Hoje segue o horário local', () => {
      relogio('2026-12-10T23:40:00');
      Operacoes.finalizarVenda(vendaSimples());
      conferir('Venda às 23h40 é de hoje', reais(Calculos.resumo(hoje()).faturamento), '50,00');
      relogio('2026-12-11T00:10:00');
      conferir('Depois da meia-noite virou ontem', reais(Calculos.resumo(Calculos.periodo('ontem')).faturamento), '50,00');
    });

    grupo('Cancelar venda', () => {
      const venda = Operacoes.finalizarVenda(vendaDoTeste({ pagamentos: [{ forma: 'dinheiro', valor: 11700, recebido: 12000 }] }));
      conferir('Caixa recebeu R$ 117,00 (troco descontado)', reais(naGaveta()), '217,00');
      conferirErro('Exige motivo', () => Operacoes.cancelarVenda(venda.id, {}), 'motivo');
      Operacoes.cancelarVenda(venda.id, { motivo: 'Cliente desistiu' });
      conferir('Faturamento voltou a zero', Calculos.resumo(hoje()).faturamento, 0);
      conferir('Estoque voltou', [estoque(capinha), estoque(pelicula)], [10, 10]);
      conferir('Dinheiro saiu da gaveta', reais(naGaveta()), '100,00');
      conferir('O registro continua lá', Banco.buscar('vendas', venda.id).status, 'cancelada');
      conferirErro('Não cancela duas vezes', () => Operacoes.cancelarVenda(venda.id, { motivo: 'x' }), 'já foi cancelada');
    });

    grupo('Cancelar venda de um caixa já fechado', () => {
      const venda = Operacoes.finalizarVenda(vendaSimples());
      Operacoes.fecharCaixa({ contado: 15000 });
      const fechado = JSON.stringify(Banco.listar('caixa')[0]);
      conferirErro('Sem caixa aberto não devolve dinheiro', () => Operacoes.cancelarVenda(venda.id, { motivo: 'Troca' }), 'caixa está fechado');
      relogio('2026-12-11T09:00:00');
      Operacoes.abrirCaixa({ valorInicial: 15000 });
      Operacoes.cancelarVenda(venda.id, { motivo: 'Troca' });
      conferir('O caixa fechado não mudou', JSON.stringify(Banco.listar('caixa')[0]), fechado);
      conferir('A devolução saiu do caixa de hoje', reais(naGaveta()), '100,00');
    });

    grupo('Fiado', () => {
      const itens = [{ produtoId: capinha, quantidade: 4, preco: 5000 }];
      const fiado = { forma: 'fiado', valor: 20000, vencimento: '2026-12-30' };
      conferirErro('Exige cliente', () => Operacoes.finalizarVenda({ itens, pagamentos: [fiado] }), 'Escolha o cliente');
      conferirErro('Exige vencimento', () => Operacoes.finalizarVenda({ itens, clienteId: cliente, pagamentos: [{ ...fiado, vencimento: '' }] }), 'vence');
      const venda = Operacoes.finalizarVenda({ itens, clienteId: cliente, pagamentos: [fiado] });
      const conta = Banco.listar('contas', { vendaId: venda.id })[0];
      Operacoes.receberConta(conta.id, { valor: 8000, forma: 'dinheiro' });
      conferir('Saldo de R$ 120,00', reais(Calculos.saldoCliente(cliente)), '120,00');
      conferir('Caixa com R$ 80,00 a mais', reais(naGaveta()), '180,00');
      conferir('Faturamento continua R$ 200,00', reais(Calculos.resumo(hoje()).faturamento), '200,00');
      conferirErro('Não recebe mais que o aberto', () => Operacoes.receberConta(conta.id, { valor: 12001, forma: 'pix' }), 'em aberto');
      Operacoes.cancelarVenda(venda.id, { motivo: 'Devolveu tudo' });
      conferir('Cancelar zera o que estava em aberto', Calculos.saldoCliente(cliente), 0);
      conferir('E devolve os R$ 80,00 recebidos', reais(naGaveta()), '100,00');

      const outra = Operacoes.finalizarVenda({ itens: [{ produtoId: capinha, quantidade: 1, preco: 5000 }], clienteId: cliente, pagamentos: [{ ...fiado, valor: 5000 }] });
      const quitada = Banco.listar('contas', { vendaId: outra.id })[0].id;
      Operacoes.receberConta(quitada, { valor: 5000, forma: 'pix' });
      Operacoes.cancelarVenda(outra.id, { motivo: 'Defeito' });
      conferir('Cancelar venda com fiado já pago cancela a conta e devolve', [Banco.buscar('contas', quitada).status, reais(Calculos.devolucoesDaVenda(outra.id)[0].valor)], ['cancelada', '50,00']);
    });

    grupo('Ordem de serviço com sinal', () => {
      const os = novaOS();
      conferir('Número da OS começa em 1001', Banco.buscar('ordens', os).numero, 1001);
      conferir('Peça reservada', [estoque(tela), Calculos.estoqueReservado(tela), Calculos.estoqueDisponivel(tela)], [2, 1, 1]);
      Operacoes.registrarSinal(os, { valor: 10000, forma: 'dinheiro' });
      conferir('Sinal entra no caixa', reais(naGaveta()), '200,00');
      conferir('Sinal não é faturamento', Calculos.resumo(hoje()).faturamento, 0);
      conferir('Falta pagar', reais(Calculos.ordem(os).aPagar), '280,00');
      Operacoes.mudarStatusOS(os, 'pronto');
      const entrega = { pagamentos: [{ forma: 'pix', valor: 28000 }] };
      const primeira = Operacoes.entregarOS(os, entrega);
      const segunda = Operacoes.entregarOS(os, entrega);
      conferir('Clique duplo devolve a mesma venda', primeira.id === segunda.id, true);
      conferir('Existe uma venda só', Banco.listar('vendas').length, 1);
      conferir('Faturamento é o total, com o sinal', reais(Calculos.resumo(hoje()).faturamento), '380,00');
      conferir('Peça baixada uma vez', [estoque(tela), Calculos.estoqueReservado(tela)], [1, 0]);
      conferir('Status', Banco.buscar('ordens', os).status, 'entregue');
      conferir('Garantia de 90 dias', Calculos.ordem(os).garantiaAte, '2027-03-10');

      Operacoes.cancelarVenda(primeira.id, { motivo: 'Forma de pagamento errada' });
      conferir('Cancelar a venda volta a OS para Pronto', Banco.buscar('ordens', os).status, 'pronto');
      conferir('Peças reservadas de novo', [estoque(tela), Calculos.estoqueReservado(tela)], [2, 1]);
      conferir('O sinal continua na OS', reais(Calculos.ordem(os).sinal), '100,00');
      const terceira = Operacoes.entregarOS(os, { pagamentos: [{ forma: 'credito', valor: 28000, parcelas: 2 }] });
      conferir('Entregar de novo cria outra venda', [terceira.id !== primeira.id, reais(terceira.total)], [true, '380,00']);
      conferir('Faturamento conta uma vez', reais(Calculos.resumo(hoje()).faturamento), '380,00');
    });

    grupo('Cancelar OS', () => {
      const os = novaOS();
      Operacoes.registrarSinal(os, { valor: 5000, forma: 'dinheiro' });
      Operacoes.mudarStatusOS(os, 'cancelado', { observacao: 'Desistiu' });
      conferir('Libera a peça', Calculos.estoqueDisponivel(tela), 2);
      conferir('Devolve o sinal', reais(naGaveta()), '100,00');
      conferir('Guarda o histórico', Banco.buscar('ordens', os).historico.map(h => h.status), ['recebido', 'cancelado']);
      conferirErro('Não entrega OS cancelada', () => Operacoes.entregarOS(os), 'cancelada');
    });

    grupo('Cancelar OS depois da entrega', () => {
      const os = novaOS();
      Operacoes.registrarSinal(os, { valor: 10000, forma: 'dinheiro' });
      const venda = Operacoes.entregarOS(os, { pagamentos: [{ forma: 'pix', valor: 8000 }, { forma: 'fiado', valor: 20000, vencimento: '2026-12-30' }] });
      conferir('Sem cancelar a OS, o sinal não é devolvido', reais(Calculos.devolucaoPrevista(venda.id).total), '80,00');
      conferir('Cancelando a OS, ele é', reais(Calculos.devolucaoPrevista(venda.id, { cancelarOS: true }).total), '180,00');
      conferirErro('Exige motivo', () => Operacoes.cancelarVenda(venda.id, { cancelarOS: true }), 'motivo');
      Operacoes.movimentarCaixa({ tipo: 'sangria', valor: 15000, motivo: 'Depósito' });
      conferirErro('Sem dinheiro na gaveta para o sinal', () => Operacoes.cancelarVenda(venda.id, { motivo: 'Desistiu', cancelarOS: true }), 'A gaveta tem');
      conferir('E nada muda', [Banco.buscar('ordens', os).status, Banco.buscar('vendas', venda.id).status, estoque(tela)], ['entregue', 'concluida', 1]);

      Operacoes.cancelarVenda(venda.id, { motivo: 'Desistiu', cancelarOS: true, formaDevolucao: 'pix' });
      const depois = Banco.buscar('ordens', os);
      conferir('Venda e OS canceladas', [Banco.buscar('vendas', venda.id).status, depois.status, depois.vendaId, depois.entregueEm], ['cancelada', 'cancelado', null, null]);
      conferir('Peça no estoque e livre', [estoque(tela), Calculos.estoqueReservado(tela)], [2, 0]);
      const devolvido = Banco.listar('pagamentos', { tipo: 'devolucao' });
      conferir('Sinal e Pix devolvidos', devolvido.map(p => [p.forma, reais(p.valor)]).sort(), [['pix', '100,00'], ['pix', '80,00']]);
      conferir('Fiado deixa de ser cobrado', Calculos.saldoCliente(cliente), 0);
      conferir('Sai do faturamento', Calculos.resumo(hoje()).faturamento, 0);
      conferir('O histórico guarda o motivo', depois.historico.at(-1).observacao, 'Desistiu');
      Operacoes.mudarStatusOS(os, 'pronto');
      conferir('Reaberta, cobra tudo de novo, sem o sinal', reais(Calculos.ordem(os).aPagar), '380,00');
    });

    grupo('OS sem peça no estoque', () => {
      const os = novaOS({ pecas: [{ produtoId: tela, quantidade: 3 }] });
      conferir('Disponível fica negativo: falta comprar', Calculos.estoqueDisponivel(tela), -1);
      conferirErro('Não entrega sem a peça', () => Operacoes.entregarOS(os, { pagamentos: [{ forma: 'pix', valor: 90000 }] }), 'Falta dar entrada');
      conferir('Nada mudou', [estoque(tela), Banco.listar('vendas').length], [2, 0]);
    });

    grupo('Retorno em garantia sem cobrança', () => {
      const os = novaOS({ pecas: [{ produtoId: tela, quantidade: 1, preco: 0 }], servicos: [] });
      Operacoes.entregarOS(os);
      const r = Calculos.resumo(hoje());
      conferir('Faturamento zero e custo da peça no lucro', [r.faturamento, reais(r.lucro), r.margem], [0, '-140,00', null]);
    });

    grupo('Estoque', () => {
      conferirErro('Bloqueia venda acima do disponível', () => Operacoes.finalizarVenda(vendaSimples({ itens: [{ produtoId: capinha, quantidade: 11 }] })), 'há 10 disponíveis');
      conferirErro('Soma linhas repetidas do mesmo produto', () => Operacoes.finalizarVenda(vendaSimples({ itens: [{ produtoId: capinha, quantidade: 6 }, { produtoId: capinha, quantidade: 6 }] })), 'há 10 disponíveis');
      novaOS();
      conferirErro('Não vende peça reservada para OS', () => Operacoes.finalizarVenda({ itens: [{ produtoId: tela, quantidade: 2 }], pagamentos: [{ forma: 'pix', valor: 52000 }] }), 'há 1 disponível');
      Operacoes.movimentarEstoque({ produtoId: capinha, tipo: 'ajuste', quantidade: 7, motivo: 'Contagem' });
      conferir('Ajuste usa a contagem', [estoque(capinha), Banco.listar('movimentacoes').at(-1).quantidade], [7, -3]);
      conferirErro('Saída exige motivo', () => Operacoes.movimentarEstoque({ produtoId: capinha, tipo: 'saida', quantidade: 1 }), 'motivo');
      Operacoes.movimentarEstoque({ produtoId: capinha, tipo: 'entrada', quantidade: 5, custo: 2200, compra: { vencimento: '2026-12-20', fornecedor: 'Capas MT' } });
      const conta = Banco.listar('contas', { categoria: 'compra-estoque' })[0];
      conferir('Compra vira conta a pagar', [reais(conta.valor), conta.fornecedor], ['110,00', 'Capas MT']);
      conferir('Custo passa a ser o da última compra', reais(Banco.buscar('produtos', capinha).custo), '22,00');
      conferir('Compra não entra no resultado do mês', Calculos.resultadoDoMes('2026-12').totalDespesas, 0);
    });

    grupo('Contas e resultado do mês', () => {
      Operacoes.finalizarVenda(vendaDoTeste());
      const aluguel = Operacoes.salvarConta({ tipo: 'pagar', categoria: 'aluguel', descricao: 'Aluguel', valor: 3000, vencimento: '2026-12-10', recorrente: true });
      conferir('Lucro bruto menos despesas', reais(Calculos.resultadoDoMes('2026-12').resultado), '36,90');
      conferir('Recorrente deixa a próxima criada', Banco.listar('contas', { serieId: aluguel.serieId }).map(c => c.vencimento), ['2026-12-10', '2027-01-10']);
      Operacoes.gerarRecorrentes();
      Operacoes.gerarRecorrentes();
      conferir('Rodar de novo não repete', Banco.listar('contas', { serieId: aluguel.serieId }).length, 2);
      relogio('2027-03-15T10:00:00');
      Operacoes.gerarRecorrentes();
      conferir('Três meses fechada: cria as que faltam', Banco.listar('contas', { serieId: aluguel.serieId }).map(c => c.vencimento).slice(2), ['2027-02-10', '2027-03-10', '2027-04-10']);
      Operacoes.pagarConta(aluguel.id, { valor: 1000, forma: 'pix' });
      conferir('Baixa parcial', Calculos.conta(aluguel.id).aberto, 2000);
      Operacoes.pagarConta(aluguel.id, { valor: 2000, forma: 'pix' });
      conferir('Baixa total', Banco.buscar('contas', aluguel.id).status, 'paga');
    });

    grupo('Comissão', () => {
      Operacoes.finalizarVenda(vendaDoTeste());
      const os = novaOS();
      Operacoes.entregarOS(os, { vendedorId: vendedor, pagamentos: [{ forma: 'pix', valor: 38000 }] });
      const dezembro = { inicio: '2026-12-01', fim: '2026-12-31' };
      const linhas = () => Calculos.comissoes(dezembro).map(c => [c.membro.nome, reais(c.base), reais(c.valor), reais(c.aPagar)]);
      conferir('Vendedor: 3% da venda. Técnico: 10% da mão de obra', linhas(), [['Diego', '120,00', '12,00', '12,00'], ['Carla', '117,00', '3,51', '3,51']]);
      conferir('Só vira despesa quando paga', Calculos.resultadoDoMes('2026-12').totalDespesas, 0);
      Operacoes.pagarComissao({ equipeId: vendedor, ...dezembro, forma: 'pix' });
      conferir('Depois de paga, é despesa', reais(Calculos.resultadoDoMes('2026-12').totalDespesas), '3,51');
      conferirErro('Não paga duas vezes', () => Operacoes.pagarComissao({ equipeId: vendedor, ...dezembro, forma: 'pix' }), 'Não há comissão');
      Operacoes.estornarPagamento(Banco.listar('pagamentos', { tipo: 'pagamento' })[0].id);
      conferir('Estornar devolve a comissão para "a pagar"', linhas()[1], ['Carla', '117,00', '3,51', '3,51']);
      conferir('E deixa de ser despesa', Calculos.resultadoDoMes('2026-12').totalDespesas, 0);
    });

    grupo('Caixa', () => {
      Operacoes.finalizarVenda(vendaSimples());
      Operacoes.movimentarCaixa({ tipo: 'sangria', valor: 4000, motivo: 'Banco' });
      Operacoes.movimentarCaixa({ tipo: 'reforco', valor: 1000, motivo: 'Troco' });
      conferirErro('Não tira mais do que há', () => Operacoes.movimentarCaixa({ tipo: 'sangria', valor: 99999, motivo: 'x' }), 'A gaveta tem');
      const caixa = Operacoes.fecharCaixa({ contado: 11900 });
      conferir('Esperado, contado e diferença', [reais(caixa.esperado), reais(caixa.contado), reais(caixa.diferenca)], ['120,00', '119,00', '-1,00']);
      conferirErro('Venda em dinheiro pede caixa aberto', () => Operacoes.finalizarVenda(vendaSimples()), 'caixa está fechado');
      Operacoes.finalizarVenda(vendaSimples({ pagamentos: [{ forma: 'pix', valor: 5000 }] }));
      conferir('Pix funciona com o caixa fechado', Calculos.recebimentos(hoje()).map(f => [f.forma, reais(f.total)]).slice(0, 2), [['pix', '50,00'], ['dinheiro', '50,00']]);
    });

    grupo('Tudo ou nada', () => {
      const antes = Banco.exportar();
      conferirErro('Falha no meio da venda', () => Banco.transacao(() => {
        Operacoes.finalizarVenda(vendaSimples());
        throw new Error('queda de energia');
      }), 'queda de energia');
      conferir('Nenhum dado mudou', Banco.exportar(), antes);
      memoria.cheia = true;
      conferirErro('Navegador sem espaço avisa que não salvou', () => Operacoes.finalizarVenda(vendaSimples()), 'Não salvou');
      memoria.cheia = false;
      conferir('E também não mudou nada na memória', Banco.exportar(), antes);
      const id = 'carrinho_1';
      Operacoes.finalizarVenda(vendaSimples({ id }));
      Operacoes.finalizarVenda(vendaSimples({ id }));
      conferir('Clique duplo no Finalizar cria uma venda', Banco.listar('vendas').length, 1);
      conferirErro('Preço com casas decimais é recusado', () => Banco.salvar('produtos', { nome: 'x', preco: 10.5 }), 'Valor inválido');
    });

    grupo('Apagar e restaurar', () => {
      Operacoes.finalizarVenda(vendaDoTeste());
      const avulso = Operacoes.salvarProduto({ nome: 'Avulso', categoria: 'outros', custo: 1, preco: 2, estoque: 3 }).id;
      conferir('Produto sem uso é apagado', Banco.excluir('produtos', avulso), 'excluido');
      conferir('Produto vendido é só desativado', [Banco.excluir('produtos', capinha), Banco.buscar('produtos', capinha).ativo], ['desativado', false]);
      const backup = Operacoes.fazerBackup().conteudo;
      const antes = JSON.stringify(JSON.parse(backup).dados);
      Banco.apagarTudo();
      conferir('Apagou', Banco.listar('vendas').length, 0);
      Banco.importar(backup);
      conferir('Voltou igual', JSON.stringify(JSON.parse(Banco.exportar()).dados), antes);
      Banco.abrir(memoria);
      conferir('E continua igual depois de reabrir', JSON.stringify(JSON.parse(Banco.exportar()).dados), antes);
      conferir('Arquivo qualquer é recusado', Banco.examinarBackup('{"a":1}').valido, false);
      const estragado = JSON.parse(backup);
      estragado.dados.itens[0].preco = '<img src=x>';
      conferir('Valor trocado é recusado', Banco.examinarBackup(JSON.stringify(estragado)).valido, false);
      estragado.dados = JSON.parse(backup).dados;
      estragado.dados.vendas = [];
      conferir('Item sem venda é recusado', Banco.examinarBackup(JSON.stringify(estragado)).valido, false);

      /* Cada troca imita um arquivo mexido à mão. Nenhum pode ser aceito. */
      const recusado = mexer => {
        const copia = JSON.parse(backup);
        mexer(copia);
        return Banco.examinarBackup(JSON.stringify(copia)).valido === false;
      };
      conferir('Versão que não existe é recusada', [-3e8, 0, 1.5, 'x'].every(versao => recusado(b => { b.versao = versao; })), true);
      conferir('Numeração errada é recusada', [{}, { vendas: 'abc', ordens: 1 }, { vendas: 1, ordens: 1 }].every(certos => recusado(b => { b.contadores = certos; })), true);
      conferir('Registro vazio é recusado', recusado(b => { b.dados.clientes.push(null); }), true);
      conferir('Status que não existe é recusado', recusado(b => { b.dados.vendas[0].status = 'talvez'; }), true);
      conferir('Arquivo sem configurações é recusado', recusado(b => { b.dados.configuracoes = []; }), true);

      memoria.setItem('brcell.dados', 'texto estragado');
      conferir('Dados danificados são percebidos ao abrir', Banco.abrir(memoria).situacao, 'danificado');
      conferirErro('E nada é gravado por cima deles', () => Banco.salvar('clientes', { nome: 'x' }), 'Não salvou');
      Banco.recomecar();
      conferir('Recomeçar troca os dados danificados por uma loja vazia', [Banco.abrir(memoria), Banco.listar('vendas').length], [{ situacao: 'ok', vazio: false }, 0]);
      memoria.setItem('brcell.dados', '99|{"versao":1,"tabelas":{"clientes":{"campos":["id","nome"],"linhas":[["c1",5]]}}}');
      conferir('Registro com tipo errado também conta como danificado', Banco.abrir(memoria).situacao, 'danificado');
      Banco.importar(backup);
      conferir('Restaurar o backup resolve', [Banco.situacao(), JSON.stringify(JSON.parse(Banco.exportar()).dados) === antes], ['ok', true]);
    });

    grupo('Dados de uma versão antiga', () => {
      /* A versão 1 vinha com uma loja inventada. Aqui, só a venda 7, a Maria e a
         OS 1060 são da loja. A capinha era exemplo, mas a venda 7 a usa. */
      const comum = { criadoEm: '2026-12-01T10:00:00', atualizadoEm: '2026-12-01T10:00:00' };
      const tabelas = {
        produtos: [{ id: 'p1', nome: 'Capinha', categoria: 'capinhas', preco: 5000, estoque: 3, exemplo: true }, { id: 'p2', nome: 'Cabo', categoria: 'carregadores', preco: 3000, estoque: 9, exemplo: true }],
        clientes: [{ id: 'c1', nome: 'Inventado', exemplo: true }, { id: 'c2', nome: 'Maria', exemplo: false }],
        vendas: [{ id: 'v1', numero: 7, total: 5000, exemplo: false }, { id: 'v2', numero: 548, total: 3000, exemplo: true }],
        itens: [{ id: 'i1', vendaId: 'v1', produtoId: 'p1', nome: 'Capinha', quantidade: 1, exemplo: false }, { id: 'i2', vendaId: 'v2', produtoId: 'p2', nome: 'Cabo', quantidade: 1, exemplo: true }],
        ordens: [{ id: 'o1', numero: 1060, clienteId: 'c2', exemplo: false }, { id: 'o2', numero: 1059, clienteId: 'c1', exemplo: true }],
        configuracoes: [{ id: 'loja', nomeLoja: 'B&R Cell', whatsapp: '65900000000', metaMensal: 2800000, taxaDebito: 199, exemplos: ['whatsapp', 'metaMensal'], exemplo: false }]
      };
      const antigo = JSON.stringify({ versao: 1, contadores: { vendas: 549, ordens: 1061 }, tabelas: Object.fromEntries(Object.entries(tabelas).map(([nome, registros]) => {
        const campos = Object.keys({ ...registros[0], ...comum });
        return [nome, { campos, linhas: registros.map(registro => campos.map(campo => ({ ...comum, ...registro })[campo])) }];
      })) });
      memoria.setItem('brcell.dados', `9|${antigo}`);
      conferir('Abre sem reclamar', Banco.abrir(memoria), { situacao: 'ok', vazio: false });
      const nomes = lista => Banco.listar(lista).map(registro => registro.nome || registro.numero);
      conferir('Sai o que era inventado e fica o que é da loja', [nomes('clientes'), nomes('vendas'), nomes('ordens')], [['Maria'], [7], [1060]]);
      conferir('Fica também o que uma venda da loja usa', [nomes('produtos'), nomes('itens')], [['Capinha'], ['Capinha']]);
      const loja = Calculos.configuracoes();
      conferir('Valores inventados saem, e o que o dono preencheu fica', [loja.whatsapp, loja.metaMensal, loja.taxaDebito, loja.pendentes], ['', 0, 199, ['whatsapp', 'metaMensal']]);
      Operacoes.finalizarVenda({ itens: [{ tipo: 'produto', produtoId: 'p1', quantidade: 1, preco: 5000 }], pagamentos: [{ forma: 'pix', valor: 5000 }] });
      conferir('A próxima venda segue a numeração da loja', Banco.listar('vendas').map(venda => venda.numero).sort(), [7, 8]);
    });

    grupo('Pagamento com o restante e buscas', () => {
      const completar = lista => Calculos.completarPagamentos(lista, 11700).map(p => reais(p.valor));
      conferir('Sozinho, vale o total', completar([{ forma: 'pix', valor: null }]), ['117,00']);
      conferir('Dividido, vale o que sobra', completar([{ forma: 'pix', valor: null }, { forma: 'credito', valor: 6000 }]), ['57,00', '60,00']);
      conferir('Nunca fica negativo', completar([{ forma: 'pix', valor: 20000 }, { forma: 'credito', valor: null }]), ['200,00', '0,00']);
      Operacoes.salvarProduto({ nome: 'Película 3D', codigo: '789100', categoria: 'peliculas', preco: 1000, custo: 1 });
      Operacoes.salvarProduto({ nome: 'Kit 789100 peças', codigo: '55', categoria: 'outros', preco: 1000, custo: 1 });
      conferir('Código exato vem primeiro', Calculos.procurarItens('789100').map(i => i.nome), ['Película 3D', 'Kit 789100 peças']);
      conferir('Busca não depende de acento', Calculos.procurarItens('pelicula 3d')[0].nome, 'Película 3D');
      const joana = Operacoes.salvarCliente({ nome: ' Joana ', whatsapp: '+55 (65) 90000-0155', aniversario: '02-29' });
      conferir('Cliente é gravado limpo', [joana.nome, joana.whatsapp], ['Joana', '65900000155']);
      conferir('Cliente é achado pelo fim do telefone', Calculos.procurarClientes('0000-0155').map(c => c.nome), ['Joana']);
      conferirErro('Telefone sem DDD é recusado', () => Operacoes.salvarCliente({ nome: 'x', whatsapp: '900000101' }), 'DDD');
    });

    Datas.relogio = relogioDeVerdade;
    return resultados;
  }

  return { rodar };
})();
