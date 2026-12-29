/* ==========================================================================
   Seção Produtos e estoque
     #/estoque            produtos
     #/estoque/baixo      o que precisa comprar
     #/estoque/parados    o que não vende há 60 dias
     #/estoque/servicos   serviços
     #/estoque/ID         um produto

   1. Estado e abas          4. Serviços                7. Entrada, saída e contagem
   2. Lista de produtos      5. Tela de um produto      8. Excluir e reativar
   3. Baixo e parados        6. Cadastro de produto     9. Ligação com o App
   ========================================================================== */
(() => {
  const { campo, campoDinheiro, icone, janela, selo } = Componentes;

  /* ======================================================================
     1. Estado e abas
     Cada parte da tela guarda a própria busca, ordem e página. "naTela" é o
     estado da parte aberta, e por isso a mesma ação "ordenar" ou "pagina"
     serve para todas elas.
     ====================================================================== */
  const PELO_NOME = { campo: 'nome', sentido: 'sobe' };
  const estado = {
    produtos: { busca: '', filtros: {}, ordem: PELO_NOME, pagina: 1 },
    baixo: { ordem: { campo: 'disponivel', sentido: 'sobe' }, pagina: 1 },
    parados: { ordem: { campo: 'valorParado', sentido: 'desce' }, pagina: 1 },
    servicos: { filtros: {}, ordem: PELO_NOME, pagina: 1 },
    produto: { pagina: 1 }
  };
  let naTela = estado.produtos;

  /* O que vem depois de "#/estoque/": uma das partes ou o id de um produto. */
  function parteDe(id) {
    if (!id) return 'produtos';
    return ['baixo', 'parados', 'servicos'].includes(id) ? id : 'produto';
  }

  const abas = atual => Componentes.abas('estoque', atual, {
    '': 'Produtos',
    'baixo': `Estoque baixo (${Calculos.estoqueBaixo().length})`,
    'parados': `Parados (${Calculos.estoqueParado().length})`,
    'servicos': 'Serviços'
  });

  /* O cadastro junto com reservado, disponível, margem e última venda. */
  const comContas = produto => ({ ...produto, ...Calculos.produto(produto.id) });

  /* -3 → "−3", com o sinal de menos de verdade, da largura de um número. */
  const numero = quantidade => Numeros.inteiro(quantidade).replace('-', '−');
  const comSinal = quantidade => `${quantidade > 0 ? '+' : ''}${numero(quantidade)}`;

  /* Tabela com ordem e páginas. Empates ficam em ordem alfabética. */
  function listaComPaginas({ linhas, tipo = '', ...tabela }) {
    const { ordem, pagina } = naTela;
    const paginas = Componentes.paginar(Componentes.ordenar(Componentes.ordenar(linhas, PELO_NOME), ordem), pagina);
    return html`
      <div class="painel painel--justo estoque-lista ${tipo && `estoque-lista--${tipo}`}">
        ${Componentes.tabela({ ...tabela, ordem, linhas: paginas.itens })}
        ${Componentes.paginacao(paginas)}
      </div>`;
  }

  /* ======================================================================
     2. Lista de produtos
     ====================================================================== */
  function desenharProdutos() {
    if (!Banco.listar('produtos').length) return html`<div class="pilha pilha--g">${abas('')}${semProdutos()}</div>`;
    const procurando = Boolean(naTela.busca || naTela.filtros.categoria || naTela.filtros.situacao);
    /* Os números são da loja toda. Durante uma busca eles saem: o resultado
       fica logo abaixo do campo, e ninguém pensa que o valor é só do filtrado. */
    return html`
      <div class="pilha pilha--g">
        ${abas('')}
        ${barraDeProdutos()}
        ${!procurando && numerosDaLoja()}
        ${listaComPaginas({
          titulo: 'Produtos', linhas: produtosFiltrados().map(comContas),
          endereco: produto => App.endereco('estoque', produto.id),
          colunas: [
            { titulo: 'Produto', valor: nomeComCodigo, principal: true, ordenar: 'nome' },
            { titulo: 'Custo', valor: p => Dinheiro.formatar(p.custo), direita: true, ordenar: 'custo' },
            { titulo: 'Preço', valor: p => Dinheiro.formatar(p.preco), direita: true, ordenar: 'preco' },
            { titulo: 'Margem', valor: p => Numeros.porcentagem(p.margem), direita: true, ordenar: 'margem', some: true },
            { titulo: 'Disponível', valor: quantoTem, direita: true, ordenar: 'disponivel' },
            { titulo: 'Mínimo', valor: p => numero(p.minimo), direita: true, ordenar: 'minimo', some: true }
          ],
          vazio: {
            icone: 'busca', titulo: 'Nenhum produto encontrado',
            texto: 'Confira o nome ou o código. Produtos desativados aparecem quando você muda a situação para Desativados.',
            botao: procurando && { texto: 'Limpar busca e filtros', acao: 'limpar-tudo' }
          }
        })}
      </div>`;
  }

  const barraDeProdutos = () => html`
    <div class="barra">
      <form class="estoque-busca" data-ao-enviar="ler-codigo">
        ${Componentes.busca({ rotulo: 'Nome ou código', valor: naTela.busca })}
      </form>
      ${Componentes.filtros({
        valores: naTela.filtros,
        campos: [
          { nome: 'categoria', rotulo: 'Categoria', todos: 'Todas as categorias', opcoes: Listas.categorias },
          { nome: 'situacao', rotulo: 'Situação', todos: 'Ativos', opcoes: { desativados: 'Desativados' } }
        ]
      })}
      <div class="barra__fim">
        <button type="button" class="botao botao--principal" data-acao="cadastrar">${icone('mais')}Cadastrar produto</button>
      </div>
    </div>`;

  const semProdutos = () => Componentes.vazio({
    icone: 'pacote', titulo: 'Nenhum produto cadastrado',
    texto: 'Cadastre capinhas, películas e peças com custo, preço e quantidade. Eles aparecem na venda e nas OS.',
    botao: { texto: 'Cadastrar produto', acao: 'cadastrar' }
  });

  /* Os códigos de barras têm 13 números. Buscar "13" deve achar o iPhone 13, e
     não todo código que tenha um 13 no meio: código só vale desde o começo. */
  function produtosFiltrados() {
    const { busca, filtros } = naTela;
    const digitado = busca.trim();
    return Banco.listar('produtos', p =>
      p.ativo === (filtros.situacao !== 'desativados') &&
      (!filtros.categoria || p.categoria === filtros.categoria) &&
      (!digitado || Texto.contem(p.nome, digitado) || p.codigo.startsWith(digitado)));
  }

  /* O que precisa de atitude vem antes do que é só para saber. */
  function numerosDaLoja() {
    const { custo, venda, unidades } = Calculos.valorEmEstoque();
    const link = (parte, rotulo, quantidade) => html`
      <a class="faixa__item" href="${App.endereco('estoque', parte)}">
        <span class="faixa__rotulo">${rotulo} ${icone('direita')}</span>
        <span class="faixa__valor">${Texto.plural(quantidade, 'produto', 'produtos')}</span>
      </a>`;
    return html`
      <section class="estoque-numeros" aria-label="Resumo do estoque">
        <div class="pilha pilha--p">
          <p class="apoio">Valor em estoque, pelo custo</p>
          <p class="numero-chave">${Dinheiro.formatar(custo)}</p>
        </div>
        <div class="faixa">
          ${link('baixo', 'Estoque baixo', Calculos.estoqueBaixo().length)}
          ${link('parados', 'Parados', Calculos.estoqueParado().length)}
          ${numeroDaFaixa('Pelo preço de venda', Dinheiro.formatar(venda))}
          ${numeroDaFaixa('Unidades', numero(unidades))}
        </div>
      </section>`;
  }

  const numeroDaFaixa = (rotulo, valor, nota = null) => html`
    <div class="faixa__item">
      <span class="faixa__rotulo">${rotulo}</span>
      <span class="faixa__valor">${valor}</span>
      ${nota}
    </div>`;

  const nomeComCodigo = ({ nome, categoria, codigo }) => html`
    ${nome}<span class="apoio estoque-codigo">${Listas.categorias[categoria]}${codigo && `, código ${codigo}`}</span>`;

  /* "Desativado" vale mais que os outros: quem saiu de linha não se compra. */
  function seloDoProduto({ ativo, disponivel, baixo }) {
    if (!ativo) return selo('Desativado', 'neutro', 'desligar');
    if (disponivel < 0) return selo('Falta comprar', 'negativo', 'urgente');
    return baixo && selo('Estoque baixo', 'atencao', 'alerta');
  }

  const quantoTem = produto => html`
    <span class="estoque-quanto">${seloDoProduto(produto)}<span>${numero(produto.disponivel)}</span></span>
    ${reservadas(produto)}`;

  const reservadas = ({ reservado }) => reservado > 0 &&
    html`<span class="apoio estoque-embaixo">${Texto.plural(reservado, 'reservado', 'reservados')}</span>`;

  /* ======================================================================
     3. Estoque baixo e parados
     ====================================================================== */
  const desenharBaixo = () => html`
    <div class="pilha pilha--g">
      ${abas('baixo')}
      ${listaComPaginas({
        titulo: 'Produtos para comprar', tipo: 'baixo', linhas: Calculos.estoqueBaixo().map(comContas),
        endereco: produto => App.endereco('estoque', produto.id),
        colunas: [
          { titulo: 'Produto', valor: nomeComCodigo, principal: true, ordenar: 'nome' },
          { titulo: 'Disponível', valor: disponivelParaComprar, direita: true, ordenar: 'disponivel' },
          { titulo: 'Mínimo', valor: p => numero(p.minimo), direita: true, ordenar: 'minimo' },
          { titulo: 'Fornecedor', valor: p => p.fornecedor || '—', ordenar: 'fornecedor' },
          { titulo: 'Ações', acoes: true, valor: botaoDeEntrada }
        ],
        vazio: {
          icone: 'certo', titulo: 'Nada para comprar agora',
          texto: 'Um produto aparece aqui quando o disponível chega ao mínimo do cadastro dele.',
          botao: { texto: 'Ver produtos', endereco: App.endereco('estoque') }
        }
      })}
    </div>`;

  /* Nesta lista tudo está baixo. O selo fica só em quem já falta para uma OS. */
  const disponivelParaComprar = produto => html`
    <span class="estoque-quanto">${produto.disponivel < 0 && seloDoProduto(produto)}<span>${numero(produto.disponivel)}</span></span>
    ${reservadas(produto)}`;

  const botaoDeEntrada = ({ id, nome }) => html`
    <button type="button" class="botao" data-acao="entrada" data-id="${id}" aria-label="Registrar entrada de ${nome}">${icone('entrada')}Registrar entrada</button>`;

  function desenharParados() {
    const parados = Calculos.estoqueParado().map(comContas).map(p => ({ ...p, valorParado: p.custo * p.estoque }));
    return html`
      <div class="pilha pilha--g">
        ${abas('parados')}
        ${parados.length > 0 && html`
          <div class="pilha pilha--p">
            <p class="apoio">Dinheiro parado, pelo custo</p>
            <p class="numero-chave">${Dinheiro.formatar(Calculos.somar(parados.map(p => p.valorParado)))}</p>
            <p class="apoio">Produtos que estão na prateleira e não vendem há 60 dias ou mais.</p>
          </div>`}
        ${listaComPaginas({
          titulo: 'Produtos parados', tipo: 'parados', linhas: parados,
          endereco: produto => App.endereco('estoque', produto.id),
          colunas: [
            { titulo: 'Produto', valor: nomeComCodigo, principal: true, ordenar: 'nome' },
            { titulo: 'Sem vender há', valor: tempoParado, direita: true, ordenar: 'diasParado' },
            { titulo: 'Quantidade', valor: p => numero(p.estoque), direita: true, ordenar: 'estoque' },
            { titulo: 'Dinheiro parado', valor: p => Dinheiro.formatar(p.valorParado), direita: true, ordenar: 'valorParado' }
          ],
          vazio: {
            icone: 'certo', titulo: 'Nenhum produto parado',
            texto: 'Um produto aparece aqui quando fica 60 dias na prateleira sem vender.',
            botao: { texto: 'Ver produtos', endereco: App.endereco('estoque') }
          }
        })}
      </div>`;
  }

  const tempoParado = ({ diasParado, ultimaVenda }) => html`
    ${Texto.plural(diasParado, 'dia', 'dias')}
    <span class="apoio estoque-embaixo">${ultimaVenda ? `última em ${Datas.formatar(ultimaVenda)}` : 'nunca vendeu'}</span>`;

  /* ======================================================================
     4. Serviços
     ====================================================================== */
  function desenharServicos() {
    const desativados = naTela.filtros.situacao === 'desativados';
    const servicos = Banco.listar('servicos', { ativo: !desativados })
      .map(servico => ({ ...servico, margem: Calculos.margem(servico.preco, servico.custo) }));
    return html`
      <div class="pilha pilha--g">
        ${abas('servicos')}
        <div class="barra">
          <p class="apoio estoque-dica">O custo padrão é o que você gasta em cada serviço, fora as peças.</p>
          ${Componentes.filtros({
            valores: naTela.filtros,
            campos: [{ nome: 'situacao', rotulo: 'Situação', todos: 'Ativos', opcoes: { desativados: 'Desativados' } }]
          })}
          <div class="barra__fim">
            <button type="button" class="botao botao--principal" data-acao="cadastrar-servico">${icone('mais')}Cadastrar serviço</button>
          </div>
        </div>
        ${listaComPaginas({
          titulo: 'Serviços', linhas: servicos, acao: 'editar-servico',
          colunas: [
            { titulo: 'Serviço', valor: s => s.nome, principal: true, ordenar: 'nome' },
            { titulo: 'Preço', valor: s => Dinheiro.formatar(s.preco), direita: true, ordenar: 'preco' },
            { titulo: 'Custo padrão', valor: s => Dinheiro.formatar(s.custo), direita: true, ordenar: 'custo' },
            { titulo: 'Margem', valor: s => Numeros.porcentagem(s.margem), direita: true, ordenar: 'margem' }
          ],
          vazio: desativados
            ? { icone: 'ferramenta', titulo: 'Nenhum serviço desativado', botao: { texto: 'Ver os ativos', acao: 'limpar-filtros' } }
            : {
              icone: 'ferramenta', titulo: 'Nenhum serviço cadastrado',
              texto: 'Cadastre a troca de tela, a limpeza e os outros consertos com o preço de cada um. Eles aparecem na OS e na venda.'
            }
        })}
      </div>`;
  }

  /* Uma janela só, para criar e editar. Excluir também fica aqui, porque um
     serviço não tem tela própria. */
  function abrirServico(id = null) {
    const atual = id ? Banco.buscar('servicos', id) : null;
    const margem = margemAoVivo(atual);
    const aberta = janela({
      titulo: atual ? 'Editar serviço' : 'Cadastrar serviço',
      conteudo: () => html`
        <div class="campos" data-ao-digitar="calcular-margem">
          ${atual && !atual.ativo && html`<div>${Componentes.nota('Serviço desativado: não aparece na venda nem na OS.')}</div>`}
          ${campo({ nome: 'nome', rotulo: 'Nome', valor: atual?.nome, obrigatorio: 'Digite o nome do serviço.', atributos: { maxlength: 80 } })}
          ${campoDinheiro({ nome: 'preco', rotulo: 'Preço', valor: atual?.preco, classe: 'c4', obrigatorio: 'Digite o preço do serviço.' })}
          ${campoDinheiro({ nome: 'custo', rotulo: 'Custo padrão', valor: atual?.custo, classe: 'c4', seVazio: 0, opcional: true })}
          ${margem.desenhar()}
        </div>`,
      acoes: {
        'calcular-margem': margem.calcular,
        /* A janela só fecha se a exclusão for confirmada. */
        'excluir': () => excluir('servicos', id, () => aberta.fechar()),
        'reativar': () => {
          reativar('servicos', id);
          aberta.fechar();
        }
      },
      rodape: html`
        ${atual?.ativo && html`<button type="button" class="botao botao--discreto negativo a-esquerda" data-acao="excluir">${icone('lixeira')}Excluir</button>`}
        ${atual && !atual.ativo && html`<button type="button" class="botao a-esquerda" data-acao="reativar">${icone('desfazer')}Reativar</button>`}
        <button type="button" class="botao" data-acao="fechar-janela">Cancelar</button>
        <button class="botao botao--principal">Salvar serviço</button>`,
      aoEnviar: dados => Operacoes.salvarServico({ ...dados, ...(id && { id }) }),
      sucesso: servico => `${servico.nome}: serviço salvo`
    });
  }

  /* ======================================================================
     5. Tela de um produto: #/estoque/ID
     ====================================================================== */
  function desenharProduto(id) {
    const cadastro = Banco.buscar('produtos', id);
    if (!cadastro) return naoEncontrado();
    const produto = comContas(cadastro);
    return html`
      <div class="pilha pilha--g">
        ${Componentes.voltar(App.endereco('estoque'), 'Produtos')}
        <section class="painel">
          <div class="painel__cabeca">
            <div class="linha">
              <h2 class="titulo estoque-nome">${produto.nome}</h2>
              ${seloDoProduto(produto)}
            </div>
            <div class="estoque-botoes">${botoesDoProduto(produto)}</div>
          </div>
          ${!produto.ativo && Componentes.nota('Este produto está desativado: não aparece na venda, na OS nem no valor em estoque. O histórico continua guardado.')}
          ${quantidades(produto)}
        </section>
        <div class="estoque-colunas">
          <div class="pilha pilha--g">
            ${ficha(produto)}
            ${ordensQueReservam(id)}
          </div>
          ${historico(id)}
        </div>
      </div>`;
  }

  const naoEncontrado = () => Componentes.vazio({
    icone: 'pacote', titulo: 'Produto não encontrado', texto: 'O cadastro pode ter sido apagado.',
    botao: { texto: 'Ver produtos', endereco: App.endereco('estoque') }
  });

  function botoesDoProduto({ id, ativo }) {
    const botao = (acao, nomeDoIcone, texto, classe = '') => html`
      <button type="button" class="botao ${classe}" data-acao="${acao}" data-id="${id}">${icone(nomeDoIcone)}${texto}</button>`;
    if (!ativo) return html`${botao('reativar', 'desfazer', 'Reativar produto', 'botao--principal')}${botao('editar', 'editar', 'Editar')}`;
    return html`
      ${botao('entrada', 'entrada', 'Registrar entrada', 'botao--principal')}
      ${botao('saida', 'saida', 'Registrar saída')}
      ${botao('ajuste', 'lista', 'Ajustar contagem')}
      ${botao('editar', 'editar', 'Editar')}
      ${botao('excluir', 'lixeira', 'Excluir produto', 'botao--discreto negativo')}`;
  }

  const quantidades = ({ estoque, reservado, disponivel, minimo }) => html`
    <div class="faixa">
      ${numeroDaFaixa('No estoque', numero(estoque))}
      ${numeroDaFaixa('Reservado para OS', numero(reservado))}
      ${numeroDaFaixa('Disponível', numero(disponivel), disponivel < 0 && html`<span class="faixa__nota negativo">Prometido em OS e ainda não comprado</span>`)}
      ${numeroDaFaixa('Mínimo', numero(minimo), !minimo && html`<span class="faixa__nota">Sem aviso de estoque baixo</span>`)}
    </div>`;

  function ficha({ codigo, categoria, custo, preco, margem, fornecedor, ultimaVenda }) {
    const linha = (titulo, valor) => html`<div><dt>${titulo}</dt><dd>${valor}</dd></div>`;
    return html`
      <section class="painel">
        <div class="painel__cabeca"><h2 class="titulo">Cadastro</h2></div>
        <dl class="ficha estoque-cadastro">
          ${linha('Código', codigo || 'Sem código')}
          ${linha('Categoria', Listas.categorias[categoria])}
          ${linha('Custo', Dinheiro.formatar(custo))}
          ${linha('Preço', Dinheiro.formatar(preco))}
          ${linha('Margem', Numeros.porcentagem(margem))}
          ${linha('Fornecedor', fornecedor || 'Não informado')}
          ${linha('Última venda', ultimaVenda ? Datas.formatar(ultimaVenda) : 'Nunca vendeu')}
        </dl>
      </section>`;
  }

  function ordensQueReservam(id) {
    const ordens = Banco.listar('ordens', os => Calculos.ordemAberta(os) && os.pecas.some(peca => peca.produtoId === id));
    if (!ordens.length) return null;
    const quantas = os => Calculos.somar(os.pecas.filter(peca => peca.produtoId === id).map(peca => peca.quantidade));
    return html`
      <section class="painel">
        <h2 class="titulo">Reservado para OS</h2>
        <ul class="lista">
          ${ordens.map(os => html`
            <li data-chave="${os.id}">
              <div class="lista__texto">
                <a class="link" href="${App.endereco('ordens', os.id)}">OS ${os.numero}: ${os.modelo}</a>
                <span class="apoio">${Banco.nome('clientes', os.clienteId, 'Cliente não informado')}, ${Texto.plural(quantas(os), 'unidade', 'unidades')}</span>
              </div>
              ${Componentes.seloOS(os.status)}
            </li>`)}
        </ul>
      </section>`;
  }

  function historico(id) {
    const movimentos = Banco.listar('movimentacoes', { produtoId: id }).reverse();
    const paginas = Componentes.paginar(movimentos, naTela.pagina, 10);
    return html`
      <section class="painel painel--justo estoque-historico">
        <div class="painel__cabeca"><h2 class="titulo">Entradas e saídas</h2></div>
        ${Componentes.tabela({
          titulo: 'Entradas e saídas', linhas: paginas.itens,
          colunas: [
            { titulo: 'Data', valor: m => Datas.completa(m.data), principal: true },
            { titulo: 'Tipo', valor: m => Listas.movimentos[m.tipo] },
            { titulo: 'Motivo', valor: motivoDoMovimento },
            { titulo: 'Quantidade', valor: quantidadeDoMovimento, direita: true },
            { titulo: 'Saldo', valor: m => numero(m.saldo), direita: true }
          ],
          vazio: {
            icone: 'historico', titulo: 'Nada entrou nem saiu ainda',
            texto: 'Quando a mercadoria chegar, use Registrar entrada. As vendas aparecem aqui sozinhas.'
          }
        })}
        ${Componentes.paginacao(paginas)}
      </section>`;
  }

  const motivoDoMovimento = ({ motivo, vendaId }) => (vendaId
    ? html`<a class="link" href="${App.endereco('historico', vendaId)}">${motivo}</a>`
    : motivo || '—');

  const quantidadeDoMovimento = ({ quantidade }) =>
    html`<span class="${quantidade > 0 ? 'positivo' : ''}">${comSinal(quantidade)}</span>`;

  /* ======================================================================
     6. Cadastro de produto: uma janela só, para criar e editar
     ====================================================================== */
  function abrirCadastro(id = null) {
    const atual = id ? Banco.buscar('produtos', id) : null;
    const margem = margemAoVivo(atual);
    const aberta = janela({
      titulo: atual ? 'Editar produto' : 'Cadastrar produto',
      conteudo: () => html`
        <div class="campos" data-ao-digitar="calcular-margem">
          ${campo({ nome: 'nome', rotulo: 'Nome', valor: atual?.nome, obrigatorio: 'Digite o nome do produto.', atributos: { maxlength: 80 } })}
          ${campo({ nome: 'codigo', rotulo: 'Código', valor: atual?.codigo, opcional: true, classe: 'c6', atributos: { maxlength: 40 }, ajuda: 'Digite ou use o leitor.' })}
          ${campo({
            nome: 'categoria', rotulo: 'Categoria', tipo: 'escolha', valor: atual?.categoria, classe: 'c6',
            opcoes: Listas.categorias, semEscolha: 'Escolha', obrigatorio: 'Escolha a categoria.'
          })}
          ${campoDeFornecedor(atual?.fornecedor)}
          ${campoDinheiro({ nome: 'custo', rotulo: 'Custo', valor: atual?.custo, classe: 'c4', obrigatorio: 'Digite quanto você paga. Se não souber, digite 0.' })}
          ${campoDinheiro({ nome: 'preco', rotulo: 'Preço de venda', valor: atual?.preco, classe: 'c4', obrigatorio: 'Digite por quanto você vende.' })}
          ${margem.desenhar()}
          ${campo({
            nome: 'minimo', rotulo: 'Estoque mínimo', tipo: 'inteiro', valor: atual?.minimo, seVazio: 0, opcional: true, classe: 'c6',
            ajuda: 'Avisa quando chegar a este número. Com 0, não avisa.'
          })}
          ${!atual && campo({
            nome: 'estoque', rotulo: 'Estoque inicial', tipo: 'inteiro', seVazio: 0, opcional: true, classe: 'c6',
            ajuda: 'Quantos você já tem na loja.'
          })}
        </div>`,
      acoes: { 'calcular-margem': margem.calcular },
      botao: 'Salvar produto',
      aoEnviar: dados => Operacoes.salvarProduto({ ...dados, ...(id && { id }) }),
      depois: produto => Componentes.aviso(`${produto.nome}: produto salvo`, {
        acao: !id && { texto: 'Abrir', fazer: () => App.irPara('estoque', produto.id) }
      })
    });

    /* O leitor de código de barras digita o código e aperta Enter. Aqui isso
       salvaria o cadastro pela metade, então o Enter só passa para o próximo. */
    aberta.elemento.addEventListener('keydown', evento => {
      if (evento.key !== 'Enter' || evento.target.name !== 'codigo') return;
      evento.preventDefault();
      evento.target.form.elements.categoria.focus();
    });
  }

  /* Sugere os fornecedores que já existem. Escrever sempre do mesmo jeito é o
     que deixa a lista de compras em ordem de fornecedor fazer sentido. */
  function campoDeFornecedor(valor) {
    const conhecidos = [...new Set(Banco.listar('produtos').map(p => p.fornecedor).filter(Boolean))].sort();
    return html`
      ${campo({ nome: 'fornecedor', rotulo: 'Fornecedor', valor, opcional: true, atributos: { maxlength: 80, list: 'estoque-fornecedores' } })}
      <datalist id="estoque-fornecedores">${conhecidos.map(nome => html`<option value="${nome}"></option>`)}</datalist>`;
  }

  /* A margem que muda enquanto a pessoa digita custo e preço. */
  function margemAoVivo(cadastro) {
    let custo = cadastro?.custo ?? null;
    let preco = cadastro?.preco ?? null;
    return {
      calcular: (_, { target }) => {
        custo = Dinheiro.ler(target.form.elements.custo.value);
        preco = Dinheiro.ler(target.form.elements.preco.value);
      },
      desenhar: () => {
        const completa = custo !== null && preco !== null;
        const prejuizo = completa && custo > preco;
        return html`
          <div class="campo c4">
            <span class="campo__rotulo">Margem</span>
            <span class="estoque-margem ${prejuizo && 'negativo'}" role="status">${completa ? Numeros.porcentagem(Calculos.margem(preco, custo)) : '—'}</span>
            ${prejuizo && html`<p class="campo__ajuda">O preço está abaixo do custo.</p>`}
          </div>`;
      }
    };
  }

  /* ======================================================================
     7. Entrada, saída e contagem
     O estoque só muda por Operacoes.movimentarEstoque, que registra o motivo.
     ====================================================================== */
  const PAGAMENTOS_DA_COMPRA = { nao: 'Não lançar', pago: 'Já paguei', depois: 'Pagar depois' };
  const EXPLICACOES = {
    nao: 'Só o estoque muda. Nada aparece no Financeiro.',
    pago: 'A compra fica em contas a pagar, já quitada. Não entra no resultado do mês: o custo conta quando você vende.',
    depois: 'A compra fica em contas a pagar até o vencimento. Não entra no resultado do mês: o custo conta quando você vende.'
  };

  const cabecaDaJanela = (nome, detalhe) => html`
    <div><p class="forte">${nome}</p><p class="apoio">${detalhe}</p></div>`;

  function abrirEntrada(id) {
    const produto = comContas(Banco.buscar('produtos', id));
    /* Só o que muda o desenho da janela. O resto fica nos próprios campos. */
    const escolha = { pagamento: 'nao', forma: 'pix', quantidade: null, custo: produto.custo };
    janela({
      titulo: 'Registrar entrada',
      conteudo: () => camposDaEntrada(produto, escolha),
      acoes: {
        calcular: (_, { target }) => {
          escolha.quantidade = Numeros.lerInteiro(target.form.elements.quantidade.value);
          escolha.custo = Dinheiro.ler(target.form.elements.custo.value);
        },
        pagamento: alvo => { escolha.pagamento = alvo.dataset.valor; },
        forma: alvo => { escolha.forma = alvo.dataset.valor; }
      },
      botao: 'Registrar entrada',
      aoEnviar: dados => salvarEntrada(id, escolha, dados),
      depois: ({ saldo, contaId }) => Componentes.aviso(`Entrada registrada: agora são ${numero(saldo)} no estoque.`, {
        acao: contaId && { texto: 'Ver conta', fazer: () => App.irPara('financeiro', contaId) }
      })
    });
  }

  const camposDaEntrada = (produto, escolha) => html`
    <div class="pilha" data-ao-digitar="calcular">
      ${cabecaDaJanela(produto.nome, `${numero(produto.estoque)} no estoque agora`)}
      <div class="campos">
        ${campo({ nome: 'quantidade', rotulo: 'Quantidade', tipo: 'inteiro', classe: 'c6', obrigatorio: 'Digite quantas unidades chegaram.' })}
        ${campoDinheiro({
          nome: 'custo', rotulo: 'Custo de cada um', valor: produto.custo, classe: 'c6',
          obrigatorio: 'Digite quanto custou cada um.', ajuda: avisoDeCusto(produto, escolha.custo)
        })}
        ${campoDeFornecedor(produto.fornecedor)}
      </div>
      <div class="campo">
        <span class="campo__rotulo">Pagamento da compra</span>
        ${Componentes.segmentos({ acao: 'pagamento', atual: escolha.pagamento, opcoes: PAGAMENTOS_DA_COMPRA, rotulo: 'Pagamento da compra' })}
        <p class="campo__ajuda">${EXPLICACOES[escolha.pagamento]}</p>
      </div>
      ${escolha.pagamento === 'pago' && formaDaCompra(escolha.forma)}
      ${escolha.pagamento === 'depois' && campo({
        nome: 'vencimento', rotulo: 'Vencimento', tipo: 'data', valor: Datas.somarDias(Datas.hoje(), 30), obrigatorio: 'Escolha a data de vencimento.'
      })}
      <p class="linha linha--entre estoque-total">
        <span>Total da compra</span>
        <span class="numero-grande">${Dinheiro.formatar((escolha.quantidade || 0) * (escolha.custo || 0))}</span>
      </p>
    </div>`;

  /* O erro "valor" vem da base quando a gaveta não tem dinheiro para a compra. */
  function formaDaCompra(atual) {
    const { fiado, ...formas } = Listas.formas;
    return html`
      <div class="campo" data-chave="forma">
        <span class="campo__rotulo">Como você pagou</span>
        ${Componentes.segmentos({ acao: 'forma', atual, opcoes: formas, rotulo: 'Como você pagou' })}
        <p class="campo__erro" data-erro-de="valor" hidden></p>
      </div>`;
  }

  function salvarEntrada(id, { pagamento, forma }, { quantidade, custo, fornecedor, vencimento }) {
    const compra = {
      nao: null,
      pago: { fornecedor, formaPaga: forma },
      depois: { fornecedor, vencimento }
    }[pagamento];
    if (compra && !custo) throw new ErroDeRegra('Digite quanto custou cada um, ou escolha "Não lançar".', 'custo');
    return Operacoes.movimentarEstoque({
      produtoId: id, tipo: 'entrada', quantidade, custo, fornecedor, compra,
      motivo: fornecedor ? `Compra de ${fornecedor}` : 'Compra'
    });
  }

  function avisoDeCusto({ custo, preco }, digitado) {
    if (digitado === null || digitado === custo) return 'O custo do produto passa a ser este.';
    return `O custo do produto passa de ${Dinheiro.formatar(custo)} para este, e a margem fica em ${Numeros.porcentagem(Calculos.margem(preco, digitado))}.`;
  }

  function abrirSaida(id) {
    const { nome, disponivel, reservado } = comContas(Banco.buscar('produtos', id));
    janela({
      titulo: 'Registrar saída',
      conteudo: html`
        <div class="pilha">
          ${cabecaDaJanela(nome, `${Texto.plural(disponivel, 'disponível', 'disponíveis')}${reservado > 0 ? `, fora ${Texto.plural(reservado, 'reservado', 'reservados')} para OS` : ''}`)}
          ${campo({ nome: 'quantidade', rotulo: 'Quantidade', tipo: 'inteiro', obrigatorio: 'Digite quantas unidades saíram.' })}
          ${campo({
            nome: 'motivo', rotulo: 'Motivo', tipo: 'escolha', opcoes: Listas.motivosDeSaida.map(motivo => [motivo, motivo]),
            semEscolha: 'Escolha', obrigatorio: 'Escolha o motivo.'
          })}
          ${campo({ nome: 'detalhe', rotulo: 'O que aconteceu', opcional: true, atributos: { maxlength: 120, placeholder: 'Quebrou ao tirar da caixa' } })}
          <p class="apoio">Para vender, use Nova venda. Aqui é só o que saiu sem virar venda.</p>
        </div>`,
      botao: 'Registrar saída',
      aoEnviar: ({ quantidade, motivo, detalhe }) => {
        if (motivo === 'Outro motivo' && !detalhe) throw new ErroDeRegra('Escreva o que aconteceu, para você lembrar depois.', 'detalhe');
        return Operacoes.movimentarEstoque({ produtoId: id, tipo: 'saida', quantidade, motivo: [motivo, detalhe].filter(Boolean).join(': ') });
      },
      sucesso: ({ saldo }) => `Saída registrada: agora são ${numero(saldo)} no estoque.`
    });
  }

  function abrirAjuste(id) {
    const { nome, estoque, reservado } = comContas(Banco.buscar('produtos', id));
    let contado = null;
    janela({
      titulo: 'Ajustar contagem',
      conteudo: () => html`
        <div class="pilha" data-ao-digitar="contar">
          ${cabecaDaJanela(nome, reservado > 0 && `Conte também as peças separadas para OS (${numero(reservado)}).`)}
          ${campo({ nome: 'quantidade', rotulo: 'Quantos você contou?', tipo: 'inteiro', obrigatorio: 'Digite quantas unidades você contou.' })}
          <dl class="ficha">
            <div><dt>No sistema</dt><dd>${numero(estoque)}</dd></div>
            <div><dt>Diferença</dt><dd><span role="status">${descreverDiferenca(contado, estoque)}</span></dd></div>
          </dl>
          ${campo({ nome: 'motivo', rotulo: 'Motivo', valor: 'Contagem da prateleira', obrigatorio: 'Escreva o motivo do ajuste.', atributos: { maxlength: 120 } })}
        </div>`,
      acoes: { contar: (_, { target }) => { contado = Numeros.lerInteiro(target.form.elements.quantidade.value); } },
      botao: 'Salvar contagem',
      aoEnviar: ({ quantidade, motivo }) => Operacoes.movimentarEstoque({ produtoId: id, tipo: 'ajuste', quantidade, motivo }),
      sucesso: ({ saldo }) => `Contagem salva: agora são ${numero(saldo)} no estoque.`
    });
  }

  function descreverDiferenca(contado, noSistema) {
    if (contado === null) return '—';
    const diferenca = contado - noSistema;
    if (!diferenca) return 'nenhuma';
    return html`<span class="forte">${comSinal(diferenca)}</span> ${diferenca > 0 ? 'a mais na prateleira' : 'a menos na prateleira'}`;
  }

  /* ======================================================================
     8. Excluir e reativar: igual para produto e serviço
     ====================================================================== */
  const NOMES = { produtos: 'produto', servicos: 'serviço' };

  async function excluir(entidade, id, depois) {
    const { nome } = Banco.buscar(entidade, id);
    const tipo = NOMES[entidade];
    const vaiDesativar = Banco.ensaiar(() => Banco.excluir(entidade, id)) === 'desativado';
    const confirmou = await Componentes.confirmar(vaiDesativar
      ? {
        titulo: `Desativar ${nome}?`, botao: `Desativar ${tipo}`,
        texto: `Este ${tipo} já foi usado em venda ou OS. Por isso ele será desativado, e não apagado: sai das listas, e o histórico continua certo. Você pode reativar quando quiser.`
      }
      : {
        titulo: `Excluir ${nome}?`, botao: `Excluir ${tipo}`,
        texto: `Este ${tipo} nunca foi usado em venda nem em OS. Ele será apagado de vez, e não dá para desfazer.`
      });
    if (!confirmou) return;
    const resultado = Banco.excluir(entidade, id);
    depois(resultado);
    Componentes.aviso(`${nome}: ${tipo} ${resultado === 'desativado' ? 'desativado' : 'excluído'}`);
  }

  function reativar(entidade, id) {
    const { nome, codigo } = Banco.buscar(entidade, id);
    /* Passa pela mesma regra do cadastro: outro produto pode ter ficado com o
       código enquanto este estava desativado. */
    if (entidade === 'produtos') Operacoes.salvarProduto({ id, nome, codigo, ativo: true });
    else Operacoes.salvarServico({ id, nome, ativo: true });
    Componentes.aviso(`${nome}: ${NOMES[entidade]} reativado`);
  }

  /* ======================================================================
     9. Ligação com o App
     ====================================================================== */
  const DESENHOS = {
    produtos: desenharProdutos, baixo: desenharBaixo, parados: desenharParados, servicos: desenharServicos, produto: desenharProduto
  };

  /* Depois de ler um código, a próxima leitura entra por cima da anterior. No
     celular, o Enter do teclado fecha o teclado para mostrar o resultado. */
  function lerCodigo(formulario) {
    const caixa = formulario.querySelector('input');
    if (window.matchMedia('(pointer: coarse)').matches) caixa.blur();
    else caixa.select();
  }

  App.registrarSecao('estoque', {
    titulo: id => (parteDe(id) === 'produto' ? 'Produto' : 'Produtos e estoque'),
    entrar: id => {
      naTela = estado[parteDe(id)];
      naTela.pagina = 1;
    },
    desenhar: id => DESENHOS[parteDe(id)](id),
    acoes: {
      'buscar': alvo => { Object.assign(naTela, { busca: alvo.value, pagina: 1 }); },
      'ler-codigo': lerCodigo,
      'filtrar': alvo => { Object.assign(naTela, { filtros: { ...naTela.filtros, [alvo.name]: alvo.value }, pagina: 1 }); },
      'limpar-filtros': () => { Object.assign(naTela, { filtros: {}, pagina: 1 }); },
      'limpar-tudo': () => { Object.assign(naTela, { busca: '', filtros: {}, pagina: 1 }); },
      'ordenar': alvo => { Object.assign(naTela, { ordem: Componentes.proximaOrdem(naTela.ordem, alvo), pagina: 1 }); },
      'pagina': alvo => { naTela.pagina = Number(alvo.dataset.pagina); },
      'cadastrar': () => abrirCadastro(),
      'editar': alvo => abrirCadastro(alvo.dataset.id),
      'entrada': alvo => abrirEntrada(alvo.dataset.id),
      'saida': alvo => abrirSaida(alvo.dataset.id),
      'ajuste': alvo => abrirAjuste(alvo.dataset.id),
      'excluir': alvo => excluir('produtos', alvo.dataset.id, resultado => { if (resultado === 'excluido') App.irPara('estoque'); }),
      'reativar': alvo => reativar('produtos', alvo.dataset.id),
      'cadastrar-servico': () => abrirServico(),
      'editar-servico': alvo => abrirServico(alvo.dataset.id)
    }
  });
})();
