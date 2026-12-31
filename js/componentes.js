/* ==========================================================================
   Componentes: as peças de tela usadas por todas as seções.
   As que devolvem HTML entram direto no meio do html`...` da seção:
     ${Componentes.campoDinheiro({ nome: 'preco', rotulo: 'Preço', valor: 4990 })}
   As que abrem algo por cima da tela são chamadas nas ações:
     Componentes.janela({...})  Componentes.confirmar({...})  Componentes.aviso('...')

   1. Erros e ações     4. Tabela              7. Gráfico
   2. Campos            5. Janela e avisos     8. Busca com sugestões
   3. Peças pequenas    6. Etiqueta da OS      9. Pagamento e quantidade
   ========================================================================== */

/* Vários campos errados de uma vez: { preco: 'Digite o preço.', nome: '…' } */
class ErroDeFormulario extends ErroDeRegra {
  constructor(erros) {
    const [[campo, mensagem]] = Object.entries(erros);
    super(mensagem, campo);
    this.erros = erros;
  }
}

const Componentes = (() => {
  /* Permite passar um valor pronto ou uma função que o calcula na hora. */
  const resolver = valor => (typeof valor === 'function' ? valor() : valor);

  function icone(nome, rotulo = '') {
    if (!ICONES[nome]) throw new Error(`Ícone desconhecido: ${nome}`);
    const leitura = rotulo ? `role="img" aria-label="${Texto.escapar(rotulo)}"` : 'aria-hidden="true"';
    return htmlConfiavel(`<svg class="icone" viewBox="0 0 24 24" ${leitura}>${ICONES[nome]}</svg>`);
  }

  /* { min: 1, disabled: true } → ` min="1" disabled` (falso e nulo somem) */
  function atributosHtml(atributos = {}) {
    return htmlConfiavel(Object.entries(atributos)
      .filter(([, valor]) => valor !== false && valor !== null && valor !== undefined)
      .map(([nome, valor]) => (valor === true ? ` ${nome}` : ` ${nome}="${Texto.escapar(valor)}"`))
      .join(''));
  }

  /* ======================================================================
     1. Erros e ações
     ====================================================================== */

  /* Executa uma ação e cuida do que der errado: regra da loja aparece ao lado
     do campo, falta de espaço abre um alerta. Devolve o resultado da ação, ou
     false se falhou.
       formulario: onde estão os campos
       sucesso:    texto do aviso (ou função que recebe o resultado)
       depois:     o que fazer quando der certo
       digitando:  true mantém os erros dos outros campos na tela */
  function tentar(acao, opcoes = {}) {
    const { formulario = null, sucesso, depois, digitando = false } = opcoes;
    limparErros(formulario, digitando);
    const deuErrado = erro => {
      mostrarFalha(erro, formulario, () => tentar(acao, opcoes));
      return false;
    };
    const deuCerto = resultado => {
      depois?.(resultado);
      if (sucesso) aviso(typeof sucesso === 'function' ? sucesso(resultado) : sucesso);
      return resultado ?? true;
    };
    try {
      const resultado = acao();
      return resultado instanceof Promise ? resultado.then(deuCerto).catch(deuErrado) : deuCerto(resultado);
    } catch (erro) {
      return deuErrado(erro);
    }
  }

  function mostrarFalha(erro, area, repetir) {
    if (erro instanceof ErroDeArmazenamento) return avisarQueNaoSalvou(erro.message);
    if (!(erro instanceof ErroDeRegra)) {
      console.error(erro);
      return aviso('Algo deu errado. Atualize a página e confira se foi salvo.', { tipo: 'negativo' });
    }
    /* Dinheiro só se movimenta com o caixa aberto: abre o caixa e tenta de novo. */
    if (erro.campo === 'caixa') return Dialogos.abrirCaixa({ motivo: erro.message, depois: repetir });
    const semLugar = mostrarErros(area, erro.erros || { [erro.campo]: erro.message });
    if (semLugar.length) aviso(semLugar[0], { tipo: 'negativo' });
  }

  function avisarQueNaoSalvou(mensagem) {
    const aberta = janela({
      titulo: 'Não salvou', largura: 'estreita',
      conteudo: nota(mensagem, 'negativo'),
      rodape: html`<button type="button" class="botao" data-acao="entendi">Entendi</button>`,
      acoes: { entendi: () => aberta.fechar() }
    });
  }

  /* Escreve cada mensagem ao lado do campo de mesmo nome. Para o que não é um
     campo (itens, pagamentos), deixe no HTML um lugar para ela:
       <p class="campo__erro" data-erro-de="itens" hidden></p>
     Devolve as mensagens que não encontraram lugar. */
  function mostrarErros(area, erros) {
    const semLugar = [];
    let primeiro = null;
    for (const [nome, mensagem] of Object.entries(erros)) {
      const campoComErro = area?.querySelector(`[name="${nome}"]:not([type="hidden"])`);
      const lugar = campoComErro?.closest('.campo')?.querySelector('.campo__erro') || area?.querySelector(`[data-erro-de="${nome}"]`);
      if (!lugar) {
        semLugar.push(mensagem);
        continue;
      }
      lugar.textContent = mensagem;
      lugar.hidden = false;
      lugar.id ||= `erro-${nome}-${Math.random().toString(36).slice(2, 7)}`;
      campoComErro?.setAttribute('aria-invalid', 'true');
      campoComErro?.setAttribute('aria-describedby', lugar.id);
      primeiro ||= campoComErro || lugar.closest('.campo')?.querySelector('input:not([type="hidden"]), button') || lugar;
    }
    primeiro?.focus({ preventScroll: true });
    primeiro?.scrollIntoView({ block: 'center' });
    return semLugar;
  }

  /* soGerais: limpa só as mensagens que não são de um campo (itens, pagamentos).
     Quem está corrigindo o primeiro campo ainda precisa ver o erro do segundo. */
  function limparErros(area, soGerais = false) {
    area?.querySelectorAll('.campo__erro[data-erro-de]').forEach(lugar => { lugar.hidden = true; });
    if (soGerais) return;
    area?.querySelectorAll('.campo__erro').forEach(lugar => { lugar.hidden = true; });
    area?.querySelectorAll('[aria-invalid]').forEach(desmarcarErro);
  }

  function desmarcarErro(campoCorrigido) {
    campoCorrigido.removeAttribute('aria-invalid');
    campoCorrigido.removeAttribute('aria-describedby');
    const lugar = campoCorrigido.closest('.campo')?.querySelector('.campo__erro');
    if (lugar) lugar.hidden = true;
  }

  /* ======================================================================
     2. Campos de formulário
     ====================================================================== */
  const naoNegativo = numero => (numero === null || numero < 0 ? undefined : numero);

  /* escrever: do valor guardado para o texto do campo.
     ler: do texto digitado para o valor guardado (undefined = não entendi).
     vazio: o que guardar quando nada foi digitado. */
  const TIPOS_DE_CAMPO = {
    texto: { vazio: '' },
    busca: { vazio: '', atributos: { type: 'search' } },
    'texto-longo': { vazio: '' },
    escolha: { vazio: null },
    data: { vazio: null, atributos: { type: 'date' } },
    telefone: {
      vazio: '', atributos: { type: 'tel', placeholder: '(65) 90000-0000' },
      escrever: Texto.telefone, ler: Texto.lerTelefone
    },
    inteiro: {
      vazio: null, atributos: { inputmode: 'numeric' },
      ler: texto => naoNegativo(Numeros.lerInteiro(texto)), erro: 'Digite um número inteiro, como 10.'
    },
    dinheiro: {
      vazio: null, atributos: { inputmode: 'decimal' }, sinal: 'R$', sinalAntes: true,
      escrever: Dinheiro.numero, ler: texto => naoNegativo(Dinheiro.ler(texto)), erro: 'Digite um valor em reais, como 49,90.'
    },
    taxa: {
      vazio: null, atributos: { inputmode: 'decimal' }, sinal: '%',
      escrever: centesimos => Numeros.taxa(centesimos).replace('%', ''),
      ler: texto => Numeros.lerTaxa(texto) ?? undefined, erro: 'Digite uma porcentagem, como 3,5.'
    },
    /* Aniversário sem ano: guarda "12-25" e mostra "25/12". */
    'dia-mes': {
      vazio: '', atributos: { inputmode: 'numeric', placeholder: 'dd/mm', maxlength: 5 },
      escrever: guardado => guardado.split('-').reverse().join('/'), ler: lerDiaMes, erro: 'Digite o dia e o mês, como 25/12.'
    }
  };

  function lerDiaMes(texto) {
    const numeros = texto.split(/\D/).map(parte => parte.padStart(2, '0')).join('');
    const guardado = `${numeros.slice(2)}-${numeros.slice(0, 2)}`;
    return Datas.valido(`2024-${guardado}`) ? guardado : undefined;
  }

  /* campo({
       nome, rotulo, tipo, valor,         // tipo: uma chave de TIPOS_DE_CAMPO, ou "marcar"
       ajuda: 'texto curto abaixo do campo',
       opcional: true,                    // escreve "(opcional)" no rótulo
       obrigatorio: 'Digite o nome.',     // mensagem se ficar vazio
       seVazio: 0,                        // valor usado se ficar vazio
       opcoes: { chave: 'Texto' },        // só no tipo "escolha"
       semEscolha: 'Todos',               // primeira opção, sem valor
       marca: 'preencher',                // etiqueta amarela ao lado do rótulo
       classe: 'c6',                      // largura dentro de .campos (12 colunas)
       atributos: { maxlength: 40, 'data-ao-mudar': 'filtrar' }
     }) */
  function campo({ nome, rotulo, tipo = 'texto', valor = null, ajuda, opcional, marca: etiqueta, classe = '', ...resto }) {
    const conteudo = tipo === 'marcar'
      ? html`<label class="marcar"><input type="checkbox"${atributosHtml({ name: nome, value: 'sim', checked: Boolean(valor), ...resto.atributos })}><span>${rotulo}</span></label>`
      : html`
        <label class="campo__area">
          <span class="campo__rotulo">${rotulo}${opcional && html` <span class="campo__opcional">(opcional)</span>`}${etiqueta && html` ${marca(etiqueta)}`}</span>
          ${entrada({ nome, tipo, valor, ...resto })}
        </label>`;
    return html`
      <div class="campo ${classe}" data-chave="campo-${nome}">
        ${conteudo}
        ${ajuda && html`<p class="campo__ajuda">${ajuda}</p>`}
        <p class="campo__erro" hidden></p>
      </div>`;
  }

  /* Etiqueta amarela e pequena: "preencher", "confira". Sem texto, não aparece. */
  const marca = texto => texto && html`<span class="marca-pendente">${texto}</span>`;

  const campoDinheiro = opcoes => campo({ ...opcoes, tipo: 'dinheiro' });

  /* Só a caixa de digitar, sem rótulo. Nesse caso, descreva o campo para o
     leitor de tela: atributos: { 'aria-label': 'Quantidade de Cabo USB-C' }. */
  function entrada({ nome, tipo = 'texto', valor = null, opcoes, semEscolha, obrigatorio, seVazio, atributos }) {
    const modelo = TIPOS_DE_CAMPO[tipo];
    const temValor = valor !== null && valor !== undefined && valor !== '';
    const texto = temValor && modelo.escrever ? modelo.escrever(valor) : valor ?? '';
    const todos = atributosHtml({
      name: nome, 'data-tipo': tipo, autocomplete: 'off', ...modelo.atributos, 'data-obrigatorio': obrigatorio,
      'data-se-vazio': seVazio === undefined ? null : JSON.stringify(seVazio), ...atributos
    });
    if (tipo === 'escolha') return html`<select class="entrada"${todos}>${opcoesHtml(opcoes, valor, semEscolha)}</select>`;
    if (tipo === 'texto-longo') return html`<textarea class="entrada"${todos}>${texto}</textarea>`;
    const caixa = html`<input class="entrada"${todos} value="${texto}">`;
    if (!modelo.sinal) return caixa;
    const lado = modelo.sinalAntes ? 'antes' : 'depois';
    return html`<span class="entrada-com-sinal entrada-com-sinal--${lado}"><span class="sinal" aria-hidden="true">${modelo.sinal}</span>${caixa}</span>`;
  }

  /* opcoes: { chave: 'Texto' } ou [[chave, 'Texto'], …] */
  function opcoesHtml(opcoes, escolhida, semEscolha) {
    const lista = Array.isArray(opcoes) ? opcoes : Object.entries(opcoes);
    const marcada = chave => String(chave) === String(escolhida) && htmlConfiavel(' selected');
    return html`${semEscolha !== undefined && html`<option value="">${semEscolha}</option>`}${lista.map(([chave, texto]) =>
      html`<option value="${chave}"${marcada(chave)}>${texto}</option>`)}`;
  }

  /* O valor de um campo no formato em que é guardado: dinheiro em centavos,
     data em "AAAA-MM-DD". Lança ErroDeRegra quando não dá para entender. */
  function lerCampo(elemento) {
    if (elemento.type === 'checkbox') return elemento.checked;
    const { tipo = 'texto', obrigatorio, seVazio } = elemento.dataset;
    const modelo = TIPOS_DE_CAMPO[tipo];
    if (elemento.validity.badInput) throw new ErroDeRegra('Complete a data: dia, mês e ano.', elemento.name);
    const texto = elemento.value.trim();
    if (!texto) {
      if (obrigatorio) throw new ErroDeRegra(obrigatorio, elemento.name);
      return seVazio === undefined ? modelo.vazio : JSON.parse(seVazio);
    }
    const valor = modelo.ler ? modelo.ler(texto) : texto;
    if (valor === undefined) throw new ErroDeRegra(modelo.erro, elemento.name);
    return valor;
  }

  /* { nome: valor } de todos os campos com name. Se houver campos errados,
     lança um erro só com todos, e cada mensagem aparece no seu lugar. */
  function lerFormulario(formulario) {
    const dados = {};
    const erros = {};
    for (const elemento of formulario.elements) {
      if (!elemento.name || elemento.disabled || (elemento.type === 'radio' && !elemento.checked)) continue;
      if (elemento.closest('[data-vivo="pagamento"]')) continue;   // a lista já está com a seção
      try {
        dados[elemento.name] = lerCampo(elemento);
      } catch (erro) {
        if (!(erro instanceof ErroDeRegra)) throw erro;
        erros[elemento.name] = erro.message;
      }
    }
    if (Object.keys(erros).length) throw new ErroDeFormulario(erros);
    return dados;
  }

  /* Vale para qualquer campo da página, por isso fica no documento. */
  document.addEventListener('focusin', ({ target }) => {
    if (['dinheiro', 'taxa', 'inteiro'].includes(target.dataset?.tipo)) target.select?.();
  });
  document.addEventListener('input', ({ target }) => {
    if (target.hasAttribute?.('aria-invalid')) desmarcarErro(target);
  });
  /* Ao sair do campo, "50" vira "50,00" e a pessoa confere o que digitou. */
  document.addEventListener('change', ({ target }) => {
    const modelo = TIPOS_DE_CAMPO[target.dataset?.tipo];
    if (!modelo?.escrever || !target.value.trim()) return;
    const valor = modelo.ler(target.value.trim());
    if (valor !== undefined) target.value = modelo.escrever(valor);
  });

  /* ======================================================================
     3. Peças pequenas
     ====================================================================== */

  /* tom: "neutro", "positivo", "negativo" ou "atencao". O ícone acompanha a
     cor, para ninguém depender só dela. */
  const selo = (texto, tom = 'neutro', nomeDoIcone = null) =>
    html`<span class="selo selo--${tom}">${nomeDoIcone && icone(nomeDoIcone)}${texto}</span>`;

  const SELOS_DE_OS = {
    'recebido': ['neutro', 'entrada'], 'em-analise': ['neutro', 'busca'],
    'aguardando-aprovacao': ['atencao', 'relogio'], 'aguardando-peca': ['atencao', 'pacote'],
    'em-conserto': ['neutro', 'ferramenta'], 'pronto': ['positivo', 'certo'],
    'entregue': ['neutro', 'certo'], 'cancelado': ['neutro', 'desligar']
  };
  const seloOS = status => selo(Listas.statusOS[status], ...SELOS_DE_OS[status]);

  const SELOS_DE_CONTA = {
    aberta: ['Em aberto', 'neutro', 'relogio'], parcial: ['Paga em parte', 'atencao', 'relogio'],
    vencida: ['Vencida', 'negativo', 'urgente'], paga: ['Paga', 'positivo', 'certo'], cancelada: ['Cancelada', 'neutro', 'desligar']
  };
  const seloConta = conta => selo(...SELOS_DE_CONTA[Calculos.conta(conta).situacao]);

  const seloVenda = venda => (venda.status === 'cancelada'
    ? selo('Cancelada', 'negativo', 'desligar')
    : selo('Concluída', 'positivo', 'certo'));

  /* Um pagamento: "Pix", "Crédito à vista", "Crédito em 3x". */
  function nomeDaForma({ forma, parcelas }) {
    if (forma !== 'credito') return Listas.formas[forma];
    return parcelas > 1 ? `Crédito em ${parcelas}x` : 'Crédito à vista';
  }

  /* [[nome, valor], …], somando os de mesmo nome: um sinal em Pix e o resto em Pix
     aparecem como "Pix", e não "Pix + Pix". */
  function somarPorForma(pagamentos, nomear) {
    const somas = new Map();
    pagamentos.forEach(pagamento => somas.set(nomear(pagamento), (somas.get(nomear(pagamento)) || 0) + pagamento.valor));
    return [...somas];
  }

  /* Todos os pagamentos de uma venda: "Pix + Crédito em 3x". Com comValores, uma
     venda paga de duas formas diz quanto foi em cada uma: "Débito R$ 40,00 + Pix
     R$ 30,00". Paga de uma forma só, o valor é o da venda, e não se repete.
     \u00a0 é o espaço que não quebra a linha: a forma fica junto do valor dela. */
  function formasDaVenda(vendaId, { comValores = false } = {}) {
    const formas = somarPorForma(Calculos.pagamentosDaVenda(vendaId), nomeDaForma);
    const escreverValor = comValores && formas.length > 1;
    return formas.map(([nome, valor]) => (escreverValor ? `${nome}\u00a0${Dinheiro.formatar(valor)}` : nome)).join(' + ') || 'Sem cobrança';
  }

  /* Cada forma no meio de uma frase: "R$ 57,00 no Pix e R$ 60,00 em dinheiro". */
  const NA_FORMA = { pix: 'no Pix', dinheiro: 'em dinheiro', debito: 'no débito', credito: 'no crédito', fiado: 'no fiado' };

  function valoresPorForma(pagamentos) {
    return Texto.lista(somarPorForma(pagamentos, ({ forma }) => forma).map(([forma, valor]) => `${Dinheiro.formatar(valor)} ${NA_FORMA[forma]}`));
  }

  /* valor: fração vinda de Calculos.comparar (0.12 = 12%).
     emPontos: para a margem, que varia em pontos percentuais. */
  function variacao(valor, { emPontos = false } = {}) {
    if (valor === null) return html`<span class="variacao variacao--igual">sem comparação</span>`;
    const tamanho = Numeros.porcentagem(Math.abs(valor), Math.abs(valor) >= 1 ? 0 : 1);
    if (/^0(,0)?%$/.test(tamanho)) return html`<span class="variacao variacao--igual">igual</span>`;
    const texto = emPontos ? tamanho.replace('%', ' p.p.') : tamanho;
    return valor > 0
      ? html`<span class="variacao positivo">${icone('sobe', 'subiu')}${texto}</span>`
      : html`<span class="variacao negativo">${icone('desce', 'caiu')}${texto}</span>`;
  }

  /* tom: "neutro", "atencao", "negativo" ou "positivo" */
  function nota(conteudo, tom = 'neutro') {
    const nomes = { neutro: 'info', atencao: 'alerta', negativo: 'urgente', positivo: 'certo' };
    return html`<div class="nota nota--${tom}">${icone(nomes[tom])}<div>${conteudo}</div></div>`;
  }

  /* botao: { texto, acao } ou { texto, endereco } */
  function vazio({ icone: nome = 'lista', titulo, texto, botao }) {
    return html`
      <div class="vazio">
        ${icone(nome)}
        <p class="subtitulo">${titulo}</p>
        ${texto && html`<p class="vazio__texto">${texto}</p>`}
        ${botao?.endereco && html`<a class="botao" href="${botao.endereco}">${botao.texto}</a>`}
        ${botao?.acao && html`<button type="button" class="botao" data-acao="${botao.acao}">${botao.texto}</button>`}
      </div>`;
  }

  /* Abas são endereços: a pessoa pode voltar e cada aba tem seu link.
     abas('financeiro', 'caixa', { receber: 'A receber', caixa: 'Caixa' }) */
  function abas(secao, atual, lista) {
    return html`
      <nav class="abas" aria-label="Partes desta tela">
        ${Object.entries(lista).map(([id, texto]) => html`
          <a class="aba" href="${App.endereco(secao, id)}"${id === atual && htmlConfiavel(' aria-current="page"')}>${texto}</a>`)}
      </nav>`;
  }

  /* Botões lado a lado, um ligado. A ação lê alvo.dataset.valor. */
  function segmentos({ acao, atual, opcoes, rotulo }) {
    return html`
      <div class="segmentos" role="group" aria-label="${rotulo}">
        ${Object.entries(opcoes).map(([valor, texto]) => html`
          <button type="button" class="segmento" data-acao="${acao}" data-valor="${valor}" aria-pressed="${String(valor === String(atual))}">${texto}</button>`)}
      </div>`;
  }

  const voltar = (endereco, texto) => html`<a class="voltar" href="${endereco}">${icone('esquerda')}${texto}</a>`;

  /* Busca que filtra a lista da tela a cada letra, pela ação "buscar". */
  const busca = ({ rotulo = 'Buscar', valor = '', acao = 'buscar' }) => html`
    <label class="buscador__campo busca"><span class="so-leitor">${rotulo}</span>${icone('busca')}
      <input class="entrada" type="search" data-ao-digitar="${acao}" placeholder="${rotulo}" autocomplete="off" value="${valor}">
    </label>`;

  /* Filtros de uma lista. No computador ficam à vista. No celular ficam atrás
     de um botão, para os resultados aparecerem sem precisar rolar.
       filtros({
         valores: estado.filtros,      // { vendedorId: '…' }, vazio = todos
         campos: [{ nome: 'vendedorId', rotulo: 'Vendedor', todos: 'Todos os vendedores', opcoes }]
       })
     Na seção:
       filtrar: alvo => { estado.filtros[alvo.name] = alvo.value; },
       'limpar-filtros': () => { estado.filtros = {}; }  */
  let filtrosAbertosEm = null;   // nome da seção

  function filtros({ valores, campos }) {
    const abertos = filtrosAbertosEm === App.secaoAtual()?.nome;
    const emUso = campos.filter(({ nome }) => valores[nome]).length;
    return html`
      <div class="filtros ${abertos && 'filtros--abertos'}">
        <button type="button" class="botao filtros__botao" data-filtros aria-expanded="${String(abertos)}">${icone('filtro')}${emUso ? `Filtros (${emUso})` : 'Filtros'}</button>
        <div class="filtros__campos">
          ${campos.map(({ nome, rotulo, todos, opcoes }) => entrada({
            nome, tipo: 'escolha', valor: valores[nome], semEscolha: todos, opcoes,
            atributos: { 'data-ao-mudar': 'filtrar', 'aria-label': rotulo }
          }))}
          ${emUso > 0 && html`<button type="button" class="botao botao--discreto" data-acao="limpar-filtros" aria-label="Limpar filtros">Limpar</button>`}
        </div>
      </div>`;
  }

  document.addEventListener('click', ({ target }) => {
    if (!target.closest?.('[data-filtros]')) return;
    const { nome } = App.secaoAtual();
    filtrosAbertosEm = filtrosAbertosEm === nome ? null : nome;
    App.avisarMudanca();
  });

  /* O período é um só para o sistema todo: escolher "Este mês" aqui vale
     também no Histórico e nos Relatórios. Quem guarda é o App. */
  function seletorPeriodo() {
    const { periodo, inicio, fim } = App.periodo();
    const data = (qual, valor, rotulo) => html`
      <input class="entrada" type="date" data-periodo-data="${qual}" data-ao-mudar="periodo" value="${valor}" aria-label="${rotulo}">`;
    return html`
      <div class="seletor-periodo" role="group" aria-label="Período">
        <div class="segmentos">
          ${Object.entries(Listas.periodos).map(([valor, texto]) => html`
            <button type="button" class="segmento" data-periodo="${valor}" aria-pressed="${String(valor === periodo)}">${texto}</button>`)}
        </div>
        <select class="entrada" data-periodo-escolha data-ao-mudar="periodo" aria-label="Período">${opcoesHtml(Listas.periodos, periodo)}</select>
        ${periodo === 'personalizado' && html`
          <div class="seletor-periodo__datas">${data('inicio', inicio, 'De')}<span class="apoio">até</span>${data('fim', fim, 'Até')}</div>`}
      </div>`;
  }

  /* Entrega um arquivo para a pessoa salvar. */
  function baixar(nome, conteudo, tipo = 'text/plain;charset=utf-8') {
    const endereco = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const link = Object.assign(document.createElement('a'), { href: endereco, download: nome });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(endereco), 10000);
  }

  /* ======================================================================
     4. Tabela
     ====================================================================== */

  /* colunas: [{
       titulo: 'Total',
       valor: venda => Dinheiro.formatar(venda.total),
       direita: true,        // números
       principal: true,      // o nome do registro: vira o link da linha
       ordenar: 'total',     // liga o clique no título (veja "ordem")
       data: true,           // coluna de data: a ordem fala em "mais recente"
       some: true,           // não aparece no celular
       acoes: true,          // botões da linha, sempre na última coluna
       total: 'R$ 10,00'     // rodapé da coluna
     }]
     endereco: linha => App.endereco('historico', linha.id)   // a linha abre um registro
     acao: 'editar'      // ou chama uma ação, com alvo.dataset.id
     ordem: { campo: 'total', sentido: 'desce' }              // use com a ação "ordenar"
     vazio: { titulo, texto, botao }                          // quando não há linhas */
  function tabela({ colunas, linhas, titulo, endereco, acao, ordem, vazio: semLinhas, solta = false, classe = '' }) {
    if (!linhas.length && semLinhas) return vazio(semLinhas);
    const temTotal = colunas.some(coluna => coluna.total !== undefined);
    return html`
      ${ordem && ordemNoCelular(colunas, ordem)}
      <div class="tabela-area">
        <table class="tabela tabela--empilha ${solta && 'tabela--solta'} ${classe}">
          ${titulo && html`<caption class="so-leitor">${titulo}</caption>`}
          <thead><tr>${colunas.map(coluna => tituloDaColuna(coluna, ordem))}</tr></thead>
          <tbody>${linhas.map(linha => linhaDaTabela(linha, { colunas, endereco, acao }))}</tbody>
          ${temTotal && html`<tfoot><tr>${colunas.map(celulaDeTotal)}</tr></tfoot>`}
        </table>
      </div>`;
  }

  function linhaDaTabela(linha, { colunas, endereco, acao }) {
    const destino = endereco?.(linha);
    const atributos = atributosHtml({ 'data-chave': linha.id, 'data-endereco': destino, 'data-acao': acao, 'data-id': acao && linha.id });
    const abrir = conteudo => {
      if (destino) return html`<a class="link" href="${destino}">${conteudo}</a>`;
      return acao ? html`<button type="button" class="link" data-acao="${acao}" data-id="${linha.id}">${conteudo}</button>` : conteudo;
    };
    return html`<tr${atributos}>${colunas.map(coluna => {
      if (coluna.principal) return html`<th scope="row" class="tabela__principal">${abrir(coluna.valor(linha))}</th>`;
      if (coluna.acoes) return html`<td class="tabela__acoes"><div>${coluna.valor(linha)}</div></td>`;
      const conteudo = coluna.valor(linha);
      /* No celular, uma célula sem valor seria só um título solto. */
      return html`<td class="${classesDaColuna(coluna)} ${conteudo === undefined && 'tabela__some'}" data-titulo="${coluna.titulo}">${celula(conteudo)}</td>`;
    })}</tr>`;
  }

  const classesDaColuna = coluna => `${coluna.direita ? 'direita' : ''} ${coluna.some ? 'tabela__some' : ''}`.trim();

  /* O <span> mantém tudo junto quando a linha vira bloco no celular. */
  const celula = conteudo => html`<span>${conteudo}</span>`;

  const celulaDeTotal = coluna => (coluna.principal
    ? html`<th scope="row" class="tabela__principal">${coluna.total ?? 'Total'}</th>`
    : html`<td class="${classesDaColuna(coluna)} ${coluna.total === undefined && 'tabela__some'}" data-titulo="${coluna.titulo}">${coluna.total !== undefined && celula(coluna.total)}</td>`);

  /* O primeiro toque traz o mais útil: o maior número, a data mais recente ou o
     começo do alfabeto. */
  const SENTIDOS = {
    numero: { desce: 'maior primeiro', sobe: 'menor primeiro' },
    data: { desce: 'mais recentes primeiro', sobe: 'mais antigos primeiro' },
    texto: { sobe: 'A a Z', desce: 'Z a A' }
  };
  const sentidosDaColuna = coluna => SENTIDOS[coluna.direita ? 'numero' : coluna.data ? 'data' : 'texto'];

  function tituloDaColuna(coluna, ordem) {
    const classe = coluna.direita ? 'direita' : '';
    if (coluna.acoes) return html`<th scope="col"><span class="so-leitor">Ações</span></th>`;
    if (!coluna.ordenar || !ordem) return html`<th scope="col" class="${classe}">${coluna.titulo}</th>`;
    const ativa = ordem.campo === coluna.ordenar;
    const sentido = ordem.sentido === 'desce' ? 'descending' : 'ascending';
    const nomeDoIcone = ativa ? ordem.sentido : 'ordenar';
    const primeiro = Object.keys(sentidosDaColuna(coluna))[0];
    return html`
      <th scope="col" class="${classe}"${atributosHtml({ 'aria-sort': ativa && sentido })}>
        <button type="button" class="tabela__ordenar"${atributosHtml({ 'data-ativa': ativa })} data-acao="ordenar" data-campo="${coluna.ordenar}" data-primeiro="${primeiro}">${coluna.titulo}${icone(nomeDoIcone)}</button>
      </th>`;
  }

  /* No celular não há títulos de coluna para tocar, então a ordem vira lista. */
  function ordemNoCelular(colunas, ordem) {
    const opcoes = colunas.filter(coluna => coluna.ordenar).flatMap(coluna =>
      Object.entries(sentidosDaColuna(coluna)).map(([sentido, texto]) => [`${coluna.ordenar}:${sentido}`, `${coluna.titulo}: ${texto}`]));
    return html`
      <label class="tabela__ordem"><span class="apoio">Ordenar por</span>
        <select class="entrada" data-ao-mudar="ordenar">${opcoesHtml(opcoes, `${ordem.campo}:${ordem.sentido}`)}</select>
      </label>`;
  }

  /* Para a ação "ordenar" da seção:
       ordenar: alvo => { ordem = Componentes.proximaOrdem(ordem, alvo); } */
  function proximaOrdem(ordem, alvo) {
    if (alvo.tagName === 'SELECT') {
      const [campoEscolhido, sentido] = alvo.value.split(':');
      return { campo: campoEscolhido, sentido };
    }
    const { campo: clicado, primeiro } = alvo.dataset;
    const outro = ordem.sentido === 'desce' ? 'sobe' : 'desce';
    return { campo: clicado, sentido: ordem.campo === clicado ? outro : primeiro };
  }

  const comparador = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

  /* ordenar(vendas, ordem, { cliente: v => nomeDoCliente(v) })
     Sem função para o campo, usa o próprio campo do registro. */
  function ordenar(linhas, { campo: nome, sentido }, valores = {}) {
    const ler = valores[nome] || (linha => linha[nome]);
    const semValor = valor => valor === null || valor === undefined || valor === '';
    const direcao = sentido === 'desce' ? -1 : 1;
    return linhas.map(linha => [ler(linha), linha]).sort(([a], [b]) => {
      /* Quem não tem valor fica no fim, em qualquer sentido. */
      if (semValor(a) || semValor(b)) return semValor(a) - semValor(b);
      return direcao * (typeof a === 'string' ? comparador.compare(a, b) : a - b);
    }).map(([, linha]) => linha);
  }

  /* { itens, pagina, paginas, total, de, ate } */
  function paginar(linhas, pagina = 1, porPagina = 20) {
    const paginas = Math.max(1, Math.ceil(linhas.length / porPagina));
    const atual = Math.min(Math.max(1, pagina), paginas);
    const de = (atual - 1) * porPagina;
    const itens = linhas.slice(de, de + porPagina);
    return { itens, pagina: atual, paginas, total: linhas.length, de: itens.length ? de + 1 : 0, ate: de + itens.length };
  }

  /* Os botões chamam a ação "pagina", com alvo.dataset.pagina. */
  function paginacao({ pagina, paginas, total, de, ate }) {
    if (paginas === 1) return '';
    const botao = (texto, destino, nomeDoIcone) => html`
      <button type="button" class="botao" data-acao="pagina" data-pagina="${destino}"${atributosHtml({ disabled: destino < 1 || destino > paginas })}>
        ${nomeDoIcone === 'esquerda' && icone(nomeDoIcone)}${texto}${nomeDoIcone === 'direita' && icone(nomeDoIcone)}</button>`;
    return html`
      <div class="paginacao">
        <span class="apoio valor">${Numeros.inteiro(de)} a ${Numeros.inteiro(ate)} de ${Numeros.inteiro(total)}</span>
        <div class="linha">${botao('Anterior', pagina - 1, 'esquerda')}${botao('Próxima', pagina + 1, 'direita')}</div>
      </div>`;
  }

  /* O botão "Próxima" fica no fim da lista. A página nova começa no alto dela. */
  document.addEventListener('click', evento => {
    const lista = evento.target.closest('[data-pagina]')?.closest('.painel');
    if (lista?.getBoundingClientRect().top < 0) lista.scrollIntoView({ block: 'start' });
  });

  /* Clicar em qualquer parte de uma linha com endereço abre o registro. */
  document.addEventListener('click', evento => {
    const linha = evento.target.closest('tr[data-endereco]');
    if (!linha || evento.target.closest('a, button, input, select, label')) return;
    if (String(window.getSelection())) return;   // estava selecionando texto para copiar
    App.seguir(linha.dataset.endereco);
  });

  /* ======================================================================
     5. Janela, confirmação e avisos
     ====================================================================== */
  const abertas = [];   // a última é a que está na frente

  /* janela({
       titulo, conteudo,            // HTML, ou função que devolve HTML (pinta de novo após cada ação)
       largura: 'estreita' | 'media' | 'larga',
       acoes: { nome(alvo) {} },    // botões de dentro, como na seção
       botao: 'Salvar produto',     // com botao, a janela é um formulário
       aoEnviar: dados => Operacoes.salvarProduto(dados),   // recebe os campos já lidos
       sucesso: 'Produto salvo', depois: produto => {},     // se aoEnviar der certo
       perigo: true,                // botão vermelho
       rodape: html`…`,             // no lugar do rodapé padrão
       aoFechar: resultado => {}
     })
     Devolve { elemento, fechar(resultado), atualizar() }. */
  function janela(opcoes) {
    const elemento = document.createElement('dialog');
    elemento.className = `janela janela--${opcoes.largura || 'media'}`;
    const controle = { elemento, opcoes, mexida: false };
    controle.fechar = resultado => fecharJanela(controle, resultado);
    controle.pedirParaFechar = () => pedirParaFechar(controle);
    controle.atualizar = () => {
      elemento.setAttribute('aria-label', resolver(opcoes.titulo));
      Tela.pintar(elemento, molduraDaJanela(opcoes));
    };
    document.body.append(elemento);
    abertas.push(controle);
    ouvirJanela(controle);
    elemento.showModal();
    Tela.apareceu();
    controle.atualizar();
    /* A pessoa já seguiu em frente: um "salvo" antigo só cobriria os botões. */
    tirarAvisosPositivos();
    trazerAvisos();
    focarJanela(elemento);
    return controle;
  }

  function molduraDaJanela({ titulo, conteudo, botao, cancelar = 'Cancelar', perigo, rodape }) {
    const padrao = botao && html`
      <button type="button" class="botao" data-acao="fechar-janela">${cancelar}</button>
      <button class="botao ${perigo ? 'botao--perigo' : 'botao--principal'}">${resolver(botao)}</button>`;
    const pe = resolver(rodape) || padrao;
    return html`
      <header class="janela__cabeca">
        <h2 class="janela__titulo">${resolver(titulo)}</h2>
        <button type="button" class="botao botao--discreto botao--icone" data-acao="fechar-janela" aria-label="Fechar">${icone('fechar')}</button>
      </header>
      <form class="janela__forma" novalidate data-ao-enviar="enviar-janela">
        <div class="janela__corpo">${resolver(conteudo)}</div>
        ${pe && html`<footer class="janela__pe">${pe}</footer>`}
      </form>`;
  }

  function ouvirJanela(controle) {
    const { elemento, opcoes } = controle;
    const pintarDeNovo = () => Tela.quandoSoltar(() => {
      if (elemento.isConnected && typeof opcoes.conteudo === 'function') controle.atualizar();
    });
    Tela.eventos(elemento, {
      ...opcoes.acoes, 'fechar-janela': () => { pedirParaFechar(controle); }, 'enviar-janela': () => { enviarJanela(controle); }
    }, pintarDeNovo);
    ['input', 'change'].forEach(tipo => elemento.addEventListener(tipo, () => { controle.mexida = true; }));

    /* Tecla Esc e gesto de voltar do Android. */
    elemento.addEventListener('keydown', evento => {
      if (evento.key !== 'Escape' || evento.defaultPrevented) return;
      evento.preventDefault();
      pedirParaFechar(controle);
    });
    elemento.addEventListener('cancel', evento => {
      if (evento.target !== elemento) return;
      evento.preventDefault();
      pedirParaFechar(controle);
    });
    /* Clique no fundo escuro. Quem começou o clique dentro da janela estava
       selecionando texto, e não querendo sair. */
    let comecouFora = false;
    elemento.addEventListener('pointerdown', evento => { comecouFora = evento.target === elemento; });
    elemento.addEventListener('click', evento => {
      if (evento.target === elemento && comecouFora) pedirParaFechar(controle);
    });
  }

  /* No celular não abre o teclado sozinho: ele cobriria metade da janela. */
  function focarJanela(elemento) {
    const usaDedo = window.matchMedia('(pointer: coarse)').matches;
    const alvo = elemento.querySelector('[autofocus]') ||
      (!usaDedo && elemento.querySelector('.janela__corpo :is(input, select, textarea):not([type="hidden"], :disabled)'));
    elemento.tabIndex = -1;
    (alvo || elemento).focus();
  }

  function enviarJanela(controle) {
    const { aoEnviar, sucesso, depois } = controle.opcoes;
    if (!aoEnviar) return;
    const formulario = controle.elemento.querySelector('form');
    tentar(() => aoEnviar(lerFormulario(formulario), controle), {
      formulario, sucesso,
      depois: resultado => {
        controle.fechar(resultado);
        depois?.(resultado);
      }
    });
  }

  async function pedirParaFechar(controle) {
    if (controle.mexida && controle.opcoes.aoEnviar) {
      const descartar = await confirmar({
        titulo: 'Descartar o que você preencheu?', texto: 'Esta janela ainda não foi salva.',
        botao: 'Descartar', cancelar: 'Continuar preenchendo'
      });
      if (!descartar) return;
    }
    controle.fechar();
  }

  function fecharJanela({ elemento, opcoes }, resultado) {
    const posicao = abertas.findIndex(aberta => aberta.elemento === elemento);
    if (posicao < 0) return;
    abertas.splice(posicao, 1);
    trazerAvisos();
    elemento.close();
    elemento.remove();
    Tela.apareceu();
    opcoes.aoFechar?.(resultado);
  }

  const janelaDaFrente = () => abertas.at(-1) || null;
  const fecharTodas = () => [...abertas].reverse().forEach(controle => controle.fechar());
  /* Depois de uma mudança nos dados, janelas com conteúdo em função também mudam. */
  const atualizarJanelas = () => abertas.forEach(c => { if (typeof c.opcoes.conteudo === 'function') c.atualizar(); });

  window.addEventListener('beforeunload', evento => {
    if (abertas.some(controle => controle.mexida && controle.opcoes.aoEnviar)) evento.preventDefault();
  });

  /* if (await Componentes.confirmar({ titulo, texto, botao: 'Cancelar venda' })) …
     O foco começa no botão que não faz nada, para um Enter apressado não apagar. */
  function confirmar({ titulo, texto, botao, cancelar = 'Voltar', perigo = true }) {
    return new Promise(responder => {
      let resposta = false;
      const aberta = janela({
        titulo, largura: 'estreita', conteudo: html`<div class="pilha">${texto}</div>`,
        rodape: html`
          <button type="button" class="botao" data-acao="fechar-janela" autofocus>${cancelar}</button>
          <button type="button" class="botao ${perigo ? 'botao--perigo' : 'botao--principal'}" data-acao="sim">${botao}</button>`,
        acoes: { sim() { resposta = true; aberta.fechar(); } },
        aoFechar: () => responder(resposta)
      });
    });
  }

  /* tipo: "positivo", "negativo" ou "atencao"
     acao: { texto: 'Ver venda', fazer: () => {} } */
  function aviso(texto, { tipo = 'positivo', acao = null, segundos = tipo === 'positivo' ? 5 : 9 } = {}) {
    const nomes = { positivo: 'certo', negativo: 'urgente', atencao: 'alerta' };
    const elemento = document.createElement('div');
    elemento.className = `aviso aviso--${tipo}`;
    elemento.setAttribute('role', tipo === 'positivo' ? 'status' : 'alert');
    elemento.innerHTML = paraHtml(html`
      ${icone(nomes[tipo])}<span class="aviso__texto">${texto}</span>
      ${acao && html`<button type="button" class="botao" data-fazer>${acao.texto}</button>`}
      <button type="button" class="botao botao--discreto botao--icone" aria-label="Fechar aviso">${icone('fechar')}</button>`);
    elemento.addEventListener('click', evento => {
      const botao = evento.target.closest('button');
      if (!botao) return;
      elemento.remove();
      if ('fazer' in botao.dataset) acao.fazer();
    });
    /* Um "salvo" novo substitui o anterior, para não formar uma pilha. */
    if (tipo === 'positivo') tirarAvisosPositivos();
    lugarDosAvisos().append(elemento);
    Tela.apareceu();
    setTimeout(() => elemento.remove(), segundos * 1000);
  }

  /* Uma janela aberta fica acima de tudo. Para o aviso não se esconder atrás
     dela, ele vai para dentro da janela da frente. */
  const areaDeAvisos = document.createElement('div');
  areaDeAvisos.className = 'avisos';
  areaDeAvisos.id = 'avisos';
  areaDeAvisos.popover = 'manual';
  areaDeAvisos.dataset.foraDoDesenho = 'sim';

  function lugarDosAvisos() {
    (janelaDaFrente()?.elemento || document.body).append(areaDeAvisos);
    if (areaDeAvisos.showPopover && !areaDeAvisos.matches(':popover-open')) areaDeAvisos.showPopover();
    return areaDeAvisos;
  }

  /* Uma janela abriu ou fechou com um aviso na tela: o aviso vai junto. */
  const tirarAvisosPositivos = () => areaDeAvisos.querySelectorAll('.aviso--positivo').forEach(aviso => aviso.remove());
  const trazerAvisos = () => { if (areaDeAvisos.childElementCount) lugarDosAvisos(); };

  /* ======================================================================
     6. Etiqueta da OS
     ====================================================================== */

  /* acoes: HTML com botões, opcional */
  function etiquetaOS(os, { acoes = null } = {}) {
    const { atrasada } = Calculos.ordem(os);
    const classe = atrasada ? 'etiqueta--atrasada' : os.status === 'pronto' && 'etiqueta--pronta';
    const [prazo, detalhe] = prazoDaOS(os);
    return html`
      <article class="etiqueta etiqueta--viva ${classe}" data-chave="${os.id}">
        <div class="etiqueta__papel">
          <div class="etiqueta__topo">
            <a class="etiqueta__numero" href="${App.endereco('ordens', os.id)}" aria-label="Abrir OS ${os.numero}">${os.numero}</a>
            <span class="etiqueta__status">${Listas.statusOS[os.status]}</span>
          </div>
          <p class="etiqueta__modelo">${os.modelo}</p>
          <p class="etiqueta__defeito">${os.defeito}</p>
          <p class="etiqueta__pe"><span class="etiqueta__prazo">${prazo}</span><span>${detalhe}</span></p>
          ${acoes && html`<div class="etiqueta__acoes">${acoes}</div>`}
        </div>
      </article>`;
  }

  /* ["Prazo 27/12", "amanhã"] */
  function prazoDaOS(os) {
    const { atrasada, diasDeAtraso } = Calculos.ordem(os);
    if (os.status === 'entregue') return ['Entregue', Datas.formatar(os.entregueEm)];
    if (os.status === 'cancelado') return ['Cancelada', Datas.formatar(os.historico.at(-1)?.data)];
    if (os.status === 'pronto') return ['Pronta', Datas.relativa(Datas.dia(os.prontoEm))];
    if (atrasada) return [`Prazo ${Datas.curta(os.prazo)}`, `atrasada ${Texto.plural(diasDeAtraso, 'dia', 'dias')}`];
    return [`Prazo ${Datas.curta(os.prazo)}`, Datas.relativa(os.prazo)];
  }

  /* ======================================================================
     7. Gráfico: Chart.js quando há internet, tabela quando não há
     ====================================================================== */
  const FORMATOS_DE_GRAFICO = {
    dinheiro: { completo: Dinheiro.formatar, curto: Dinheiro.curto },
    inteiro: { completo: Numeros.inteiro, curto: Numeros.inteiro }
  };

  /* grafico({
       id: 'inicio-tempo', titulo: 'Faturamento e lucro',
       tipo: 'barras' (em pé) ou 'deitado' (nomes longos),
       rotulos: ['Seg', 'Ter'],
       series: [{ nome: 'Faturamento', valores: [100, 200] }, { nome: 'Lucro', valores: […], destaque: true }],
       formato: 'dinheiro' ou 'inteiro', nomeDaColuna: 'Dia', semDados: 'Nenhuma venda neste período.'
     })
     Com duas séries, a de destaque é desenhada dentro da outra: o lucro é uma
     parte do faturamento. */
  const grafico = opcoes => Tela.vivo('grafico', opcoes);
  const graficos = new Map();   // elemento → { opcoes, emNumeros, chart, assinatura }

  Tela.registrarVivo('grafico', (elemento, opcoes) => {
    encerrarGraficosSoltos();
    if (!graficos.has(elemento)) {
      graficos.set(elemento, { emNumeros: false });
      elemento.addEventListener('click', evento => {
        if (!evento.target.closest('[data-ver-numeros]')) return;
        const estado = graficos.get(elemento);
        estado.emNumeros = !estado.emNumeros;
        desenharGrafico(elemento);
      });
    }
    graficos.get(elemento).opcoes = opcoes;
    desenharGrafico(elemento);
  });

  /* Um gráfico que saiu da tela continuaria ocupando memória e ouvindo o
     tamanho da janela. */
  function encerrarGraficosSoltos() {
    graficos.forEach((estado, elemento) => {
      if (elemento.isConnected) return;
      estado.chart?.destroy();
      graficos.delete(elemento);
    });
  }

  /* Só redesenha se algo mudou, para o gráfico não piscar a cada ação. */
  function desenharGrafico(elemento) {
    const estado = graficos.get(elemento);
    const { opcoes } = estado;
    const emTabela = estado.emNumeros || !window.Chart;
    const letraPronta = document.fonts.check("12px 'Encode Sans'");
    const assinatura = JSON.stringify([opcoes.titulo, opcoes.rotulos, opcoes.series, emTabela, App.tema(), Boolean(window.Chart), letraPronta]);
    if (assinatura === estado.assinatura) return;
    estado.assinatura = assinatura;
    estado.chart?.destroy();
    estado.chart = null;
    const temDados = opcoes.series.some(serie => serie.valores.some(Boolean));
    Tela.pintar(elemento, molduraDoGrafico(opcoes, emTabela, temDados));
    if (temDados && !emTabela) estado.chart = new Chart(elemento.querySelector('canvas'), configurarGrafico(opcoes, elemento.clientWidth));
  }

  function molduraDoGrafico(opcoes, emTabela, temDados) {
    const { titulo, series, rotulos, tipo } = opcoes;
    const altura = tipo === 'deitado' ? rotulos.length * 34 + 12 : 230;
    const trocar = window.Chart && temDados && html`
      <button type="button" class="botao botao--discreto" data-ver-numeros>${icone(emTabela ? 'grafico' : 'tabela')}${emTabela ? 'Ver gráfico' : 'Ver números'}</button>`;
    return html`
      <div class="grafico__cabeca"><h2 class="titulo">${titulo}</h2>${trocar}</div>
      ${!temDados && html`<p class="apoio">${opcoes.semDados || 'Nenhuma venda neste período.'}</p>`}
      ${temDados && series.length > 1 && !emTabela && html`
        <ul class="legenda">${series.map(serie => html`
          <li><span class="legenda__cor ${serie.destaque && 'legenda__cor--destaque'}"></span>${serie.nome}</li>`)}</ul>`}
      ${temDados && (emTabela
        ? html`<div class="grafico__tabela" tabindex="0" role="region" aria-label="Números: ${titulo}">${tabelaDoGrafico(opcoes)}</div>`
        : html`<div class="grafico__area" style="height: ${altura}px"><canvas role="img" aria-label="Gráfico: ${titulo}. Use Ver números para ler os valores."></canvas></div>`)}`;
  }

  function tabelaDoGrafico({ titulo, rotulos, series, formato = 'dinheiro', nomeDaColuna = 'Nome' }) {
    const { completo } = FORMATOS_DE_GRAFICO[formato];
    return html`
      <table class="tabela tabela--solta">
        <caption class="so-leitor">${titulo}</caption>
        <thead><tr><th scope="col">${nomeDaColuna}</th>${series.map(serie => html`<th scope="col" class="direita">${serie.nome}</th>`)}</tr></thead>
        <tbody>${rotulos.map((rotulo, i) => html`
          <tr><th scope="row">${rotulo}</th>${series.map(serie => html`<td class="direita">${completo(serie.valores[i])}</td>`)}</tr>`)}</tbody>
      </table>`;
  }

  const cor = nome => getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  const LETRA = { family: "'Encode Sans', sans-serif", size: 12.5 };

  function configurarGrafico({ tipo, rotulos, series, formato = 'dinheiro' }, largura) {
    const deitado = tipo === 'deitado';
    const { completo, curto } = FORMATOS_DE_GRAFICO[formato];
    const letrasPorLinha = largura < 400 ? 14 : 26;   // o que cabe ao lado das barras
    const nomeDoEixo = nome => (deitado ? emDuasLinhas(nome, letrasPorLinha) : nome);
    const eixoDeValores = {
      beginAtZero: true, border: { display: false }, grid: { color: cor('--grafico-grade') },
      ticks: { color: cor('--tinta-2'), font: LETRA, maxTicksLimit: 5, callback: curto }, display: !deitado
    };
    const eixoDeNomes = {
      grid: { display: false }, border: { color: cor('--linha') },
      ticks: { color: cor(deitado ? '--tinta' : '--tinta-2'), font: LETRA, autoSkip: !deitado, maxRotation: 0, callback: (_, i) => nomeDoEixo(rotulos[i]) }
    };
    return {
      type: 'bar',
      data: {
        labels: rotulos,
        datasets: series.map(serie => ({
          label: serie.nome, data: serie.valores, grouped: false, order: serie.destaque ? 0 : 1,
          backgroundColor: cor(serie.destaque || series.length === 1 ? '--grafico-destaque' : '--grafico-base'),
          borderRadius: 4, maxBarThickness: 24, categoryPercentage: 0.82, barPercentage: 0.92
        }))
      },
      options: {
        indexAxis: deitado ? 'y' : 'x', responsive: true, maintainAspectRatio: false, animation: false,
        layout: { padding: { right: deitado ? 78 : 0, top: 6 } },
        interaction: { mode: 'index', intersect: false, axis: deitado ? 'y' : 'x' },
        scales: deitado ? { x: eixoDeValores, y: eixoDeNomes } : { x: eixoDeNomes, y: eixoDeValores },
        plugins: { legend: { display: false }, tooltip: dicaDoGrafico(rotulos, completo) }
      },
      plugins: deitado ? [valorNaPonta(completo)] : []
    };
  }

  /* "Película 3D iPhone 11" → ["Película", "3D iPhone 11"]. O fim do nome aparece
     inteiro, porque é nele que está o modelo: cortado, a película do iPhone 11 e a
     do 13 ficariam iguais. Se ainda faltar espaço, quem encurta é o começo. */
  function emDuasLinhas(nome, limite) {
    if (nome.length <= limite) return nome;
    const encurtar = texto => (texto.length > limite ? `${texto.slice(0, limite - 1).trim()}…` : texto);
    const palavras = nome.split(' ');
    let fim = palavras.pop();
    while (palavras.length > 1 && `${palavras.at(-1)} ${fim}`.length <= limite) fim = `${palavras.pop()} ${fim}`;
    return palavras.length ? [encurtar(palavras.join(' ')), encurtar(fim)] : encurtar(fim);
  }

  const dicaDoGrafico = (rotulos, completo) => ({
    backgroundColor: cor('--elevado'), titleColor: cor('--tinta'), bodyColor: cor('--tinta'), borderColor: cor('--linha-campo'),
    titleFont: LETRA, bodyFont: LETRA, borderWidth: 1, padding: 10, cornerRadius: 6, boxPadding: 5, usePointStyle: true,
    callbacks: {
      title: ([item]) => rotulos[item.dataIndex],
      label: item => ` ${item.dataset.label}: ${completo(item.raw)}`
    }
  });

  /* Escreve o valor na ponta da barra: no celular não existe passar o mouse. */
  const valorNaPonta = completo => ({
    id: 'valorNaPonta',
    afterDatasetsDraw(chart) {
      const { ctx, data } = chart;
      ctx.save();
      ctx.fillStyle = cor('--tinta-2');
      ctx.font = `500 ${LETRA.size}px ${LETRA.family}`;
      ctx.textBaseline = 'middle';
      /* Com faturamento e lucro na mesma barra, o texto vai depois da maior. */
      const maior = data.datasets.reduce((a, b) => (Math.max(...a.data) >= Math.max(...b.data) ? a : b));
      chart.getDatasetMeta(data.datasets.indexOf(maior)).data.forEach((barra, i) => ctx.fillText(completo(maior.data[i]), barra.x + 8, barra.y));
      ctx.restore();
    }
  });

  /* Chamado quando o Chart.js ou a letra termina de carregar. */
  const redesenharGraficos = () => Tela.ligarVivos(document, 'grafico');
  document.fonts.ready.then(redesenharGraficos);
  /* "load" de um arquivo não sobe pela página, e por isso é ouvido na descida (true). */
  document.addEventListener('load', evento => {
    if (evento.target.id === 'biblioteca-de-graficos') redesenharGraficos();
  }, true);

  /* ======================================================================
     8. Busca com sugestões
     ====================================================================== */

  /* buscador({
       id: 'os-cliente', rotulo: 'Cliente', nome: 'clienteId', placeholder,
       buscar: texto => [{ id, titulo, detalhe, fim, bloqueado: 'motivo' }],
       escolhido: { id, titulo, detalhe },    // já preenchido, opcional
       aoEscolher: opcao => {},               // null quando a pessoa limpa
       continuo: true,                        // escolher não fecha: serve para ir adicionando itens
       criar: { texto: t => `Cadastrar "${t}"`, fazer: (t, escolher) => {} },
       sugerir: true                          // mostra opções antes de digitar
     })
     Com "nome", o id escolhido vai junto em lerFormulario. */
  const buscador = opcoes => Tela.vivo('buscador', opcoes);
  const buscas = new WeakMap();

  Tela.registrarVivo('buscador', (elemento, opcoes) => {
    if (!buscas.has(elemento)) {
      buscas.set(elemento, { aberta: false, ativa: 0, resultados: [], texto: '', escolhido: null, recebido: undefined });
      ouvirBuscador(elemento);
    }
    const estado = buscas.get(elemento);
    estado.opcoes = opcoes;
    /* A seção mandou outra escolha (ou limpou): vale a dela. */
    const recebido = opcoes.escolhido?.id ?? null;
    if (recebido !== estado.recebido) Object.assign(estado, { recebido, escolhido: opcoes.escolhido || null });
    pintarBuscador(elemento);
  });

  function pintarBuscador(elemento) {
    const { opcoes, escolhido } = buscas.get(elemento);
    const guardado = opcoes.nome && html`<input type="hidden" name="${opcoes.nome}" data-tipo="escolha" value="${escolhido?.id}">`;
    Tela.pintar(elemento, html`
      <div class="campo">
        ${escolhido ? escolhaFeita(opcoes, escolhido) : campoDeBusca(buscas.get(elemento))}
        ${guardado}
        ${opcoes.ajuda && html`<p class="campo__ajuda">${opcoes.ajuda}</p>`}
        ${opcoes.nome && html`<p class="campo__erro" data-erro-de="${opcoes.nome}" hidden></p>`}
      </div>`);
  }

  const rotuloDaBusca = ({ rotulo, opcional }) =>
    html`<span class="campo__rotulo">${rotulo}${opcional && html` <span class="campo__opcional">(opcional)</span>`}</span>`;

  function escolhaFeita(opcoes, { titulo, detalhe }) {
    return html`
      <div class="campo__area" data-chave="escolha">
        ${rotuloDaBusca(opcoes)}
        <div class="buscador__escolhido">
          <span class="lista__texto"><span class="forte">${titulo}</span>${detalhe && html`<span class="apoio">${detalhe}</span>`}</span>
          <button type="button" class="botao botao--discreto" data-trocar aria-label="Trocar ${opcoes.rotulo.toLowerCase()}">Trocar</button>
        </div>
      </div>`;
  }

  function campoDeBusca({ opcoes, aberta, ativa, resultados, texto }) {
    const lista = `${opcoes.id}-lista`;
    const atributos = atributosHtml({
      type: 'text', role: 'combobox', 'aria-expanded': String(aberta), 'aria-controls': lista, 'aria-autocomplete': 'list',
      'aria-activedescendant': aberta && resultados.length && `${lista}-${ativa}`,
      placeholder: opcoes.placeholder, autocomplete: 'off', autofocus: opcoes.autofocus, enterkeyhint: 'search'
    });
    return html`
      <label class="campo__area" data-chave="busca">
        ${rotuloDaBusca(opcoes)}
        <span class="buscador__campo">${icone(opcoes.icone || 'busca')}<input class="entrada"${atributos}></span>
      </label>
      <div class="buscador__lista" role="listbox" id="${lista}" aria-label="${opcoes.rotulo}"${atributosHtml({ hidden: !aberta })}>
        ${resultados.map((opcao, i) => opcaoDaBusca(opcao, i, { lista, ativa }))}
        ${!resultados.length && html`<p class="buscador__nada">Nada encontrado para "${texto}".</p>`}
      </div>`;
  }

  function opcaoDaBusca({ titulo, detalhe, fim, bloqueado, criar }, i, { lista, ativa }) {
    return html`
      <div class="buscador__opcao" role="option" id="${lista}-${i}" data-opcao="${i}" aria-selected="${String(i === ativa)}"${atributosHtml({ 'aria-disabled': bloqueado && 'true' })}>
        ${criar && icone('mais')}
        <span class="lista__texto"><span>${titulo}</span>${(bloqueado || detalhe) && html`<span class="apoio">${bloqueado || detalhe}</span>`}</span>
        ${fim && html`<span class="valor">${fim}</span>`}
      </div>`;
  }

  function ouvirBuscador(elemento) {
    const estado = buscas.get(elemento);
    const campoDeTexto = () => elemento.querySelector('[role="combobox"]');
    const mudar = novidades => { Object.assign(estado, novidades); pintarBuscador(elemento); };

    const procurar = texto => {
      const { opcoes } = estado;
      const resultados = texto || opcoes.sugerir ? opcoes.buscar(texto) : [];
      if (opcoes.criar && texto) resultados.push({ criar: true, titulo: opcoes.criar.texto(texto) });
      mudar({ texto, resultados, ativa: 0, aberta: Boolean(texto) || resultados.length > 0 });
    };

    const escolher = opcao => {
      estado.escolhido = estado.opcoes.continuo ? null : opcao;
      const caixa = campoDeTexto();
      if (caixa) caixa.value = '';
      mudar({ aberta: false, texto: '', resultados: [] });
      tentar(() => estado.opcoes.aoEscolher?.(opcao), { formulario: elemento.closest('form, .tela') });
      elemento.dispatchEvent(new Event('change', { bubbles: true }));
      elemento.dispatchEvent(new Event('repintar', { bubbles: true }));
      if (estado.opcoes.continuo || !opcao) campoDeTexto()?.focus();
    };

    const confirmarOpcao = indice => {
      const opcao = estado.resultados[indice];
      /* Nada encontrado: seleciona o texto para a próxima leitura do código de
         barras entrar por cima, e não emendar na anterior. */
      if (!opcao) return campoDeTexto().select();
      if (opcao.bloqueado) {
        campoDeTexto().select();
        return aviso(`${opcao.titulo}: ${opcao.bloqueado}`, { tipo: 'atencao' });
      }
      if (!opcao.criar) return escolher(opcao);
      const { texto } = estado;
      mudar({ aberta: false });
      estado.opcoes.criar.fazer(texto, escolher);
    };

    elemento.addEventListener('input', evento => { if (evento.target === campoDeTexto()) procurar(evento.target.value.trim()); });
    elemento.addEventListener('focusin', evento => {
      if (evento.target === campoDeTexto() && estado.opcoes.sugerir && !estado.aberta) procurar(evento.target.value.trim());
    });
    elemento.addEventListener('focusout', evento => { if (estado.aberta && !elemento.contains(evento.relatedTarget)) mudar({ aberta: false }); });
    /* Sem isto, tocar na opção tiraria o foco do campo antes do clique. */
    elemento.addEventListener('pointerdown', evento => { if (evento.target.closest('[data-opcao]')) evento.preventDefault(); });
    elemento.addEventListener('mousedown', evento => { if (evento.target.closest('[data-opcao]')) evento.preventDefault(); });
    elemento.addEventListener('click', evento => {
      const opcao = evento.target.closest('[data-opcao]');
      if (opcao) confirmarOpcao(Number(opcao.dataset.opcao));
      else if (evento.target.closest('[data-trocar]')) escolher(null);
    });
    elemento.addEventListener('keydown', evento => {
      if (evento.target !== campoDeTexto()) return;
      const { aberta, ativa, resultados } = estado;
      const andar = passo => mudar({ ativa: (ativa + passo + resultados.length) % resultados.length });
      if (evento.key === 'Enter') {
        if (evento.target.value.trim() && !aberta) procurar(evento.target.value.trim());
        if (estado.aberta) confirmarOpcao(estado.ativa);
      } else if (evento.key === 'Escape' && aberta) mudar({ aberta: false });
      else if (evento.key === 'ArrowDown' && resultados.length) andar(1);
      else if (evento.key === 'ArrowUp' && resultados.length) andar(-1);
      else return;
      evento.preventDefault();
      elemento.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    });
  }

  /* Cliente com cadastro rápido. Passe clienteId se já houver um escolhido. */
  function buscadorDeCliente({ clienteId = null, aoEscolher, ...opcoes }) {
    const paraOpcao = c => ({ id: c.id, titulo: c.nome, detalhe: c.whatsapp ? Texto.telefone(c.whatsapp) : 'Sem telefone' });
    const atual = clienteId && Banco.buscar('clientes', clienteId);
    return buscador({
      rotulo: 'Cliente', nome: 'clienteId', icone: 'pessoa', placeholder: 'Nome ou telefone', ...opcoes,
      escolhido: atual ? paraOpcao(atual) : null,
      buscar: texto => Calculos.procurarClientes(texto).map(paraOpcao),
      aoEscolher: opcao => aoEscolher?.(opcao && Banco.buscar('clientes', opcao.id)),
      criar: {
        texto: texto => `Cadastrar "${texto}"`,
        fazer: (texto, escolher) => Dialogos.cliente({ texto, depois: cliente => escolher(paraOpcao(cliente)) })
      }
    });
  }

  /* Produtos e serviços, para ir adicionando a uma lista. aoEscolher recebe o
     registro: { tipo: 'produto' | 'servico', id, nome, preco, custo, disponivel }.
     semEstoque: true deixa escolher peça que ainda vai chegar (caso da OS). */
  function buscadorDeItem({ aoEscolher, produtos = true, servicos = true, semEstoque = false, ...opcoes }) {
    const paraOpcao = item => {
      const falta = item.tipo === 'produto' && item.disponivel < 1;
      return {
        id: item.id, item, titulo: item.nome, fim: Dinheiro.formatar(item.preco),
        detalhe: item.tipo === 'servico' ? 'Serviço' : falta ? 'Sem estoque: vai precisar comprar' : `${Texto.plural(item.disponivel, 'disponível', 'disponíveis')}${item.codigo && `, código ${item.codigo}`}`,
        bloqueado: falta && !semEstoque ? 'sem estoque disponível' : null
      };
    };
    return buscador({
      placeholder: 'Nome ou código', continuo: true, ...opcoes,
      buscar: texto => Calculos.procurarItens(texto, { produtos, servicos }).map(paraOpcao),
      aoEscolher: opcao => aoEscolher(opcao.item)
    });
  }

  /* ======================================================================
     9. Pagamento dividido e quantidade
     ====================================================================== */
  const ICONES_DE_FORMA = { pix: 'pix', dinheiro: 'dinheiro', debito: 'debito', credito: 'credito', fiado: 'fiado' };

  /* pagamento({
       id, total, pagamentos,           // a lista fica guardada na seção
       formas: ['pix', 'dinheiro', …],  // padrão: todas
       temCliente: true,                // o fiado precisa de um
       aoMudar: pagamentos => { estado.pagamentos = pagamentos; }
     })
     Um pagamento com valor null vale "o que falta" e acompanha o total. Antes
     de gravar, passe a lista por Calculos.completarPagamentos(lista, total). */
  const pagamento = opcoes => Tela.vivo('pagamento', opcoes);
  const pagamentosPorElemento = new WeakMap();

  Tela.registrarVivo('pagamento', (elemento, opcoes) => {
    if (!pagamentosPorElemento.has(elemento)) ouvirPagamento(elemento);
    pagamentosPorElemento.set(elemento, opcoes);
    Tela.pintar(elemento, pagamentoHtml(opcoes));
  });

  function pagamentoHtml({ total, pagamentos, formas = Object.keys(Listas.formas), temCliente }) {
    if (!total) return nota('Não há valor a receber.');
    const completos = Calculos.completarPagamentos(pagamentos, total);
    return html`
      <div class="pagamento__formas" role="group" aria-label="Adicionar forma de pagamento">
        ${formas.map(forma => html`
          <button type="button" class="botao pagamento__forma" data-adicionar="${forma}">${icone(ICONES_DE_FORMA[forma])}${Listas.formas[forma]}</button>`)}
      </div>
      ${completos.map((parte, i) => linhaDePagamento(parte, i, { sozinho: pagamentos.length === 1, temCliente }))}
      ${situacaoDoPagamento(completos, total)}
      <p class="campo__erro" data-erro-de="pagamentos" hidden></p>`;
  }

  function situacaoDoPagamento(completos, total) {
    if (!completos.length) return html`<p class="apoio">Escolha como o cliente vai pagar. Para dividir, escolha mais de uma forma.</p>`;
    const falta = total - Calculos.somar(completos.map(p => p.valor));
    if (falta > 0) return html`<p class="com-icone atencao">${icone('alerta')}Falta ${Dinheiro.formatar(falta)}</p>`;
    if (falta < 0) return html`<p class="com-icone negativo">${icone('urgente')}Passou ${Dinheiro.formatar(-falta)} do total</p>`;
    return html`<p class="com-icone positivo">${icone('certo')}Pagamento completo: ${Dinheiro.formatar(total)}</p>`;
  }

  function linhaDePagamento({ forma, valor, parcelas = 1, recebido, vencimento }, i, { sozinho, temCliente }) {
    const comum = { 'data-linha': i, 'data-ao-mudar': 'pagamento-linha' };
    return html`
      <div class="pagamento__linha" data-chave="${forma}-${i}">
        <div class="pagamento__cabeca">
          <span class="linha forte">${icone(ICONES_DE_FORMA[forma])}${Listas.formas[forma]}${sozinho && html`<span class="valor">${Dinheiro.formatar(valor)}</span>`}</span>
          <button type="button" class="botao botao--discreto botao--icone" data-remover="${i}" aria-label="Remover ${Listas.formas[forma]}">${icone('fechar')}</button>
        </div>
        <div class="pagamento__campos">
          ${campoDinheiro({ nome: `valor-${i}`, rotulo: 'Valor', valor, atributos: { ...comum, 'data-parte': 'valor' } })}
          ${forma === 'dinheiro' && campoDinheiro({ nome: `recebido-${i}`, rotulo: 'Dinheiro recebido', opcional: true, valor: recebido || null, atributos: { ...comum, 'data-parte': 'recebido' } })}
          ${forma === 'credito' && campo({ nome: `parcelas-${i}`, rotulo: 'Parcelas', tipo: 'escolha', valor: parcelas, opcoes: opcoesDeParcelas(valor), atributos: { ...comum, 'data-parte': 'parcelas' } })}
          ${forma === 'fiado' && campo({ nome: 'vencimento', rotulo: 'Vencimento', tipo: 'data', valor: vencimento, atributos: { ...comum, 'data-parte': 'vencimento', min: Datas.hoje() } })}
        </div>
        ${recebido > valor && html`<p class="linha linha--entre"><span>Troco</span><span class="numero-grande">${Dinheiro.formatar(recebido - valor)}</span></p>`}
        ${forma === 'fiado' && !temCliente && html`<p class="com-icone atencao">${icone('alerta')}Escolha o cliente para vender no fiado.</p>`}
      </div>`;
  }

  const opcoesDeParcelas = valor => Calculos.configuracoes().taxasCredito.map((_, i) =>
    [i + 1, i ? `${i + 1}x de ${Dinheiro.formatar(Math.round(valor / (i + 1)))}` : 'À vista']);

  function ouvirPagamento(elemento) {
    const mudar = transformar => {
      const opcoes = pagamentosPorElemento.get(elemento);
      limparErros(elemento);
      opcoes.aoMudar(transformar(opcoes.pagamentos));
      elemento.dispatchEvent(new Event('change', { bubbles: true }));
      elemento.dispatchEvent(new Event('repintar', { bubbles: true }));
    };
    const temRestante = lista => lista.some(p => p.valor === null);

    elemento.addEventListener('click', evento => {
      const { adicionar, remover } = evento.target.closest('button')?.dataset || {};
      if (adicionar) mudar(lista => [...lista, novoPagamento(adicionar, temRestante(lista))]);
      if (remover) mudar(lista => lista.filter((_, i) => i !== Number(remover)));
    });

    elemento.addEventListener('input', ({ target }) => {
      const { linha, parte } = target.dataset;
      if (linha === undefined) return;
      const lido = parte === 'valor' || parte === 'recebido' ? Dinheiro.ler(target.value) : target.value;
      if (lido === null && target.value.trim()) return;   // ainda no meio da digitação
      mudar(lista => lista.map((p, i) => {
        if (i !== Number(linha)) return p;
        if (parte === 'parcelas') return { ...p, parcelas: Number(lido) };
        /* Apagou o valor: volta a ser "o que falta", se nenhum outro já for. */
        if (parte === 'valor') return { ...p, valor: lido ?? (temRestante(lista) ? 0 : null) };
        return { ...p, [parte]: lido };
      }));
    });
  }

  const novoPagamento = (forma, jaTemRestante) => ({
    forma, valor: jaTemRestante ? 0 : null,
    ...(forma === 'credito' && { parcelas: 1 }),
    ...(forma === 'fiado' && { vencimento: Datas.somarDias(Datas.hoje(), 30) })
  });

  /* quantidade({
       id, rotulo: 'Quantidade de Cabo USB-C', valor: 2,
       minimo: 1, maximo: 10,             // o maximo só desliga o botão de mais
       aoMudar: numero => { item.quantidade = numero; }
     })
     Um número digitado acima do maximo é aceito: a seção mostra o aviso ao lado,
     em vez de trocar em silêncio o que a pessoa escreveu. */
  const quantidade = opcoes => Tela.vivo('quantidade', opcoes);
  const quantidades = new WeakMap();

  Tela.registrarVivo('quantidade', (elemento, opcoes) => {
    if (!quantidades.has(elemento)) ouvirQuantidade(elemento);
    quantidades.set(elemento, opcoes);
    const { rotulo, valor, minimo = 1, maximo = Infinity } = opcoes;
    /* aria-disabled, e não disabled: um botão desligado de verdade perde o foco.
       data-ao-mudar vazio: o campo mostra sempre o valor da seção, sem chamar
       nenhuma ação dela (quem avisa é aoMudar). */
    const botao = (passo, nome, texto, desligado) => html`
      <button type="button" class="botao botao--icone" data-passo="${passo}" aria-label="${texto}"${atributosHtml({ 'aria-disabled': desligado && 'true' })}>${icone(nome)}</button>`;
    Tela.pintar(elemento, html`
      ${botao(-1, 'menos', 'Diminuir', valor <= minimo)}
      <input class="entrada" inputmode="numeric" autocomplete="off" data-ao-mudar="" aria-label="${rotulo}" value="${valor}">
      ${botao(1, 'mais', 'Aumentar', valor >= maximo)}`);
  });

  function ouvirQuantidade(elemento) {
    const avisar = tipo => elemento.dispatchEvent(new Event(tipo, { bubbles: true }));
    const mudar = numero => {
      const { valor, minimo = 1, aoMudar } = quantidades.get(elemento);
      if (Number.isInteger(numero) && numero >= minimo && numero !== valor) aoMudar(numero);
    };
    elemento.addEventListener('click', ({ target }) => {
      const botao = target.closest('button');
      if (!botao || botao.getAttribute('aria-disabled')) return;
      mudar(quantidades.get(elemento).valor + Number(botao.dataset.passo));
      avisar('change');
    });
    elemento.addEventListener('input', ({ target }) => {
      mudar(Numeros.lerInteiro(target.value));
      avisar('repintar');
    });
    /* Saiu do campo vazio ou com letras: volta a última quantidade boa. */
    elemento.addEventListener('change', () => avisar('repintar'));
  }

  return {
    icone, tentar, mostrarErros, limparErros,
    campo, campoDinheiro, entrada, marca, lerCampo, lerFormulario,
    selo, seloOS, seloConta, seloVenda, nomeDaForma, formasDaVenda, NA_FORMA, valoresPorForma, variacao, nota, vazio, abas, segmentos, voltar, busca, filtros, seletorPeriodo, baixar,
    tabela, ordenar, proximaOrdem, paginar, paginacao,
    janela, confirmar, aviso, janelaDaFrente, fecharTodas, atualizarJanelas,
    etiquetaOS, prazoDaOS,
    grafico,
    buscador, buscadorDeCliente, buscadorDeItem, pagamento, quantidade
  };
})();
