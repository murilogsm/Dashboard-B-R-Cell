/* ==========================================================================
   Modelos: as listas fixas da loja e o formato de cada registro.
   Funciona como o esquema de um banco de dados. É usado para completar o que
   faltou, recusar o que está errado, conferir backups e saber quem usa quem.
   ========================================================================== */

/* --------------------------------------------------------------------------
   Listas fixas: a chave é o que fica gravado, o texto é o que aparece.
   -------------------------------------------------------------------------- */
const Listas = {
  categorias: {
    capinhas: 'Capinhas',
    peliculas: 'Películas',
    carregadores: 'Carregadores e cabos',
    fones: 'Fones',
    pecas: 'Peças',
    celulares: 'Celulares',
    outros: 'Outros'
  },

  /* Nos filtros e relatórios, os serviços formam mais uma categoria. */
  get categoriasDeVenda() {
    return { ...Listas.categorias, servicos: 'Serviços' };
  },

  formas: { pix: 'Pix', dinheiro: 'Dinheiro', debito: 'Débito', credito: 'Crédito', fiado: 'Fiado' },

  statusOS: {
    'recebido': 'Recebido',
    'em-analise': 'Em análise',
    'aguardando-aprovacao': 'Aguardando aprovação',
    'aguardando-peca': 'Aguardando peça',
    'em-conserto': 'Em conserto',
    'pronto': 'Pronto',
    'entregue': 'Entregue',
    'cancelado': 'Cancelado'
  },

  /* O que se confere no aparelho antes de aceitar o conserto. */
  checklist: {
    liga: 'Liga',
    tela: 'Tela sem trincas',
    toque: 'Toque responde',
    botoes: 'Botões',
    cameras: 'Câmeras',
    som: 'Alto-falante e microfone',
    carga: 'Carrega',
    rede: 'Wi-Fi e chip',
    biometria: 'Biometria ou Face ID'
  },
  respostasChecklist: { ok: 'Funciona', defeito: 'Com defeito', 'nao-testado': 'Não testado' },

  funcoes: { vendedor: 'Vendedor', tecnico: 'Técnico', ambos: 'Vendedor e técnico' },

  despesas: {
    'aluguel': 'Aluguel',
    'contas-da-loja': 'Água, luz e internet',
    'salarios': 'Salários',
    'comissoes': 'Comissões',
    'impostos': 'Impostos',
    'divulgacao': 'Divulgação',
    'manutencao': 'Manutenção da loja',
    'compra-estoque': 'Compra de estoque',
    'outras': 'Outras despesas'
  },

  movimentos: { entrada: 'Entrada', saida: 'Saída', ajuste: 'Ajuste', venda: 'Venda', devolucao: 'Devolução' },
  motivosDeSaida: ['Perda ou quebra', 'Uso na loja', 'Troca em garantia', 'Devolvido ao fornecedor', 'Outro motivo'],

  periodos: {
    'hoje': 'Hoje',
    'ontem': 'Ontem',
    '7-dias': '7 dias',
    '30-dias': '30 dias',
    'este-mes': 'Este mês',
    'mes-passado': 'Mês passado',
    'este-ano': 'Este ano',
    'personalizado': 'Personalizado'
  }
};

/* --------------------------------------------------------------------------
   Configurações com que o sistema começa. Os campos citados em "exemplos"
   aparecem marcados como exemplo até o dono salvar o valor de verdade.
   -------------------------------------------------------------------------- */
const CONFIGURACAO_INICIAL = {
  id: 'loja',
  nomeLoja: 'B&R Cell',
  whatsapp: '65900000000',
  endereco: 'Rua Exemplo, 123, Centro, Mato Grosso',
  metaMensal: 2800000,
  taxaDebito: 150,
  /* À vista, 2x, 3x… até 12x */
  taxasCredito: [350, 480, 560, 640, 720, 800, 900, 980, 1060, 1140, 1220, 1300],
  comissaoVendedor: 300,
  comissaoTecnico: 1000,
  garantiaDias: 90,
  termoGarantia:
    'Garantia de {dias} dias para o serviço e as peças descritos nesta OS, contados a partir da entrega. ' +
    'Não cobre queda, contato com líquido, tela trincada, mau uso ou aparelho aberto por terceiros. ' +
    'Para usar a garantia, apresente esta OS.',
  /* As palavras entre chaves são trocadas pelos dados na hora de abrir. */
  mensagens: {
    'recebido': 'Olá, {cliente}! Recebemos seu {aparelho} na {loja}. O número da sua OS é {numero}. Avisamos por aqui quando houver novidade.',
    'em-analise': 'Olá, {cliente}! Seu {aparelho} (OS {numero}) está em análise. Em breve enviamos o orçamento.',
    'aguardando-aprovacao': 'Olá, {cliente}! O orçamento do seu {aparelho} (OS {numero}) ficou em {valor}. Podemos fazer o conserto?',
    'aguardando-peca': 'Olá, {cliente}! Estamos esperando chegar a peça do seu {aparelho} (OS {numero}). Previsão: {prazo}.',
    'em-conserto': 'Olá, {cliente}! Seu {aparelho} (OS {numero}) já está em conserto. Previsão: {prazo}.',
    'pronto': 'Olá, {cliente}! Seu {aparelho} (OS {numero}) está pronto. Valor a pagar: {valor}. Pode retirar na {loja}: {endereco}.',
    'entregue': 'Obrigado pela confiança, {cliente}! O conserto do seu {aparelho} (OS {numero}) tem garantia até {garantia}. Qualquer dúvida, chame por aqui.',
    'cancelado': 'Olá, {cliente}! A OS {numero} do seu {aparelho} foi cancelada. O aparelho está disponível para retirada na {loja}.',
    'comprovante': 'Olá, {cliente}! Obrigado pela compra na {loja}.\n\nVenda {numero}, {data}\n{itens}\n\nTotal: {valor}\nPagamento: {pagamento}',
    'cobranca': 'Olá, {cliente}! Aqui é da {loja}. Consta em aberto o valor de {valor}, com vencimento em {vencimento}. Se já pagou, desconsidere esta mensagem.',
    'aniversario': 'Feliz aniversário, {cliente}! A equipe da {loja} deseja um ótimo dia para você.'
  },
  exemplos: ['whatsapp', 'endereco', 'metaMensal', 'taxas', 'comissoes', 'garantiaDias', 'termoGarantia']
};

const Modelos = (() => {
  /* ------------------------------------------------------------------------
     Tipos usados abaixo
       texto     texto livre                     (começa vazio)
       opcao:X   uma das chaves de OPCOES.X      (começa vazio)
       centavos  dinheiro, inteiro, sem negativo (começa em 0)
       inteiro   número inteiro, pode ser negativo
       logico    verdadeiro ou falso             (começa falso)
       ligado    verdadeiro ou falso             (começa verdadeiro)
       dia       "2026-12-25"                    (começa vazio: null)
       momento   "2026-12-25T14:32:10"           (começa vazio: null)
       taxa      centésimos de %, 350 = 3,5%     (null = usar o padrão da loja)
       id:X      aponta para um registro de X    (começa vazio: null)
       lista:X   lista de partes descritas em PARTES.X
       mapa      objeto com textos: { liga: "ok" }
       numeros / textos   listas simples
       imagem    foto em texto (data:image/...)
     ------------------------------------------------------------------------ */
  const CAMPOS = {
    produtos: {
      codigo: 'texto', nome: 'texto', categoria: 'opcao:categorias', custo: 'centavos', preco: 'centavos',
      fornecedor: 'texto', estoque: 'inteiro', minimo: 'inteiro', ativo: 'ligado'
    },
    servicos: { nome: 'texto', preco: 'centavos', custo: 'centavos', ativo: 'ligado' },
    clientes: {
      nome: 'texto',
      whatsapp: 'texto',      // só números, com DDD: "65900000101"
      aniversario: 'texto',   // mês e dia: "12-25" (o ano não interessa à loja)
      observacoes: 'texto', ativo: 'ligado'
    },
    equipe: {
      nome: 'texto', funcao: 'opcao:funcoes', comissaoVendedor: 'taxa', comissaoTecnico: 'taxa', ativo: 'ligado'
    },
    vendas: {
      numero: 'inteiro', data: 'momento',
      status: 'opcao:statusVenda',
      vendedorId: 'id:equipe', tecnicoId: 'id:equipe', clienteId: 'id:clientes', ordemId: 'id:ordens',
      subtotal: 'centavos',   // soma dos itens, já com o desconto de cada um
      desconto: 'centavos',   // desconto dado no total
      total: 'centavos',      // subtotal - desconto
      observacao: 'texto', canceladaEm: 'momento', motivoCancelamento: 'texto',
      comissaoPaga: 'centavos', comissaoContaId: 'id:contas'
    },
    itens: {
      vendaId: 'id:vendas',
      tipo: 'opcao:tiposDeItem',
      produtoId: 'id:produtos', servicoId: 'id:servicos',
      nome: 'texto', categoria: 'opcao:categoriasDeVenda', quantidade: 'inteiro',
      preco: 'centavos', custo: 'centavos',   // de cada unidade, no momento da venda
      desconto: 'centavos',                   // dado nesta linha
      descontoRateado: 'centavos',            // parte que coube a ela do desconto no total
      total: 'centavos'                       // preço × quantidade - os dois descontos
    },
    pagamentos: {
      /* entra dinheiro: "venda", "sinal", "recebimento" (de conta) e "estorno"
         sai dinheiro:   "pagamento" (de conta) e "devolucao" (ao cliente) */
      tipo: 'opcao:tiposDePagamento',
      forma: 'opcao:formas', valor: 'centavos', parcelas: 'inteiro', taxa: 'centavos', data: 'momento',
      vendaId: 'id:vendas', ordemId: 'id:ordens', contaId: 'id:contas',
      caixaId: 'id:caixa',    // só dinheiro em espécie passa pela gaveta
      recebido: 'centavos', troco: 'centavos', motivo: 'texto',
      devolvidoEm: 'momento'  // preenchido quando este valor foi devolvido ou estornado
    },
    ordens: {
      numero: 'inteiro', data: 'momento', status: 'opcao:statusOS', clienteId: 'id:clientes',
      marca: 'texto', modelo: 'texto', imei: 'texto', defeito: 'texto',
      checklist: 'mapa', acessorios: 'texto', tecnicoId: 'id:equipe',
      pecas: 'lista:pecas', servicos: 'lista:servicos', desconto: 'centavos',
      prazo: 'dia', garantiaDias: 'inteiro', observacoes: 'texto',
      historico: 'lista:historico', prontoEm: 'momento', entregueEm: 'momento',
      vendaId: 'id:vendas',   // a venda gerada na entrega
      garantiaDeId: 'id:ordens'  // OS original, quando é retorno em garantia
    },
    movimentacoes: {
      produtoId: 'id:produtos', tipo: 'opcao:movimentos',
      quantidade: 'inteiro',  // positivo entra, negativo sai
      saldo: 'inteiro',       // estoque logo depois do movimento
      custo: 'centavos', motivo: 'texto', data: 'momento',
      vendaId: 'id:vendas', contaId: 'id:contas'
    },
    contas: {
      tipo: 'opcao:tiposDeConta',
      descricao: 'texto', categoria: 'texto', valor: 'centavos', valorPago: 'centavos',
      vencimento: 'dia', status: 'opcao:statusConta',
      quitadaEm: 'momento', clienteId: 'id:clientes', fornecedor: 'texto', vendaId: 'id:vendas',
      recorrente: 'logico', serieId: 'texto', diaFixo: 'inteiro', observacoes: 'texto'
    },
    caixa: {
      status: 'opcao:statusCaixa',
      abertoEm: 'momento', fechadoEm: 'momento', valorInicial: 'centavos',
      movimentos: 'lista:movimentos',   // sangrias e reforços
      esperado: 'inteiro', contado: 'centavos', diferenca: 'inteiro', observacao: 'texto'
    },
    configuracoes: {
      nomeLoja: 'texto', whatsapp: 'texto', endereco: 'texto', documento: 'texto', logo: 'imagem',
      metaMensal: 'centavos', taxaDebito: 'inteiro',
      taxasCredito: 'numeros',   // posição 0 = à vista, 1 = 2x, 2 = 3x…
      comissaoVendedor: 'inteiro', comissaoTecnico: 'inteiro', garantiaDias: 'inteiro',
      termoGarantia: 'texto', mensagens: 'mapa', ultimoBackupEm: 'momento',
      exemplos: 'textos'      // campos que ainda estão com valor de exemplo
    }
  };

  const PARTES = {
    pecas: { produtoId: 'id:produtos', nome: 'texto', quantidade: 'inteiro', preco: 'centavos', custo: 'centavos' },
    servicos: { servicoId: 'id:servicos', nome: 'texto', preco: 'centavos', custo: 'centavos' },
    historico: { status: 'opcao:statusOS', data: 'momento', observacao: 'texto' },
    movimentos: { tipo: 'opcao:movimentosDoCaixa', valor: 'centavos', motivo: 'texto', data: 'momento' }
  };

  /* As listas que aparecem na tela mais as que só o sistema usa. */
  const OPCOES = {
    ...Listas,
    statusVenda: ['concluida', 'cancelada'],
    statusConta: ['aberta', 'paga', 'cancelada'],
    statusCaixa: ['aberto', 'fechado'],
    tiposDeItem: ['produto', 'servico'],
    tiposDeConta: ['receber', 'pagar'],
    tiposDePagamento: ['venda', 'sinal', 'recebimento', 'estorno', 'pagamento', 'devolucao'],
    movimentosDoCaixa: ['sangria', 'reforco']
  };
  const ehOpcao = (valor, lista) => valor === '' ||
    (Array.isArray(OPCOES[lista]) ? OPCOES[lista].includes(valor) : Object.hasOwn(OPCOES[lista], valor));

  /* Presentes em todo registro. "exemplo" marca os dados fictícios. */
  const COMUNS = { id: 'chave', criadoEm: 'momento', atualizadoEm: 'momento', exemplo: 'logico' };

  const ehObjeto = valor => valor !== null && typeof valor === 'object' && !Array.isArray(valor);
  const listaDe = teste => valor => Array.isArray(valor) && valor.every(teste);

  const TIPOS = {
    texto: { padrao: () => '', aceita: v => typeof v === 'string' },
    opcao: { padrao: () => '', aceita: ehOpcao },
    chave: { padrao: () => null, aceita: v => /^[\w-]{1,60}$/.test(v) },
    centavos: { padrao: () => 0, aceita: v => Number.isSafeInteger(v) && v >= 0 },
    inteiro: { padrao: () => 0, aceita: Number.isSafeInteger },
    logico: { padrao: () => false, aceita: v => typeof v === 'boolean' },
    ligado: { padrao: () => true, aceita: v => typeof v === 'boolean' },
    dia: { padrao: () => null, aceita: v => v === null || Datas.valido(v) },
    momento: { padrao: () => null, aceita: v => v === null || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(v) },
    taxa: { padrao: () => null, aceita: v => v === null || (Number.isSafeInteger(v) && v >= 0) },
    id: { padrao: () => null, aceita: v => v === null || /^[\w-]{1,60}$/.test(v) },
    lista: { padrao: () => [], aceita: listaDe(ehObjeto) },
    mapa: { padrao: () => ({}), aceita: v => ehObjeto(v) && Object.values(v).every(t => typeof t === 'string') },
    numeros: { padrao: () => [], aceita: listaDe(Number.isSafeInteger) },
    textos: { padrao: () => [], aceita: listaDe(t => typeof t === 'string') },
    imagem: { padrao: () => '', aceita: v => v === '' || /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(v) }
  };

  /* Completa os campos que faltam e recusa os errados. Um preço em texto ou
     com casas decimais para aqui, em vez de estragar as contas mais tarde. */
  function preparar(entidade, registro) {
    if (!CAMPOS[entidade]) throw new Error(`Entidade desconhecida: ${entidade}`);
    return completar({ ...COMUNS, ...CAMPOS[entidade] }, registro, entidade);
  }

  function completar(campos, registro, onde) {
    if (!ehObjeto(registro)) throw new Error(`Há um registro vazio ou estragado em ${onde}.`);
    const estranho = Object.keys(registro).find(campo => !campos[campo]);
    if (estranho) throw new Error(`O campo "${estranho}" não existe em ${onde}.`);

    const completo = {};
    for (const [campo, descricao] of Object.entries(campos)) {
      completo[campo] = lerCampo(descricao, registro[campo], `${onde}.${campo}`);
    }
    return completo;
  }

  function lerCampo(descricao, valor, onde) {
    const [tipo, detalhe] = descricao.split(':');
    if (valor === undefined) return TIPOS[tipo].padrao();
    if (!TIPOS[tipo].aceita(valor, detalhe)) {
      throw new Error(`Valor inválido em ${onde}: ${JSON.stringify(valor)?.slice(0, 60)} (esperado: ${tipo}).`);
    }
    if (tipo === 'lista') return valor.map((parte, i) => completar(PARTES[detalhe], parte, `${onde}[${i}]`));
    return ehObjeto(valor) || Array.isArray(valor) ? structuredClone(valor) : valor;
  }

  /* Para onde um registro aponta: [{ entidade: 'produtos', id: 'prd_1' }].
     São as chaves estrangeiras, inclusive as que ficam dentro das listas. */
  function referencias(entidade, registro) {
    return coletar(CAMPOS[entidade], registro);
  }

  function coletar(campos, registro) {
    return Object.entries(campos).flatMap(([campo, descricao]) => {
      const [tipo, detalhe] = descricao.split(':');
      if (tipo === 'id' && registro[campo]) return [{ entidade: detalhe, id: registro[campo] }];
      if (tipo === 'lista') return registro[campo].flatMap(parte => coletar(PARTES[detalhe], parte));
      return [];
    });
  }

  return { ENTIDADES: Object.keys(CAMPOS), CAMPOS, preparar, referencias };
})();
