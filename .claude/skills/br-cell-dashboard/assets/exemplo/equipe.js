/* ==========================================================================
   Seção de exemplo: Equipe
   Siga esta estrutura na sua seção. Ela mostra, do jeito mais curto, o que
   quase toda tela precisa: período, números, gráfico, busca e filtros, tabela
   com ordem e páginas, janela de cadastro, confirmação e tela de detalhe.
   ========================================================================== */
(() => {
  const { campo, icone } = Componentes;

  /* Estado: só o que a pessoa escolheu nesta tela. Os dados não ficam aqui.
     Eles são lidos de novo a cada desenho, e por isso nunca ficam velhos. */
  const estado = {};
  const comecarDoZero = () => Object.assign(estado, { busca: '', filtros: {}, ordem: { campo: 'faturamento', sentido: 'desce' }, pagina: 1 });

  /* ----------------------------------------------------------------------
     Lista
     ---------------------------------------------------------------------- */

  /* A ação principal fica na primeira linha, com o período ou as abas. A busca
     e os filtros ficam juntos da lista que eles mudam. */
  function desenharLista() {
    const periodo = App.periodo();
    return html`
      <div class="pilha pilha--g">
        <div class="barra">
          ${Componentes.seletorPeriodo()}
          <div class="barra__fim">
            <button type="button" class="botao botao--principal" data-acao="cadastrar">${icone('mais')}Cadastrar pessoa</button>
          </div>
        </div>
        ${numeros(periodo)}
        <div class="painel">${graficoPorVendedor(periodo)}</div>
        <div class="barra">
          ${Componentes.busca({ rotulo: 'Buscar por nome', valor: estado.busca })}
          ${Componentes.filtros({
            valores: estado.filtros,
            campos: [{ nome: 'funcao', rotulo: 'Função', todos: 'Todas as funções', opcoes: Listas.funcoes }]
          })}
        </div>
        ${tabelaDaEquipe(periodo)}
      </div>`;
  }

  /* Um número em dourado por tela. Os outros ficam na faixa, mais discretos. */
  function numeros(periodo) {
    const { atual, variacao, periodoAnterior } = Calculos.comparar(periodo);
    const item = (rotulo, valor, mudanca) => html`
      <div class="faixa__item">
        <span class="faixa__rotulo">${rotulo}</span>
        <span class="faixa__valor">${valor}</span>
        ${Componentes.variacao(mudanca)}
      </div>`;
    return html`
      <section class="pilha" aria-label="Resumo do período">
        <div class="pilha pilha--p">
          <p class="apoio">Vendido pela equipe</p>
          <p class="numero-chave">${Dinheiro.formatar(atual.faturamento)}</p>
          <p class="linha">${Componentes.variacao(variacao.faturamento)}
            <span class="apoio">comparado com ${Calculos.descreverPeriodo(periodoAnterior)}</span></p>
        </div>
        <div class="faixa">
          ${item('Vendas', Numeros.inteiro(atual.vendas), variacao.vendas)}
          ${item('Ticket médio', Dinheiro.formatar(atual.ticket), variacao.ticket)}
          ${item('Serviços', Dinheiro.formatar(atual.servicos), variacao.servicos)}
        </div>
      </section>`;
  }

  function graficoPorVendedor(periodo) {
    const grupos = Calculos.agrupar(periodo, 'vendedor');
    return Componentes.grafico({
      id: 'equipe-vendedores', titulo: 'Faturamento por vendedor', tipo: 'deitado', nomeDaColuna: 'Vendedor',
      rotulos: grupos.map(grupo => grupo.rotulo),
      series: [
        { nome: 'Faturamento', valores: grupos.map(grupo => grupo.faturamento) },
        { nome: 'Lucro', valores: grupos.map(grupo => grupo.lucro), destaque: true }
      ]
    });
  }

  function tabelaDaEquipe(periodo) {
    const pessoas = listarPessoas(periodo);
    const paginas = Componentes.paginar(Componentes.ordenar(pessoas, estado.ordem), estado.pagina, 10);
    return html`
      <section class="painel painel--justo">
        <div class="painel__cabeca"><h2 class="titulo">Pessoas</h2></div>
        ${Componentes.tabela({
          titulo: 'Pessoas da equipe', ordem: estado.ordem, linhas: paginas.itens,
          endereco: pessoa => App.endereco('equipe', pessoa.id),
          colunas: [
            { titulo: 'Nome', valor: p => p.nome, principal: true, ordenar: 'nome' },
            { titulo: 'Função', valor: p => Listas.funcoes[p.funcao] },
            { titulo: 'Vendas', valor: p => Numeros.inteiro(p.vendas), direita: true, ordenar: 'vendas', some: true },
            { titulo: 'Faturamento', valor: p => Dinheiro.formatar(p.faturamento), direita: true, ordenar: 'faturamento' }
          ],
          vazio: { icone: 'pessoas', titulo: 'Ninguém encontrado', texto: 'Mude a busca ou os filtros, ou cadastre a pessoa.' }
        })}
        ${Componentes.paginacao(paginas)}
      </section>`;
  }

  /* Junta o cadastro com os números. As contas vêm sempre de Calculos. */
  const listarPessoas = periodo => Banco
    .listar('equipe', p => p.ativo && Texto.contem(p.nome, estado.busca) && [undefined, '', p.funcao].includes(estado.filtros.funcao))
    .map(p => ({ ...p, ...Calculos.resumo({ ...periodo, vendedorId: p.id }), id: p.id }));

  /* ----------------------------------------------------------------------
     Detalhe: #/equipe/ID
     ---------------------------------------------------------------------- */
  function desenharPessoa(id) {
    const pessoa = Banco.buscar('equipe', id);
    if (!pessoa) return naoEncontrada();
    const vendas = Banco.listar('vendas', { vendedorId: id, status: 'concluida' }).reverse().slice(0, 10);
    return html`
      <div class="pilha pilha--g">
        ${Componentes.voltar(App.endereco('equipe'), 'Equipe')}
        <section class="painel">
          <div class="painel__cabeca">
            <h2 class="titulo equipe-nome">${pessoa.nome}</h2>
            <div class="linha">
              <button type="button" class="botao" data-acao="editar" data-id="${id}">${icone('editar')}Editar</button>
              <button type="button" class="botao botao--discreto negativo" data-acao="desativar" data-id="${id}">${icone('lixeira')}Excluir</button>
            </div>
          </div>
          <dl class="ficha">
            <div><dt>Função</dt><dd>${Listas.funcoes[pessoa.funcao]}</dd></div>
            <div><dt>Comissão de vendas</dt><dd>${comissaoDe(pessoa)}</dd></div>
          </dl>
        </section>
        <section class="painel painel--justo">
          <div class="painel__cabeca"><h2 class="titulo">Últimas vendas</h2></div>
          ${Componentes.tabela({
            titulo: 'Últimas vendas', linhas: vendas, endereco: venda => App.endereco('historico', venda.id),
            colunas: [
              { titulo: 'Venda', valor: v => `Venda ${v.numero}`, principal: true },
              { titulo: 'Data', valor: v => Datas.completa(v.data) },
              { titulo: 'Total', valor: v => Dinheiro.formatar(v.total), direita: true }
            ],
            vazio: { icone: 'recibo', titulo: 'Nenhuma venda ainda', texto: 'As vendas desta pessoa aparecem aqui.' }
          })}
        </section>
      </div>`;
  }

  const comissaoDe = pessoa => (pessoa.comissaoVendedor === null
    ? `${Numeros.taxa(Calculos.configuracoes().comissaoVendedor)}, padrão da loja`
    : Numeros.taxa(pessoa.comissaoVendedor));

  const naoEncontrada = () => Componentes.vazio({
    icone: 'pessoa', titulo: 'Pessoa não encontrada', texto: 'O cadastro pode ter sido apagado.',
    botao: { texto: 'Ver a equipe', endereco: App.endereco('equipe') }
  });

  /* ----------------------------------------------------------------------
     Cadastro: uma janela só, para criar e editar
     ---------------------------------------------------------------------- */
  function abrirCadastro(id = null) {
    const atual = id ? Banco.buscar('equipe', id) : null;
    Componentes.janela({
      titulo: atual ? 'Editar pessoa' : 'Cadastrar pessoa',
      conteudo: html`
        <div class="campos">
          ${campo({ nome: 'nome', rotulo: 'Nome', valor: atual?.nome, obrigatorio: 'Digite o nome da pessoa.' })}
          ${campo({ nome: 'funcao', rotulo: 'Função', tipo: 'escolha', valor: atual?.funcao, opcoes: Listas.funcoes, classe: 'c6' })}
          ${campo({
            nome: 'comissaoVendedor', rotulo: 'Comissão de vendas', tipo: 'taxa', valor: atual?.comissaoVendedor, opcional: true, classe: 'c6',
            ajuda: `Se ficar vazio, usa ${Numeros.taxa(Calculos.configuracoes().comissaoVendedor)}.`
          })}
        </div>`,
      botao: 'Salvar pessoa',
      /* dados já vem lido: { nome: 'Ana', funcao: 'vendedor', comissaoVendedor: 350 } */
      aoEnviar: dados => Operacoes.salvarMembro({ ...dados, ...(id && { id }) }),
      sucesso: pessoa => `${pessoa.nome}: cadastro salvo`
    });
  }

  async function desativar(alvo) {
    const { id, nome } = Banco.buscar('equipe', alvo.dataset.id);
    const confirmou = await Componentes.confirmar({
      titulo: `Excluir ${nome}?`, texto: 'Se a pessoa já fez vendas, o nome continua nos registros antigos.', botao: 'Excluir'
    });
    if (!confirmou) return;
    Banco.excluir('equipe', id);
    App.irPara('equipe');
    Componentes.aviso(`${nome}: cadastro excluído`);
  }

  /* ---------------------------------------------------------------------- */
  comecarDoZero();
  App.registrarSecao('equipe', {
    titulo: id => (id ? 'Pessoa da equipe' : 'Equipe'),
    entrar: (id, { busca }) => { if (busca !== undefined) estado.busca = busca; },
    desenhar: id => (id ? desenharPessoa(id) : desenharLista()),
    acoes: {
      cadastrar: () => abrirCadastro(),
      editar: alvo => abrirCadastro(alvo.dataset.id),
      desativar,
      buscar: alvo => Object.assign(estado, { busca: alvo.value, pagina: 1 }),
      filtrar: alvo => Object.assign(estado, { filtros: { ...estado.filtros, [alvo.name]: alvo.value }, pagina: 1 }),
      'limpar-filtros': () => Object.assign(estado, { filtros: {}, pagina: 1 }),
      ordenar: alvo => { estado.ordem = Componentes.proximaOrdem(estado.ordem, alvo); },
      pagina: alvo => { estado.pagina = Number(alvo.dataset.pagina); }
    }
  });
})();
