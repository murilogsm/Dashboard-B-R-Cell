/* ==========================================================================
   Visão geral: a primeira tela do sistema, e a mais vista.
   Em cima fica o que o dono procura em segundos: quanto vendeu, quanto lucrou e
   o que precisa de atenção. Os gráficos vêm depois.

   O período e os filtros mudam os números e os gráficos. Os alertas, a situação
   atual e a meta são sempre da loja toda.
   ========================================================================== */
(() => {
  const { icone } = Componentes;

  const estado = { filtros: {} };   // { vendedorId, categoria, forma }: vazio = todos

  function desenhar() {
    if (lojaVazia()) return primeirosPassos();
    esquecerVendedorApagado();
    const filtros = { ...App.periodo(), ...estado.filtros };
    return html`
      <div class="pilha pilha--g">
        <div class="barra inicio-barra">
          ${Componentes.seletorPeriodo()}
          ${Componentes.filtros({ valores: estado.filtros, campos: camposDoFiltro() })}
        </div>
        <div class="dois dois--maior inicio-resumo">
          ${numeros(filtros)}
          ${precisaDeAtencao()}
          ${lojaAgora()}
        </div>
        ${graficos(filtros)}
      </div>`;
  }

  /* ----------------------------------------------------------------------
     Filtros
     ---------------------------------------------------------------------- */
  const camposDoFiltro = () => [
    { nome: 'vendedorId', rotulo: 'Vendedor', todos: 'Todos os vendedores', opcoes: opcoesDeVendedor() },
    { nome: 'categoria', rotulo: 'Categoria', todos: 'Todas as categorias', opcoes: Listas.categoriasDeVenda },
    { nome: 'forma', rotulo: 'Forma de pagamento', todos: 'Todos os pagamentos', opcoes: Listas.formas }
  ];

  /* Quem pode vender e quem já vendeu: uma pessoa que saiu da loja continua nos
     meses em que trabalhou. */
  function opcoesDeVendedor() {
    const venderam = new Set(Banco.listar('vendas').map(venda => venda.vendedorId));
    const pessoas = Banco.listar('equipe', p => venderam.has(p.id) || (p.ativo && p.funcao !== 'tecnico'));
    const opcoes = pessoas.map(p => [p.id, p.nome]);
    return venderam.has(null) ? [...opcoes, ['nenhum', 'Sem vendedor']] : opcoes;
  }

  /* Depois de restaurar um backup, por exemplo. A lista mostraria "Todos os
     vendedores" em cima de números filtrados. */
  function esquecerVendedorApagado() {
    const { vendedorId } = estado.filtros;
    const existe = opcoesDeVendedor().some(([id]) => id === vendedorId);
    if (vendedorId && !existe) estado.filtros = { ...estado.filtros, vendedorId: '' };
  }

  const NO_PAGAMENTO = { pix: 'no Pix', dinheiro: 'em dinheiro', debito: 'no débito', credito: 'no crédito', fiado: 'no fiado' };

  /* "Só capinhas, com Carla Nunes, no Pix", ou vazio sem filtros. */
  function descreverFiltros() {
    const { vendedorId, categoria, forma } = estado.filtros;
    const partes = [
      categoria && (categoria === 'outros' ? 'outros produtos' : Listas.categoriasDeVenda[categoria].toLowerCase()),
      vendedorId && (vendedorId === 'nenhum' ? 'sem vendedor' : `com ${Banco.nome('equipe', vendedorId)}`),
      forma && NO_PAGAMENTO[forma]
    ].filter(Boolean);
    return partes.length ? `Só ${partes.join(', ')}` : '';
  }

  /* Fica junto do que está filtrado, para um número parcial não ser lido como o
     total da loja. */
  function marcaDoFiltro() {
    const frase = descreverFiltros();
    return frase && html`<span class="inicio-filtro">${Componentes.selo(frase, 'atencao', 'filtro')}</span>`;
  }

  /* ----------------------------------------------------------------------
     Números do período
     ---------------------------------------------------------------------- */
  function numeros(filtros) {
    const { atual, variacao, periodoAnterior } = Calculos.comparar(filtros);
    return html`
      <section class="pilha inicio-numeros" data-chave="numeros" aria-label="Vendas do período">
        <div class="inicio-principais">
          <div>
            <p class="linha apoio">Faturamento ${marcaDoFiltro()}</p>
            <p class="numero-chave">${Dinheiro.formatar(atual.faturamento)}</p>
            ${comparacao(variacao.faturamento, periodoAnterior)}
          </div>
          <div>
            <p class="linha apoio">Lucro</p>
            <p class="numero-grande">${Dinheiro.formatar(atual.lucro)}</p>
            ${comparacao(variacao.lucro, periodoAnterior)}
          </div>
        </div>
        <div class="faixa inicio-faixa">
          ${indicador('Margem', Numeros.porcentagem(atual.margem), Componentes.variacao(variacao.margem, { emPontos: true }))}
          ${indicador('Vendas', Numeros.inteiro(atual.vendas), Componentes.variacao(variacao.vendas))}
          ${indicador('Ticket médio', Dinheiro.formatar(atual.ticket), Componentes.variacao(variacao.ticket))}
          ${indicador('Produtos', Dinheiro.formatar(atual.produtos), Componentes.variacao(variacao.produtos))}
          ${indicador('Serviços', Dinheiro.formatar(atual.servicos), Componentes.variacao(variacao.servicos))}
        </div>
      </section>`;
  }

  const indicador = (rotulo, valor, variacao) => html`
    <div class="faixa__item">
      <span class="faixa__rotulo">${rotulo}</span>
      <span class="faixa__valor">${valor}</span>
      ${variacao}
    </div>`;

  /* "↑ 72,2% comparado com ontem", ou "sem comparação com …" quando não houve
     venda no período anterior. */
  function comparacao(mudanca, anterior) {
    const nome = nomeDoPeriodo(anterior);
    if (mudanca === null) return html`<p class="apoio inicio-comparacao">sem comparação com ${nome}</p>`;
    return html`<p class="linha inicio-comparacao">${Componentes.variacao(mudanca)}<span class="apoio">comparado com ${nome}</span></p>`;
  }

  /* "hoje", "ontem", "23/12/2026" ou "01/12/2026 a 25/12/2026" */
  function nomeDoPeriodo(periodo) {
    const dia = periodo.inicio === periodo.fim && Datas.relativa(periodo.fim);
    return ['hoje', 'ontem'].includes(dia) ? dia : Calculos.descreverPeriodo(periodo);
  }

  /* ----------------------------------------------------------------------
     Precisa de atenção
     ---------------------------------------------------------------------- */
  const A_VISTA = 2;   // quantos de cada assunto aparecem sem abrir "Mostrar mais"

  const ASSUNTOS = {
    'os-atrasada': ['OS atrasadas', 'ferramenta'],
    'os-pronta': ['Prontos há mais de 7 dias', 'aparelho'],
    'conta-vencida': ['Contas vencidas', 'carteira'],
    'conta-de-hoje': ['Contas que vencem hoje', 'calendario'],
    'estoque-baixo': ['Estoque baixo', 'pacote'],
    'outros': ['Outros avisos', 'alerta']
  };

  function assuntoDe({ tipo, gravidade }) {
    if (tipo.startsWith('conta-')) return gravidade === 'urgente' ? 'conta-vencida' : 'conta-de-hoje';
    return ASSUNTOS[tipo] ? tipo : 'outros';
  }

  /* [['os-atrasada', [alerta, …]], …]. Os alertas já chegam com os urgentes na
     frente, e por isso o assunto que tem um urgente também aparece antes. */
  function agruparPorAssunto(alertas) {
    const assuntos = new Map();
    for (const alerta of alertas) {
      const assunto = assuntoDe(alerta);
      assuntos.set(assunto, [...(assuntos.get(assunto) || []), alerta]);
    }
    return [...assuntos].map(([assunto, lista]) => [assunto, lista.sort(aPagarPrimeiro)]);
  }

  /* Só alguns ficam à vista: a conta de luz não pode se esconder atrás dos fiados. */
  const aPagarPrimeiro = (a, b) => (b.tipo === 'conta-a-pagar') - (a.tipo === 'conta-a-pagar');

  function precisaDeAtencao() {
    const alertas = Calculos.alertas().filter(alerta => alerta.gravidade !== 'info');
    return html`
      <section class="painel painel--justo inicio-atencao" data-chave="atencao">
        <div class="painel__cabeca">
          <h2 class="titulo">Precisa de atenção</h2>
          ${alertas.length > 0 && html`<button type="button" class="link" data-acao="ver-alertas">Ver todos</button>`}
        </div>
        ${alertas.length
          ? agruparPorAssunto(alertas).map(assuntoHtml)
          : html`<p class="com-icone inicio-em-dia">${icone('certo')}Tudo em dia. Nada precisa de você agora.</p>`}
      </section>`;
  }

  function assuntoHtml([assunto, alertas]) {
    const [titulo, nomeDoIcone] = ASSUNTOS[assunto];
    const urgente = alertas.some(alerta => alerta.gravidade === 'urgente');
    const resto = alertas.slice(A_VISTA);
    return html`
      <div class="inicio-assunto" data-chave="${assunto}">
        <h3 class="subtitulo inicio-assunto__titulo">${icone(nomeDoIcone)}${titulo}
          <span class="contagem ${urgente && 'contagem--urgente'}">${alertas.length}</span></h3>
        <ul>${alertas.slice(0, A_VISTA).map(alertaHtml)}</ul>
        ${resto.length > 0 && html`
          <details class="inicio-mais">
            <summary>${icone('baixo')}<span class="inicio-mais__abrir">Mostrar mais ${resto.length}</span><span class="inicio-mais__fechar">Mostrar menos</span></summary>
            <ul>${resto.map(alertaHtml)}</ul>
          </details>`}
      </div>`;
  }

  const alertaHtml = ({ id, titulo, detalhe, secao, registroId }) => html`
    <li data-chave="${id}">
      <a class="inicio-alerta" href="${App.endereco(secao, registroId)}"><span>${titulo}</span><span class="apoio">${detalhe}</span></a>
    </li>`;

  /* ----------------------------------------------------------------------
     Situação atual e meta. Ficam no mesmo painel, com "loja toda" no título,
     porque nenhuma das duas muda com o período ou com os filtros.
     ---------------------------------------------------------------------- */
  const lojaAgora = () => html`
    <section class="painel pilha inicio-loja" data-chave="loja">
      <h2 class="titulo">Agora, na loja toda</h2>
      ${situacaoAtual()}
      ${meta()}
    </section>`;

  function situacaoAtual() {
    const { ordensAbertas, ordensAtrasadas, valorAReceber, estoqueBaixo } = Calculos.situacaoAtual();
    const item = (destino, rotulo, valor, nota) => html`
      <a class="faixa__item" href="${destino}">
        <span class="faixa__rotulo">${rotulo} ${icone('direita')}</span>
        <span class="faixa__valor">${valor}</span>
        ${nota}
      </a>`;
    return html`
      <div class="faixa">
        ${item(App.endereco('ordens'), 'OS abertas', Numeros.inteiro(ordensAbertas),
          ordensAtrasadas > 0 && html`<span class="faixa__nota"><span class="negativo">${Texto.plural(ordensAtrasadas, 'atrasada', 'atrasadas')}</span></span>`)}
        ${item(App.endereco('financeiro', 'receber'), 'A receber', Dinheiro.formatar(valorAReceber))}
        ${item(App.endereco('estoque', 'baixo'), 'Estoque baixo', Texto.plural(estoqueBaixo, 'produto', 'produtos'))}
      </div>`;
  }

  function meta() {
    const { alvo, vendido, progresso } = Calculos.meta();
    const feito = Math.floor(progresso * 100);   // para baixo: 99,6% ainda não é 100%
    const titulo = `Meta de ${Datas.nomeDoMes(Datas.hoje()).split(' ')[0]}`;
    return html`
      <div class="inicio-meta">
        <div class="linha linha--entre">
          <h3 class="subtitulo">${titulo}</h3>
          <a class="link" href="${App.endereco('configuracoes', 'meta')}">${alvo ? 'Mudar meta' : 'Definir meta'}</a>
        </div>
        ${alvo > 0 && html`
          <p class="linha linha--entre"><span><b>${Dinheiro.formatar(vendido)}</b> de ${Dinheiro.formatar(alvo)}</span><b>${feito}%</b></p>
          ${barraDeProgresso(titulo, Math.min(100, feito))}`}
        <p>${situacaoDaMeta()}</p>
      </div>`;
  }

  const barraDeProgresso = (titulo, feito) => html`
    <div class="progresso ${feito === 100 && 'progresso--positivo'}" role="progressbar" aria-label="${titulo}"
      aria-valuemin="0" aria-valuemax="100" aria-valuenow="${feito}"><div class="progresso__feito" style="width: ${feito}%"></div></div>`;

  function situacaoDaMeta() {
    const { alvo, vendido, falta, diasRestantes, porDia } = Calculos.meta();
    if (!alvo) return html`Vendido neste mês: <b>${Dinheiro.formatar(vendido)}</b>. Com uma meta, você vê aqui quanto falta e quanto vender por dia.`;
    if (!falta) return html`<span class="com-icone positivo">${icone('certo')}Meta batida</span>`;
    const quanto = html`${falta === 1 ? 'Falta' : 'Faltam'} <b>${Dinheiro.formatar(falta)}</b>`;
    if (diasRestantes === 1) return html`${quanto}, e hoje é o último dia do mês.`;
    return html`${quanto}. Venda <b>${Dinheiro.formatar(porDia)} por dia</b> nos ${diasRestantes} dias que restam, contando hoje.`;
  }

  /* ----------------------------------------------------------------------
     Gráficos
     ---------------------------------------------------------------------- */
  function graficos(filtros) {
    /* Em um dia só, "Dias da semana" teria uma barra e "Horários" repetiria o
       primeiro gráfico. O CSS esconde os dois, em vez de eles saírem do HTML,
       para quem abriu "Ver números" encontrar a tabela aberta ao voltar para um
       período maior. */
    const umDia = filtros.inicio === filtros.fim;
    return html`
      <section class="pilha" data-chave="graficos">
        <div class="linha">
          <h2 class="titulo">Gráficos de ${nomeDoPeriodo(filtros)}</h2>
          ${marcaDoFiltro()}
        </div>
        <div class="inicio-graficos ${umDia && 'inicio-graficos--um-dia'}">
          <div class="painel inicio-largo">${doTempo(filtros)}</div>
          <div class="painel">${porCategoria(filtros)}</div>
          <div class="painel">${maisVendidos(filtros)}</div>
          <div class="painel inicio-terco">${porForma(filtros)}</div>
          <div class="painel inicio-terco inicio-varios-dias">${porDiaDaSemana(filtros)}</div>
          <div class="painel inicio-terco inicio-varios-dias">${porHorario(filtros)}</div>
        </div>
        ${umDia && html`<p class="apoio">Dias da semana e horários aparecem em períodos com mais de um dia.</p>`}
      </section>`;
  }

  /* Todo gráfico em dinheiro tem o lucro dentro do faturamento, com as mesmas
     cores, para a leitura ser uma só. */
  const emDinheiro = (id, titulo, grupos, opcoes) => Componentes.grafico({
    id: `inicio-${id}`, titulo, semDados: semDados(),
    rotulos: grupos.map(grupo => grupo.rotulo),
    series: [
      { nome: 'Faturamento', valores: grupos.map(grupo => grupo.faturamento) },
      { nome: 'Lucro', valores: grupos.map(grupo => grupo.lucro), destaque: true }
    ],
    ...opcoes
  });

  const semDados = () => (descreverFiltros() ? 'Nenhuma venda com estes filtros neste período.' : 'Nenhuma venda neste período.');

  const NOME_DO_PASSO = { hora: 'Horário', dia: 'Dia', semana: 'Semana de', mes: 'Mês' };

  function doTempo(filtros) {
    const pontos = Calculos.serie(filtros);
    const { passo } = pontos[0];
    /* "21/12" pode ser um dia ou o começo de uma semana: só aí o título explica. */
    const titulo = passo === 'semana' ? 'Faturamento e lucro por semana' : 'Faturamento e lucro';
    return emDinheiro('tempo', titulo, pontos, { nomeDaColuna: NOME_DO_PASSO[passo] });
  }

  const porCategoria = filtros => emDinheiro('categorias', 'Categorias',
    Calculos.agrupar(filtros, 'categoria'), { tipo: 'deitado', nomeDaColuna: 'Categoria' });

  const porForma = filtros => emDinheiro('formas', 'Formas de pagamento',
    Calculos.agrupar(filtros, 'pagamento'), { tipo: 'deitado', nomeDaColuna: 'Forma' });

  /* "Seg" em vez de "Segunda": os sete cabem lado a lado. */
  const porDiaDaSemana = filtros => emDinheiro('dias', 'Dias da semana',
    Calculos.agrupar(filtros, 'diaDaSemana').map(grupo => ({ ...grupo, rotulo: grupo.rotulo.slice(0, 3) })), { nomeDaColuna: 'Dia' });

  const porHorario = filtros => emDinheiro('horarios', 'Horários',
    semPontasVazias(Calculos.agrupar(filtros, 'hora')), { nomeDaColuna: 'Horário' });

  /* Do primeiro ao último horário com venda. */
  function semPontasVazias(grupos) {
    const comVenda = grupos.map(grupo => grupo.vendas > 0);
    return grupos.slice(comVenda.indexOf(true), comVenda.lastIndexOf(true) + 1);
  }

  /* Produtos e serviços juntos, pela quantidade. No empate, vem antes o que
     faturou mais, que é a ordem em que agrupar() entrega. */
  function maisVendidos(filtros) {
    const itens = Calculos.agrupar(filtros, 'produto')
      .sort((a, b) => b.quantidade - a.quantidade).slice(0, 10);
    return Componentes.grafico({
      id: 'inicio-mais-vendidos', titulo: itens.length < 10 ? 'Mais vendidos' : '10 mais vendidos',
      tipo: 'deitado', formato: 'inteiro', nomeDaColuna: 'Produto ou serviço', semDados: semDados(),
      rotulos: itens.map(item => item.rotulo),
      series: [{ nome: 'Quantidade', valores: itens.map(item => item.quantidade) }]
    });
  }

  /* ----------------------------------------------------------------------
     Primeiro uso: sem nenhuma venda ou OS, a tela mostra por onde começar
     ---------------------------------------------------------------------- */
  const lojaVazia = () => !Banco.listar('vendas').length && !Banco.listar('ordens').length;

  /* [campo de "pendentes", como aparece na frase, aba das Configurações] */
  const A_PREENCHER = [
    ['whatsapp', 'WhatsApp', 'loja'],
    ['endereco', 'endereço', 'loja'],
    ['metaMensal', 'meta do mês', 'meta'],
    ['taxas', 'taxas da maquininha', 'taxas'],
    ['comissoes', 'comissões', 'equipe']
  ];

  function primeirosPassos() {
    const { pendentes } = Calculos.configuracoes();
    const faltam = A_PREENCHER.filter(([campo]) => pendentes.includes(campo));
    const [equipe, produtos, servicos] = ['equipe', 'produtos', 'servicos'].map(lista => Banco.listar(lista, { ativo: true }).length);
    const passos = [
      {
        titulo: 'Preencha as Configurações', texto: `Falta preencher: ${faltam.map(([, nome]) => nome).join(', ')}.`,
        botao: 'Abrir Configurações', destino: App.endereco('configuracoes', faltam.length ? faltam[0][2] : 'loja'),
        feito: !faltam.length && 'Preenchidas'
      },
      {
        titulo: 'Cadastre a equipe', texto: 'Cada venda fica no nome de quem vendeu, e cada conserto no nome do técnico.',
        botao: 'Cadastrar equipe', destino: App.endereco('configuracoes', 'equipe'),
        feito: equipe > 0 && Texto.plural(equipe, 'pessoa', 'pessoas')
      },
      {
        titulo: 'Cadastre os produtos e os serviços', texto: 'Com o preço, o custo e a quantidade, o sistema calcula o lucro e avisa quando algo está acabando.',
        botao: 'Cadastrar produtos', destino: App.endereco('estoque'),
        feito: produtos + servicos > 0 && [produtos && Texto.plural(produtos, 'produto', 'produtos'), servicos && Texto.plural(servicos, 'serviço', 'serviços')].filter(Boolean).join(' e ')
      },
      {
        titulo: 'Faça a primeira venda', texto: 'O faturamento, o lucro e os gráficos aparecem aqui logo depois.',
        botao: 'Fazer uma venda', destino: App.endereco('venda'), feito: false
      }
    ];
    const proximo = passos.findIndex(passo => !passo.feito);
    return html`
      <section class="painel inicio-comeco">
        <h2 class="titulo">Comece por aqui</h2>
        <ol>${passos.map((passo, i) => passoHtml(passo, i + 1, i === proximo))}</ol>
      </section>`;
  }

  /* O dourado vai para o próximo passo, e anda conforme eles são feitos. */
  const passoHtml = ({ titulo, texto, botao, destino, feito }, numero, ehProximo) => html`
    <li class="inicio-passo">
      <span class="inicio-passo__numero" aria-hidden="true">${numero}</span>
      <div class="inicio-passo__texto">
        <h3 class="subtitulo">${titulo}</h3>
        ${feito ? Componentes.selo(feito, 'positivo', 'certo') : html`<p class="apoio">${texto}</p>`}
      </div>
      <a class="botao ${ehProximo && 'botao--principal'}" href="${destino}">${botao}</a>
    </li>`;

  /* ---------------------------------------------------------------------- */
  App.registrarSecao('inicio', {
    titulo: 'Visão geral',
    desenhar,
    acoes: {
      filtrar: alvo => { estado.filtros = { ...estado.filtros, [alvo.name]: alvo.value }; },
      'limpar-filtros': () => { estado.filtros = {}; },
      'ver-alertas': () => Alertas.abrir()
    }
  });
})();
