/* ==========================================================================
   Documentos: comprovante, OS impressa, mensagens de WhatsApp, busca geral e
   central de alertas.
   Esta seção não tem tela própria. Ela troca as versões simples de
   js/documentos.js pelas completas, com os mesmos nomes, e por isso as outras
   seções não precisam saber qual das duas está em uso.

   1. Peças do papel     3. OS impressa     5. Busca geral
   2. Comprovante        4. Mensagens       6. Central de alertas
   ========================================================================== */
(() => {
  const { icone, campo, janela } = Componentes;

  /* Os ids chegam de outras telas. Se o registro sumiu (apagado em outra aba),
     a pessoa lê o motivo, e não "Algo deu errado". */
  function exigir(entidade, id, oQue) {
    const registro = Banco.buscar(entidade, id);
    if (!registro) throw new ErroDeRegra(`Não encontrei ${oQue}. Atualize a página e tente de novo.`);
    return registro;
  }

  /* ======================================================================
     1. Peças do papel
     O mesmo HTML serve para a folha A4, a bobina e a prévia no celular. Quem
     muda a arrumação é o CSS, pela largura do papel.
     ====================================================================== */

  /* identificacao: o que diz qual documento é este (número e data). */
  function cabecalho(identificacao) {
    const { nomeLoja, logo, documento, endereco, whatsapp } = Calculos.configuracoes();
    return html`
      <header class="documentos-topo">
        <div class="documentos-loja">
          ${logo ? html`<img class="documentos-logo" src="${logo}" alt="${nomeLoja}">` : html`<h1>${nomeLoja}</h1>`}
          ${documento && html`<p>${documento}</p>`}
          ${endereco && html`<p>${endereco}</p>`}
          ${whatsapp && html`<p>WhatsApp ${Texto.telefone(whatsapp)}</p>`}
        </div>
        ${identificacao}
      </header>`;
  }

  const faixaDeCancelada = data => html`
    <p class="documentos-cancelada"><strong>CANCELADA</strong>${data && html` <span>em ${Datas.completa(data)}</span>`}</p>`;

  /* pares: [['Cliente', 'Maria'], …]. Quem não tem valor não ocupa papel. */
  const dados = (pares, classe = '') => html`
    <dl class="documentos-dados ${classe}">
      ${pares.filter(([, valor]) => valor).map(([rotulo, valor]) => html`<div><dt>${rotulo}</dt><dd>${valor}</dd></div>`)}
    </dl>`;

  /* linhas: [{ nome, quantidade, preco, desconto, total }] */
  function tabelaDeItens(linhas) {
    const temDesconto = linhas.some(linha => linha.desconto > 0);
    return html`
      <table class="documentos-itens">
        <thead><tr>
          <th>Item</th><th class="direita">Qtd.</th><th class="direita">Preço</th>
          ${temDesconto && html`<th class="direita">Desconto</th>`}<th class="direita">Total</th>
        </tr></thead>
        <tbody>${linhas.map(({ nome, quantidade, preco, desconto, total }) => html`
          <tr>
            <td class="documentos-itens__nome">${nome}</td>
            <td class="direita documentos-itens__quantidade">${quantidade}</td>
            <td class="direita documentos-itens__preco">${Dinheiro.formatar(preco)}</td>
            ${temDesconto && html`<td class="direita documentos-itens__desconto">${desconto > 0 && `− ${Dinheiro.formatar(desconto)}`}</td>`}
            <td class="direita documentos-itens__total">${Dinheiro.formatar(total)}</td>
          </tr>`)}</tbody>
      </table>`;
  }

  /* linhas: [{ nome, valor, detalhe, forte }]. "valor" já vem como texto. */
  const somas = linhas => html`
    <dl class="documentos-somas">
      ${linhas.filter(Boolean).map(({ nome, valor, detalhe, forte }) => html`
        <div class="${forte && 'documentos-somas__forte'}">
          <dt>${nome}${detalhe && html`<span class="documentos-somas__detalhe">${detalhe}</span>`}</dt><dd>${valor}</dd>
        </div>`)}
    </dl>`;

  /* ----------------------------------------------------------------------
     Janela com a prévia
     documento e formato são funções: rodam de novo a cada pintura e na hora de
     imprimir, e por isso o papel nunca sai com um dado velho.
     nome: como o arquivo se chama quando vira PDF.
     ---------------------------------------------------------------------- */
  function mostrarPrevia({ titulo, nome, documento, formato, antes = () => '', acoes = {} }) {
    janela({
      titulo, largura: 'larga',
      conteudo: () => html`
        ${notaDoQueFalta()}
        <div class="documentos-previa" role="region" aria-label="Prévia do documento" tabindex="0">
          <div class="papel papel--${formato()}">${documento()}</div>
        </div>`,
      rodape: () => html`
        ${antes()}
        <button type="button" class="botao botao--principal" data-acao="imprimir" autofocus>${icone('imprimir')}Imprimir</button>`,
      acoes: { ...acoes, imprimir: () => Documentos.imprimir(documento(), { formato: formato(), nome }) }
    });
  }

  /* Sem isto, o dono procuraria o endereço no papel sem saber por que faltou. */
  function notaDoQueFalta() {
    const { endereco, whatsapp } = Calculos.configuracoes();
    const faltam = [!endereco && 'o endereço', !whatsapp && 'o WhatsApp'].filter(Boolean);
    return faltam.length > 0 && html`
      <div class="documentos-nota">${Componentes.nota(html`
        <p>${Texto.maiuscula(faltam.join(' e '))} da loja ainda não ${faltam.length > 1 ? 'foram preenchidos e não saem' : 'foi preenchido e não sai'} no papel.</p>
        <a class="link" href="${App.endereco('configuracoes', 'loja')}">Preencher em Configurações</a>`)}</div>`;
  }

  /* ======================================================================
     2. Comprovante de venda
     ====================================================================== */
  const FORMATOS = { '80mm': 'Bobina 80 mm', a4: 'Folha A4' };

  function formatoEscolhido() {
    const guardado = Banco.lerPreferencia('documentos-formato', '80mm');
    return FORMATOS[guardado] ? guardado : '80mm';
  }

  function comprovante(vendaId) {
    const { numero } = exigir('vendas', vendaId, 'esta venda');
    mostrarPrevia({
      titulo: `Comprovante da venda ${numero}`,
      nome: `Venda ${numero}`,
      documento: () => papelDaVenda(Banco.buscar('vendas', vendaId)),
      formato: formatoEscolhido,
      antes: () => html`
        <div class="a-esquerda documentos-formato">
          ${Componentes.segmentos({ acao: 'formato', atual: formatoEscolhido(), opcoes: FORMATOS, rotulo: 'Papel' })}
        </div>
        <button type="button" class="botao" data-acao="enviar">${icone('mensagem')}Enviar no WhatsApp</button>`,
      acoes: {
        formato: alvo => { Banco.guardarPreferencia('documentos-formato', alvo.dataset.valor); },
        enviar: () => Mensagens.abrir({ tipo: 'comprovante', vendaId })
      }
    });
  }

  function papelDaVenda(venda) {
    const os = venda.ordemId && Banco.buscar('ordens', venda.ordemId);
    return html`
      <article class="documentos-folha">
        ${cabecalho(html`
          <div class="documentos-venda"><h2>Venda ${venda.numero}</h2><p>${Datas.completa(venda.data)}</p></div>`)}
        ${venda.status === 'cancelada' && faixaDeCancelada(venda.canceladaEm)}
        ${dados([
          ['Cliente', Banco.nome('clientes', venda.clienteId, '')],
          ['Vendedor', Banco.nome('equipe', venda.vendedorId, '')],
          ['Conserto', os && `OS ${os.numero}, ${os.modelo}`]
        ])}
        ${tabelaDeItens(Calculos.itensDaVenda(venda.id).map(linhaDoItem))}
        ${somas([...totaisDaVenda(venda), ...pagamentosNoPapel(venda, os)])}
        ${garantiaDaVenda(venda, os)}
        <p class="documentos-rodape">Este comprovante não é documento fiscal.</p>
      </article>`;
  }

  /* O total da linha ainda não tem a parte que coube a ela do desconto da
     venda. Assim as linhas somam o subtotal, e o desconto aparece uma vez só. */
  const linhaDoItem = ({ nome, quantidade, preco, desconto, total, descontoRateado }) =>
    ({ nome, quantidade, preco, desconto, total: total + descontoRateado });

  const totaisDaVenda = ({ subtotal, desconto, total }) => [
    desconto > 0 && { nome: 'Subtotal', valor: Dinheiro.formatar(subtotal) },
    desconto > 0 && { nome: 'Desconto', valor: `− ${Dinheiro.formatar(desconto)}` },
    { nome: 'Total', valor: Dinheiro.formatar(total), forte: true }
  ];

  function pagamentosNoPapel(venda, os) {
    const pagamentos = Calculos.pagamentosDaVenda(venda.id);
    const linhas = pagamentos.map(pagamento => {
      const nome = nomeDoPagamento(pagamento);
      return { nome, valor: Dinheiro.formatar(pagamento.valor), detalhe: Texto.maiuscula(detalheDoPagamento(pagamento)) };
    });
    if (!venda.total) return [{ nome: 'Pagamento', valor: 'Sem cobrança' }];
    if (venda.status !== 'cancelada') return linhas;

    /* Ao cancelar, o sinal volta a ser só da OS. Sem dizer isto, os pagamentos
       não somariam o total da venda. */
    const sinal = venda.total - Calculos.somar(pagamentos.map(p => p.valor));
    return [
      sinal > 0 && { nome: `Sinal da OS ${os?.numero}`, valor: Dinheiro.formatar(sinal), detalhe: 'Voltou para a OS' },
      ...linhas,
      ...Calculos.devolucoesDaVenda(venda.id).map(devolucao => ({
        nome: `Devolvido (${Componentes.nomeDaForma(devolucao)})`, valor: Dinheiro.formatar(devolucao.valor),
        detalhe: `Em ${Datas.formatar(devolucao.data)}`
      }))
    ];
  }

  function nomeDoPagamento(pagamento) {
    const forma = Componentes.nomeDaForma(pagamento);
    return pagamento.tipo === 'sinal' ? `Sinal abatido (${forma})` : forma;
  }

  function detalheDoPagamento({ tipo, forma, data, recebido, troco, contaId }) {
    if (tipo === 'sinal') return `pago em ${Datas.formatar(data)}`;
    if (forma === 'fiado') return situacaoDoFiado(contaId);
    return troco > 0 ? `recebido ${Dinheiro.formatar(recebido)}, troco ${Dinheiro.formatar(troco)}` : '';
  }

  /* O comprovante pode ser impresso de novo depois de o cliente pagar uma parte. */
  function situacaoDoFiado(contaId) {
    const conta = Banco.buscar('contas', contaId);
    if (!conta || conta.status === 'cancelada') return '';
    if (conta.status === 'paga') return `pago em ${Datas.formatar(conta.quitadaEm)}`;
    const vence = `vence em ${Datas.formatar(conta.vencimento)}`;
    if (!conta.valorPago) return vence;
    return `${vence}, já pagou ${Dinheiro.formatar(conta.valorPago)} e falta ${Dinheiro.formatar(Calculos.conta(conta).aberto)}`;
  }

  /* Só a venda que entregou a OS dá garantia. Uma cancelada não dá, mesmo que a
     OS tenha sido entregue de novo em outra venda. */
  function garantiaDaVenda(venda, os) {
    if (os?.vendaId !== venda.id || !os.garantiaDias) return '';
    const { garantiaAte } = Calculos.ordem(os);
    return html`
      <p class="documentos-garantia">Garantia de ${Texto.plural(os.garantiaDias, 'dia', 'dias')} para o conserto da OS ${os.numero}, até <b>${Datas.formatar(garantiaAte)}</b>.</p>`;
  }

  /* ======================================================================
     3. OS impressa
     ====================================================================== */
  function ordem(ordemId) {
    const { numero, clienteId } = exigir('ordens', ordemId, 'esta OS');
    const nome = [`OS ${numero}`, Banco.nome('clientes', clienteId, '')].filter(Boolean).join(' - ');
    const documento = () => papelDaOrdem(Banco.buscar('ordens', ordemId));
    mostrarPrevia({
      titulo: `Impressão da OS ${numero}`, nome, documento,
      formato: () => 'a4',
      antes: () => html`<button type="button" class="botao" data-acao="salvar-pdf">${icone('baixar')}Salvar em PDF</button>`,
      acoes: {
        'salvar-pdf': async () => {
          const arquivo = await Pdf.salvar(documento(), nome);
          Componentes.aviso(`PDF salvo nos downloads: ${arquivo}`);
        }
      }
    });
  }

  function papelDaOrdem(os) {
    const cliente = Banco.buscar('clientes', os.clienteId);
    return html`
      <article class="documentos-folha">
        ${cabecalho(etiquetaDaOrdem(os.numero))}
        ${os.status === 'cancelado' && faixaDeCancelada(os.historico.at(-1)?.data)}
        ${retornoEmGarantia(os)}
        ${dados([
          ['Entrada', Datas.completa(os.data)],
          ['Prazo', Datas.formatar(os.prazo)],
          ['Técnico', Banco.nome('equipe', os.tecnicoId, 'A definir')],
          ['Entregue em', os.entregueEm && Datas.formatar(os.entregueEm)]
        ])}
        ${dados([
          ['Cliente', cliente?.nome || 'Não informado'],
          ['Telefone', Texto.telefone(cliente?.whatsapp) || 'Não informado'],
          ['Aparelho', `${os.marca} ${os.modelo}`.trim()],
          ['IMEI', os.imei || 'Não informado']
        ])}
        ${dados([
          ['Defeito informado', os.defeito],
          ['Acessórios deixados', os.acessorios || 'Não informado']
        ], 'documentos-dados--textos')}
        ${checklistNoPapel(os.checklist)}
        ${valoresDaOrdem(os)}
        ${termoDeGarantia(os)}
        ${assinaturas(cliente?.nome)}
      </article>`;
  }

  /* O contorno da etiqueta da bancada. É desenhado com linhas, e não com fundo,
     porque o navegador imprime sem as cores de fundo. */
  const etiquetaDaOrdem = numero => html`
    <div class="documentos-etiqueta">
      <svg viewBox="0 0 64 24" aria-hidden="true"><path d="M5.5.5h58v23h-58L.5 17V7z"/><circle cx="7" cy="12" r="2"/></svg>
      <h2>Ordem de serviço</h2>
      <p class="documentos-etiqueta__numero">${numero}</p>
    </div>`;

  function retornoEmGarantia(os) {
    const original = os.garantiaDeId && Banco.buscar('ordens', os.garantiaDeId);
    return original && html`
      <p class="documentos-retorno"><b>Retorno em garantia da OS ${original.numero}</b>${original.entregueEm && `, entregue em ${Datas.formatar(original.entregueEm)}`}.</p>`;
  }

  /* Cada resposta tem desenho e texto, para ser lida em uma cópia em preto e
     branco. O que ninguém marcou sai como não testado. */
  const DESENHOS = { ok: 'certo', defeito: 'fechar', 'nao-testado': 'menos' };

  function checklistNoPapel(respostas) {
    return html`
      <section>
        <h2>Como o aparelho chegou</h2>
        <ul class="documentos-checklist">
          ${Object.entries(Listas.checklist).map(([chave, texto]) => {
            const resposta = DESENHOS[respostas[chave]] ? respostas[chave] : 'nao-testado';
            return html`
              <li class="documentos-checklist__${resposta}">
                <span class="documentos-checklist__caixa">${icone(DESENHOS[resposta])}</span>
                <span>${texto}: <span class="documentos-checklist__resposta">${Listas.respostasChecklist[resposta].toLowerCase()}</span></span>
              </li>`;
          })}
        </ul>
      </section>`;
  }

  const linhasDaOrdem = os => [
    ...os.pecas.map(({ nome, quantidade, preco }) => ({ nome, quantidade, preco, total: preco * quantidade })),
    ...os.servicos.map(({ nome, preco }) => ({ nome, quantidade: 1, preco, total: preco }))
  ];

  function valoresDaOrdem(os) {
    const linhas = linhasDaOrdem(os);
    return html`
      <section>
        <h2>Peças e serviços</h2>
        ${linhas.length ? tabelaDeItens(linhas) : html`<p>O orçamento ainda não foi feito.</p>`}
      </section>
      <div class="documentos-fecho">
        ${linhas.length > 0 && somas(totaisDaOrdem(os))}
        ${os.observacoes && html`<section><h2>Observações</h2><p class="documentos-texto">${os.observacoes}</p></section>`}
      </div>`;
  }

  function totaisDaOrdem(os) {
    const { pecas, maoDeObra, total, aPagar } = Calculos.ordem(os);
    const linhas = [
      os.desconto > 0 && { nome: 'Subtotal', valor: Dinheiro.formatar(pecas + maoDeObra) },
      os.desconto > 0 && { nome: 'Desconto', valor: `− ${Dinheiro.formatar(os.desconto)}` },
      { nome: 'Total', valor: Dinheiro.formatar(total), forte: true }
    ];
    if (os.status === 'cancelado') return linhas;
    const sinais = Calculos.sinaisDaOrdem(os.id).map(sinal => ({
      nome: `Sinal em ${Datas.formatar(sinal.data)} (${Componentes.nomeDaForma(sinal)})`, valor: `− ${Dinheiro.formatar(sinal.valor)}`
    }));
    /* Depois da entrega não falta mais nada: o resto foi acertado na venda. */
    const resto = os.status === 'entregue'
      ? { nome: `Acertado na entrega (venda ${Banco.buscar('vendas', os.vendaId)?.numero})` }
      : { nome: 'Falta pagar', forte: true };
    return [...linhas, ...sinais, { ...resto, valor: Dinheiro.formatar(aPagar) }];
  }

  function termoDeGarantia(os) {
    const { termoGarantia } = Calculos.configuracoes();
    const { garantiaAte } = Calculos.ordem(os);
    const semGarantia = !os.garantiaDias || os.status === 'cancelado';
    return !semGarantia && termoGarantia && html`
      <section class="documentos-termo">
        <h2>Termo de garantia: ${Texto.plural(os.garantiaDias, 'dia', 'dias')}${garantiaAte && `, até ${Datas.formatar(garantiaAte)}`}</h2>
        <p class="documentos-texto">${termoGarantia.replaceAll('{dias}', os.garantiaDias)}</p>
      </section>`;
  }

  function assinaturas(nomeDoCliente) {
    const assinatura = (quem, nome) => html`
      <div class="documentos-assinatura"><p><b>${quem}</b>${nome && `: ${nome}`}</p><p>Data: ____ / ____ / ________</p></div>`;
    return html`
      <div class="documentos-assinaturas">
        ${assinatura('Cliente', nomeDoCliente)}
        ${assinatura('Loja', Calculos.configuracoes().nomeLoja)}
      </div>`;
  }

  /* ======================================================================
     4. Mensagens de WhatsApp
     ====================================================================== */
  const PALAVRA = /\{([^{}\n]*)\}/g;
  const VAZIA = '{}';

  /* Os registros de que a mensagem fala. Quem chama manda um id só, e os outros
     são achados a partir dele. */
  function lerPedido({ clienteId, vendaId, ordemId, contaId }) {
    const conta = Banco.buscar('contas', contaId);
    let venda = Banco.buscar('vendas', vendaId || conta?.vendaId);
    const os = Banco.buscar('ordens', ordemId || venda?.ordemId);
    venda ||= Banco.buscar('vendas', os?.vendaId);
    const cliente = Banco.buscar('clientes', clienteId || (conta || os || venda)?.clienteId);
    return { conta, venda, os, cliente };
  }

  /* A cobrança é de uma conta, das contas de uma venda ou de tudo que o cliente deve. */
  function contasParaCobrar({ conta, venda, cliente }) {
    if (conta) return conta.status === 'aberta' ? [conta] : [];
    if (!venda && !cliente) return [];
    const deQuem = venda ? { vendaId: venda.id } : { clienteId: cliente.id };
    return Banco.listar('contas', { tipo: 'receber', status: 'aberta', ...deQuem });
  }

  /* Devolve { telefone, texto }. */
  function montar(pedido) {
    const { mensagens } = Calculos.configuracoes();
    const modelo = mensagens[pedido.tipo] ?? CONFIGURACAO_INICIAL.mensagens[pedido.tipo] ?? '';
    return { telefone: lerPedido(pedido).cliente?.whatsapp || '', texto: preencher(modelo, palavrasDaMensagem(pedido)) };
  }

  /* O valor de cada palavra do modelo. Vazio quer dizer que não há o que pôr ali. */
  function palavrasDaMensagem(pedido) {
    const { venda, os, cliente, conta } = lerPedido(pedido);
    const { nomeLoja, endereco } = Calculos.configuracoes();
    const contas = contasParaCobrar({ conta, venda, cliente });
    const garantiaAte = os?.garantiaDias > 0 && Calculos.ordem(os).garantiaAte;
    const assunto = Listas.statusOS[pedido.tipo] ? os : venda;
    return {
      cliente: Texto.primeiroNome(cliente?.nome),
      loja: nomeLoja, endereco,
      aparelho: os?.modelo,
      numero: assunto?.status === 'cancelada' ? `${assunto.numero} (cancelada)` : assunto?.numero,
      valor: valorDaMensagem(pedido.tipo, { venda, os, contas }),
      prazo: os?.prazo && Datas.formatar(os.prazo),
      garantia: garantiaAte && Datas.formatar(garantiaAte),
      data: assunto && Datas.formatar(assunto.data),
      itens: itensDaMensagem(venda, os),
      pagamento: venda && pagamentoDaMensagem(venda),
      vencimento: juntar(contas.map(c => Datas.formatar(c.vencimento)))
    };
  }

  /* No orçamento vale o total do conserto. Quando fica pronto, o que falta pagar. */
  function valorDaMensagem(tipo, { venda, os, contas }) {
    if (tipo === 'cobranca') return Dinheiro.formatar(Calculos.somar(contas.map(c => Calculos.conta(c).aberto)));
    if (os && tipo === 'pronto') return Dinheiro.formatar(Calculos.ordem(os).aPagar);
    if (os && tipo !== 'comprovante') return Dinheiro.formatar(Calculos.ordem(os).total);
    return venda && Dinheiro.formatar(venda.total);
  }

  function itensDaMensagem(venda, os) {
    const linhas = venda ? Calculos.itensDaVenda(venda.id).map(linhaDoItem) : os ? linhasDaOrdem(os) : [];
    const desconto = (venda || os)?.desconto;
    return [
      ...linhas.map(({ nome, quantidade, total }) => `${quantidade} × ${nome}: ${Dinheiro.formatar(total)}`),
      ...(desconto > 0 ? [`Desconto: − ${Dinheiro.formatar(desconto)}`] : [])
    ].join('\n');
  }

  /* "Pix" quando foi um pagamento só. Senão, "Pix R$ 120,00 + Fiado R$ 80,00 (vence em 15/01/2027)". */
  function pagamentoDaMensagem(venda) {
    const pagamentos = Calculos.pagamentosDaVenda(venda.id);
    return pagamentos.map(pagamento => {
      const valor = pagamentos.length > 1 ? ` ${Dinheiro.formatar(pagamento.valor)}` : '';
      const fiado = pagamento.forma === 'fiado' && situacaoDoFiado(pagamento.contaId);
      return `${nomeDoPagamento(pagamento)}${valor}${fiado ? ` (${fiado})` : ''}`;
    }).join(' + ') || 'Sem cobrança';
  }

  /* ['a', 'b', 'c'] → "a, b e c", sem repetir. */
  function juntar(lista) {
    const unicos = [...new Set(lista)];
    return unicos.length > 1 ? `${unicos.slice(0, -1).join(', ')} e ${unicos.at(-1)}` : unicos[0] || '';
  }

  /* Troca as palavras entre chaves. Primeiro saem os trechos que ficariam com um
     buraco, e só depois entram os valores: assim um cliente com chaves no nome
     não é confundido com uma palavra do modelo. */
  function preencher(modelo, palavras) {
    const valorDe = nome => palavras[Texto.normalizar(nome)];
    return modelo
      .replace(PALAVRA, (palavra, nome) => (valorDe(nome) ? palavra : VAZIA))
      .split('\n')
      .map(linha => (linha.includes(VAZIA) ? tirarBuracos(linha) : linha))
      .filter(linha => linha !== null)
      .join('\n').replace(/\n{3,}/g, '\n\n').trim()
      .replace(PALAVRA, (_, nome) => valorDe(nome));
  }

  /* Tira o menor trecho que faz a frase continuar certa:
       "Seu iPhone (OS {}) está pronto."  → "Seu iPhone está pronto."
       "Olá, {}! Tudo bem?"               → "Olá! Tudo bem?"
       "… de R$ 50,00, com vencimento em {}." → "… de R$ 50,00."
       "Pode retirar na {loja}: {}."      → "Pode retirar na {loja}."
     Se nenhum caso serve, sai a frase inteira ("Previsão: {}."). */
  function tirarBuracos(linha) {
    const semTrechos = linha
      .replace(/ ?\([^()]*\{\}[^()]*\)/g, '')
      .replace(/, \{\}(?=[^\p{L}\d]|$)/gu, '')
      .replace(/, (com|em|no|na|até|para|por) [^,.!?{}]*\{\}/g, '')
      .replace(/(\{[^{}]+\}): \{\}/g, '$1');
    const frases = semTrechos.match(/[^.!?]*[.!?]+\s*|[^.!?]+$/g) || [];
    return frases.filter(frase => !frase.includes(VAZIA)).join('').trimEnd() || null;
  }

  function abrirMensagem(pedido) {
    const { cliente, os, ...registros } = lerPedido(pedido);
    if (pedido.tipo === 'cobranca' && !contasParaCobrar({ cliente, ...registros }).length) {
      throw new ErroDeRegra('Não há valor em aberto para cobrar.');
    }
    const telefone = cliente?.whatsapp || '';
    const textos = {};               // o que já foi escrito em cada modelo, para ir e voltar sem perder
    let tipo = pedido.tipo;
    const texto = () => (textos[tipo] ??= montar({ ...pedido, tipo }).texto);

    janela({
      titulo: cliente ? `Mensagem para ${cliente.nome}` : 'Mensagem de WhatsApp',
      conteudo: () => html`
        <div class="pilha">
          ${cuidadosDaMensagem({ tipo, texto: texto(), os, venda: registros.venda })}
          ${campo({
            nome: 'telefone', rotulo: 'Número', tipo: 'telefone', valor: telefone, obrigatorio: AVISO_DO_NUMERO,
            ajuda: cliente && !telefone && 'Este cliente está sem WhatsApp no cadastro. O número daqui vale só para esta mensagem.',
            atributos: { autofocus: !telefone }
          })}
          ${os && Listas.statusOS[tipo] && campo({
            nome: 'modelo', rotulo: 'Modelo da mensagem', tipo: 'escolha', valor: tipo, opcoes: Listas.statusOS,
            ajuda: 'Troca só o texto. O status da OS continua o mesmo.', atributos: { 'data-ao-mudar': 'trocar-modelo' }
          })}
          ${campo({
            nome: 'texto', rotulo: 'Mensagem', tipo: 'texto-longo', valor: texto(), obrigatorio: 'Escreva a mensagem.',
            ajuda: 'Nada é enviado agora. No WhatsApp, confira e toque em enviar.',
            classe: 'documentos-mensagem', atributos: { 'data-ao-digitar': 'escrever' }
          })}
        </div>`,
      botao: 'Abrir no WhatsApp',
      acoes: {
        'trocar-modelo': alvo => { tipo = alvo.value; },
        escrever: alvo => { textos[tipo] = alvo.value; }
      },
      aoEnviar: dados => abrirWhatsApp(dados.telefone, dados.texto)
    });
  }

  const AVISO_DO_NUMERO = 'Digite o número com DDD, como (65) 90000-0101.';

  function abrirWhatsApp(telefone, texto) {
    if (telefone.length < 10 || telefone.length > 11) throw new ErroDeRegra(AVISO_DO_NUMERO, 'telefone');
    window.open(`https://wa.me/55${telefone}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  }

  /* O que o dono gostaria de saber antes de mandar. */
  function cuidadosDaMensagem({ tipo, texto, os, venda }) {
    const { endereco, mensagens } = Calculos.configuracoes();
    const prazoVencido = os?.prazo && os.prazo < Datas.hoje() && texto.includes(Datas.formatar(os.prazo));
    const avisos = [
      tipo === 'comprovante' && venda?.status === 'cancelada' && 'Esta venda foi cancelada.',
      os && tipo === 'aguardando-aprovacao' && !Calculos.ordem(os).total && 'O orçamento desta OS ainda está zerado.',
      prazoVencido && 'O prazo desta OS já passou. Combine outra data antes de enviar.',
      !endereco && mensagens[tipo]?.includes('{endereco}') && html`
        O endereço da loja ainda não foi preenchido e ficou fora da mensagem.
        <a class="link" href="${App.endereco('configuracoes', 'loja')}">Preencher em Configurações</a>`
    ].filter(Boolean);
    return avisos.length > 0 && Componentes.nota(avisos.map(aviso => html`<p>${aviso}</p>`), 'atencao');
  }

  /* ======================================================================
     5. Busca geral
     ====================================================================== */
  const MAXIMO_POR_GRUPO = 5;

  /* Uma ficha por registro, já sem acento e pronta para comparar. Montar as
     fichas é a parte demorada, e só se repete quando os dados mudam. Por isso
     cada letra continua leve com milhares de vendas. */
  let indice = { versao: null, grupos: [] };

  function gruposDaBusca() {
    if (indice.versao !== Banco.alteracoes()) indice = { versao: Banco.alteracoes(), grupos: montarFichas() };
    return indice.grupos;
  }

  function montarFichas() {
    const ficha = (registro, textos, codigos) => ({
      registro,
      texto: Texto.normalizar(textos.join(' ')),
      codigos: codigos.filter(Boolean).map(Texto.normalizar)
    });
    const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
    const maisNovo = (a, b) => b.numero - a.numero;
    const cliente = registro => Banco.nome('clientes', registro.clienteId, '');
    return [
      {
        titulo: 'Clientes', secao: 'clientes', mostrar: mostrarCliente,
        fichas: Banco.listar('clientes', { ativo: true }).sort(porNome).map(c => ficha(c, [c.nome], [c.whatsapp]))
      },
      {
        titulo: 'Ordens de serviço', secao: 'ordens', mostrar: mostrarOrdem,
        fichas: Banco.listar('ordens').sort(maisNovo).map(os =>
          ficha(os, ['OS', os.numero, os.marca, os.modelo, cliente(os)], [String(os.numero), `OS ${os.numero}`, os.imei]))
      },
      {
        titulo: 'Vendas', secao: 'historico', mostrar: mostrarVenda,
        fichas: Banco.listar('vendas').sort(maisNovo).map(v =>
          ficha(v, ['Venda', v.numero, cliente(v)], [String(v.numero), `Venda ${v.numero}`]))
      },
      {
        titulo: 'Produtos', secao: 'estoque', mostrar: mostrarProduto,
        fichas: Banco.listar('produtos', { ativo: true }).sort(porNome).map(p => ficha(p, [p.nome, p.codigo], [p.codigo]))
      }
    ];
  }

  /* Cada resultado mostra o que ajuda a reconhecer o registro. */
  const mostrarCliente = ({ nome, whatsapp }) => ({ titulo: nome, detalhe: Texto.telefone(whatsapp) || 'Sem telefone' });

  function mostrarOrdem(os, { numeros }) {
    const achouPeloImei = numeros.some(numero => numero.length >= 4 && os.imei.includes(numero));
    return {
      titulo: `OS ${os.numero}, ${os.modelo}`,
      detalhe: `${Banco.nome('clientes', os.clienteId, 'Cliente não informado')}${achouPeloImei ? `, IMEI ${os.imei}` : ''}`,
      fim: Componentes.seloOS(os.status)
    };
  }

  function mostrarVenda(venda) {
    const [primeiro, ...outros] = Calculos.itensDaVenda(venda.id);
    const itens = primeiro && `${primeiro.nome}${outros.length ? ` e mais ${outros.length}` : ''}`;
    return {
      titulo: `Venda ${venda.numero}, ${Dinheiro.formatar(venda.total)}`,
      detalhe: [Datas.formatar(venda.data), Banco.nome('clientes', venda.clienteId, ''), itens].filter(Boolean).join(', '),
      fim: venda.status === 'cancelada' && Componentes.selo('Cancelada', 'neutro', 'desligar')
    };
  }

  function mostrarProduto({ id, nome, codigo, preco }) {
    const disponivel = Calculos.estoqueDisponivel(id);
    const estoque = disponivel > 0 ? Texto.plural(disponivel, 'disponível', 'disponíveis') : 'sem estoque';
    return { titulo: nome, detalhe: codigo ? `Código ${codigo}, ${estoque}` : Texto.maiuscula(estoque), fim: Dinheiro.formatar(preco) };
  }

  /* Devolve só os grupos com resultado. O que tem um número, código, telefone
     ou IMEI idêntico ao digitado vem primeiro. */
  function procurar(digitado) {
    const frase = Texto.normalizar(digitado).replace(/\s+/g, ' ');
    if (!frase) return [];
    /* "(65) 90000-0101" e "65900000101" são o mesmo telefone. */
    const soNumeros = /^[\d ()+./-]+$/.test(frase);
    const numeros = soNumeros ? [Texto.digitos(frase), Texto.lerTelefone(frase)] : [];
    const busca = { frase, numeros, palavras: frase.split(' ') };
    return gruposDaBusca()
      .map(grupo => procurarNoGrupo(grupo, busca))
      .filter(({ total }) => total > 0)
      .sort((a, b) => b.temIdentico - a.temIdentico);
  }

  /* As fichas já estão em ordem. Separar por semelhança em três montes mantém
     essa ordem e custa menos do que ordenar tudo a cada letra. */
  function procurarNoGrupo({ titulo, secao, mostrar, fichas }, busca) {
    const montes = { identico: [], comeca: [], contem: [] };
    fichas.forEach(ficha => montes[semelhanca(ficha, busca)]?.push(ficha.registro));
    const achados = [...montes.identico, ...montes.comeca, ...montes.contem];
    return {
      titulo, temIdentico: montes.identico.length > 0, total: achados.length,
      resultados: achados.slice(0, MAXIMO_POR_GRUPO).map(registro => ({
        endereco: App.endereco(secao, registro.id), ...mostrar(registro, busca)
      }))
    };
  }

  function semelhanca({ texto, codigos }, { frase, numeros, palavras }) {
    if (codigos.some(codigo => codigo === frase || numeros.includes(codigo))) return 'identico';
    if (texto.startsWith(frase)) return 'comeca';
    if (palavras.every(palavra => texto.includes(palavra))) return 'contem';
    /* Uma parte do telefone ou do IMEI. Com menos de 4 números, quase todos teriam. */
    const temParte = numeros.some(numero => numero.length >= 4 && codigos.some(codigo => codigo.includes(numero)));
    return temParte ? 'contem' : null;
  }

  function abrirBusca() {
    let digitado = '';
    let ativa = 0;             // o resultado marcado, que o Enter abre
    const aberta = janela({
      titulo: 'Buscar',
      conteudo: () => conteudoDaBusca(digitado, ativa),
      acoes: { procurar: alvo => { digitado = alvo.value; ativa = 0; } }
    });
    const opcoes = () => [...aberta.elemento.querySelectorAll('[role="option"]')];

    function mover(passo) {
      const total = opcoes().length;
      if (!total) return;
      ativa = (ativa + passo + total) % total;
      aberta.atualizar();
      opcoes()[ativa].scrollIntoView({ block: 'nearest' });
    }

    const teclas = {
      ArrowDown: () => mover(1),
      ArrowUp: () => mover(-1),
      Enter: () => { if (opcoes()[ativa]) App.seguir(opcoes()[ativa].getAttribute('href')); }
    };
    aberta.elemento.addEventListener('keydown', evento => {
      if (!teclas[evento.key] || !evento.target.matches('[role="combobox"]') || evento.isComposing) return;
      evento.preventDefault();
      teclas[evento.key]();
    });
  }

  function conteudoDaBusca(digitado, ativa) {
    const grupos = procurar(digitado);
    const total = Calculos.somar(grupos.map(grupo => grupo.total));
    const nada = digitado.trim() && !total;
    let posicao = 0;           // as setas passam por todos os grupos, em sequência
    return html`
      <div class="documentos-busca">
        <div class="documentos-busca__campo">
          <div class="buscador__campo">
            ${icone('busca')}
            <input class="entrada" type="text" role="combobox" value="${digitado}" data-ao-digitar="procurar" autofocus
              aria-label="Cliente, produto, venda, OS ou IMEI" aria-expanded="${String(total > 0)}" aria-controls="documentos-resultados"
              aria-autocomplete="list" aria-activedescendant="${total > 0 && `documentos-opcao-${ativa}`}"
              placeholder="Cliente, produto, venda, OS ou IMEI" autocomplete="off" enterkeyhint="search">
          </div>
        </div>
        <p class="so-leitor" role="status">${digitado.trim() && (nada ? 'Nada encontrado' : Texto.plural(total, 'resultado', 'resultados'))}</p>
        ${!digitado.trim() && html`<p class="apoio documentos-busca__dica">Vale um pedaço do nome, do telefone ou do IMEI, o código do produto e o número da venda ou da OS.</p>`}
        ${nada && Componentes.vazio({
          icone: 'busca', titulo: `Nada encontrado para "${digitado.trim()}"`,
          texto: 'Tente só o primeiro nome, os 4 últimos números do telefone ou do IMEI, ou o número da venda ou da OS.'
        })}
        <div role="listbox" id="documentos-resultados" aria-label="Resultados"${!total && htmlConfiavel(' hidden')}>
          ${grupos.map((grupo, g) => html`
            <div role="group" aria-labelledby="documentos-grupo-${g}" class="documentos-busca__grupo">
              <p class="documentos-busca__titulo" role="presentation" id="documentos-grupo-${g}">
                <span>${grupo.titulo}</span>${grupo.total > MAXIMO_POR_GRUPO && html`<span class="apoio">${MAXIMO_POR_GRUPO} de ${Numeros.inteiro(grupo.total)}</span>`}
              </p>
              ${grupo.resultados.map(resultado => opcaoDaBusca(resultado, posicao++, ativa))}
            </div>`)}
        </div>
      </div>`;
  }

  /* Cada opção é um link de verdade: dá para abrir em outra aba. */
  const opcaoDaBusca = ({ endereco, titulo, detalhe, fim }, posicao, ativa) => html`
    <a class="buscador__opcao" role="option" tabindex="-1" id="documentos-opcao-${posicao}" href="${endereco}" aria-selected="${String(posicao === ativa)}">
      <span class="lista__texto"><span>${titulo}</span><span class="apoio">${detalhe}</span></span>
      ${fim && html`<span class="lista__fim valor">${fim}</span>`}
    </a>`;

  /* ======================================================================
     6. Central de alertas
     ====================================================================== */
  const ASSUNTOS = {
    'os-atrasada': 'Ordens de serviço', 'os-pronta': 'Ordens de serviço',
    'conta-a-receber': 'Contas a receber', 'conta-a-pagar': 'Contas a pagar',
    'estoque-baixo': 'Estoque', caixa: 'Caixa e backup', backup: 'Caixa e backup', espaco: 'Caixa e backup',
    aniversario: 'Aniversários'
  };
  const GRAVIDADES = { urgente: ['urgente', 'Urgente'], atencao: ['alerta', 'Atenção'], info: ['info', 'Lembrete'] };
  const BOTOES_DE_ALERTA = { cobranca: 'Cobrar', aniversario: 'Dar parabéns' };   // os outros são avisos de OS

  function abrirAlertas() {
    janela({
      titulo: 'Precisa de atenção',
      conteudo: () => conteudoDosAlertas(Calculos.alertas()),
      acoes: {
        'mandar-mensagem': alvo => {
          const alerta = Calculos.alertas().find(({ id }) => id === alvo.dataset.id);
          if (alerta) Mensagens.abrir(alerta.mensagem);
        }
      }
    });
  }

  function conteudoDosAlertas(alertas) {
    if (!alertas.length) return Componentes.vazio({ icone: 'certo', titulo: 'Tudo em dia', texto: 'Nada precisa da sua atenção agora.' });
    /* A lista já vem com os urgentes na frente. Como o Map guarda a ordem de
       chegada, o assunto com algo urgente também fica na frente. */
    const assuntos = new Map();
    alertas.forEach(alerta => {
      const assunto = ASSUNTOS[alerta.tipo];
      assuntos.set(assunto, [...(assuntos.get(assunto) || []), alerta]);
    });
    return html`
      <div class="documentos-alertas">
        ${[...assuntos].map(([assunto, lista]) => html`
          <section>
            <h3 class="subtitulo">${assunto} <span class="contagem">${lista.length}</span></h3>
            <ul class="lista">${lista.map(linhaDoAlerta)}</ul>
          </section>`)}
      </div>`;
  }

  function linhaDoAlerta({ id, gravidade, titulo, detalhe, secao, registroId, mensagem }) {
    const botao = mensagem && (BOTOES_DE_ALERTA[mensagem.tipo] || 'Avisar cliente');
    return html`
      <li class="documentos-alerta documentos-alerta--${gravidade}">
        ${icone(...GRAVIDADES[gravidade])}
        <a class="lista__texto" href="${App.endereco(secao, registroId)}"><span>${titulo}</span><span class="apoio">${detalhe}</span></a>
        ${botao && html`<button type="button" class="botao" data-acao="mandar-mensagem" data-id="${id}" aria-label="${botao}: ${titulo}">${icone('mensagem')}${botao}</button>`}
      </li>`;
  }

  Object.assign(Documentos, { comprovante, ordem });
  Object.assign(Mensagens, { abrir: abrirMensagem, montar });
  Object.assign(Busca, { abrir: abrirBusca });
  Object.assign(Alertas, { abrir: abrirAlertas });
})();
