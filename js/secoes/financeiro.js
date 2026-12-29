/* ==========================================================================
   Financeiro
     #/financeiro/receber     quem deve à loja (também abre em #/financeiro)
     #/financeiro/pagar       o que a loja tem a pagar
     #/financeiro/caixa       a gaveta: abrir, movimentar, fechar e consultar
     #/financeiro/resultado   se o mês deu lucro
     #/financeiro/vencidas    as contas atrasadas dos dois tipos
     #/financeiro/ID          uma conta ou um caixa já fechado

   Nenhum total é somado aqui: saldo, gaveta e resultado vêm de Calculos.
   ========================================================================== */
(() => {
  const { campo, campoDinheiro, icone } = Componentes;

  const ABAS = { receber: 'A receber', pagar: 'A pagar', caixa: 'Caixa', resultado: 'Resultado do mês' };

  /* As duas listas de contas são iguais. Aqui está tudo que muda entre elas. */
  const TIPOS = {
    receber: {
      total: 'Total a receber', falta: 'Falta receber', jaPago: 'Já recebido', baixar: 'Receber',
      busca: 'Cliente ou descrição', cadastrar: 'Cadastrar valor a receber',
      vazio: { icone: 'carteira', titulo: 'Ninguém deve à loja', texto: 'As vendas no fiado aparecem aqui sozinhas. Se alguém deve por outro motivo, cadastre o valor.' },
      emDia: { icone: 'certo', titulo: 'Ninguém deve à loja', texto: 'Tudo que havia para receber já foi pago.' }
    },
    pagar: {
      total: 'Total a pagar', falta: 'Falta pagar', jaPago: 'Já pago', baixar: 'Pagar',
      busca: 'Conta ou fornecedor', cadastrar: 'Cadastrar despesa',
      vazio: { icone: 'carteira', titulo: 'Nenhuma conta a pagar', texto: 'Cadastre o aluguel, a luz e as outras despesas para saber o que vence e se o mês deu lucro.' },
      emDia: { icone: 'certo', titulo: 'Nenhuma conta em aberto', texto: 'Tudo que havia para pagar já foi pago.' }
    }
  };

  const SITUACOES = {
    abertas: { rotulo: 'Em aberto', serve: conta => conta.status === 'aberta' },
    vencidas: { rotulo: 'Vencidas', serve: conta => Calculos.conta(conta).vencida },
    pagas: { rotulo: 'Pagas', serve: conta => conta.status === 'paga' },
    canceladas: { rotulo: 'Canceladas', serve: conta => conta.status === 'cancelada' },
    todas: { rotulo: 'Todas', serve: () => true }
  };

  const PERTO = 7;   // dias: até aqui, o vencimento também aparece como "em 3 dias"

  /* ----------------------------------------------------------------------
     Estado: só o que a pessoa escolheu na tela
     ---------------------------------------------------------------------- */
  const estado = {
    receber: { busca: '', situacao: 'abertas' },
    pagar: { busca: '', situacao: 'abertas' },
    paginas: {},   // { pagar: 2 }: a página de cada lista
    mes: null      // mês do resultado, como "2026-11". null é o mês atual
  };

  const mesAtual = () => Datas.mes(Datas.hoje());

  /* A tela do caixa tem duas listas com páginas. Cada lista fica dentro de um
     elemento com data-lista="nome", e as ações leem o nome dele. */
  const listaDe = alvo => alvo.closest('[data-lista]').dataset.lista;

  /* ----------------------------------------------------------------------
     Pequenos textos usados em mais de uma parte
     ---------------------------------------------------------------------- */
  const abas = (atual = null) => html`<div class="financeiro-abas">${Componentes.abas('financeiro', atual, ABAS)}</div>`;

  const link = (secao, id, texto) => html`<a class="link" href="${App.endereco(secao, id)}">${texto}</a>`;

  /* 5000 → "+ R$ 50,00" e -5000 → "− R$ 50,00" */
  const comSinal = valor => `${valor < 0 ? '−' : '+'} ${Dinheiro.formatar(Math.abs(valor))}`;

  /* rotulo em cima, número embaixo: um pedaço da faixa. Com endereço, é um link. */
  function itemDaFaixa({ rotulo, valor, nota, tom = '', endereco }) {
    const conteudo = html`
      <span class="faixa__rotulo">${rotulo}</span>
      <span class="faixa__valor ${tom}">${valor}</span>
      ${nota && html`<span class="faixa__nota">${nota}</span>`}`;
    return endereco
      ? html`<a class="faixa__item" href="${endereco}">${conteudo}</a>`
      : html`<div class="faixa__item">${conteudo}</div>`;
  }

  /* Uma conta de cima para baixo, como no papel. O sinal fica em uma coluna só
     dele, e quem usa leitor de tela ouve "menos" no lugar do traço.
       somaNoPapel([{ sinal: '+', rotulo: 'Reforços', valor: 5000 }, …]) */
  const LEITURA_DO_SINAL = { '+': 'mais', '−': 'menos', '=': 'igual a' };

  const somaNoPapel = linhas => html`
    <dl class="ficha financeiro-soma">
      ${linhas.map(({ sinal = '', rotulo, valor, detalhe }) => html`
        <div class="${sinal === '=' && 'ficha__total'}">
          <dt>
            <span class="financeiro-soma__sinal" aria-hidden="true">${sinal}</span>
            ${sinal && html`<span class="so-leitor">${LEITURA_DO_SINAL[sinal]}</span>`}
            <span class="financeiro-soma__nome">${rotulo}${detalhe && html`<span class="apoio">${detalhe}</span>`}</span>
          </dt>
          <dd class="valor">${typeof valor === 'number' ? Dinheiro.formatar(valor) : valor}</dd>
        </div>`)}
    </dl>`;

  /* ======================================================================
     A receber e a pagar
     ====================================================================== */
  function desenharLista(tipo) {
    const textos = TIPOS[tipo];
    if (!Banco.listar('contas', { tipo }).length) return listaSemNada(tipo);
    return html`
      <div class="pilha pilha--g" data-lista="${tipo}">
        ${abas(tipo)}
        ${totais(tipo)}
        <div class="barra financeiro-barra">
          ${Componentes.busca({ rotulo: textos.busca, valor: estado[tipo].busca })}
          ${Componentes.entrada({
            nome: 'situacao', tipo: 'escolha', valor: estado[tipo].situacao,
            opcoes: Object.entries(SITUACOES).map(([chave, { rotulo }]) => [chave, rotulo]),
            atributos: { 'data-ao-mudar': 'filtrar', 'aria-label': 'Situação' }
          })}
          <div class="barra__fim">${botaoDeCadastrar(tipo)}</div>
        </div>
        <section class="painel painel--justo" aria-label="Contas">
          ${tabelaDeContas(acharContas(tipo), { tipo, vazio: semResultado(tipo) })}
        </section>
        ${tipo === 'pagar' && despesasDoMes()}
      </div>`;
  }

  const listaSemNada = tipo => html`
    <div class="pilha pilha--g">
      ${abas(tipo)}
      ${Componentes.vazio({ ...TIPOS[tipo].vazio, botao: { texto: TIPOS[tipo].cadastrar, acao: `cadastrar-${tipo}` } })}
    </div>`;

  const botaoDeCadastrar = tipo => html`
    <button type="button" class="botao ${tipo === 'pagar' && 'botao--principal'}" data-acao="cadastrar-${tipo}">
      ${icone('mais')}${TIPOS[tipo].cadastrar}</button>`;

  function totais(tipo) {
    const hoje = Datas.hoje();
    const limite = Datas.somarDias(hoje, PERTO);
    return html`
      <section class="financeiro-totais" aria-label="${TIPOS[tipo].total}">
        <div class="pilha pilha--p">
          <p class="apoio">${TIPOS[tipo].total}</p>
          <p class="numero-chave">${Dinheiro.formatar(Calculos.totalEmAberto(tipo))}</p>
        </div>
        <div class="faixa">
          ${vencidoDoTipo(tipo, 'Vencido')}
          ${itemDaFaixa({
            rotulo: `Vence em até ${PERTO} dias`,
            valor: Dinheiro.formatar(Calculos.totalEmAberto(tipo, conta => conta.vencimento >= hoje && conta.vencimento <= limite))
          })}
        </div>
      </section>`;
  }

  function vencidoDoTipo(tipo, rotulo, endereco = App.endereco('financeiro', 'vencidas')) {
    const quantas = contasVencidas(tipo).length;
    return itemDaFaixa({
      rotulo, valor: Dinheiro.formatar(Calculos.totalEmAberto(tipo, SITUACOES.vencidas.serve)),
      nota: quantas ? Texto.plural(quantas, 'conta', 'contas') : 'Nada atrasado',
      tom: quantas ? 'negativo' : '', endereco: quantas ? endereco : null
    });
  }

  /* Em aberto e vencidas: a mais atrasada primeiro, porque é a que pede ação.
     Pagas, canceladas e todas: a mais recente primeiro, para consultar. */
  function acharContas(tipo) {
    const { busca, situacao } = estado[tipo];
    const contas = Banco.listar('contas', { tipo }).filter(conta =>
      SITUACOES[situacao].serve(conta) && Texto.contem(textoDaConta(conta), busca));
    const sentido = ['abertas', 'vencidas'].includes(situacao) ? 'sobe' : 'desce';
    return Componentes.ordenar(contas, { campo: 'vencimento', sentido });
  }

  const contasVencidas = tipo =>
    Componentes.ordenar(Banco.listar('contas', { tipo }).filter(SITUACOES.vencidas.serve), { campo: 'vencimento', sentido: 'sobe' });

  const textoDaConta = conta =>
    [conta.descricao, conta.fornecedor, Listas.despesas[conta.categoria], Banco.nome('clientes', conta.clienteId, '')].join(' ');

  /* Nas contas a receber interessa quem deve. Nas contas a pagar, o que é. */
  const nomeDaConta = conta => (conta.tipo === 'receber' ? Banco.nome('clientes', conta.clienteId, conta.descricao) : conta.descricao);

  function detalheDaConta(conta) {
    const partes = conta.tipo === 'receber' ? [conta.descricao] : [Listas.despesas[conta.categoria], conta.fornecedor];
    return partes.filter(parte => parte && parte !== nomeDaConta(conta)).join(', ');
  }

  function semResultado(tipo) {
    const { busca, situacao } = estado[tipo];
    if (!busca && situacao === 'abertas') return TIPOS[tipo].emDia;
    if (!busca && situacao === 'vencidas') return { icone: 'certo', titulo: 'Nada atrasado', texto: 'Nenhuma conta passou do vencimento.' };
    return { icone: 'busca', titulo: 'Nenhuma conta encontrada', texto: 'Mude a busca ou escolha outra situação.' };
  }

  function tabelaDeContas(contas, { tipo, vazio }) {
    const paginas = Componentes.paginar(contas, estado.paginas[tipo], 10);
    /* Em uma lista só de contas pagas ou canceladas, esta coluna ficaria vazia. */
    const temAberta = contas.some(conta => conta.status === 'aberta');
    return html`
      ${Componentes.tabela({
        titulo: ABAS[tipo], linhas: paginas.itens, vazio, classe: 'financeiro-contas',
        endereco: conta => App.endereco('financeiro', conta.id),
        colunas: [
          { titulo: 'Conta', valor: identificacao, principal: true },
          { titulo: 'Vencimento', valor: vencimentoDaConta },
          { titulo: 'Valor', valor: conta => Dinheiro.formatar(conta.valor), direita: true },
          temAberta && { titulo: 'Em aberto', valor: valorEmAberto, direita: true },
          { titulo: 'Situação', valor: Componentes.seloConta },
          temAberta && { titulo: 'Ações', valor: botoesDaLinha, acoes: true }
        ].filter(Boolean)
      })}
      ${Componentes.paginacao(paginas)}`;
  }

  /* A classe avisa o CSS: no celular só cabe um valor, e o que interessa em uma
     conta encerrada é o total dela. */
  const valorEmAberto = conta => (conta.status === 'aberta'
    ? Dinheiro.formatar(Calculos.conta(conta).aberto)
    : html`<span class="financeiro-encerrada">—</span>`);

  const identificacao = conta => html`
    <span class="financeiro-nome">${nomeDaConta(conta)}</span>
    <span class="financeiro-detalhe apoio">${detalheDaConta(conta)} ${conta.recorrente && seloRepete()}</span>`;

  const seloRepete = () => Componentes.selo('Todo mês', 'neutro', 'repetir');

  function vencimentoDaConta(conta) {
    const recado = recadoDoVencimento(conta);
    return html`
      <span class="financeiro-data">${Datas.formatar(conta.vencimento)}
        ${recado && html`<span class="apoio ${Calculos.conta(conta).vencida && 'negativo'}">${recado}</span>`}</span>`;
  }

  /* "venceu há 5 dias", "vence amanhã", "paga em 10/12/2026". Longe do
     vencimento não diz nada: a data sozinha já basta. */
  function recadoDoVencimento({ status, vencimento, quitadaEm }) {
    if (status === 'paga') return `paga em ${Datas.formatar(quitadaEm)}`;
    if (status === 'cancelada' || vencimento > Datas.somarDias(Datas.hoje(), PERTO)) return '';
    return `${vencimento < Datas.hoje() ? 'venceu' : 'vence'} ${Datas.relativa(vencimento)}`;
  }

  const botoesDaLinha = conta => conta.status === 'aberta' && html`
    ${botaoDeBaixar(conta)}
    ${podeCobrar(conta) && botaoDeCobrar(conta)}`;

  const botaoDeBaixar = (conta, classe = '') => html`
    <button type="button" class="botao ${classe}" data-acao="baixar" data-id="${conta.id}" aria-label="${TIPOS[conta.tipo].baixar}: ${nomeDaConta(conta)}">${TIPOS[conta.tipo].baixar}</button>`;

  const botaoDeCobrar = conta => html`
    <button type="button" class="botao" data-acao="cobrar" data-id="${conta.id}" aria-label="Cobrar: ${nomeDaConta(conta)}">Cobrar</button>`;

  /* A mensagem de cobrança precisa de alguém para receber. */
  const podeCobrar = conta => conta.tipo === 'receber' && conta.status === 'aberta' && Boolean(conta.clienteId);

  function despesasDoMes() {
    const { despesas } = Calculos.resultadoDoMes(mesAtual());
    return html`
      <section class="painel pilha">
        ${Componentes.grafico({
          id: 'financeiro-despesas', titulo: `Despesas de ${Datas.nomeDoMes(mesAtual())}`, tipo: 'deitado',
          rotulos: despesas.map(despesa => despesa.rotulo), series: [{ nome: 'Despesa', valores: despesas.map(despesa => despesa.valor) }],
          nomeDaColuna: 'Categoria', semDados: 'Nenhuma despesa vence neste mês.'
        })}
        <p class="apoio">São as contas que vencem no mês, pagas ou não. Compra de estoque fica de fora.
          ${link('financeiro', 'resultado', 'Ver o resultado do mês')}</p>
      </section>`;
  }

  /* ----------------------------------------------------------------------
     Vencidas: #/financeiro/vencidas
     ---------------------------------------------------------------------- */
  function desenharVencidas() {
    const tipos = ['receber', 'pagar'].filter(tipo => contasVencidas(tipo).length);
    return html`
      <div class="pilha pilha--g">
        ${abas()}
        ${tipos.length ? html`
          <div class="faixa">
            ${vencidoDoTipo('receber', 'Vencido a receber', null)}
            ${vencidoDoTipo('pagar', 'Vencido a pagar', null)}
          </div>` : Componentes.vazio({
            icone: 'certo', titulo: 'Nada atrasado', texto: 'Nenhuma conta passou do vencimento.',
            botao: { texto: 'Ver o que vence', endereco: App.endereco('financeiro', 'pagar') }
          })}
        ${tipos.map(tipo => html`
          <section class="painel painel--justo" data-lista="${tipo}">
            <div class="painel__cabeca"><h2 class="titulo">${ABAS[tipo]}</h2></div>
            ${tabelaDeContas(contasVencidas(tipo), { tipo })}
          </section>`)}
      </div>`;
  }

  /* ======================================================================
     Uma conta: #/financeiro/ID
     ====================================================================== */
  function desenharConta(conta) {
    return html`
      <div class="pilha pilha--g">
        ${Componentes.voltar(App.endereco('financeiro', conta.tipo), ABAS[conta.tipo])}
        <section class="painel pilha">
          <div class="painel__cabeca financeiro-cabeca">
            <div class="pilha pilha--p">
              <h2 class="titulo financeiro-titulo">${nomeDaConta(conta)}</h2>
              ${conta.tipo === 'receber' && html`<p class="apoio">${detalheDaConta(conta)}</p>`}
              <div class="linha">${Componentes.seloConta(conta)}${conta.recorrente && seloRepete()}</div>
            </div>
            <div class="linha">${botoesDaConta(conta)}</div>
          </div>
          ${valoresDaConta(conta)}
        </section>
        <div class="dois dois--maior">
          <section class="painel">
            <div class="painel__cabeca"><h2 class="titulo">Pagamentos</h2></div>
            ${pagamentosDaConta(conta)}
          </section>
          <section class="painel pilha">
            <h2 class="titulo">Detalhes</h2>
            ${detalhesDaConta(conta)}
            ${explicacoes(conta).map(texto => html`<p class="com-icone apoio">${icone('info')}<span>${texto}</span></p>`)}
          </section>
        </div>
      </div>`;
  }

  const ehFiado = conta => Boolean(conta.vendaId);
  const ehComissao = conta => conta.categoria === 'comissoes';

  /* Só aparecem os botões que vão funcionar. O motivo dos que faltam está em
     "explicacoes", ao lado dos detalhes. */
  function botoesDaConta(conta) {
    const aberta = conta.status === 'aberta';
    const botao = (acao, nomeDoIcone, texto, classe = '') => html`
      <button type="button" class="botao ${classe}" data-acao="${acao}" data-id="${conta.id}">${icone(nomeDoIcone)}${texto}</button>`;
    return html`
      ${aberta && botaoDeBaixar(conta, 'botao--principal')}
      ${podeCobrar(conta) && botaoDeCobrar(conta)}
      ${conta.status !== 'cancelada' && !ehComissao(conta) && botao('editar', 'editar', 'Editar')}
      ${conta.recorrente && botao('parar-de-repetir', 'repetir', 'Parar de repetir')}
      ${aberta && !ehFiado(conta) && !conta.valorPago && botao('cancelar', 'desligar', 'Cancelar conta', 'botao--discreto negativo')}`;
  }

  function valoresDaConta(conta) {
    const textos = TIPOS[conta.tipo];
    return html`
      <div class="${conta.status === 'aberta' && 'financeiro-totais'}">
        ${conta.status === 'aberta' && html`
          <div class="pilha pilha--p">
            <p class="apoio">${textos.falta}</p>
            <p class="numero-chave">${Dinheiro.formatar(Calculos.conta(conta).aberto)}</p>
          </div>`}
        <div class="faixa">
          ${itemDaFaixa({ rotulo: 'Valor da conta', valor: Dinheiro.formatar(conta.valor) })}
          ${itemDaFaixa({ rotulo: textos.jaPago, valor: Dinheiro.formatar(conta.valorPago) })}
          ${itemDaFaixa({
            rotulo: 'Vencimento', valor: Datas.formatar(conta.vencimento),
            nota: Texto.maiuscula(recadoDoVencimento(conta)), tom: Calculos.conta(conta).vencida ? 'negativo' : ''
          })}
        </div>
      </div>`;
  }

  function detalhesDaConta(conta) {
    const venda = ehFiado(conta) && Banco.buscar('vendas', conta.vendaId);
    const linhas = [
      ['Cliente', conta.clienteId && link('clientes', conta.clienteId, Banco.nome('clientes', conta.clienteId))],
      ['Venda', venda && link('historico', venda.id, `Venda ${venda.numero}`)],
      ['Categoria', Listas.despesas[conta.categoria]],
      ['Fornecedor', conta.fornecedor],
      ['Repete', conta.recorrente && `Todo mês, no dia ${conta.diaFixo}`],
      ['Cadastrada em', Datas.formatar(conta.criadoEm)]
    ].filter(([, valor]) => valor);
    return html`
      <dl class="ficha">${linhas.map(([rotulo, valor]) => html`<div><dt>${rotulo}</dt><dd>${valor}</dd></div>`)}</dl>
      ${observacao(conta.observacoes)}`;
  }

  const observacao = texto => texto && html`
    <div><p class="apoio">Observações</p><p class="financeiro-observacao">${texto}</p></div>`;

  /* Por que falta um botão, ou por que o valor não entra em algum total. */
  function explicacoes(conta) {
    const aberta = conta.status === 'aberta';
    return [
      ehFiado(conta) && aberta && 'O valor e o cliente vêm da venda. Para zerar este fiado, cancele a venda.',
      !ehFiado(conta) && aberta && conta.valorPago > 0 && 'Para cancelar esta conta, estorne os pagamentos antes.',
      ehComissao(conta) && 'Comissão se paga em Relatórios. Se você estornar o pagamento, ela volta para as comissões a pagar.',
      conta.categoria === 'compra-estoque' && 'Compra de estoque fica fora do resultado do mês. O custo entra quando o produto é vendido.'
    ].filter(Boolean);
  }

  /* O fiado começa com um registro da própria venda, que não é um pagamento. */
  function pagamentosDaConta(conta) {
    const pagamentos = Banco.listar('pagamentos', { contaId: conta.id }).filter(pagamento => pagamento.tipo !== 'venda').reverse();
    if (!pagamentos.length) return html`<p class="apoio">Nenhum pagamento até agora.</p>`;
    return html`<ul class="lista">${pagamentos.map(linhaDoPagamento)}</ul>`;
  }

  /* Um estorno não apaga nada: o pagamento fica riscado, e a correção aparece
     em outra linha, com a data em que foi feita. */
  function linhaDoPagamento(pagamento) {
    const correcao = ['estorno', 'devolucao'].includes(pagamento.tipo);
    const forma = Componentes.nomeDaForma(pagamento);
    return html`
      <li data-chave="${pagamento.id}">
        <div class="lista__texto">
          <span>${correcao ? `Estorno (${forma})` : forma}</span>
          <span class="apoio">${Datas.completa(pagamento.data)}${correcao && pagamento.motivo && `. ${pagamento.motivo}`}</span>
        </div>
        <div class="lista__fim financeiro-pagamento">
          <span class="valor ${pagamento.devolvidoEm && 'riscado'}">${correcao ? comSinal(-pagamento.valor) : Dinheiro.formatar(pagamento.valor)}</span>
          ${pagamento.devolvidoEm && Componentes.selo('Estornado')}
          ${!correcao && !pagamento.devolvidoEm && html`
            <button type="button" class="botao" data-acao="estornar" data-id="${pagamento.id}" aria-label="Estornar ${Dinheiro.formatar(pagamento.valor)} de ${Datas.formatar(pagamento.data)}">Estornar</button>`}
        </div>
      </li>`;
  }

  /* ----------------------------------------------------------------------
     Janela da conta: uma só, para cadastrar e editar
     ---------------------------------------------------------------------- */
  function abrirJanelaDaConta({ id = null, tipo = 'pagar' }) {
    const atual = id ? Banco.buscar('contas', id) : null;
    const rascunho = { tipo: atual?.tipo || tipo, categoria: atual?.categoria || null };
    Componentes.janela({
      titulo: () => (atual ? 'Editar conta' : TIPOS[rascunho.tipo].cadastrar),
      conteudo: () => html`<div class="campos">${atual && ehFiado(atual) ? camposDoFiado(atual) : camposDaConta(atual, rascunho, tipo)}</div>`,
      acoes: {
        tipo: alvo => { rascunho.tipo = alvo.dataset.valor; },
        categoria: alvo => { rascunho.categoria = alvo.value; }
      },
      botao: atual ? 'Salvar conta' : 'Cadastrar',
      aoEnviar: dados => Operacoes.salvarConta({ ...dados, tipo: rascunho.tipo, ...(atual && { id }) }),
      sucesso: conta => `${conta.descricao}: conta salva`,
      depois: conta => { if (!atual) mostrarNaLista(conta); }
    });
  }

  function camposDaConta(atual, { tipo, categoria }, tipoInicial) {
    const pagar = tipo === 'pagar';
    return html`
      ${!atual && html`<div>${Componentes.segmentos({ acao: 'tipo', atual: tipo, opcoes: { pagar: 'Vou pagar', receber: 'Vou receber' }, rotulo: 'Tipo de conta' })}</div>`}
      ${campo({
        nome: 'descricao', rotulo: 'Descrição', valor: atual?.descricao, obrigatorio: 'Escreva do que é a conta.',
        atributos: { maxlength: 80, placeholder: pagar ? 'Aluguel da loja' : 'Aparelho usado vendido' }
      })}
      ${pagar && campo({
        nome: 'categoria', rotulo: 'Categoria', tipo: 'escolha', valor: categoria, opcoes: categoriasParaEscolher(), semEscolha: 'Escolha',
        obrigatorio: 'Escolha a categoria da despesa.', atributos: { 'data-ao-mudar': 'categoria' },
        ajuda: categoria === 'compra-estoque' && 'Fica fora do resultado do mês. O custo entra quando o produto é vendido.'
      })}
      ${campoDoValor(atual)}
      ${campo({
        nome: 'vencimento', rotulo: 'Vencimento', tipo: 'data', valor: atual?.vencimento ?? (tipoInicial === 'pagar' ? Datas.hoje() : ''),
        obrigatorio: 'Escolha o dia do vencimento.', classe: 'c6'
      })}
      ${repeticao(atual)}
      ${pagar
        ? campo({ nome: 'fornecedor', rotulo: 'Fornecedor', valor: atual?.fornecedor, opcional: true, atributos: { maxlength: 80 } })
        : Componentes.buscadorDeCliente({ id: 'financeiro-cliente', clienteId: atual?.clienteId, opcional: true })}
      ${campoDasObservacoes(atual)}`;
  }

  /* Comissão não se cadastra à mão: é paga em Relatórios, que sabe quais vendas
     ela cobre. Cadastrada aqui, seria paga duas vezes. */
  function categoriasParaEscolher() {
    const { comissoes, ...outras } = Listas.despesas;
    return outras;
  }

  const campoDoValor = atual => campoDinheiro({
    nome: 'valor', rotulo: 'Valor', valor: atual?.valor, obrigatorio: 'Digite o valor.', classe: 'c6',
    atributos: { disabled: atual?.status === 'paga' },
    ajuda: atual?.status === 'paga' && 'Já foi paga. Para mudar o valor, estorne o pagamento.'
  });

  const campoDasObservacoes = atual =>
    campo({ nome: 'observacoes', rotulo: 'Observações', tipo: 'texto-longo', valor: atual?.observacoes, opcional: true, atributos: { maxlength: 500 } });

  const camposDoFiado = atual => html`
    ${Componentes.nota('O valor e o cliente vêm da venda e não mudam aqui. Você pode combinar outra data com o cliente.')}
    ${campo({ nome: 'vencimento', rotulo: 'Vencimento', tipo: 'data', valor: atual.vencimento, obrigatorio: 'Escolha o dia do vencimento.', classe: 'c6' })}
    ${campoDasObservacoes(atual)}`;

  /* A conta nova de cada mês é copiada da mais recente da série. Por isso, só
     nela faz sentido ligar a repetição, e mudar uma antiga não muda as próximas. */
  function repeticao(atual) {
    const ultima = atual?.serieId ? ultimaDaSerie(atual) : atual;
    const ehAUltima = ultima?.id === atual?.id;
    if (atual?.recorrente) {
      return Componentes.nota(ehAUltima
        ? 'Esta conta se repete todo mês. As próximas serão copiadas dela.'
        : `A mudança vale só para esta conta. Para mudar os próximos meses, edite a que vence em ${Datas.formatar(ultima.vencimento)}.`);
    }
    return ehAUltima && campo({
      nome: 'recorrente', rotulo: 'Repete todo mês', tipo: 'marcar',
      ajuda: 'A conta do mês seguinte aparece sozinha, no mesmo dia.'
    });
  }

  const ultimaDaSerie = ({ serieId }) =>
    Componentes.ordenar(Banco.listar('contas', { serieId }), { campo: 'vencimento', sentido: 'desce' })[0];

  /* A conta nova precisa aparecer, mesmo que a lista estivesse filtrada. */
  function mostrarNaLista({ tipo }) {
    estado[tipo] = { busca: '', situacao: 'abertas' };
    App.irPara('financeiro', tipo);
  }

  /* ----------------------------------------------------------------------
     Estornar, cancelar e parar de repetir
     ---------------------------------------------------------------------- */
  function estornar(alvo) {
    const pagamento = Banco.buscar('pagamentos', alvo.dataset.id);
    const conta = Banco.buscar('contas', pagamento.contaId);
    Componentes.janela({
      titulo: `Estornar ${Dinheiro.formatar(pagamento.valor)}?`, largura: 'estreita', perigo: true,
      conteudo: html`
        <div class="pilha">
          <p>${efeitoNaConta(conta)} ${efeitoNaGaveta(conta, pagamento)}</p>
          <p class="campo__erro" data-erro-de="valor" hidden></p>
          ${campo({ nome: 'motivo', rotulo: 'Motivo', obrigatorio: 'Escreva o motivo do estorno.', atributos: { maxlength: 120, placeholder: 'Lançado na conta errada' } })}
        </div>`,
      botao: 'Estornar', cancelar: 'Voltar',
      aoEnviar: ({ motivo }) => Operacoes.estornarPagamento(pagamento.id, { motivo }),
      sucesso: 'Pagamento estornado'
    });
  }

  const efeitoNaConta = conta => (ehComissao(conta)
    ? 'Esta conta será cancelada, e a comissão volta para a lista das que falta pagar, em Relatórios.'
    : 'O valor volta a ficar em aberto nesta conta.');

  function efeitoNaGaveta(conta, { forma }) {
    if (forma !== 'dinheiro') return `A gaveta não muda, porque o pagamento foi no ${Listas.formas[forma]}.`;
    return conta.tipo === 'receber'
      ? 'O dinheiro sai da gaveta agora, no caixa aberto.'
      : 'O dinheiro volta para a gaveta agora, no caixa aberto.';
  }

  async function cancelar(alvo) {
    const conta = Banco.buscar('contas', alvo.dataset.id);
    const confirmou = await Componentes.confirmar({
      titulo: `Cancelar ${conta.descricao}?`, botao: 'Cancelar conta',
      texto: html`
        <p>${conta.tipo === 'pagar' ? 'Ela sai do total a pagar e do resultado do mês.' : 'Ela sai do total a receber.'} Não dá para desfazer.</p>
        ${conta.recorrente && html`<p>Só esta é cancelada. As dos próximos meses continuam.</p>`}`
    });
    if (!confirmou) return;
    Operacoes.cancelarConta(conta.id);
    Componentes.aviso(`${conta.descricao}: conta cancelada`);
  }

  async function pararDeRepetir(alvo) {
    const conta = Banco.buscar('contas', alvo.dataset.id);
    const ultima = ultimaDaSerie(conta);
    const confirmou = await Componentes.confirmar({
      titulo: `Parar de repetir ${conta.descricao}?`, botao: 'Parar de repetir', perigo: false,
      texto: html`<p>Nenhuma conta nova vai aparecer. As que já existem continuam${ultima.status === 'aberta' && `, até a que vence em ${Datas.formatar(ultima.vencimento)}`}.</p>`
    });
    if (!confirmou) return;
    Operacoes.encerrarRecorrencia(conta.id);
    Componentes.aviso(`${conta.descricao}: não se repete mais`);
  }

  /* ======================================================================
     Caixa
     ====================================================================== */
  function desenharCaixa() {
    const aberto = Calculos.caixaAberto();
    const anteriores = Componentes.ordenar(Banco.listar('caixa', { status: 'fechado' }), { campo: 'fechadoEm', sentido: 'desce' });
    return html`
      <div class="pilha pilha--g">
        ${abas('caixa')}
        ${aberto && gavetaAberta(aberto)}
        <div class="dois">
          ${aberto ? movimentacoes(aberto) : gavetaFechada(anteriores[0])}
          ${recebidoHoje()}
        </div>
        ${anteriores.length > 0 && caixasAnteriores(anteriores)}
      </div>`;
  }

  function gavetaAberta(caixa) {
    const deOutroDia = Datas.dia(caixa.abertoEm) < Datas.hoje();
    return html`
      <section class="painel pilha">
        ${deOutroDia && Componentes.nota(`Este caixa está aberto desde ${Datas.formatar(caixa.abertoEm)}. Conte a gaveta e feche, para cada dia ter a sua conferência.`, 'atencao')}
        <div class="dois">
          <div class="pilha">
            <div class="pilha pilha--p">
              <p class="apoio">Deve ter na gaveta</p>
              <p class="numero-chave">${Dinheiro.formatar(Calculos.caixa(caixa).esperado)}</p>
              <p class="apoio">Caixa aberto em ${Datas.completa(caixa.abertoEm)}</p>
            </div>
            <div class="financeiro-botoes">
              <button type="button" class="botao botao--principal" data-acao="fechar-caixa">${icone('cadeado')}Fechar caixa</button>
              <button type="button" class="botao" data-acao="movimentar" data-tipo="sangria">${icone('saida')}Registrar sangria</button>
              <button type="button" class="botao" data-acao="movimentar" data-tipo="reforco">${icone('entrada')}Registrar reforço</button>
            </div>
          </div>
          ${contaDaGaveta(caixa)}
        </div>
      </section>`;
  }

  /* A conta que leva ao valor esperado, para o dono conferir de cabeça. */
  function contaDaGaveta(caixa) {
    const { inicial, entradas, saidas, reforcos, sangrias, esperado } = Calculos.caixa(caixa);
    return somaNoPapel([
      { rotulo: 'Havia quando abriu', valor: inicial },
      { sinal: '+', rotulo: 'Vendas e recebimentos', valor: entradas },
      { sinal: '−', rotulo: 'Contas pagas e devoluções', valor: saidas },
      { sinal: '+', rotulo: 'Reforços', valor: reforcos },
      { sinal: '−', rotulo: 'Sangrias', valor: sangrias },
      { sinal: '=', rotulo: 'Deve ter na gaveta', valor: esperado }
    ]);
  }

  function gavetaFechada(ultimo) {
    if (!ultimo) {
      return Componentes.vazio({
        icone: 'gaveta', titulo: 'O caixa ainda não foi aberto',
        texto: 'Conte o dinheiro da gaveta e abra o caixa. No fim do dia, o sistema diz quanto deve ter e se bateu.',
        botao: { texto: 'Abrir caixa', acao: 'abrir-caixa' }
      });
    }
    return html`
      <section class="painel pilha">
        <div class="painel__cabeca">
          <h2 class="titulo com-icone">${icone('cadeado')}<span>O caixa está fechado</span></h2>
          <button type="button" class="botao botao--principal" data-acao="abrir-caixa">${icone('aberto')}Abrir caixa</button>
        </div>
        <div class="faixa">
          ${itemDaFaixa({ rotulo: 'Fechado desde', valor: Datas.formatar(ultimo.fechadoEm), nota: `às ${Datas.hora(ultimo.fechadoEm)}` })}
          ${itemDaFaixa({ rotulo: 'Ficou na gaveta', valor: Dinheiro.formatar(ultimo.contado), nota: 'Contado no último fechamento' })}
        </div>
        <p class="apoio">Com o caixa fechado, só dá para receber e pagar no Pix e no cartão.</p>
      </section>`;
  }

  const TITULOS_DE_MOVIMENTO = { sangria: 'Sangria', reforco: 'Reforço' };

  function movimentacoes(caixa) {
    const { movimentos } = Calculos.caixa(caixa);
    const paginas = Componentes.paginar(movimentos, estado.paginas.movimentos, 10);
    return html`
      <section class="painel pilha financeiro-movimentos" data-lista="movimentos">
        <h2 class="titulo">Movimentações da gaveta</h2>
        ${movimentos.length === 0 && html`<p class="apoio">Nada entrou nem saiu ${caixa.status === 'aberto' ? 'desde que o caixa abriu' : 'neste caixa'}.</p>`}
        ${movimentos.length > 0 && html`<ul class="lista">
          ${paginas.itens.map(({ data, tipo, descricao, valor }) => html`
            <li>
              <div class="lista__texto">
                <span>${TITULOS_DE_MOVIMENTO[tipo] ? `${TITULOS_DE_MOVIMENTO[tipo]}: ${descricao}` : descricao}</span>
                <span class="apoio">${Datas.completa(data)}</span>
              </div>
              <span class="valor ${valor > 0 && 'positivo'}">${comSinal(valor)}</span>
            </li>`)}
        </ul>`}
        ${Componentes.paginacao(paginas)}
      </section>`;
  }

  function recebidoHoje() {
    const hoje = Datas.hoje();
    return html`
      <section class="painel pilha">
        <h2 class="titulo">Recebido hoje, por forma</h2>
        <dl class="ficha">
          ${Calculos.recebimentos({ inicio: hoje, fim: hoje }).map(({ forma, rotulo, entradas, devolucoes, total }) => html`
            <div>
              <dt>${rotulo}
                ${devolucoes > 0 && html`<span class="financeiro-linha apoio">${Dinheiro.formatar(entradas)} recebidos, ${Dinheiro.formatar(devolucoes)} devolvidos</span>`}</dt>
              <dd class="valor">${Dinheiro.formatar(total)}</dd>
            </div>`)}
        </dl>
        <p class="com-icone apoio">${icone('info')}<span>Só o dinheiro entra na gaveta. Pix e cartão vão para o banco e não contam no fechamento.</span></p>
      </section>`;
  }

  function caixasAnteriores(caixas) {
    const paginas = Componentes.paginar(caixas, estado.paginas.caixas, 10);
    return html`
      <section class="painel painel--justo" data-lista="caixas">
        <div class="painel__cabeca"><h2 class="titulo">Caixas anteriores</h2></div>
        ${Componentes.tabela({
          titulo: 'Caixas anteriores', linhas: paginas.itens, endereco: caixa => App.endereco('financeiro', caixa.id),
          colunas: [
            { titulo: 'Aberto em', valor: caixa => Datas.completa(caixa.abertoEm), principal: true },
            { titulo: 'Fechado em', valor: caixa => Datas.completa(caixa.fechadoEm), some: true },
            { titulo: 'Esperado', valor: caixa => Dinheiro.formatar(caixa.esperado), direita: true },
            { titulo: 'Contado', valor: caixa => Dinheiro.formatar(caixa.contado), direita: true },
            { titulo: 'Diferença', valor: ({ diferenca }) => html`<span class="${diferenca !== 0 && tomDaDiferenca(diferenca)}">${textoDaDiferenca(diferenca)}</span>`, direita: true }
          ]
        })}
        ${Componentes.paginacao(paginas)}
      </section>`;
  }

  /* Contado menos esperado: negativo é dinheiro faltando. */
  function textoDaDiferenca(diferenca) {
    if (diferenca === 0) return 'Bateu certo';
    return `${diferenca < 0 ? 'Falta' : 'Sobra'} ${Dinheiro.formatar(Math.abs(diferenca))}`;
  }

  const tomDaDiferenca = diferenca => (diferenca === 0 ? 'positivo' : diferenca < 0 ? 'negativo' : 'atencao');

  /* ----------------------------------------------------------------------
     Um caixa fechado: #/financeiro/ID. Só consulta.
     ---------------------------------------------------------------------- */
  function desenharCaixaFechado(caixa) {
    return html`
      <div class="pilha pilha--g">
        ${Componentes.voltar(App.endereco('financeiro', 'caixa'), 'Caixa')}
        <section class="painel pilha">
          <div>
            <h2 class="titulo">Caixa de ${Datas.formatar(caixa.abertoEm)}</h2>
            <p class="apoio">Aberto em ${Datas.completa(caixa.abertoEm)} e fechado em ${Datas.completa(caixa.fechadoEm)}</p>
          </div>
          <p class="numero-grande ${tomDaDiferenca(caixa.diferenca)}">${textoDaDiferenca(caixa.diferenca)}</p>
          <div class="faixa">
            ${itemDaFaixa({ rotulo: 'Devia ter', valor: Dinheiro.formatar(caixa.esperado) })}
            ${itemDaFaixa({ rotulo: 'Foi contado', valor: Dinheiro.formatar(caixa.contado) })}
          </div>
          ${observacao(caixa.observacao)}
          <p class="com-icone apoio">${icone('cadeado')}<span>Caixa fechado não muda. Uma correção feita depois entra no caixa que estiver aberto.</span></p>
        </section>
        <div class="dois">
          ${movimentacoes(caixa)}
          <section class="painel pilha">
            <h2 class="titulo">Como chegou a ${Dinheiro.formatar(caixa.esperado)}</h2>
            ${contaDaGaveta(caixa)}
          </section>
        </div>
      </div>`;
  }

  /* ----------------------------------------------------------------------
     Janelas do caixa
     ---------------------------------------------------------------------- */
  const MOVIMENTOS = {
    sangria: { titulo: 'Registrar sangria', explicacao: 'Sangria é tirar dinheiro da gaveta, para levar ao banco ou guardar.', exemplo: 'Levei ao banco', feito: 'Sangria registrada' },
    reforco: { titulo: 'Registrar reforço', explicacao: 'Reforço é colocar dinheiro na gaveta, para ter troco.', exemplo: 'Troco para o dia', feito: 'Reforço registrado' }
  };

  function movimentar(alvo) {
    const { tipo } = alvo.dataset;
    const { titulo, explicacao, exemplo, feito } = MOVIMENTOS[tipo];
    const { esperado } = Calculos.caixa(Calculos.caixaAberto());
    Componentes.janela({
      titulo, largura: 'estreita',
      conteudo: html`
        <div class="pilha">
          <p>${explicacao}</p>
          ${campoDinheiro({ nome: 'valor', rotulo: 'Valor', obrigatorio: 'Digite o valor.', ajuda: `A gaveta deve ter ${Dinheiro.formatar(esperado)} agora.` })}
          ${campo({ nome: 'motivo', rotulo: 'Motivo', obrigatorio: 'Escreva o motivo.', atributos: { maxlength: 80, placeholder: exemplo } })}
        </div>`,
      botao: titulo,
      aoEnviar: dados => Operacoes.movimentarCaixa({ tipo, ...dados }),
      sucesso: feito
    });
  }

  function fecharCaixa() {
    const { id } = Calculos.caixaAberto();
    let contado = null;
    Componentes.janela({
      titulo: 'Fechar o caixa', largura: 'estreita',
      conteudo: () => {
        const { esperado } = Calculos.caixa(id);
        return html`
          <div class="pilha">
            <p class="linha linha--entre"><span>Deve ter na gaveta</span><span class="numero-grande">${Dinheiro.formatar(esperado)}</span></p>
            ${campoDinheiro({
              nome: 'contado', rotulo: 'Quanto você contou', valor: contado, obrigatorio: 'Digite quanto você contou. Se a gaveta estiver vazia, digite 0.',
              ajuda: 'Conte só notas e moedas.', atributos: { 'data-ao-digitar': 'contar' }
            })}
            <p class="financeiro-diferenca ${contado !== null && tomDaDiferenca(contado - esperado)}" role="status">${contado !== null && textoDaDiferenca(contado - esperado)}</p>
            ${campo({ nome: 'observacao', rotulo: 'Observação', opcional: true, atributos: { maxlength: 200, placeholder: 'O que pode explicar a diferença' } })}
          </div>`;
      },
      acoes: { contar: alvo => { contado = Dinheiro.ler(alvo.value); } },
      botao: 'Fechar caixa',
      aoEnviar: dados => Operacoes.fecharCaixa(dados),
      depois: caixa => {
        App.irPara('financeiro', caixa.id);
        /* O fim do dia é a melhor hora de guardar uma cópia do que entrou. */
        Componentes.aviso('Caixa fechado. Guarde o backup do dia.', { acao: { texto: 'Baixar backup', fazer: Dialogos.baixarBackup }, segundos: 10 });
      }
    });
  }

  /* ======================================================================
     Resultado do mês
     ====================================================================== */
  function desenharResultado() {
    const mes = estado.mes || mesAtual();
    const resultado = Calculos.resultadoDoMes(mes);
    const semNada = !resultado.faturamento && !resultado.totalDespesas;
    return html`
      <div class="pilha pilha--g">
        ${abas('resultado')}
        ${trocarDeMes(mes)}
        ${semNada ? Componentes.vazio({
          icone: 'calendario', titulo: 'Nada neste mês', texto: 'O resultado aparece quando houver uma venda ou uma despesa que vence no mês.',
          botao: { texto: 'Cadastrar despesa', acao: 'cadastrar-pagar' }
        }) : html`
          ${numeroDoResultado(resultado)}
          <div class="dois dois--maior">
            <section class="painel pilha">
              <h2 class="titulo">Como o mês chegou a este valor</h2>
              ${contaDoMes(resultado)}
            </section>
            ${comoEstaContaFunciona()}
          </div>`}
      </div>`;
  }

  /* No mês atual a seta da direita continua lá, apagada. Um botão que some faria
     quem usa o teclado perder o lugar. */
  function trocarDeMes(mes) {
    const seta = (passo, rotulo, nomeDoIcone, parada = false) => html`
      <button type="button" class="botao botao--icone" data-acao="mudar-mes" data-passo="${passo}" aria-label="${rotulo}"${parada && htmlConfiavel(' aria-disabled="true"')}>${icone(nomeDoIcone)}</button>`;
    return html`
      <div class="linha financeiro-mes">
        ${seta(-1, 'Mês anterior', 'esquerda')}
        <h2 class="titulo" aria-live="polite">${Texto.maiuscula(Datas.nomeDoMes(mes))}</h2>
        ${seta(1, 'Próximo mês', 'direita', mes === mesAtual())}
      </div>`;
  }

  const somarMes = (mes, passo) => Datas.mes(Datas.somarMeses(`${mes}-01`, passo));

  function mudarMes(alvo) {
    const novo = somarMes(estado.mes || mesAtual(), Number(alvo.dataset.passo));
    if (novo <= mesAtual()) estado.mes = novo;
  }

  function numeroDoResultado({ mes, resultado }) {
    const anterior = Calculos.resultadoDoMes(somarMes(mes, -1));
    return html`
      <section class="pilha pilha--p" aria-label="Resultado">
        <p class="apoio">${mes === mesAtual() ? 'Resultado até agora' : 'Resultado do mês'}</p>
        <div class="linha">
          <p class="numero-chave">${resultado === 0 ? Dinheiro.formatar(0) : comSinal(resultado)}</p>
          ${seloDoResultado(resultado)}
        </div>
        ${(anterior.faturamento > 0 || anterior.totalDespesas > 0) && html`
          <p class="apoio">${Texto.maiuscula(Datas.nomeDoMes(anterior.mes))} fechou com ${resumirResultado(anterior.resultado)}.</p>`}
      </section>`;
  }

  function seloDoResultado(resultado) {
    if (resultado === 0) return Componentes.selo('Sem lucro nem prejuízo');
    return resultado > 0 ? Componentes.selo('Lucro', 'positivo', 'certo') : Componentes.selo('Prejuízo', 'negativo', 'urgente');
  }

  const resumirResultado = resultado => (resultado === 0
    ? 'as contas empatadas'
    : `${resultado > 0 ? 'lucro' : 'prejuízo'} de ${Dinheiro.formatar(Math.abs(resultado))}`);

  function contaDoMes({ faturamento, lucroBruto, despesas, taxasDeRecebimento, resultado }) {
    return somaNoPapel([
      {
        rotulo: 'Lucro das vendas', valor: lucroBruto,
        detalhe: `Vendeu ${Dinheiro.formatar(faturamento)}. Já sem o custo das peças e as taxas do cartão.`
      },
      ...despesas.map(({ rotulo, valor }) => ({ sinal: '−', rotulo, valor })),
      ...(taxasDeRecebimento ? [{ sinal: '−', rotulo: 'Taxas de recebimento', valor: taxasDeRecebimento, detalhe: 'Fiado que o cliente pagou no cartão.' }] : []),
      { sinal: '=', rotulo: resultado < 0 ? 'Prejuízo' : 'Lucro do mês', valor: resultado < 0 ? comSinal(resultado) : resultado }
    ]);
  }

  const comoEstaContaFunciona = () => html`
    <section class="painel pilha">
      <h2 class="titulo">O que entra nesta conta</h2>
      <p><b class="forte">Despesas</b> contam no mês em que vencem, pagas ou não.</p>
      <p><b class="forte">Compra de estoque</b> não aparece. O custo de cada peça já é descontado quando ela é vendida.</p>
      <p><b class="forte">Comissão</b> só entra depois de paga.</p>
    </section>`;

  /* ======================================================================
     Cada endereço e a sua tela
     ====================================================================== */
  const TELAS = {
    receber: () => desenharLista('receber'),
    pagar: () => desenharLista('pagar'),
    caixa: desenharCaixa,
    resultado: desenharResultado,
    vencidas: desenharVencidas
  };

  function desenhar(id) {
    if (!id) return TELAS.receber();
    if (Object.hasOwn(TELAS, id)) return TELAS[id]();
    const conta = Banco.buscar('contas', id);
    if (conta) return desenharConta(conta);
    const caixa = Banco.buscar('caixa', id);
    if (caixa) return caixa.status === 'fechado' ? desenharCaixaFechado(caixa) : desenharCaixa();
    return Componentes.vazio({
      icone: 'carteira', titulo: 'Conta não encontrada', texto: 'O endereço pode estar errado, ou os dados foram trocados por um backup.',
      botao: { texto: 'Ver as contas', endereco: App.endereco('financeiro') }
    });
  }

  function titulo(id) {
    if (id === 'vencidas') return 'Contas vencidas';
    const conta = id && Banco.buscar('contas', id);
    if (conta) return conta.tipo === 'receber' ? 'Conta a receber' : 'Conta a pagar';
    return id && Banco.buscar('caixa', id)?.status === 'fechado' ? 'Caixa fechado' : 'Financeiro';
  }

  /* Busca e situação continuam como estavam, para quem abre uma conta e volta.
     O mês e as páginas recomeçam. */
  function entrar() {
    Object.assign(estado, { mes: null, paginas: {} });
  }

  const mudarLista = (alvo, novidades) => {
    const lista = listaDe(alvo);
    Object.assign(estado[lista], novidades);
    estado.paginas[lista] = 1;
  };

  App.registrarSecao('financeiro', {
    titulo, entrar, desenhar,
    acoes: {
      'cadastrar-receber': () => abrirJanelaDaConta({ tipo: 'receber' }),
      'cadastrar-pagar': () => abrirJanelaDaConta({ tipo: 'pagar' }),
      editar: alvo => abrirJanelaDaConta({ id: alvo.dataset.id }),
      baixar: alvo => Dialogos.baixarConta(alvo.dataset.id),
      cobrar: alvo => Mensagens.abrir({ tipo: 'cobranca', contaId: alvo.dataset.id }),
      estornar,
      cancelar,
      'parar-de-repetir': pararDeRepetir,
      'abrir-caixa': () => Dialogos.abrirCaixa(),
      movimentar,
      'fechar-caixa': fecharCaixa,
      'mudar-mes': mudarMes,
      buscar: alvo => mudarLista(alvo, { busca: alvo.value }),
      filtrar: alvo => mudarLista(alvo, { situacao: alvo.value }),
      pagina: alvo => { estado.paginas[listaDe(alvo)] = Number(alvo.dataset.pagina); }
    }
  });
})();
