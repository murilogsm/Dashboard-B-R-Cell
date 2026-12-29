/* ==========================================================================
   Documentos, mensagens, busca geral e alertas: versão simples.
   A seção "documentos" troca estas funções pelas completas, com os mesmos
   nomes. Assim as outras seções podem usá-las sem esperar por ela.
   ========================================================================== */
const Documentos = (() => {

  /* conteudo: HTML pronto · formato: "80mm" (bobina) ou "a4" · nome: o que o
     navegador sugere para o arquivo, se a pessoa escolher "Salvar como PDF".
     O documento vai para uma área que só existe no papel (veja base.css). */
  function imprimir(conteudo, { formato = 'a4', nome = document.title } = {}) {
    const area = document.getElementById('area-impressao');
    area.className = `papel papel--${formato}`;
    area.innerHTML = paraHtml(conteudo);
    const tamanho = formato === '80mm' ? `80mm ${alturaEmMilimetros(area)}mm` : 'A4';
    document.getElementById('tamanho-da-pagina').textContent =
      `@page { size: ${tamanho}; margin: ${formato === '80mm' ? '0' : '14mm'}; }`;
    document.body.classList.add('imprimindo');
    /* No celular, print() devolve o controle antes de o papel sair. */
    const tituloDaPagina = document.title;
    document.title = nome;
    window.addEventListener('afterprint', () => {
      document.body.classList.remove('imprimindo');
      document.title = tituloDaPagina;
    }, { once: true });
    window.print();
  }

  /* A bobina não tem altura fixa: medimos o comprovante para não sobrar papel. */
  function alturaEmMilimetros(area) {
    area.classList.add('papel--medindo');
    const altura = Math.ceil(area.getBoundingClientRect().height / 96 * 25.4) + 4;
    area.classList.remove('papel--medindo');
    return Math.max(altura, 60);
  }

  function comprovante(vendaId) {
    const venda = Banco.buscar('vendas', vendaId);
    const documento = html`
      <h1>${Calculos.configuracoes().nomeLoja}</h1>
      <p>Venda ${venda.numero}, ${Datas.completa(venda.data)}</p>
      ${Calculos.itensDaVenda(vendaId).map(item => html`<p>${item.quantidade} × ${item.nome}: ${Dinheiro.formatar(item.total)}</p>`)}
      <p><b>Total: ${Dinheiro.formatar(venda.total)}</b></p>`;
    mostrar(`Comprovante da venda ${venda.numero}`, documento, '80mm');
  }

  function ordem(ordemId) {
    const os = Banco.buscar('ordens', ordemId);
    const documento = html`
      <h1>${Calculos.configuracoes().nomeLoja}</h1>
      <h2>OS ${os.numero}</h2>
      <p>${Banco.nome('clientes', os.clienteId)}</p>
      <p>${os.marca} ${os.modelo}: ${os.defeito}</p>
      <p>Prazo: ${Datas.formatar(os.prazo)}</p>`;
    mostrar(`OS ${os.numero}`, documento, 'a4');
  }

  function mostrar(titulo, documento, formato) {
    Componentes.janela({
      titulo, conteudo: documento,
      rodape: html`<button type="button" class="botao botao--principal" data-acao="imprimir">${Componentes.icone('imprimir')}Imprimir</button>`,
      acoes: { imprimir: () => imprimir(documento, { formato }) }
    });
  }

  return { comprovante, ordem, imprimir };
})();

const Mensagens = (() => {
  /* pedido: { tipo, clienteId, vendaId, ordemId, contaId }
     tipo: um status de OS, "comprovante", "cobranca" ou "aniversario". */
  function abrir(pedido) {
    const { telefone, texto } = montar(pedido);
    Componentes.janela({
      titulo: 'Mensagem de WhatsApp',
      conteudo: html`
        <div class="pilha">
          ${Componentes.campo({ nome: 'telefone', rotulo: 'Número', tipo: 'telefone', valor: telefone, obrigatorio: 'Digite o número com DDD.' })}
          ${Componentes.campo({ nome: 'texto', rotulo: 'Mensagem', tipo: 'texto-longo', valor: texto, atributos: { rows: 8 } })}
        </div>`,
      botao: 'Abrir no WhatsApp',
      aoEnviar: dados => {
        window.open(`https://wa.me/55${dados.telefone}?text=${encodeURIComponent(dados.texto)}`, '_blank', 'noopener');
      }
    });
  }

  function montar({ tipo, clienteId, vendaId, ordemId, contaId }) {
    const config = Calculos.configuracoes();
    const [venda, os, conta] = [['vendas', vendaId], ['ordens', ordemId], ['contas', contaId]].map(([tabela, id]) => id && Banco.buscar(tabela, id));
    const cliente = Banco.buscar('clientes', clienteId || (os || venda || conta)?.clienteId);
    const palavras = {
      cliente: Texto.primeiroNome(cliente?.nome), loja: config.nomeLoja, endereco: config.endereco,
      aparelho: os?.modelo, numero: (os || venda)?.numero, prazo: Datas.formatar(os?.prazo),
      valor: Dinheiro.formatar(os ? Calculos.ordem(os).aPagar : venda ? venda.total : conta && Calculos.conta(conta).aberto),
      garantia: os && Datas.formatar(Calculos.ordem(os).garantiaAte), data: Datas.formatar(venda?.data), vencimento: Datas.formatar(conta?.vencimento),
      itens: venda && Calculos.itensDaVenda(vendaId).map(i => `${i.quantidade} × ${i.nome}`).join('\n'),
      pagamento: venda && Calculos.pagamentosDaVenda(vendaId).map(p => Listas.formas[p.forma]).join(', ')
    };
    const texto = (config.mensagens[tipo] || '').replace(/\{(\w+)\}/g, (_, palavra) => palavras[palavra] ?? '');
    return { telefone: cliente?.whatsapp || '', texto };
  }

  return { abrir, montar };
})();

const Busca = {
  abrir() {
    const opcao = (secao, id, titulo, detalhe) => ({ id, secao, titulo, detalhe });
    Componentes.janela({
      titulo: 'Buscar',
      conteudo: Componentes.buscador({
        id: 'busca-geral', rotulo: 'Cliente, produto, OS ou IMEI', placeholder: 'Digite para buscar', autofocus: true,
        buscar: texto => [
          ...Calculos.procurarClientes(texto, 4).map(c => opcao('clientes', c.id, c.nome, 'Cliente')),
          ...Calculos.procurarItens(texto, { servicos: false, limite: 4 }).map(p => opcao('estoque', p.id, p.nome, 'Produto')),
          ...Banco.listar('ordens', os => Texto.contem(`${os.numero} ${os.modelo} ${os.imei}`, texto)).slice(0, 4)
            .map(os => opcao('ordens', os.id, `OS ${os.numero}`, os.modelo))
        ],
        aoEscolher: escolhida => escolhida && App.irPara(escolhida.secao, escolhida.id)
      })
    });
  }
};

const Alertas = {
  abrir() {
    const lista = Calculos.alertas();
    Componentes.janela({
      titulo: 'Precisa de atenção',
      conteudo: lista.length
        ? html`<ul class="lista">${lista.map(alerta => html`
            <li><a class="lista__texto" href="${App.endereco(alerta.secao, alerta.registroId)}"><span>${alerta.titulo}</span><span class="apoio">${alerta.detalhe}</span></a></li>`)}</ul>`
        : Componentes.vazio({ icone: 'certo', titulo: 'Tudo em dia', texto: 'Nada precisa da sua atenção agora.' })
    });
  }
};
