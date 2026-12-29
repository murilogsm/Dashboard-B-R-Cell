/* ==========================================================================
   Seção Nova venda: o balcão da loja
   O dono vende com o cliente na frente dele. O caminho mais comum é passar o
   leitor, tocar em Pix e finalizar. Todo o resto fica à mão, sem atrapalhar.

   1. Carrinho      3. Tela              5. Ações
   2. Contas        4. Venda finalizada  6. Teclado e leitor
   ========================================================================== */
(() => {
  const { icone } = Componentes;
  const SEM_DESCONTO = { tipo: 'valor', valor: 0 };
  const TIPOS_DE_DESCONTO = { valor: 'R$', porcento: '%' };

  let carrinho = null;
  let janelaFinal = null;          // a janela "Venda 123 finalizada", enquanto está aberta
  const comAjustes = new Set();    // itens com preço e desconto à mostra no celular

  const areaDaTela = () => document.querySelector('.tela-venda');
  const campoDaBusca = () => document.querySelector('#venda-busca [role="combobox"]');

  /* ----------------------------------------------------------------------
     1. Carrinho
     Fica guardado nas preferências a cada mudança: se a página fechar, a venda
     volta como estava.
     ---------------------------------------------------------------------- */

  /* O id da venda nasce junto com o carrinho. Finalizar duas vezes com o mesmo
     id devolve a venda que já foi feita, em vez de criar outra. */
  const carrinhoNovo = () => ({
    id: Banco.novoId('vendas'), itens: [], desconto: SEM_DESCONTO, pagamentos: [], observacao: '',
    clienteId: null, vendedorId: null
  });

  function mudar(novidades) {
    Object.assign(carrinho, novidades);
    Banco.guardarPreferencia('carrinho', carrinho);
    /* O aviso de "sem estoque" ou "falta pagar" pode não valer mais. */
    Componentes.limparErros(areaDaTela(), true);
  }

  const mudarItem = (id, novidades) =>
    mudar({ itens: carrinho.itens.map(item => (item.id === id ? { ...item, ...novidades } : item)) });

  function comecarOutra() {
    comAjustes.clear();
    mudar(carrinhoNovo());
  }

  /* O nome vai junto para o aviso de conferirCarrinho poder dizê-lo mesmo se o
     cadastro for apagado. */
  const itemNovo = ({ tipo, id, nome, preco }) => ({ tipo, id, nome, preco, quantidade: 1, desconto: SEM_DESCONTO });

  /* O último item lido fica no alto da lista, onde a pessoa confere sem rolar.
     Se já estava no carrinho, soma um na mesma linha. */
  function incluir(escolhido) {
    const atual = carrinho.itens.find(item => item.id === escolhido.id);
    const linha = atual ? { ...atual, quantidade: atual.quantidade + 1 } : itemNovo(escolhido);
    mudar({ itens: [linha, ...carrinho.itens.filter(item => item !== atual)] });
  }

  const cadastroDe = ({ tipo, id }) => Banco.buscar(tipo === 'produto' ? 'produtos' : 'servicos', id);
  const vendedores = () => Banco.listar('equipe', pessoa => pessoa.ativo && pessoa.funcao !== 'tecnico');

  /* Um carrinho guardado ontem pode citar algo que não existe mais. Também pode
     já ter virado venda em outra aba. */
  function conferirCarrinho() {
    if (Banco.buscar('vendas', carrinho.id)) return comecarOutra();
    const saiu = carrinho.itens.filter(item => !cadastroDe(item)?.ativo);
    if (saiu.length) {
      mudar({ itens: carrinho.itens.filter(item => !saiu.includes(item)) });
      Componentes.aviso(`${saiu.length === 1 ? 'Saiu do carrinho porque não está mais à venda' : 'Saíram do carrinho porque não estão mais à venda'}: ${saiu.map(item => item.nome).join(', ')}`, { tipo: 'atencao' });
    }
    if (carrinho.clienteId && !Banco.buscar('clientes', carrinho.clienteId)?.ativo) mudar({ clienteId: null });
    conferirVendedor();
  }

  /* Quem trabalha sozinho não precisa escolher. Quando várias pessoas usam o
     mesmo computador, cada venda começa sem ninguém: repetir quem vendeu antes
     poria a venda, e a comissão, no nome errado. */
  function conferirVendedor() {
    const pessoas = vendedores();
    if (pessoas.some(pessoa => pessoa.id === carrinho.vendedorId)) return;
    const vendedorId = pessoas.length === 1 ? pessoas[0].id : null;
    if (vendedorId !== carrinho.vendedorId) mudar({ vendedorId });
  }

  /* Quem chega de um cliente ou de um produto continua o carrinho que já estava
     aberto. */
  function entrar(id, { clienteId, produtoId }) {
    carrinho = { ...carrinhoNovo(), ...Banco.lerPreferencia('carrinho') };
    document.addEventListener('keydown', aoApertarTecla, true);
    if (clienteId) mudar({ clienteId });
    const produto = produtoId && Banco.buscar('produtos', produtoId);
    if (!produto) return;
    if (Calculos.estoqueDisponivel(produtoId) > 0) return incluir({ ...produto, tipo: 'produto' });
    Componentes.aviso(`${produto.nome}: sem estoque disponível`, { tipo: 'atencao' });
  }

  /* ----------------------------------------------------------------------
     2. Contas: todas feitas por Calculos. Aqui só se junta o que ele precisa.
     ---------------------------------------------------------------------- */
  function calcular() {
    const itens = carrinho.itens.map(item => ({
      ...item, custo: cadastroDe(item).custo,
      desconto: Calculos.valorDoDesconto(item.preco * item.quantidade, item.desconto)
    }));
    const { subtotal } = Calculos.simularVenda({ itens });
    return Calculos.simularVenda({ itens, desconto: Calculos.valorDoDesconto(subtotal, carrinho.desconto) });
  }

  /* Total mostrado e cobrado: desconto grande demais não deixa valor negativo. */
  const aCobrar = conta => Math.max(0, conta.total);

  /* Um pagamento com valor null vale "o que falta" e acompanha o total. Quando a
     conta fecha com valores digitados, o primeiro passa a ser assim: se depois
     entrar mais um item, o pagamento continua fechado. */
  function acompanharTotal(pagamentos, total) {
    if (pagamentos.some(pagamento => pagamento.valor === null)) return pagamentos;
    const fechado = Calculos.somar(pagamentos.map(pagamento => pagamento.valor)) === total;
    const qual = fechado ? 0 : pagamentos.findIndex(pagamento => pagamento.valor === 0);
    return pagamentos.map((pagamento, i) => (i === qual ? { ...pagamento, valor: null } : pagamento));
  }

  /* ----------------------------------------------------------------------
     3. Tela
     No computador são duas colunas, com o fechamento preso à direita. No celular
     é uma só, e o total e o botão ficam na barra de baixo.
     ---------------------------------------------------------------------- */
  function desenhar(id) {
    if (id) return naoEncontrada();
    conferirCarrinho();
    const conta = calcular();
    return html`
      <div class="dois dois--maior venda-colunas">
        <div class="pilha">
          <div class="campo venda-busca" data-chave="busca">
            ${Componentes.buscadorDeItem({ id: 'venda-busca', rotulo: 'Produto ou serviço', placeholder: 'Passe o leitor ou digite o nome', icone: 'codigo-barras', aoEscolher: incluir })}
            <p class="campo__erro" data-erro-de="itens" hidden></p>
          </div>
          <section class="painel painel--justo venda-itens" aria-label="Itens do carrinho">
            ${carrinho.itens.length ? listaDeItens(conta) : carrinhoVazio()}
          </section>
        </div>
        ${fechamento(conta)}
      </div>
      <div class="barra-fixa venda-barra">
        <p class="venda-barra__total"><span class="apoio">Total</span><span class="numero-chave">${Dinheiro.formatar(aCobrar(conta))}</span></p>
        ${botaoFinalizar()}
      </div>`;
  }

  const naoEncontrada = () => Componentes.vazio({
    icone: 'carrinho', titulo: 'Este endereço não existe', texto: 'As vendas já feitas ficam no Histórico de vendas.',
    botao: { texto: 'Ir para a nova venda', endereco: App.endereco('venda') }
  });

  function carrinhoVazio() {
    const temOQueVender = ['produtos', 'servicos'].some(lista => Banco.listar(lista, { ativo: true }).length);
    if (!temOQueVender) {
      return Componentes.vazio({
        icone: 'pacote', titulo: 'Ainda não há nada para vender', texto: 'Cadastre os produtos e os serviços da loja, com o preço e o estoque.',
        botao: { texto: 'Cadastrar produtos', endereco: App.endereco('estoque') }
      });
    }
    return Componentes.vazio({
      icone: 'carrinho', titulo: 'Carrinho vazio',
      texto: html`Passe o leitor no código de barras ou digite o nome do produto ou serviço.
        <span class="so-computador venda-atalhos">No teclado, <span class="tecla">Enter</span> com a busca vazia vai para o pagamento.</span>`
    });
  }

  function listaDeItens(conta) {
    const unidades = Calculos.somar(carrinho.itens.map(item => item.quantidade));
    return html`
      <ul>${carrinho.itens.map((item, i) => linhaDoItem(item, conta.itens[i]))}</ul>
      <div class="venda-itens__pe">
        <span class="apoio">${Texto.plural(unidades, 'unidade', 'unidades')} no carrinho</span>
        <button type="button" class="botao botao--discreto" data-acao="esvaziar">Esvaziar carrinho</button>
      </div>`;
  }

  /* As linhas mostram o valor antes do desconto do total, para somarem o
     subtotal que aparece ao lado. */
  function linhaDoItem(item, { total, descontoRateado }) {
    const { id, nome, preco, quantidade } = item;
    const aberto = comAjustes.has(id);
    const disponivel = item.tipo === 'produto' ? Calculos.estoqueDisponivel(id) : undefined;
    return html`
      <li class="venda-item ${aberto && 'venda-item--aberto'}" data-chave="${id}">
        <div class="venda-item__nome">
          <p class="forte">${nome}</p>
          <p class="apoio">${descricaoDoItem(item, disponivel)}</p>
        </div>
        <p class="venda-item__total valor">${Dinheiro.formatar(total + descontoRateado)}</p>
        ${Componentes.quantidade({
          id: `venda-quantidade-${id}`, rotulo: `Quantidade de ${nome}`, valor: quantidade, maximo: disponivel,
          aoMudar: nova => mudarItem(id, { quantidade: nova })
        })}
        <button type="button" class="botao botao--discreto venda-item__mudar" data-acao="ajustar" aria-expanded="${String(aberto)}">
          <span class="so-leitor">Mudar preço e desconto de ${nome}:</span><span class="valor">${Dinheiro.formatar(preco)}</span>${icone('editar')}
        </button>
        <div class="venda-item__ajustes">
          <span class="venda-item__campo"><span class="apoio" aria-hidden="true">Preço</span>
            ${Componentes.entrada({ nome: `preco-${id}`, tipo: 'dinheiro', valor: preco, atributos: { 'aria-label': `Preço de ${nome}`, 'data-ao-digitar': 'preco', 'data-ao-mudar': 'preco' } })}</span>
          <span class="venda-item__campo"><span class="apoio" aria-hidden="true">Desconto</span>
            ${camposDeDesconto({ nome: `desconto-${id}`, rotulo: `Desconto de ${nome}`, desconto: item.desconto })}</span>
        </div>
        <button type="button" class="botao botao--discreto botao--icone venda-item__remover" data-acao="remover" aria-label="Remover ${nome}">${icone('lixeira')}</button>
        ${avisosDoItem(item, { total, descontoRateado, disponivel })}
      </li>`;
  }

  function descricaoDoItem(item, disponivel) {
    const tabela = cadastroDe(item).preco;
    return html`
      ${item.tipo === 'servico' ? 'Serviço' : Texto.plural(Math.max(0, disponivel), 'disponível', 'disponíveis')}${item.preco !== tabela && `, preço de tabela ${Dinheiro.formatar(tabela)}`}${item.desconto.valor > 0 && html`<span class="venda-item__resumo">, desconto de ${textoDoDesconto(item.desconto)}</span>`}`;
  }

  const textoDoDesconto = ({ tipo, valor }) => (tipo === 'porcento' ? Numeros.taxa(valor) : Dinheiro.formatar(valor));

  /* R$ ou %, e o número. O campo vazio mostra que não há desconto. */
  function camposDeDesconto({ nome, rotulo, desconto: { tipo, valor } }) {
    return html`
      <span class="venda-desconto">
        ${Componentes.segmentos({ acao: 'tipo-de-desconto', atual: tipo, opcoes: TIPOS_DE_DESCONTO, rotulo: `${rotulo} em reais ou porcentagem` })}
        ${Componentes.entrada({
          nome, tipo: tipo === 'porcento' ? 'taxa' : 'dinheiro', valor: valor || null,
          atributos: { 'aria-label': rotulo, placeholder: '0', 'data-ao-digitar': 'desconto', 'data-ao-mudar': 'desconto' }
        })}
      </span>`;
  }

  /* Falta de estoque e desconto maior que o item impedem a venda, e quem impede
     é Operacoes. Abaixo do custo é só um aviso: às vezes o dono quer assim. */
  function avisosDoItem(item, { total, descontoRateado, disponivel }) {
    const linha = (texto, tom, nomeDoIcone) => html`<p class="com-icone ${tom} venda-item__aviso">${icone(nomeDoIcone)}<span>${texto}</span></p>`;
    const abaixoDoCusto = total < cadastroDe(item).custo * item.quantidade;
    const comDesconto = item.desconto.valor > 0 || descontoRateado > 0;
    return html`
      ${item.quantidade > disponivel && linha(textoDaFalta(item.id, disponivel), 'negativo', 'urgente')}
      ${total + descontoRateado < 0 && linha('O desconto é maior que o valor do item. Diminua o desconto.', 'negativo', 'urgente')}
      ${abaixoDoCusto && linha(comDesconto ? 'Com o desconto, fica abaixo do custo.' : 'Preço abaixo do custo.', 'atencao', 'alerta')}`;
  }

  function textoDaFalta(id, disponivel) {
    const reservado = Calculos.estoqueReservado(id);
    const motivo = reservado > 0 ? ` ${reservado === 1 ? 'Há 1 unidade reservada' : `Há ${reservado} unidades reservadas`} para OS.` : '';
    if (disponivel <= 0) return `Sem estoque disponível.${motivo} Remova o item para finalizar.`;
    return `Só ${disponivel === 1 ? 'há 1 disponível' : `há ${disponivel} disponíveis`}.${motivo} Diminua a quantidade.`;
  }

  /* ---------------------------------------------------------------------- */
  function fechamento(conta) {
    const temItens = carrinho.itens.length > 0;
    return html`
      <section class="painel venda-fechamento" aria-label="Fechamento da venda">
        <div class="venda-fechamento__corpo">
          <div class="venda-pessoas">
            ${escolhaDoVendedor()}
            ${Componentes.buscadorDeCliente({
              id: 'venda-cliente', clienteId: carrinho.clienteId, opcional: true,
              aoEscolher: cliente => mudar({ clienteId: cliente?.id ?? null })
            })}
          </div>
          <div class="venda-valores">
            ${temItens && html`
              <p class="linha linha--entre"><span class="campo__rotulo">Subtotal</span><span class="valor">${Dinheiro.formatar(conta.subtotal)}</span></p>
              ${descontoDoTotal(conta)}`}
            <p class="linha linha--entre venda-total"><span class="titulo">Total</span><span class="numero-chave">${Dinheiro.formatar(aCobrar(conta))}</span></p>
          </div>
          ${temItens && Componentes.pagamento({
            id: 'venda-pagamento', total: aCobrar(conta), pagamentos: carrinho.pagamentos, temCliente: Boolean(carrinho.clienteId), aoMudar: mudarPagamentos
          })}
          ${temItens && observacao()}
        </div>
        <div class="venda-fechamento__pe">${botaoFinalizar()}</div>
      </section>`;
  }

  const botaoFinalizar = () => html`
    <button type="button" class="botao botao--principal botao--grande" data-acao="finalizar">Finalizar venda<span class="tecla so-computador">F9</span></button>`;

  /* Botões em vez de lista: é um toque só, e ele se repete em toda venda. */
  function escolhaDoVendedor() {
    const pessoas = vendedores();
    return pessoas.length > 0 && html`
      <div class="campo venda-vendedor">
        <span class="campo__rotulo" aria-hidden="true">Vendedor</span>
        ${Componentes.segmentos({ acao: 'vendedor', atual: carrinho.vendedorId, opcoes: nomesDosBotoes(pessoas), rotulo: 'Vendedor' })}
        <p class="campo__erro" data-erro-de="vendedorId" hidden></p>
      </div>`;
  }

  /* Só o primeiro nome, a não ser que duas pessoas tenham o mesmo. */
  function nomesDosBotoes(pessoas) {
    const primeiros = pessoas.map(({ nome }) => Texto.primeiroNome(nome));
    const repetido = primeiro => primeiros.filter(outro => outro === primeiro).length > 1;
    return Object.fromEntries(pessoas.map(({ id, nome }, i) => [id, repetido(primeiros[i]) ? nome : primeiros[i]]));
  }

  function descontoDoTotal({ desconto, total }) {
    return html`
      <div class="campo" data-chave="desconto-do-total">
        <div class="linha linha--entre">
          <span class="campo__rotulo" aria-hidden="true">Desconto</span>
          ${camposDeDesconto({ nome: 'desconto', rotulo: 'Desconto no total', desconto: carrinho.desconto })}
        </div>
        <p class="campo__erro" hidden></p>
        ${total < 0 && html`<p class="com-icone negativo venda-desconto-demais">${icone('urgente')}O desconto é maior que o subtotal.</p>`}
        ${carrinho.desconto.tipo === 'porcento' && desconto > 0 && html`<p class="apoio venda-desconto-em-reais">menos ${Dinheiro.formatar(desconto)}</p>`}
      </div>`;
  }

  const observacao = () => html`
    <details class="venda-observacao"${carrinho.observacao && htmlConfiavel(' open')}>
      <summary>Observação <span class="campo__opcional">(opcional)</span></summary>
      ${Componentes.entrada({
        nome: 'observacao', tipo: 'texto-longo', valor: carrinho.observacao,
        atributos: { 'aria-label': 'Observação da venda', maxlength: 300, 'data-ao-digitar': 'observacao' }
      })}
    </details>`;

  function mudarPagamentos(pagamentos) {
    const entrouMais = pagamentos.length > carrinho.pagamentos.length;
    mudar({ pagamentos: acompanharTotal(pagamentos, aCobrar(calcular())) });
    if (entrouMais) setTimeout(mostrarUltimoPagamento);   // depois da pintura, que cria a linha
  }

  /* Leva até a forma que acabou de entrar. No computador, já deixa o cursor no
     número que falta digitar: a parte de cada forma ou o dinheiro recebido. */
  function mostrarUltimoPagamento() {
    const linhas = [...document.querySelectorAll('.tela-venda .pagamento__linha')];
    const ultima = linhas.at(-1);
    const campo = ultima?.querySelector(linhas.length > 1 ? '[data-parte="valor"]' : '[data-parte="recebido"]');
    if (campo && !usaDedo()) campo.focus({ preventScroll: true });
    ultima?.scrollIntoView({ block: 'nearest' });
  }

  /* No celular, focar um campo abriria o teclado por cima da tela. */
  const usaDedo = () => window.matchMedia('(pointer: coarse)').matches;
  const focarBusca = () => { if (!usaDedo()) campoDaBusca()?.focus({ preventScroll: true }); };

  /* ----------------------------------------------------------------------
     4. Venda finalizada
     ---------------------------------------------------------------------- */
  function finalizar() {
    if (!carrinho.vendedorId && vendedores().length) throw new ErroDeRegra('Escolha quem está vendendo.', 'vendedorId');
    const conta = calcular();
    const venda = Operacoes.finalizarVenda({
      id: carrinho.id, vendedorId: carrinho.vendedorId, clienteId: carrinho.clienteId, observacao: carrinho.observacao.trim(),
      itens: conta.itens.map(({ tipo, id, quantidade, preco, desconto }) =>
        ({ [tipo === 'produto' ? 'produtoId' : 'servicoId']: id, quantidade, preco, desconto })),
      desconto: conta.desconto,
      pagamentos: conta.total > 0 ? Calculos.completarPagamentos(carrinho.pagamentos, conta.total) : []
    });
    /* A venda nova começa já, e não ao fechar a janela: quem fecha a página
       aqui não encontra o carrinho antigo na volta. */
    comecarOutra();
    mostrarVendaFinalizada(venda);
  }

  function mostrarVendaFinalizada({ id, numero, total }) {
    const troco = Calculos.somar(Calculos.pagamentosDaVenda(id).map(pagamento => pagamento.troco));
    const valor = (rotulo, centavos, classe) => html`<div><dt class="apoio">${rotulo}</dt><dd class="${classe}">${Dinheiro.formatar(centavos)}</dd></div>`;
    janelaFinal = Componentes.janela({
      titulo: `Venda ${numero} finalizada`, largura: 'estreita',
      conteudo: html`
        <div class="pilha">
          <dl class="venda-final">
            ${troco > 0 && valor('Troco', troco, 'numero-chave venda-final__troco')}
            ${valor('Total', total, troco > 0 ? 'numero-grande' : 'numero-chave')}
          </dl>
          <p class="apoio">${Componentes.formasDaVenda(id)}</p>
          <div class="venda-final__acoes">
            <button type="button" class="botao" data-acao="imprimir">${icone('imprimir')}Imprimir comprovante</button>
            <button type="button" class="botao" data-acao="enviar">${icone('mensagem')}Enviar no WhatsApp</button>
          </div>
        </div>`,
      rodape: html`<button type="button" class="botao botao--principal botao--grande botao--largo" data-acao="fechar-janela" autofocus>Nova venda</button>`,
      acoes: {
        imprimir: () => Documentos.comprovante(id),
        enviar: () => Mensagens.abrir({ tipo: 'comprovante', vendaId: id })
      },
      aoFechar: () => {
        janelaFinal = null;
        window.scrollTo(0, 0);
        focarBusca();
      }
    });
  }

  /* ----------------------------------------------------------------------
     5. Ações
     ---------------------------------------------------------------------- */
  const itemDe = alvo => carrinho.itens.find(item => item.id === alvo.closest('.venda-item')?.dataset.chave);

  /* Ainda no meio da digitação, ou campo vazio: vale o último preço bom. */
  function mudarPreco(alvo) {
    const preco = Dinheiro.ler(alvo.value);
    if (preco !== null && preco >= 0) mudarItem(itemDe(alvo).id, { preco });
  }

  /* Vale para o desconto de um item e para o do total, que não está em item nenhum. */
  function mudarDesconto(alvo, novidades) {
    const item = itemDe(alvo);
    const desconto = { ...(item || carrinho).desconto, ...novidades };
    if (item) mudarItem(item.id, { desconto });
    else mudar({ desconto });
  }

  function digitarDesconto(alvo) {
    const valor = alvo.dataset.tipo === 'taxa' ? Numeros.lerTaxa(alvo.value) : Dinheiro.ler(alvo.value);
    if (!alvo.value.trim()) mudarDesconto(alvo, { valor: 0 });
    else if (valor !== null && valor >= 0) mudarDesconto(alvo, { valor });
  }

  /* "10" continua 10 ao trocar de R$ para %, e o cursor vai para o número. */
  function trocarTipoDeDesconto(alvo) {
    mudarDesconto(alvo, { tipo: alvo.dataset.valor });
    alvo.closest('.venda-desconto').querySelector('input').focus();
  }

  function ajustar(alvo) {
    const { id } = itemDe(alvo);
    if (!comAjustes.delete(id)) comAjustes.add(id);
  }

  function remover(alvo) {
    const tirado = itemDe(alvo);
    mudar({ itens: carrinho.itens.filter(item => item !== tirado) });
    focarBusca();
  }

  async function esvaziar() {
    const confirmou = await Componentes.confirmar({
      titulo: 'Esvaziar o carrinho?', texto: 'Os itens, o cliente e os pagamentos desta venda serão apagados.', botao: 'Esvaziar carrinho'
    });
    if (!confirmou) return;
    comecarOutra();
    focarBusca();
  }

  /* ----------------------------------------------------------------------
     6. Teclado e leitor
     O leitor digita o código inteiro e aperta Enter em poucos milissegundos. Com
     o cursor na busca, quem cuida é Componentes.buscadorDeItem. Fora dela (logo
     depois de tocar em Pix, por exemplo), o Enter do leitor apertaria o botão de
     novo. Por isso a leitura é reconhecida pela velocidade e levada à busca.
     ---------------------------------------------------------------------- */
  const ENTRE_TECLAS = 50;   // milissegundos: uma pessoa não digita tão depressa
  let leitura = { codigo: '', hora: 0, campo: null, antes: '' };

  function aoApertarTecla(evento) {
    const janela = Componentes.janelaDaFrente();
    if (!campoDaBusca() || (janela && janela !== janelaFinal)) return;
    if (evento.key === 'F9' && !janela) {
      evento.preventDefault();
      document.querySelector('.venda-fechamento [data-acao="finalizar"]').click();
    } else if (evento.target === campoDaBusca()) {
      if (evento.key === 'Enter' && !evento.target.value.trim()) irParaPagamento(evento);
    } else if (evento.key === 'Enter' && terminouLeitura(evento)) {
      evento.preventDefault();
      evento.stopPropagation();
      levarLeituraParaBusca();
    } else if (evento.key.length === 1) {
      anotarTecla(evento);
    }
  }

  const emSeguida = evento => evento.timeStamp - leitura.hora < ENTRE_TECLAS;
  const terminouLeitura = evento => leitura.codigo.length > 3 && emSeguida(evento);

  function anotarTecla(evento) {
    if (!emSeguida(evento)) leitura = { codigo: '', campo: evento.target, antes: evento.target.value };
    leitura.codigo += evento.key;
    leitura.hora = evento.timeStamp;
  }

  function levarLeituraParaBusca() {
    const { codigo, campo, antes } = leitura;
    leitura.codigo = '';
    /* O código caiu em um campo, como o de dinheiro recebido: volta o que havia nele. */
    if (campo.matches('input, select, textarea')) {
      campo.value = antes;
      ['input', 'change'].forEach(tipo => campo.dispatchEvent(new Event(tipo, { bubbles: true })));
    }
    janelaFinal?.fechar();
    const busca = campoDaBusca();
    busca.focus();
    busca.value = codigo;
    busca.dispatchEvent(new Event('input', { bubbles: true }));
    busca.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  }

  function irParaPagamento(evento) {
    evento.preventDefault();
    document.querySelector('#venda-pagamento button')?.focus();
  }

  /* ---------------------------------------------------------------------- */
  App.registrarSecao('venda', {
    titulo: 'Nova venda',
    entrar, desenhar,
    /* Só ao abrir. Nas pinturas seguintes o foco fica onde a pessoa está. */
    depois(tela) {
      if (tela.dataset.aberta) return;
      tela.dataset.aberta = 'sim';
      focarBusca();
    },
    sair: () => document.removeEventListener('keydown', aoApertarTecla, true),
    acoes: {
      preco: mudarPreco,
      desconto: digitarDesconto,
      'tipo-de-desconto': trocarTipoDeDesconto,
      vendedor: alvo => mudar({ vendedorId: alvo.dataset.valor }),
      observacao: alvo => mudar({ observacao: alvo.value }),
      ajustar, remover, esvaziar, finalizar
    }
  });
})();
