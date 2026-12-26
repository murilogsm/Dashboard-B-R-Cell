/* ==========================================================================
   Operações: ações que mudam mais de uma coisa ao mesmo tempo. Uma venda, por
   exemplo, cria itens e pagamentos, baixa o estoque e mexe no caixa. Cada uma
   roda dentro de Banco.transacao: ou tudo dá certo, ou nada muda.
   Quando uma regra da loja impede a ação, lança ErroDeRegra com a mensagem
   pronta para mostrar (use Componentes.tentar na tela).
   ========================================================================== */
const Operacoes = (() => {
  const { somar } = Calculos;

  function exigir(entidade, id, oQue) {
    const registro = Banco.buscar(entidade, id);
    if (!registro) throw new ErroDeRegra(`Não encontrei ${oQue}. Atualize a página e tente de novo.`);
    return registro;
  }

  /* Um exemplo que o dono edita passa a ser um registro dele. Sem isso,
     "Apagar e começar" levaria junto o que ele acabou de corrigir. */
  const semMarcaDeExemplo = registro => ({ ...registro, exemplo: undefined });

  function exigirTexto(texto, mensagem, campo) {
    const limpo = String(texto ?? '').trim();
    if (!limpo) throw new ErroDeRegra(mensagem, campo);
    return limpo;
  }

  function exigirValor(valor, campo = 'valor') {
    if (!Number.isSafeInteger(valor) || valor <= 0) throw new ErroDeRegra('Digite um valor maior que zero.', campo);
  }

  /* ======================================================================
     Pagamentos: por aqui passa todo dinheiro que entra ou sai da loja
     ====================================================================== */
  function registrarPagamento(dados) {
    const entrando = Calculos.entra(dados);
    const cobraTaxa = entrando && dados.tipo !== 'estorno';
    const recebido = dados.recebido || 0;
    return Banco.salvar('pagamentos', {
      ...dados,
      parcelas: dados.forma === 'credito' ? dados.parcelas || 1 : 1,
      taxa: cobraTaxa ? Calculos.valorDaTaxa(dados.valor, dados.forma, dados.parcelas) : 0,
      recebido,
      troco: recebido > dados.valor ? recebido - dados.valor : 0,
      caixaId: dados.forma === 'dinheiro' ? gaveta(entrando ? 0 : dados.valor).id : null,
      data: Datas.agora()
    });
  }

  /* Dinheiro em espécie só entra e sai com o caixa aberto, senão a contagem do
     fim do dia não bate. Também não dá para tirar mais do que há na gaveta. */
  function gaveta(retirada = 0) {
    const caixa = Calculos.caixaAberto();
    if (!caixa) throw new ErroDeRegra('O caixa está fechado. Abra o caixa para movimentar dinheiro.', 'caixa');
    const { esperado } = Calculos.caixa(caixa);
    if (retirada > esperado) {
      throw new ErroDeRegra(`A gaveta tem ${Dinheiro.formatar(esperado)}. Faça um reforço no caixa ou use outra forma.`, 'valor');
    }
    return caixa;
  }

  /* pagamentos: [{ forma, valor, parcelas, recebido, vencimento }] */
  function conferirPagamentos(pagamentos, total, clienteId) {
    pagamentos.forEach(pagamento => conferirPagamento(pagamento, clienteId));
    const falta = total - somar(pagamentos.map(p => p.valor));
    if (falta > 0) throw new ErroDeRegra(`Faltam ${Dinheiro.formatar(falta)} para completar o pagamento.`, 'pagamentos');
    if (falta < 0) throw new ErroDeRegra(`O pagamento passou ${Dinheiro.formatar(-falta)} do total.`, 'pagamentos');
  }

  function conferirPagamento({ forma, valor, parcelas = 1, recebido, vencimento }, clienteId) {
    if (!Listas.formas[forma]) throw new ErroDeRegra('Escolha a forma de pagamento.', 'pagamentos');
    exigirValor(valor, 'pagamentos');
    if (forma === 'dinheiro' && recebido && recebido < valor) {
      throw new ErroDeRegra('O dinheiro recebido é menor que o valor a pagar.', 'pagamentos');
    }
    const maximo = Calculos.configuracoes().taxasCredito.length;
    if (forma === 'credito' && !(parcelas >= 1 && parcelas <= maximo)) {
      throw new ErroDeRegra(`Escolha de 1 a ${maximo} parcelas.`, 'pagamentos');
    }
    if (forma !== 'fiado') return;
    if (!clienteId) throw new ErroDeRegra('Escolha o cliente para vender no fiado.', 'clienteId');
    if (!Datas.valido(vencimento)) throw new ErroDeRegra('Informe quando o fiado vence.', 'vencimento');
    if (vencimento < Datas.hoje()) throw new ErroDeRegra('O vencimento do fiado não pode estar no passado.', 'vencimento');
  }

  /* ======================================================================
     Estoque
     ====================================================================== */

  /* Muda o estoque e deixa a movimentação registrada, sempre juntas. */
  function movimentar(produtoId, tipo, quantidade, extras = {}) {
    const produto = exigir('produtos', produtoId, 'este produto');
    const saldo = produto.estoque + quantidade;
    if (saldo < 0) throw new ErroDeRegra(`O estoque de ${produto.nome} ficaria negativo.`, 'quantidade');
    const custo = extras.custo ?? produto.custo;
    /* Mexer no estoque não transforma um produto de exemplo em produto real. */
    Banco.salvar('produtos', { id: produtoId, estoque: saldo, custo, exemplo: produto.exemplo });
    return Banco.salvar('movimentacoes', { produtoId, tipo, quantidade, saldo, data: Datas.agora(), ...extras, custo });
  }

  /* tipo "entrada": soma. "saida": tira, com motivo. "ajuste": quantidade é o
     número contado na prateleira, e a diferença é calculada aqui.
     compra (só na entrada): { fornecedor, vencimento, formaPaga } cria a conta
     a pagar, e formaPaga já dá baixa nela. */
  function movimentarEstoque({ produtoId, tipo, quantidade, motivo = '', custo, fornecedor, compra }) {
    return Banco.transacao(() => {
      const produto = exigir('produtos', produtoId, 'este produto');
      const minimo = tipo === 'ajuste' ? 0 : 1;
      if (!Number.isSafeInteger(quantidade) || quantidade < minimo) {
        throw new ErroDeRegra(tipo === 'ajuste' ? 'Digite quantas unidades você contou.' : 'Digite uma quantidade maior que zero.', 'quantidade');
      }
      if (tipo === 'entrada') return darEntrada(produto, quantidade, { motivo, custo, fornecedor, compra });

      const texto = exigirTexto(motivo, 'Escolha o motivo.', 'motivo');
      if (tipo === 'saida') {
        const disponivel = Calculos.estoqueDisponivel(produtoId);
        if (quantidade > disponivel) {
          const quantos = disponivel === 1 ? 'há 1 disponível' : `há ${Math.max(0, disponivel)} disponíveis`;
          const resto = Calculos.estoqueReservado(produtoId) > 0 ? ' O restante está reservado para OS.' : '';
          throw new ErroDeRegra(`Só ${quantos}.${resto}`, 'quantidade');
        }
        return movimentar(produtoId, 'saida', -quantidade, { motivo: texto });
      }
      const diferenca = quantidade - produto.estoque;
      if (!diferenca) throw new ErroDeRegra('A contagem é igual ao estoque atual. Não há o que ajustar.', 'quantidade');
      return movimentar(produtoId, 'ajuste', diferenca, { motivo: texto });
    });
  }

  /* O custo e o fornecedor do produto passam a ser os da última compra. */
  function darEntrada(produto, quantidade, { motivo, custo, compra, fornecedor = compra?.fornecedor }) {
    const custoNovo = custo ?? produto.custo;
    let contaId = null;
    if (compra) {
      const conta = salvarConta({
        tipo: 'pagar', categoria: 'compra-estoque', descricao: `Compra: ${quantidade} × ${produto.nome}`,
        valor: custoNovo * quantidade, fornecedor: fornecedor || produto.fornecedor,
        vencimento: compra.formaPaga ? Datas.hoje() : compra.vencimento
      });
      contaId = conta.id;
      if (compra.formaPaga) pagarConta(contaId, { valor: conta.valor, forma: compra.formaPaga });
    }
    if (fornecedor && fornecedor !== produto.fornecedor) Banco.salvar('produtos', { id: produto.id, fornecedor });
    return movimentar(produto.id, 'entrada', quantidade, { motivo: motivo || 'Compra', custo: custoNovo, contaId });
  }

  /* O estoque só vale no cadastro novo. Depois, muda por movimentarEstoque,
     para sempre existir um motivo registrado. */
  function salvarProduto({ estoque = 0, ...dados }) {
    return Banco.transacao(() => {
      const nome = exigirTexto(dados.nome, 'Digite o nome do produto.', 'nome');
      const codigo = String(dados.codigo ?? '').trim();
      const repetido = codigo && Banco.listar('produtos', p => p.ativo && p.codigo === codigo && p.id !== dados.id)[0];
      if (repetido) throw new ErroDeRegra(`Este código já é de ${repetido.nome}.`, 'codigo');
      const produto = Banco.salvar('produtos', { ...dados, nome, codigo });
      if (!dados.id && estoque > 0) movimentar(produto.id, 'entrada', estoque, { motivo: 'Estoque inicial' });
      return Banco.buscar('produtos', produto.id);
    });
  }

  /* ======================================================================
     Cadastros simples
     ====================================================================== */

  /* aniversario: "12-25" (mês e dia) ou vazio. Telefone repetido não é erro:
     a tela avisa com Calculos.clienteComTelefone e o dono decide. */
  function salvarCliente(dados) {
    const cliente = { ...Banco.buscar('clientes', dados.id), ...dados };
    const nome = exigirTexto(cliente.nome, 'Digite o nome do cliente.', 'nome');
    const whatsapp = Texto.lerTelefone(cliente.whatsapp);
    if (whatsapp && ![10, 11].includes(whatsapp.length)) {
      throw new ErroDeRegra('Digite o número com DDD, como (65) 90000-0101.', 'whatsapp');
    }
    /* 2024 foi bissexto: aceita quem nasceu em 29 de fevereiro. */
    if (cliente.aniversario && !Datas.valido(`2024-${cliente.aniversario}`)) {
      throw new ErroDeRegra('Escolha o dia e o mês do aniversário.', 'aniversario');
    }
    return Banco.salvar('clientes', { ...dados, nome, whatsapp });
  }

  function salvarServico(dados) {
    const nome = exigirTexto(dados.nome, 'Digite o nome do serviço.', 'nome');
    return Banco.salvar('servicos', { ...dados, nome });
  }

  function salvarMembro(dados) {
    const nome = exigirTexto(dados.nome, 'Digite o nome da pessoa.', 'nome');
    if (!Listas.funcoes[dados.funcao]) throw new ErroDeRegra('Escolha a função.', 'funcao');
    return Banco.salvar('equipe', { ...dados, nome });
  }

  /* ======================================================================
     Venda
     ====================================================================== */

  /* dados: {
       id,            // o id do carrinho: um clique duplo não vende duas vezes
       vendedorId, clienteId, observacao,
       itens: [{ produtoId ou servicoId, quantidade, preco, desconto }],
       desconto,      // desconto no total, em centavos
       pagamentos: [{ forma, valor, parcelas, recebido, vencimento }]
     } */
  function finalizarVenda(dados) {
    return Banco.transacao(() => {
      const repetida = dados.id && Banco.buscar('vendas', dados.id);
      if (repetida) return repetida;

      const itens = prepararItens(dados.itens);
      conferirDisponivel(itens);
      const totais = conferirTotais(itens, dados.desconto || 0);
      conferirPagamentos(dados.pagamentos || [], totais.total, dados.clienteId);
      return registrarVenda({
        id: dados.id, vendedorId: dados.vendedorId || null, clienteId: dados.clienteId || null,
        observacao: dados.observacao || ''
      }, totais, dados.pagamentos || []);
    });
  }

  function prepararItens(itens) {
    if (!itens?.length) throw new ErroDeRegra('Adicione pelo menos um item à venda.', 'itens');
    return itens.map(item => {
      const deProduto = Boolean(item.produtoId);
      const cadastro = exigir(deProduto ? 'produtos' : 'servicos', item.produtoId || item.servicoId, 'um dos itens');
      return conferirItem({
        tipo: deProduto ? 'produto' : 'servico',
        produtoId: item.produtoId || null,
        servicoId: item.servicoId || null,
        nome: cadastro.nome,
        categoria: deProduto ? cadastro.categoria : 'servicos',
        quantidade: item.quantidade,
        preco: item.preco ?? cadastro.preco,
        custo: cadastro.custo,
        desconto: item.desconto || 0
      });
    });
  }

  function conferirItem(item) {
    if (!Number.isSafeInteger(item.quantidade) || item.quantidade < 1) {
      throw new ErroDeRegra(`Confira a quantidade de ${item.nome}.`, 'itens');
    }
    if (item.desconto > item.preco * item.quantidade) {
      throw new ErroDeRegra(`O desconto de ${item.nome} é maior que o valor do item.`, 'itens');
    }
    return item;
  }

  /* Soma as quantidades do mesmo produto antes de comparar: duas linhas de 3
     unidades precisam de 6 disponíveis. */
  function conferirDisponivel(itens) {
    const pedido = new Map();
    itens.filter(i => i.produtoId).forEach(i => pedido.set(i.produtoId, (pedido.get(i.produtoId) || 0) + i.quantidade));
    for (const [produtoId, quantidade] of pedido) {
      const disponivel = Calculos.estoqueDisponivel(produtoId);
      if (quantidade <= disponivel) continue;
      const { nome } = Banco.buscar('produtos', produtoId);
      throw new ErroDeRegra(disponivel > 0
        ? `${nome}: só ${disponivel === 1 ? 'há 1 disponível' : `há ${disponivel} disponíveis`}.`
        : `${nome} está sem estoque disponível.`, 'itens');
    }
  }

  function conferirTotais(itens, desconto) {
    const totais = Calculos.totalizar(itens, desconto);
    if (desconto < 0 || totais.total < 0) throw new ErroDeRegra('O desconto é maior que o total da venda.', 'desconto');
    return totais;
  }

  /* Parte comum entre vender no balcão e entregar uma OS. */
  function registrarVenda(dados, { itens, subtotal, desconto, total }, pagamentos) {
    const venda = Banco.salvar('vendas', { ...dados, data: Datas.agora(), status: 'concluida', subtotal, desconto, total });
    itens.forEach(item => {
      Banco.salvar('itens', { ...item, vendaId: venda.id });
      if (item.produtoId) {
        movimentar(item.produtoId, 'venda', -item.quantidade, { motivo: `Venda ${venda.numero}`, vendaId: venda.id });
      }
    });
    pagamentos.forEach(({ vencimento, ...pagamento }) => {
      const contaId = pagamento.forma === 'fiado' ? abrirFiado(venda, pagamento.valor, vencimento).id : null;
      registrarPagamento({ ...pagamento, tipo: 'venda', vendaId: venda.id, ordemId: venda.ordemId, contaId });
    });
    return venda;
  }

  function abrirFiado(venda, valor, vencimento) {
    return Banco.salvar('contas', {
      tipo: 'receber', status: 'aberta', categoria: 'fiado', descricao: `Fiado da venda ${venda.numero}`,
      valor, vencimento, clienteId: venda.clienteId, vendaId: venda.id
    });
  }

  /* Desfaz a venda sem apagar o registro. O dinheiro volta hoje, pelo caixa
     aberto agora: um caixa já fechado nunca é alterado.
     formaDevolucao: deixe vazio para devolver do mesmo jeito que foi pago. */
  function cancelarVenda(vendaId, { motivo, formaDevolucao } = {}) {
    return Banco.transacao(() => {
      const venda = exigir('vendas', vendaId, 'esta venda');
      if (venda.status === 'cancelada') throw new ErroDeRegra(`A venda ${venda.numero} já foi cancelada.`);
      const texto = exigirTexto(motivo, 'Escreva o motivo do cancelamento.', 'motivo');

      Calculos.itensDaVenda(vendaId).filter(item => item.produtoId).forEach(item =>
        movimentar(item.produtoId, 'devolucao', item.quantidade, { motivo: `Venda ${venda.numero} cancelada`, vendaId }));

      Calculos.devolucaoPrevista(vendaId).pagamentos.forEach(pagamento =>
        devolver(pagamento, { forma: formaDevolucao, vendaId, motivo: `Venda ${venda.numero} cancelada` }));

      /* Inclui o fiado já quitado, porque o que ele pagou foi devolvido acima. */
      Banco.listar('contas', c => c.vendaId === vendaId && c.status !== 'cancelada').forEach(conta =>
        Banco.salvar('contas', { id: conta.id, status: 'cancelada' }));

      if (venda.ordemId) voltarParaPronto(venda, texto);
      return Banco.salvar('vendas', {
        id: vendaId, status: 'cancelada', canceladaEm: Datas.agora(), motivoCancelamento: texto
      });
    });
  }

  function devolver(pagamento, { forma, motivo, ...ligacoes }) {
    Banco.salvar('pagamentos', { id: pagamento.id, devolvidoEm: Datas.agora() });
    return registrarPagamento({
      tipo: 'devolucao', forma: forma || pagamento.forma, valor: pagamento.valor,
      contaId: pagamento.contaId || null, motivo, ...ligacoes
    });
  }

  /* A OS volta para antes da entrega: peças reservadas de novo (a reserva é
     calculada pelo status) e o sinal continua sendo da OS. */
  function voltarParaPronto(venda, motivo) {
    Calculos.pagamentosDaVenda(venda.id).filter(p => p.tipo === 'sinal').forEach(sinal =>
      Banco.salvar('pagamentos', { id: sinal.id, vendaId: null }));
    const os = Banco.buscar('ordens', venda.ordemId);
    Banco.salvar('ordens', {
      id: os.id, vendaId: null, entregueEm: null, prontoEm: Datas.agora(),
      ...trocaDeStatus(os, 'pronto', `Venda ${venda.numero} cancelada: ${motivo}`)
    });
  }

  /* ======================================================================
     Ordens de serviço
     ====================================================================== */
  function trocaDeStatus(os, status, observacao = '') {
    return { status, historico: [...os.historico, { status, data: Datas.agora(), observacao }] };
  }

  /* Cria (sem id) ou altera uma OS. O status não muda por aqui.
     pecas: [{ produtoId, quantidade, preco }] · servicos: [{ servicoId, nome, preco, custo }] */
  function salvarOS({ status, historico, vendaId, numero, ...dados }) {
    return Banco.transacao(() => {
      const anterior = dados.id ? exigir('ordens', dados.id, 'esta OS') : null;
      if (anterior && !Calculos.ordemAberta(anterior)) {
        throw new ErroDeRegra(anterior.status === 'entregue'
          ? 'Esta OS já foi entregue. Para mudar algo, cancele a venda dela primeiro.'
          : 'Esta OS está cancelada. Reabra antes de alterar.');
      }
      const os = { pecas: [], servicos: [], desconto: 0, ...semMarcaDeExemplo(anterior), ...dados };
      if (!os.clienteId) throw new ErroDeRegra('Escolha o cliente.', 'clienteId');
      os.modelo = exigirTexto(os.modelo, 'Digite o modelo do aparelho.', 'modelo');
      os.defeito = exigirTexto(os.defeito, 'Descreva o defeito.', 'defeito');
      if (!Datas.valido(os.prazo)) throw new ErroDeRegra('Informe o prazo combinado com o cliente.', 'prazo');
      /* Uma OS atrasada pode ser corrigida sem mexer no prazo dela. */
      if (os.prazo !== anterior?.prazo && os.prazo < Datas.hoje()) {
        throw new ErroDeRegra('Este dia já passou. Escolha hoje ou outro dia.', 'prazo');
      }
      os.pecas = os.pecas.map(prepararPeca);
      conferirValoresDaOrdem(os);

      if (anterior) return Banco.salvar('ordens', os);
      return Banco.salvar('ordens', {
        garantiaDias: Calculos.configuracoes().garantiaDias, ...os,
        data: Datas.agora(), ...trocaDeStatus({ historico: [] }, 'recebido')
      });
    });
  }

  function prepararPeca({ produtoId, nome, quantidade, preco, custo }) {
    const produto = exigir('produtos', produtoId, 'uma das peças');
    if (!Number.isSafeInteger(quantidade) || quantidade < 1) {
      throw new ErroDeRegra(`Confira a quantidade de ${produto.nome}.`, 'pecas');
    }
    return { produtoId, nome: nome || produto.nome, quantidade, preco: preco ?? produto.preco, custo: custo ?? produto.custo };
  }

  function conferirValoresDaOrdem(os) {
    const { total, sinal } = Calculos.ordem(os);
    if (total < 0) throw new ErroDeRegra('O desconto é maior que o valor da OS.', 'desconto');
    if (total < sinal) {
      throw new ErroDeRegra(`O total não pode ficar menor que o sinal já recebido (${Dinheiro.formatar(sinal)}).`, 'desconto');
    }
  }

  /* Para "entregue" use entregarOS, que gera a venda. Cancelar devolve o sinal
     e libera as peças. */
  function mudarStatusOS(ordemId, status, { observacao = '', formaDevolucao } = {}) {
    return Banco.transacao(() => {
      const os = exigir('ordens', ordemId, 'esta OS');
      if (!Listas.statusOS[status]) throw new Error(`Status desconhecido: ${status}`);
      if (os.status === status) return os;
      if (status === 'entregue') throw new ErroDeRegra('Use "Receber e entregar" para concluir a OS.');
      if (os.status === 'entregue') throw new ErroDeRegra('Esta OS já foi entregue. Para reabrir, cancele a venda dela.');
      if (status === 'cancelado') {
        Calculos.sinaisDaOrdem(ordemId).forEach(sinal =>
          devolver(sinal, { forma: formaDevolucao, ordemId, motivo: `OS ${os.numero} cancelada` }));
      }
      return Banco.salvar('ordens', {
        id: ordemId, prontoEm: status === 'pronto' ? Datas.agora() : null, ...trocaDeStatus(os, status, observacao)
      });
    });
  }

  /* Sinal é um recebimento. Só vira faturamento quando a OS é entregue. */
  function registrarSinal(ordemId, { valor, forma, parcelas, recebido }) {
    return Banco.transacao(() => {
      const os = exigir('ordens', ordemId, 'esta OS');
      if (!Calculos.ordemAberta(os)) throw new ErroDeRegra('Esta OS já foi encerrada.');
      if (forma === 'fiado') throw new ErroDeRegra('O sinal precisa ser pago na hora.', 'pagamentos');
      conferirPagamento({ forma, valor, parcelas, recebido });
      const { aPagar, total } = Calculos.ordem(os);
      if (!total) throw new ErroDeRegra('Informe as peças ou a mão de obra antes de receber o sinal.', 'valor');
      if (valor > aPagar) throw new ErroDeRegra(`O sinal não pode passar do que falta pagar (${Dinheiro.formatar(aPagar)}).`, 'valor');
      return registrarPagamento({ tipo: 'sinal', ordemId, forma, valor, parcelas, recebido });
    });
  }

  /* Gera a venda da OS e baixa as peças. Se for chamada de novo (clique
     duplo), devolve a venda que já existe, sem criar outra.
     pagamentos cobrem o total menos o sinal. */
  function entregarOS(ordemId, { pagamentos = [], vendedorId = null } = {}) {
    return Banco.transacao(() => {
      const os = exigir('ordens', ordemId, 'esta OS');
      if (os.status === 'entregue') return Banco.buscar('vendas', os.vendaId);
      if (os.status === 'cancelado') throw new ErroDeRegra('Esta OS está cancelada. Reabra antes de entregar.');

      const { aPagar, faltaPecas } = Calculos.ordem(os);
      if (faltaPecas.length) {
        const lista = faltaPecas.map(f => `${f.precisa - f.tem} × ${f.nome}`).join(', ');
        throw new ErroDeRegra(`Falta dar entrada no estoque: ${lista}.`, 'pecas');
      }
      conferirPagamentos(pagamentos, aPagar, os.clienteId);

      const venda = registrarVenda(
        { ordemId, clienteId: os.clienteId, tecnicoId: os.tecnicoId, vendedorId },
        conferirTotais(itensDaOrdem(os), os.desconto), pagamentos);
      Calculos.sinaisDaOrdem(ordemId).forEach(sinal => Banco.salvar('pagamentos', { id: sinal.id, vendaId: venda.id }));
      Banco.salvar('ordens', {
        id: ordemId, vendaId: venda.id, entregueEm: Datas.agora(),
        ...trocaDeStatus(os, 'entregue', `Venda ${venda.numero}`)
      });
      return venda;
    });
  }

  /* O preço é o combinado na OS. O custo é o de hoje, dia da venda. */
  function itensDaOrdem(os) {
    const pecas = os.pecas.map(peca => {
      const produto = exigir('produtos', peca.produtoId, 'uma das peças');
      return {
        tipo: 'produto', produtoId: peca.produtoId, servicoId: null, nome: peca.nome, categoria: produto.categoria,
        quantidade: peca.quantidade, preco: peca.preco, custo: produto.custo, desconto: 0
      };
    });
    const servicos = os.servicos.map(servico => ({
      tipo: 'servico', produtoId: null, servicoId: servico.servicoId, nome: servico.nome, categoria: 'servicos',
      quantidade: 1, preco: servico.preco, custo: servico.custo, desconto: 0
    }));
    if (!pecas.length && !servicos.length) {
      throw new ErroDeRegra('Informe as peças ou a mão de obra antes de entregar.', 'servicos');
    }
    return [...pecas, ...servicos];
  }

  /* ======================================================================
     Contas a pagar e a receber
     ====================================================================== */
  function salvarConta(dados) {
    return Banco.transacao(() => {
      const anterior = dados.id ? exigir('contas', dados.id, 'esta conta') : null;
      const conta = { status: 'aberta', ...semMarcaDeExemplo(anterior), ...dados };
      conta.descricao = exigirTexto(conta.descricao, 'Descreva a conta.', 'descricao');
      exigirValor(conta.valor);
      if (!Datas.valido(conta.vencimento)) throw new ErroDeRegra('Informe a data de vencimento.', 'vencimento');
      if (anterior?.vendaId && conta.valor !== anterior.valor) {
        throw new ErroDeRegra('O valor deste fiado vem da venda e não pode ser mudado.', 'valor');
      }
      if (conta.valor < (anterior?.valorPago || 0)) {
        throw new ErroDeRegra(`Já foram pagos ${Dinheiro.formatar(anterior.valorPago)}. O valor não pode ser menor.`, 'valor');
      }
      if (conta.recorrente && !conta.serieId) {
        conta.serieId = `serie_${Datas.relogio().getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      }
      /* A conta do dia 31 cai em 28/02. Corrigir só a descrição dela não pode
         mudar o dia: a de março continua no dia 31. */
      const mudouODia = conta.vencimento !== anterior?.vencimento;
      if (conta.recorrente && (mudouODia || !conta.diaFixo)) conta.diaFixo = Number(conta.vencimento.slice(8, 10));
      const salva = Banco.salvar('contas', { ...conta, ...situacaoDaConta(conta) });
      gerarRecorrentes();
      return salva;
    });
  }

  /* Mudar o valor pode quitar a conta (o resto virou desconto) ou reabri-la. */
  function situacaoDaConta({ status, valor, valorPago = 0, quitadaEm = null }) {
    if (status === 'cancelada') return {};
    if (valorPago >= valor) return { status: 'paga', quitadaEm: quitadaEm || Datas.agora() };
    return { status: 'aberta', quitadaEm: null };
  }

  /* Deixa sempre criada a próxima conta de cada série. A mais nova da série
     manda: por isso uma ocorrência cancelada não volta, e rodar esta função
     várias vezes no mesmo dia não gera repetidas. */
  function gerarRecorrentes() {
    return Banco.transacao(() => {
      const ultimas = new Map();
      Banco.listar('contas', c => c.serieId).forEach(conta => {
        const atual = ultimas.get(conta.serieId);
        if (!atual || conta.vencimento > atual.vencimento) ultimas.set(conta.serieId, conta);
      });
      let criadas = 0;
      for (let conta of ultimas.values()) {
        while (conta.recorrente && conta.vencimento <= Datas.hoje()) {
          const { id, criadoEm, atualizadoEm, ...modelo } = conta;
          conta = Banco.salvar('contas', {
            ...modelo, vencimento: Datas.somarMeses(conta.vencimento, 1, conta.diaFixo),
            valorPago: 0, status: 'aberta', quitadaEm: null
          });
          criadas += 1;
        }
      }
      return criadas;
    });
  }

  function encerrarRecorrencia(contaId) {
    return Banco.transacao(() => {
      const { serieId } = exigir('contas', contaId, 'esta conta');
      Banco.listar('contas', c => c.serieId && c.serieId === serieId).forEach(c =>
        Banco.salvar('contas', { id: c.id, recorrente: false, exemplo: c.exemplo }));
    });
  }

  function cancelarConta(contaId) {
    return Banco.transacao(() => {
      const conta = exigir('contas', contaId, 'esta conta');
      if (conta.vendaId) throw new ErroDeRegra('Este fiado vem de uma venda. Cancele a venda para zerar o valor.');
      if (conta.valorPago) throw new ErroDeRegra('Esta conta já tem pagamento registrado. Estorne o pagamento antes.');
      return Banco.salvar('contas', { id: contaId, status: 'cancelada' });
    });
  }

  /* Baixa total ou parcial. { valor, forma, parcelas, recebido } */
  const receberConta = (contaId, dados) => baixarConta(contaId, 'receber', dados);
  const pagarConta = (contaId, dados) => baixarConta(contaId, 'pagar', dados);

  function baixarConta(contaId, tipo, { valor, forma, parcelas, recebido }) {
    return Banco.transacao(() => {
      const conta = exigir('contas', contaId, 'esta conta');
      if (conta.tipo !== tipo) throw new Error(`Conta ${contaId} não é do tipo ${tipo}.`);
      if (conta.status !== 'aberta') throw new ErroDeRegra('Esta conta já foi encerrada.');
      if (forma === 'fiado') throw new ErroDeRegra('Escolha como o valor foi pago.', 'pagamentos');
      conferirPagamento({ forma, valor, parcelas, recebido });
      const { aberto } = Calculos.conta(conta);
      if (valor > aberto) throw new ErroDeRegra(`O valor em aberto é ${Dinheiro.formatar(aberto)}.`, 'valor');

      registrarPagamento({
        tipo: tipo === 'receber' ? 'recebimento' : 'pagamento', contaId, forma, valor, parcelas, recebido
      });
      const quitou = valor === aberto;
      return Banco.salvar('contas', {
        id: contaId, valorPago: conta.valorPago + valor,
        status: quitou ? 'paga' : 'aberta', quitadaEm: quitou ? Datas.agora() : null
      });
    });
  }

  /* Corrige um sinal, recebimento ou pagamento lançado errado. O lançamento
     original fica no histórico e o contrário entra hoje, no caixa atual. */
  function estornarPagamento(pagamentoId, { motivo = 'Lançado por engano' } = {}) {
    return Banco.transacao(() => {
      const pagamento = exigir('pagamentos', pagamentoId, 'este pagamento');
      if (!['sinal', 'recebimento', 'pagamento'].includes(pagamento.tipo)) {
        throw new ErroDeRegra('Para devolver o valor de uma venda, cancele a venda.');
      }
      if (pagamento.devolvidoEm) throw new ErroDeRegra('Este lançamento já foi estornado.');
      if (pagamento.tipo === 'sinal' && pagamento.vendaId) {
        throw new ErroDeRegra('Este sinal já faz parte de uma venda. Cancele a venda antes.');
      }
      Banco.salvar('pagamentos', { id: pagamentoId, devolvidoEm: Datas.agora() });
      if (pagamento.contaId) desfazerBaixa(pagamento);
      return registrarPagamento({
        tipo: Calculos.entra(pagamento) ? 'devolucao' : 'estorno', forma: pagamento.forma, valor: pagamento.valor,
        ordemId: pagamento.ordemId, contaId: pagamento.contaId, motivo
      });
    });
  }

  /* A conta volta a ficar em aberto. A de comissão é cancelada, porque ela só
     existe depois de paga, e as vendas voltam a ter comissão a pagar. */
  function desfazerBaixa({ contaId, valor }) {
    const vendas = Banco.listar('vendas', { comissaoContaId: contaId });
    Banco.salvar('contas', {
      id: contaId, valorPago: Banco.buscar('contas', contaId).valorPago - valor,
      status: vendas.length ? 'cancelada' : 'aberta', quitadaEm: null
    });
    vendas.forEach(({ id, exemplo }) => Banco.salvar('vendas', { id, comissaoPaga: 0, comissaoContaId: null, exemplo }));
  }

  /* ======================================================================
     Caixa
     ====================================================================== */
  function abrirCaixa({ valorInicial = 0 } = {}) {
    return Banco.transacao(() => {
      if (Calculos.caixaAberto()) throw new ErroDeRegra('O caixa já está aberto.');
      if (!Number.isSafeInteger(valorInicial) || valorInicial < 0) {
        throw new ErroDeRegra('Digite quanto há na gaveta. Se estiver vazia, digite 0.', 'valorInicial');
      }
      return Banco.salvar('caixa', { status: 'aberto', abertoEm: Datas.agora(), valorInicial });
    });
  }

  /* tipo: "sangria" (retirada) ou "reforco" (colocar mais troco) */
  function movimentarCaixa({ tipo, valor, motivo }) {
    return Banco.transacao(() => {
      exigirValor(valor);
      const texto = exigirTexto(motivo, 'Escreva o motivo.', 'motivo');
      const caixa = gaveta(tipo === 'sangria' ? valor : 0);
      const movimento = { tipo, valor, motivo: texto, data: Datas.agora() };
      return Banco.salvar('caixa', { id: caixa.id, movimentos: [...caixa.movimentos, movimento] });
    });
  }

  /* Depois de fechado, o caixa vira histórico e nenhuma operação mexe nele. */
  function fecharCaixa({ contado, observacao = '' }) {
    return Banco.transacao(() => {
      const caixa = gaveta();
      if (!Number.isSafeInteger(contado) || contado < 0) {
        throw new ErroDeRegra('Digite quanto você contou na gaveta.', 'contado');
      }
      const { esperado } = Calculos.caixa(caixa);
      return Banco.salvar('caixa', {
        id: caixa.id, status: 'fechado', fechadoEm: Datas.agora(), esperado, contado,
        diferenca: contado - esperado, observacao
      });
    });
  }

  /* ======================================================================
     Comissões, configurações e backup
     ====================================================================== */

  /* A comissão só vira despesa quando é paga: a conta nasce aqui, já quitada,
     e as vendas ficam marcadas para não serem pagas de novo. */
  function pagarComissao({ equipeId, inicio, fim, forma }) {
    return Banco.transacao(() => {
      const linha = Calculos.comissoes({ inicio, fim }).find(c => c.membro.id === equipeId);
      if (!linha?.aPagar) throw new ErroDeRegra('Não há comissão a pagar neste período.');
      const conta = salvarConta({
        tipo: 'pagar', categoria: 'comissoes', valor: linha.aPagar, vencimento: Datas.hoje(),
        descricao: `Comissão de ${linha.membro.nome} (${Datas.curta(inicio)} a ${Datas.curta(fim)})`
      });
      linha.vendaIds.forEach(id => {
        const venda = Banco.buscar('vendas', id);
        const { valor } = Calculos.comissaoDaVenda(venda);
        Banco.salvar('vendas', { id, comissaoPaga: valor, comissaoContaId: conta.id, exemplo: venda.exemplo });
      });
      return pagarConta(conta.id, { valor: linha.aPagar, forma });
    });
  }

  /* Passe só os campos que o dono mudou ou confirmou: eles deixam de aparecer
     marcados como exemplo. */
  function salvarConfiguracoes(mudancas) {
    const nomeDoGrupo = { taxaDebito: 'taxas', taxasCredito: 'taxas', comissaoVendedor: 'comissoes', comissaoTecnico: 'comissoes' };
    const confirmados = Object.keys(mudancas).map(campo => nomeDoGrupo[campo] || campo);
    const atuais = Calculos.configuracoes();
    return Banco.salvar('configuracoes', {
      ...atuais, ...mudancas, id: 'loja',
      exemplos: atuais.exemplos.filter(campo => !confirmados.includes(campo))
    });
  }

  /* A data é anotada antes de exportar, para já ir dentro do arquivo.
     { nome: "backup-br-cell-2026-12-25.json", conteudo } */
  function fazerBackup() {
    try {
      salvarConfiguracoes({ ultimoBackupEm: Datas.agora() });
    } catch (erro) {
      /* Com o navegador cheio a data não cabe, mas é justamente aí que o backup
         mais faz falta: entrega o arquivo assim mesmo. */
      if (erro.situacao !== 'cheio') throw erro;
    }
    return { nome: `backup-br-cell-${Datas.hoje()}.json`, conteudo: Banco.exportar() };
  }

  return {
    finalizarVenda, cancelarVenda,
    salvarOS, mudarStatusOS, registrarSinal, entregarOS,
    salvarProduto, movimentarEstoque,
    salvarCliente, salvarServico, salvarMembro,
    salvarConta, cancelarConta, receberConta, pagarConta, gerarRecorrentes, encerrarRecorrencia, estornarPagamento,
    abrirCaixa, movimentarCaixa, fecharCaixa,
    pagarComissao, salvarConfiguracoes, fazerBackup
  };
})();
