/* ==========================================================================
   Tela: coloca o HTML na página e liga os botões às funções.
   Cada seção é uma função que devolve o HTML inteiro. Quando um dado muda,
   a função roda de novo, e "pintar" troca só o que ficou diferente.
   ========================================================================== */
const Tela = (() => {

  /* ----------------------------------------------------------------------
     Pintar
     Trocar o innerHTML inteiro seria mais curto, mas tiraria o cursor do campo
     que a pessoa está usando, apagaria o que ela digitou e fecharia listas
     abertas. Por isso comparamos o HTML novo com o que já está na tela.
     ---------------------------------------------------------------------- */
  function pintar(elemento, conteudo) {
    const molde = document.createElement('template');
    molde.innerHTML = paraHtml(conteudo);
    const devolverFoco = guardarFoco(elemento);
    igualarFilhos(elemento, molde.content);
    devolverFoco();
    ligarVivos(elemento);
  }

  function igualarFilhos(atual, novo) {
    const semPar = new Set(atual.childNodes);
    let posicao = atual.firstChild;
    for (const no of [...novo.childNodes]) {
      const par = acharPar(semPar, no);
      if (!par) {
        atual.insertBefore(no, posicao);
        continue;
      }
      semPar.delete(par);
      if (par === posicao) posicao = posicao.nextSibling;
      else atual.insertBefore(par, posicao);
      igualar(par, no);
    }
    /* Os avisos ficam dentro da janela aberta, mas não fazem parte do desenho dela. */
    semPar.forEach(no => { if (!no.dataset?.foraDoDesenho) no.remove(); });
  }

  /* Dois elementos são "o mesmo" quando têm a mesma tag e a mesma chave. Em
     listas que mudam de ordem, use data-chave="${id}" em cada linha. */
  function acharPar(candidatos, no) {
    const chave = chaveDe(no);
    for (const candidato of candidatos) {
      if (candidato.nodeName === no.nodeName && chaveDe(candidato) === chave) return candidato;
    }
    return null;
  }

  function chaveDe(no) {
    if (no.nodeType !== Node.ELEMENT_NODE) return '';
    if (ehErro(no)) return `erro-${no.dataset.erroDe || ''}`;
    const nome = no.getAttribute('name') || '';
    const opcao = no.type === 'radio' || no.type === 'checkbox' ? no.value : '';
    return no.id || no.dataset.chave || nome + opcao;
  }

  /* As mensagens de erro são escritas por Componentes.mostrarErros. Pintar de
     novo não pode apagar o erro que a pessoa ainda está lendo. */
  const ehErro = no => no.classList.contains('campo__erro');
  const DO_ERRO = ['aria-invalid', 'aria-describedby'];

  function igualar(atual, novo) {
    if (atual.nodeType !== Node.ELEMENT_NODE) {
      if (atual.nodeValue !== novo.nodeValue) atual.nodeValue = novo.nodeValue;
      return;
    }
    if (ehErro(atual)) return;
    /* <output> também tem defaultValue, mas o que ele mostra são os filhos. */
    const ehCampo = ('defaultValue' in atual && atual.tagName !== 'OUTPUT') || atual.tagName === 'SELECT';
    const padraoAntigo = ehCampo && valorPadrao(atual);
    /* Lido antes, porque igualarFilhos tira as opções e o texto do desenho novo. */
    const desejado = ehCampo && valorPadrao(novo);
    igualarAtributos(atual, novo);
    /* Componentes vivos (gráfico, busca, pagamento) cuidam do próprio interior. */
    if (!atual.dataset.vivo) igualarFilhos(atual, novo);
    if (ehCampo) igualarCampo(atual, desejado, padraoAntigo);
  }

  function igualarAtributos(atual, novo) {
    for (const { name, value } of novo.attributes) {
      if (name === 'open' || atual.getAttribute(name) === value) continue;
      atual.setAttribute(name, value);
    }
    for (const { name } of [...atual.attributes]) {
      /* "open" em <details> é escolha de quem está usando a tela. */
      if (name !== 'open' && !DO_ERRO.includes(name) && !novo.hasAttribute(name)) atual.removeAttribute(name);
    }
  }

  /* O valor que veio escrito no HTML, antes de alguém digitar. */
  function valorPadrao(campo) {
    if (campo.type === 'checkbox' || campo.type === 'radio') return campo.defaultChecked;
    if (campo.tagName !== 'SELECT') return campo.defaultValue;
    const opcoes = [...campo.options];
    return (opcoes.find(opcao => opcao.defaultSelected) || opcoes[0])?.value ?? '';
  }

  /* Campo com data-ao-mudar ou data-ao-digitar sempre mostra o que a seção
     mandou. Os outros mantêm o que a pessoa digitou, até a seção mandar um
     valor diferente do anterior. Ninguém é interrompido no meio da digitação. */
  const digitando = new WeakSet();

  function igualarCampo(campo, desejado, padraoAntigo) {
    if (digitando.has(campo) || campo.type === 'file') return;
    const daSecao = campo.matches('[data-ao-mudar], [data-ao-digitar]');
    if (!daSecao && desejado === padraoAntigo) return;
    const propriedade = typeof desejado === 'boolean' ? 'checked' : 'value';
    if (campo[propriedade] !== desejado) campo[propriedade] = desejado;
  }

  document.addEventListener('input', evento => digitando.add(evento.target), true);
  ['change', 'focusout'].forEach(tipo =>
    document.addEventListener(tipo, evento => digitando.delete(evento.target), true));

  /* A pessoa mudou algum campo e ainda não salvou? */
  function temAlteracoes(formulario) {
    return [...formulario.elements].some(campo => {
      if (!campo.name || campo.type === 'hidden') return false;
      const valor = campo.type === 'checkbox' || campo.type === 'radio' ? campo.checked : campo.value;
      return valor !== valorPadrao(campo);
    });
  }

  /* Mover um elemento de lugar tira o foco dele. Aqui o foco volta e, se o
     elemento sumiu, vai para a tela ou janela em volta, não para o começo. */
  function guardarFoco(area) {
    const focado = document.activeElement;
    if (!area.contains(focado) || focado === area) return () => {};
    const emVolta = focado.closest('.janela, .tela');
    return () => {
      if (document.activeElement === focado) return;
      (focado.isConnected ? focado : emVolta)?.focus({ preventScroll: true });
    };
  }

  /* ----------------------------------------------------------------------
     Componentes vivos: peças que guardam estado próprio ou desenham algo.
     A seção escreve ${Componentes.grafico({ id, … })} no meio do HTML; aqui
     fica só um espaço vazio, que é preenchido logo depois de pintar.
     ---------------------------------------------------------------------- */
  const tipos = {};               // { grafico: ligarGrafico, … }
  const opcoesPorId = new Map();

  const registrarVivo = (tipo, ligar) => { tipos[tipo] = ligar; };

  function vivo(tipo, opcoes) {
    opcoesPorId.set(opcoes.id, opcoes);
    return html`<div class="${tipo}" id="${opcoes.id}" data-vivo="${tipo}"></div>`;
  }

  function ligarVivos(area, tipo = null) {
    area.querySelectorAll('[data-vivo]').forEach(elemento => {
      if (tipo && elemento.dataset.vivo !== tipo) return;
      tipos[elemento.dataset.vivo](elemento, opcoesPorId.get(elemento.id));
    });
  }

  /* ----------------------------------------------------------------------
     Eventos
     Um ouvinte só, no elemento de fora. Os botões de dentro podem ser pintados
     de novo quantas vezes for preciso, que continuam funcionando.
       <button data-acao="salvar">          → acoes.salvar(botao, evento)
       <input data-ao-digitar="buscar">     → a cada letra
       <select data-ao-mudar="filtrar">     → quando o valor é confirmado
       <form data-ao-enviar="gravar">       → Enter ou botão do formulário
     ---------------------------------------------------------------------- */
  const ATRIBUTOS = { click: 'data-acao', input: 'data-ao-digitar', change: 'data-ao-mudar', submit: 'data-ao-enviar' };
  const INTERATIVOS = 'a[href], button, input, select, textarea, label, summary';

  /* depois: roda após cada ação (é assim que a seção se pinta de novo). */
  function eventos(elemento, acoes, depois = () => {}) {
    for (const [tipo, atributo] of Object.entries(ATRIBUTOS)) {
      elemento.addEventListener(tipo, evento => {
        const alvo = acharAlvo(evento, tipo, atributo);
        const acao = alvo && acoes[alvo.getAttribute(atributo)];
        if (!acao || alvo.disabled) return;
        /* Botão dentro de formulário não pode enviar o formulário junto. */
        if (tipo === 'submit' || alvo.tagName === 'BUTTON') evento.preventDefault();
        const resultado = Componentes.tentar(() => acao(alvo, evento), {
          formulario: alvo.closest('form') || elemento, digitando: tipo === 'input' || tipo === 'change'
        });
        depois();
        /* Ação que espera uma confirmação termina mais tarde: pinta de novo. */
        if (resultado instanceof Promise) resultado.then(depois);
      });
    }
    /* Pedido dos componentes vivos, depois de avisarem a seção. */
    elemento.addEventListener('repintar', depois);
  }

  /* Quem sai de um campo clicando em um botão dispara a pintura entre o apertar e
     o soltar do mouse. Se um aviso aparecesse nessa hora, o botão mudaria de lugar
     e o navegador não contaria o clique. Por isso a tela só é pintada depois que
     o botão do mouse é solto. */
  let apertando = false;
  const esperando = new Set();

  function quandoSoltar(fazer) {
    if (apertando) esperando.add(fazer);
    else fazer();
  }

  function soltou() {
    apertando = false;
    const pendentes = [...esperando];
    esperando.clear();
    pendentes.forEach(fazer => fazer());
  }

  document.addEventListener('pointerdown', () => { apertando = true; }, true);
  /* O clique vem logo depois do pointerup: a espera deixa ele acontecer antes. */
  ['pointerup', 'pointercancel'].forEach(tipo => window.addEventListener(tipo, () => setTimeout(soltou), true));
  window.addEventListener('blur', soltou);
  document.addEventListener('click', () => { apertando = false; }, true);

  /* Uma linha de tabela pode ser clicável e ter botões dentro. O clique vale
     para o que estiver mais perto do dedo. */
  function acharAlvo(evento, tipo, atributo) {
    if (tipo !== 'click') return evento.target.closest(`[${atributo}]`);
    const alvo = evento.target.closest(`[${atributo}], ${INTERATIVOS}`);
    return alvo?.hasAttribute(atributo) ? alvo : null;
  }

  /* Muita gente dá dois cliques em tudo. O primeiro abre uma tela, uma janela ou
     um aviso, e o segundo cairia no que apareceu naquele lugar. Quem põe algo
     novo na tela chama "apareceu", e por um instante o clique repetido é
     ignorado, antes de chegar a qualquer botão ou link. */
  let apareceuEm = -Infinity;
  let anterior = { quando: -Infinity, x: 0, y: 0 };
  const apareceu = () => { apareceuEm = performance.now(); };

  document.addEventListener('click', evento => {
    const atual = { quando: performance.now(), x: evento.clientX, y: evento.clientY };
    const repetido = evento.detail > 1 || (evento.pointerType === 'touch' && toqueRepetido(anterior, atual));
    anterior = atual;
    if (!repetido || atual.quando - apareceuEm > 600) return;
    evento.preventDefault();
    evento.stopPropagation();
  }, true);

  /* Nem todo celular informa que o toque foi duplo. Valem dois toques rápidos no
     mesmo lugar. Menos de 30 ms é o navegador repassando o toque de um rótulo
     para a caixa de marcar dele. */
  function toqueRepetido(antes, agora) {
    const espera = agora.quando - antes.quando;
    return espera > 30 && espera < 350 && Math.hypot(agora.x - antes.x, agora.y - antes.y) < 30;
  }

  return { pintar, quandoSoltar, vivo, registrarVivo, ligarVivos, eventos, temAlteracoes, apareceu };
})();
