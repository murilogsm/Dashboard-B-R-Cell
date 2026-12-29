/* ==========================================================================
   Loja fictícia de 90 dias, só para os testes. Não faz parte do site: o sistema
   abre vazio, e index.html não carrega este arquivo.
   Em vez de inventar totais, este arquivo simula cada dia chamando as mesmas
   Operacoes que a tela usa, com o relógio voltado no tempo. Por isso estoque,
   caixa, fiado e OS fecham entre si, e um erro nas regras apareceria aqui.
   Nomes e telefones são inventados: o prefixo 90000 não é usado por celulares.
   ========================================================================== */
window.DadosExemplo = (() => {
  const DIAS = 90;
  const ULTIMO = DIAS - 1;   // o dia de hoje na simulação
  const TROCO = 15000;       // R$ 150,00 ficam na gaveta de um dia para o outro

  /* O que o sistema de verdade deixa em branco até o dono preencher. */
  const LOJA = {
    metaMensal: 2800000, taxaDebito: 150,
    taxasCredito: [350, 480, 560, 640, 720, 800, 900, 980, 1060, 1140, 1220, 1300],
    comissaoVendedor: 300, comissaoTecnico: 1000,
    pendentes: ['whatsapp', 'endereco', 'garantiaDias', 'termoGarantia']
  };

  /* ----------------------------------------------------------------------
     Cadastros. "peso" é a chance de sair em uma venda: 0 nunca vende, para
     existir produto parado; "reposicao: false" deixa o estoque acabar.
     ---------------------------------------------------------------------- */
  const PRODUTOS = [
    // nome, categoria, custo, preço, estoque, mínimo, peso, fornecedor
    ['Capinha silicone iPhone 11', 'capinhas', 900, 3500, 22, 6, 7, 'Capas MT'],
    ['Capinha silicone iPhone 13', 'capinhas', 1000, 3990, 20, 6, 7, 'Capas MT'],
    ['Capinha anti-impacto Galaxy A54', 'capinhas', 1150, 3990, 18, 5, 6, 'Capas MT'],
    ['Capinha anti-impacto Moto G84', 'capinhas', 1100, 3990, 16, 5, 5, 'Capas MT'],
    ['Capinha transparente Redmi Note 13', 'capinhas', 700, 2990, 24, 6, 6, 'Capas MT'],
    ['Capinha carteira Galaxy A15', 'capinhas', 1600, 4990, 10, 3, 3, 'Capas MT'],
    ['Capinha silicone iPhone 6', 'capinhas', 800, 1990, 9, 0, 0, 'Capas MT'],
    ['Película 3D iPhone 11', 'peliculas', 450, 3000, 40, 10, 10, 'Distribuidora Pantanal'],
    ['Película 3D iPhone 13', 'peliculas', 480, 3000, 36, 10, 10, 'Distribuidora Pantanal'],
    ['Película 3D Galaxy A54', 'peliculas', 420, 2500, 36, 10, 9, 'Distribuidora Pantanal'],
    ['Película 3D Moto G84', 'peliculas', 420, 2500, 30, 8, 8, 'Distribuidora Pantanal'],
    ['Película privacidade iPhone 13', 'peliculas', 950, 4990, 14, 4, 4, 'Distribuidora Pantanal'],
    ['Película de câmera iPhone 13', 'peliculas', 350, 1990, 20, 5, 4, 'Distribuidora Pantanal'],
    ['Carregador turbo USB-C 25 W', 'carregadores', 3800, 8990, 14, 5, 6, 'Distribuidora Pantanal'],
    ['Carregador USB-C 20 W', 'carregadores', 4200, 9990, 12, 4, 5, 'Distribuidora Pantanal'],
    ['Cabo USB-C 1 m', 'carregadores', 850, 2990, 30, 8, 9, 'Distribuidora Pantanal'],
    ['Cabo Lightning 1 m', 'carregadores', 1200, 3990, 24, 8, 8, 'Distribuidora Pantanal'],
    ['Carregador veicular 2 portas', 'carregadores', 1800, 4990, 12, 4, 4, 'Distribuidora Pantanal'],
    ['Cabo Micro USB 3 m', 'carregadores', 900, 2490, 11, 0, 0, 'Distribuidora Pantanal'],
    ['Fone Bluetooth TWS', 'fones', 5200, 11990, 12, 4, 5, 'Som do Cerrado'],
    ['Fone com fio P2', 'fones', 900, 2990, 20, 5, 6, 'Som do Cerrado'],
    ['Fone USB-C com microfone', 'fones', 1700, 4990, 14, 4, 4, 'Som do Cerrado'],
    ['Headphone Bluetooth', 'fones', 6800, 14990, 6, 2, 2, 'Som do Cerrado'],
    ['Tela iPhone 11', 'pecas', 14500, 26000, 5, 2, 0, 'Peças Cuiabá'],
    ['Tela Galaxy A54', 'pecas', 23000, 38000, 4, 1, 0, 'Peças Cuiabá'],
    ['Tela Moto G84', 'pecas', 16500, 29000, 4, 1, 0, 'Peças Cuiabá'],
    ['Tela Redmi Note 13', 'pecas', 13000, 24000, 4, 1, 0, 'Peças Cuiabá'],
    ['Tela Galaxy S21', 'pecas', 42000, 64000, 0, 0, 0, 'Peças Cuiabá'],
    ['Bateria iPhone 11', 'pecas', 6800, 14000, 6, 2, 0, 'Peças Cuiabá'],
    ['Bateria Galaxy A32', 'pecas', 4500, 9900, 5, 2, 0, 'Peças Cuiabá'],
    ['Conector de carga Moto G', 'pecas', 1500, 4500, 8, 3, 0, 'Peças Cuiabá'],
    ['Galaxy A16 128 GB', 'celulares', 82000, 109900, 3, 1, 1.1, 'Celulares Centro-Oeste'],
    ['Moto G24 128 GB', 'celulares', 69000, 94900, 3, 1, 1.1, 'Celulares Centro-Oeste'],
    ['iPhone 11 64 GB seminovo', 'celulares', 135000, 179900, 2, 1, 0.6, 'Celulares Centro-Oeste'],
    ['Suporte veicular magnético', 'outros', 1300, 3990, 14, 4, 4, 'Distribuidora Pantanal'],
    ['Suporte de mesa', 'outros', 1100, 2990, 10, 3, 3, 'Distribuidora Pantanal'],
    ['Cartão de memória 64 GB', 'outros', 2700, 5990, 14, 4, 4, 'Distribuidora Pantanal'],
    ['Power bank 10.000 mAh', 'outros', 4500, 9990, 9, 3, 4, 'Distribuidora Pantanal'],
    ['Caixa de som Bluetooth', 'outros', 5800, 12990, 6, 2, 2, 'Som do Cerrado'],
    ['Capa para tablet 10 polegadas', 'outros', 2200, 5990, 5, 0, 0, 'Capas MT']
  ];
  /* Estes não são repostos nos últimos dias, para existir estoque baixo. */
  const DEIXAR_ACABAR = ['Película 3D iPhone 11', 'Cabo Lightning 1 m', 'Capinha silicone iPhone 13', 'Carregador USB-C 20 W', 'Fone com fio P2'];

  const SERVICOS = [
    // nome, preço, custo
    ['Troca de tela', 12000, 0], ['Troca de bateria', 7000, 0], ['Troca de conector de carga', 9000, 500],
    ['Limpeza e desoxidação', 12000, 1000], ['Atualização de sistema', 8000, 0],
    ['Transferência de dados', 6000, 0], ['Aplicação de película', 1000, 0]
  ];

  const EQUIPE = [
    { nome: 'Carla Nunes', funcao: 'vendedor' },
    { nome: 'Renan Alves', funcao: 'ambos' },
    { nome: 'Diego Ramos', funcao: 'tecnico' }
  ];

  const CLIENTES = [
    'Maria Aparecida Souza', 'João Batista Ferreira', 'Luciana Prado', 'Antônio Carlos Mendes', 'Fernanda Oliveira',
    'Marcos Vinícius Rocha', 'Patrícia Gomes', 'Edson Barbosa', 'Juliana Martins', 'Wesley Santana',
    'Rosângela Duarte', 'Thiago Moreira', 'Camila Ribeiro', 'José Roberto Lima', 'Aline Cardoso',
    'Paulo Henrique Dias', 'Sandra Regina Costa', 'Gustavo Arruda', 'Vanessa Teixeira', 'Cláudio Nascimento',
    'Bruna Carvalho', 'Reginaldo Pires', 'Tatiane Borges', 'Leandro Fonseca', 'Simone Araújo', 'Hélio Campos'
  ];

  /* Consertos comuns: aparelho, defeito, peça e serviço que andam juntos. */
  const CONSERTOS = [
    ['Apple', 'iPhone 11', 'Tela trincada após queda, toque falhando no canto', 'Tela iPhone 11', 'Troca de tela'],
    ['Samsung', 'Galaxy A54', 'Tela preta, aparelho vibra e toca', 'Tela Galaxy A54', 'Troca de tela'],
    ['Motorola', 'Moto G84', 'Linhas verdes na tela', 'Tela Moto G84', 'Troca de tela'],
    ['Xiaomi', 'Redmi Note 13', 'Vidro quebrado, imagem normal', 'Tela Redmi Note 13', 'Troca de tela'],
    ['Apple', 'iPhone 11', 'Bateria descarrega em 3 horas', 'Bateria iPhone 11', 'Troca de bateria'],
    ['Samsung', 'Galaxy A32', 'Desliga sozinho com 30% de carga', 'Bateria Galaxy A32', 'Troca de bateria'],
    ['Motorola', 'Moto G52', 'Não carrega, cabo fica solto', 'Conector de carga Moto G', 'Troca de conector de carga'],
    ['Samsung', 'Galaxy S21', 'Caiu na água, não liga', null, 'Limpeza e desoxidação'],
    ['Xiaomi', 'Poco X5', 'Travado na tela de início', null, 'Atualização de sistema']
  ];

  const CONTAS_FIXAS = [
    // descrição, categoria, valor, dia do vencimento
    ['Aluguel da loja', 'aluguel', 180000, 10],
    ['Energia e internet', 'contas-da-loja', 46000, 15],
    ['Salário da Carla', 'salarios', 190000, 5],
    ['Imposto mensal', 'impostos', 38000, 20],
    ['Anúncios no Instagram', 'divulgacao', 25000, 12]
  ];

  /* ----------------------------------------------------------------------
     Sorteio com semente: gera sempre a mesma sequência. Assim os exemplos não
     mudam a cada vez que são criados, e um problema pode ser repetido.
     ---------------------------------------------------------------------- */
  let estado = 0;
  function sortear() {
    estado = (estado + 0x6D2B79F5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const inteiro = (minimo, maximo) => minimo + Math.floor(sortear() * (maximo - minimo + 1));
  const chance = probabilidade => sortear() < probabilidade;
  const escolher = lista => lista[Math.floor(sortear() * lista.length)];

  /* opcoes: [[valor, peso], …] */
  function escolherComPeso(opcoes) {
    let ponto = sortear() * Calculos.somar(opcoes.map(([, peso]) => peso));
    for (const [valor, peso] of opcoes) {
      ponto -= peso;
      if (ponto <= 0) return valor;
    }
    return opcoes.at(-1)[0];
  }

  /* ----------------------------------------------------------------------
     A simulação
     ---------------------------------------------------------------------- */
  let hoje;          // o dia de verdade
  let limite;        // a hora de verdade: nada de exemplo acontece no futuro
  let instante;      // a hora da simulação, que só anda para a frente
  let trocoNaGaveta; // o que sobrou no caixa de ontem abre o de hoje
  let agenda;        // agenda[dia] = [{ minuto, acao }]
  let ids;           // atalhos: nome do cadastro → id

  function carregar() {
    const relogioDeVerdade = Datas.relogio;
    limite = relogioDeVerdade();
    hoje = Datas.deDate(limite);
    instante = new Date(0);
    trocoNaGaveta = TROCO;
    estado = 20261;
    agenda = Array.from({ length: DIAS }, () => []);
    ids = {};
    Banco.salvar('configuracoes', { ...CONFIGURACAO_INICIAL, ...LOJA });
    Datas.relogio = () => new Date(instante);
    try {
      return Banco.transacao(() => {
        irPara(0, 7 * 60);
        cadastrar();
        for (let dia = 0; dia < DIAS; dia++) planejarDia(dia);
        for (let dia = 0; dia < DIAS; dia++) viverDia(dia);
      });
    } finally {
      Datas.relogio = relogioDeVerdade;
    }
  }

  /* Coloca o relógio no dia e minuto da simulação. */
  function irPara(dia, minuto) {
    const data = Datas.paraDate(dataDoDia(dia));
    data.setHours(Math.floor(minuto / 60), minuto % 60, inteiro(0, 59));
    instante = new Date(Math.min(limite, Math.max(data, Number(instante) + 1000)));
  }

  const diaAtual = () => Datas.diferenca(dataDoDia(0), Datas.hoje());
  const dataDoDia = dia => Datas.somarDias(hoje, dia - ULTIMO);
  const lojaAbre = dia => dia === ULTIMO || Datas.diaDaSemana(dataDoDia(dia)) !== 0;
  const agendar = (dia, minuto, acao) => { if (dia <= ULTIMO) agenda[proximoDiaAberto(dia)].push({ minuto, acao }); };

  function proximoDiaAberto(dia) {
    while (dia < ULTIMO && !lojaAbre(dia)) dia += 1;
    return dia;
  }

  /* Horário de uma venda, com mais movimento no fim da manhã e da tarde. */
  function horario() {
    const hora = escolherComPeso([[8, 3], [9, 6], [10, 10], [11, 11], [12, 7], [13, 5], [14, 7], [15, 9], [16, 12], [17, 12]]);
    return hora * 60 + inteiro(0, 59);
  }

  function viverDia(dia) {
    if (!lojaAbre(dia)) return;
    const abertura = 8 * 60;
    const agora = limite.getHours() * 60 + limite.getMinutes();
    /* Hoje, tudo precisa caber entre a abertura e este exato momento. */
    const comeco = dia === ULTIMO ? Math.max(0, Math.min(abertura, agora - 120)) : abertura;
    const encaixar = minuto => (dia === ULTIMO ? comeco + Math.floor((minuto - abertura) * (Math.min(agora, 18 * 60) - comeco) / 600) : minuto);

    irPara(dia, comeco);
    Operacoes.abrirCaixa({ valorInicial: trocoNaGaveta });
    Operacoes.gerarRecorrentes();
    pagarContasDoDia(dia);
    reporEstoque(dia);
    /* Uma ação pode agendar outra para o mesmo dia, por isso a fila é
       reordenada a cada passo. */
    const fila = agenda[dia];
    while (fila.length) {
      fila.sort((a, b) => a.minuto - b.minuto);
      const { minuto, acao } = fila.shift();
      irPara(dia, encaixar(minuto));
      acao();
    }
    if (dia !== ULTIMO) encerrarDia(dia);
  }

  function encerrarDia(dia) {
    irPara(dia, 18 * 60 + inteiro(5, 25));
    const { esperado } = Calculos.caixa(Calculos.caixaAberto());
    if (esperado > TROCO) {
      Operacoes.movimentarCaixa({ tipo: 'sangria', valor: esperado - TROCO, motivo: 'Depósito no banco' });
    }
    const erro = chance(0.12) ? escolher([-1000, -500, -200, 200, 500]) : 0;
    trocoNaGaveta = Math.min(esperado, TROCO) + erro;
    Operacoes.fecharCaixa({ contado: trocoNaGaveta, observacao: erro ? 'Diferença no troco' : '' });
  }

  /* ----------------------------------------------------------------------
     Cadastros
     ---------------------------------------------------------------------- */
  function cadastrar() {
    PRODUTOS.forEach(([nome, categoria, custo, preco, estoque, minimo, , fornecedor], i) => {
      ids[nome] = Operacoes.salvarProduto({
        nome, categoria, custo, preco, estoque, minimo, fornecedor, codigo: codigoInterno(i + 1)
      }).id;
    });
    SERVICOS.forEach(([nome, preco, custo]) => { ids[nome] = Banco.salvar('servicos', { nome, preco, custo }).id; });
    EQUIPE.forEach(membro => { ids[membro.nome] = Banco.salvar('equipe', membro).id; });
    ids.clientes = CLIENTES.map((nome, i) => Banco.salvar('clientes', {
      nome, whatsapp: `65900000${String(101 + i)}`, aniversario: aniversario(i),
      observacoes: i === 3 ? 'Prefere contato no fim da tarde' : ''
    }).id);
    CONTAS_FIXAS.forEach(([descricao, categoria, valor, dia]) => Operacoes.salvarConta({
      tipo: 'pagar', descricao, categoria, valor, recorrente: true, vencimento: primeiroVencimento(dia)
    }));
  }

  /* Código de 13 números com o começo 2, faixa reservada para uso interno das
     lojas. O último número é o dígito verificador que o leitor confere. */
  function codigoInterno(numero) {
    const base = `2${String(numero).padStart(11, '0')}`;
    const soma = Calculos.somar([...base].map((n, i) => Number(n) * (i % 2 ? 3 : 1)));
    return base + ((10 - soma % 10) % 10);
  }

  /* Um aniversário hoje, dois neste mês e o resto espalhado no ano. */
  function aniversario(posicao) {
    if (posicao === 0) return hoje.slice(5);
    const mes = posicao < 3 ? hoje.slice(5, 7) : String(inteiro(1, 12)).padStart(2, '0');
    return `${mes}-${String(inteiro(1, 28)).padStart(2, '0')}`;
  }

  function primeiroVencimento(dia) {
    const neste = `${dataDoDia(0).slice(0, 7)}-${String(dia).padStart(2, '0')}`;
    return neste >= dataDoDia(0) ? neste : Datas.somarMeses(neste, 1);
  }

  /* ----------------------------------------------------------------------
     O que acontece em cada dia
     ---------------------------------------------------------------------- */
  function planejarDia(dia) {
    if (!lojaAbre(dia)) return;
    const sabado = Datas.diaDaSemana(dataDoDia(dia)) === 6;
    const quantidade = inteiro(4, 7) + (sabado ? 3 : 0) + (dia > ULTIMO - 25 ? 1 : 0);
    for (let i = 0; i < quantidade; i++) agendar(dia, horario(), venderNoBalcao);
    /* As OS dos últimos dias são escritas à mão, para cada status ter um caso. */
    if (dia < ULTIMO - 9 && chance(0.85)) agendar(dia, horario(), receberConserto);
    if (dia === ULTIMO) planejarBancada();
  }

  function venderNoBalcao() {
    const itens = sortearItens();
    if (!itens.length) return;
    const bruto = Calculos.somar(itens.map(i => i.preco * i.quantidade));
    const desconto = bruto > 5000 && chance(0.15) ? escolher([200, 300, 500, 1000]) : 0;
    const total = bruto - desconto;
    const fiado = total < 25000 && chance(0.05);
    const clienteId = fiado || chance(0.4) ? escolher(ids.clientes) : null;
    Operacoes.finalizarVenda({
      itens, desconto, clienteId,
      vendedorId: ids[escolherComPeso([['Carla Nunes', 7], ['Renan Alves', 3]])],
      pagamentos: fiado ? venderFiado(total) : sortearPagamentos(total)
    });
  }

  function sortearItens() {
    const disponiveis = PRODUTOS.map(p => [p[0], p[6]]).filter(([nome, peso]) => peso > 0 && Calculos.estoqueDisponivel(ids[nome]) > 0);
    const nomes = new Set();
    const quantos = escolherComPeso([[1, 60], [2, 30], [3, 10]]);
    for (let i = 0; i < quantos; i++) nomes.add(escolherComPeso(disponiveis));
    const itens = [...nomes].map(nome => ({ produtoId: ids[nome], quantidade: 1, preco: precoDe(nome) }));
    const temPelicula = [...nomes].some(nome => nome.startsWith('Película'));
    if (temPelicula && chance(0.5)) itens.push({ servicoId: ids['Aplicação de película'], quantidade: 1, preco: 1000 });
    return itens;
  }

  const precoDe = nome => PRODUTOS.find(p => p[0] === nome)[3];

  function sortearPagamentos(total) {
    if (total > 6000 && chance(0.06)) {
      const noPix = Math.round(total / 200) * 100;
      return [{ forma: 'pix', valor: noPix }, sortearPagamento(total - noPix)];
    }
    return [sortearPagamento(total)];
  }

  function sortearPagamento(valor) {
    const forma = valor > 60000
      ? escolherComPeso([['pix', 40], ['credito', 60]])
      : escolherComPeso([['pix', 44], ['dinheiro', 17], ['debito', 18], ['credito', 21]]);
    if (forma === 'dinheiro') return { forma, valor, recebido: proximaNota(valor) };
    if (forma !== 'credito') return { forma, valor };
    const parcelas = valor > 60000 ? inteiro(6, 12) : escolherComPeso([[1, 65], [2, 20], [3, 15]]);
    return { forma, valor, parcelas };
  }

  /* R$ 37,00 costuma ser pago com R$ 40,00 ou R$ 50,00. */
  function proximaNota(valor) {
    const nota = escolher([1000, 5000]);
    return Math.ceil(valor / nota) * nota;
  }

  /* Fiado de 20 dias. A maioria paga na data, alguns pagam só uma parte. */
  function venderFiado(valor) {
    const vencimento = Datas.somarDias(Datas.hoje(), 20);
    if (chance(0.88)) agendar(diaAtual() + inteiro(10, 22), horario(), () => cobrarFiados(vencimento));
    return [{ forma: 'fiado', valor, vencimento }];
  }

  function cobrarFiados(vencimento) {
    Banco.listar('contas', { tipo: 'receber', status: 'aberta', vencimento }).slice(0, 1).forEach(conta => {
      const { aberto } = Calculos.conta(conta);
      const valor = chance(0.25) ? Math.round(aberto / 200) * 100 : aberto;
      if (valor > 0) Operacoes.receberConta(conta.id, { valor, forma: escolher(['pix', 'dinheiro', 'pix']) });
    });
  }

  /* As contas fixas são pagas no dia. A última de energia fica esquecida. */
  function pagarContasDoDia(dia) {
    Banco.listar('contas', c => c.tipo === 'pagar' && c.status === 'aberta' && c.vencimento <= Datas.hoje()).forEach(conta => {
      const esquecida = conta.categoria === 'contas-da-loja' && dia > ULTIMO - 30;
      const compraRecente = conta.categoria === 'compra-estoque' && dia > ULTIMO - 3;
      if (esquecida || compraRecente) return;
      Operacoes.pagarConta(conta.id, { valor: conta.valor - conta.valorPago, forma: 'pix' });
    });
  }

  /* Repõe toda terça o que chegou ao mínimo, com prazo de 21 dias para pagar. */
  function reporEstoque(dia) {
    if (Datas.diaDaSemana(Datas.hoje()) !== 2) return;
    for (const [nome, categoria, custo, , inicial, minimo] of PRODUTOS) {
      const baixo = minimo > 0 && Calculos.estoqueDisponivel(ids[nome]) <= minimo;
      if (!baixo || (dia > ULTIMO - 24 && DEIXAR_ACABAR.includes(nome))) continue;
      Operacoes.movimentarEstoque({
        produtoId: ids[nome], tipo: 'entrada', quantidade: categoria === 'celulares' ? 2 : Math.max(4, Math.round(inicial * 0.7)),
        custo, compra: { vencimento: Datas.somarDias(Datas.hoje(), 21) }
      });
    }
  }

  /* ----------------------------------------------------------------------
     Consertos
     ---------------------------------------------------------------------- */
  function abrirOS([marca, modelo, defeito, peca, servico], extras = {}) {
    const [, precoServico, custoServico] = SERVICOS.find(s => s[0] === servico);
    return Operacoes.salvarOS({
      clienteId: escolher(ids.clientes), marca, modelo, defeito, imei: imeiFicticio(),
      checklist: { liga: 'ok', tela: /tela|vidro|linhas/i.test(defeito) ? 'defeito' : 'ok', carga: /carrega/.test(defeito) ? 'defeito' : 'ok', cameras: 'ok', som: 'ok', biometria: 'nao-testado' },
      acessorios: escolher(['Capinha', 'Sem acessórios', 'Capinha e carregador', 'Chip']),
      tecnicoId: ids[escolherComPeso([['Diego Ramos', 7], ['Renan Alves', 3]])],
      pecas: peca ? [{ produtoId: ids[peca], quantidade: 1 }] : [],
      servicos: [{ servicoId: ids[servico], nome: servico, preco: precoServico, custo: custoServico }],
      prazo: Datas.somarDias(Datas.hoje(), 3),
      ...extras
    });
  }

  /* Começa com 35 e termina com o dígito que valida um IMEI (Luhn). */
  function imeiFicticio() {
    const base = `35${Array.from({ length: 12 }, () => inteiro(0, 9)).join('')}`;
    const soma = Calculos.somar([...base].map((n, i) => {
      const dobro = Number(n) * (i % 2 ? 2 : 1);
      return dobro > 9 ? dobro - 9 : dobro;
    }));
    return base + ((10 - soma % 10) % 10);
  }

  /* Conserto do passado: entra, passa pela bancada e é entregue em poucos dias. */
  function receberConserto() {
    const conserto = escolher(CONSERTOS);
    if (conserto[3] && Calculos.estoqueDisponivel(ids[conserto[3]]) < 1) return;
    const os = abrirOS(conserto);
    const mudar = (status, extras) => () => Operacoes.mudarStatusOS(os.id, status, extras);
    if (chance(0.3)) Operacoes.registrarSinal(os.id, { valor: 5000, forma: 'pix' });
    if (chance(0.06)) {
      encadear([[2, horario(), mudar('cancelado', { observacao: 'Cliente desistiu do conserto' })]]);
      return;
    }
    encadear([
      [0, 17 * 60 + 40, mudar('em-analise')],
      [1, 9 * 60, mudar('em-conserto')],
      [inteiro(0, 2), 15 * 60, mudar('pronto')],
      [inteiro(1, 3), horario(), () => entregarConserto(os.id)]
    ]);
  }

  /* passos: [[dias de espera, minuto, ação], …]. Cada passo só é marcado
     depois do anterior: um domingo no meio não pode trocar a ordem deles. */
  function encadear([proximo, ...resto]) {
    if (!proximo) return;
    const [espera, minuto, acao] = proximo;
    agendar(diaAtual() + espera, minuto, () => {
      acao();
      encadear(resto);
    });
  }

  function entregarConserto(ordemId) {
    const { aPagar } = Calculos.ordem(ordemId);
    Operacoes.entregarOS(ordemId, { vendedorId: ids['Carla Nunes'], pagamentos: [sortearPagamento(aPagar)] });
  }

  /* A bancada de hoje: pelo menos um caso de cada situação. Cada caso volta
     alguns dias, abre a OS e anda com ela, um status por dia.
       ha: há quantos dias entrou · prazo: dias a partir de hoje (-2 = venceu
       anteontem) · rapido: ficou pronta no mesmo dia */
  const BANCADA = [
    { conserto: CONSERTOS[0], ha: 5, prazo: -2, caminho: ['em-analise', 'em-conserto'] },
    { conserto: CONSERTOS[7], ha: 6, prazo: -1, caminho: ['em-analise'] },
    { conserto: CONSERTOS[4], ha: 12, prazo: -9, caminho: ['em-conserto', 'pronto'], rapido: true },
    { conserto: CONSERTOS[5], ha: 10, prazo: -7, caminho: ['em-conserto', 'pronto'], rapido: true, sinal: 5000 },
    { conserto: CONSERTOS[1], ha: 2, prazo: 3, caminho: ['em-analise', 'aguardando-aprovacao'] },
    {
      conserto: ['Samsung', 'Galaxy S21', 'Manchas roxas na tela', 'Tela Galaxy S21', 'Troca de tela'],
      ha: 3, prazo: 4, caminho: ['em-analise', 'aguardando-peca'], sinal: 20000
    },
    { conserto: CONSERTOS[3], ha: 2, prazo: 0, caminho: ['em-analise', 'em-conserto'], sinal: 10000 },
    { conserto: CONSERTOS[6], ha: 1, prazo: 1, caminho: ['em-analise'] },
    { conserto: CONSERTOS[8], ha: 1, prazo: 2, caminho: [] },
    { conserto: CONSERTOS[0], ha: 0, prazo: 3, caminho: [] },
    { conserto: CONSERTOS[4], ha: 2, prazo: 1, caminho: ['em-conserto', 'pronto'] }
  ];

  function planejarBancada() {
    BANCADA.forEach(caso => agendar(ULTIMO - caso.ha, 9 * 60 + inteiro(0, 90), () => abrirCaso(caso)));
  }

  function abrirCaso({ conserto, prazo, caminho, sinal, rapido }) {
    const os = abrirOS(conserto, { prazo: Datas.somarDias(hoje, prazo) });
    if (sinal) Operacoes.registrarSinal(os.id, { valor: sinal, forma: 'pix' });
    encadear(caminho.map((status, i) =>
      [i && !rapido ? 1 : 0, 11 * 60 + i * 90, () => Operacoes.mudarStatusOS(os.id, status)]));
  }

  return { carregar };
})();
