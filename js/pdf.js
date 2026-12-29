/* ==========================================================================
   Salva um documento em PDF, sem abrir a janela de impressão.

   O desenho do papel fica em um lugar só: no HTML e no CSS da impressão. Aqui o
   navegador arruma esse HTML em uma folha escondida, e cada letra, fio e
   desenho é copiado para o PDF na mesma posição. Se a OS mudar, o PDF muda junto.

   1. Salvar     2. Ler a folha     3. Dividir em páginas     4. Desenhar
   ========================================================================== */
const Pdf = (() => {
  /* Medidas da folha A4, em milímetros. */
  const FOLHA = { largura: 210, altura: 297, margem: 14 };
  const ALTURA_UTIL = FOLHA.altura - 2 * FOLHA.margem;
  const MM_POR_PIXEL = 25.4 / 96;
  const PT_POR_PIXEL = 72 / 96;

  /* ======================================================================
     1. Salvar
     ====================================================================== */

  /* conteudo: o mesmo HTML que iria para Documentos.imprimir em folha A4. */
  async function salvar(conteudo, nome) {
    await carregarBibliotecas();
    const folha = await montarFolha(conteudo);
    try {
      const arquivo = `${nomeSeguro(nome)}.pdf`;
      Componentes.baixar(arquivo, desenhar(folha, nome).output('arraybuffer'), 'application/pdf');
      return arquivo;
    } finally {
      folha.remove();
    }
  }

  /* São 500 KB que só servem aqui, e por isso não pesam na abertura do sistema.
     Ficam na pasta do projeto para não depender do site de outra empresa. */
  const carregarBibliotecas = () =>
    Promise.all(['js/bibliotecas/jspdf.umd.min.js', 'js/bibliotecas/fontes-do-pdf.js'].map(carregarScript));

  const carregando = {};
  function carregarScript(endereco) {
    carregando[endereco] ||= new Promise((certo, errado) => {
      const script = Object.assign(document.createElement('script'), { src: endereco, onload: certo });
      script.onerror = () => {
        delete carregando[endereco];
        script.remove();
        /* Aberto do computador, só falta se a pasta sumiu. No site, é a internet. */
        const motivo = location.protocol === 'file:' ? 'Falta a pasta "js/bibliotecas", que gera o PDF.' : 'Sem internet para carregar o gerador de PDF.';
        errado(new ErroDeRegra(`${motivo} Por enquanto, use "Imprimir" e escolha "Salvar como PDF".`));
      };
      document.head.append(script);
    });
    return carregando[endereco];
  }

  /* Caracteres que o Windows não aceita em nome de arquivo. */
  const nomeSeguro = nome => nome.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '');

  /* ======================================================================
     2. Ler a folha
     Todas as medidas saem daqui em milímetros, contadas do canto de cima.
     ====================================================================== */
  async function montarFolha(conteudo) {
    const folha = Object.assign(document.createElement('div'), { className: 'papel papel--a4 papel--escondido', innerHTML: paraHtml(conteudo) });
    document.body.append(folha);
    await Promise.all([document.fonts.ready, ...[...folha.querySelectorAll('img')].map(imagem => imagem.decode().catch(() => imagem.remove()))]);
    return folha;
  }

  function medir(folha, { left, right, top, bottom }) {
    const canto = folha.getBoundingClientRect();
    const mm = pixels => pixels * MM_POR_PIXEL;
    return { esquerda: mm(left - canto.left), direita: mm(right - canto.left), topo: mm(top - canto.top), fim: mm(bottom - canto.top) };
  }

  /* Letra por letra, porque só o navegador sabe onde cada linha quebrou. */
  function lerTextos(folha) {
    const textos = [];
    const nos = document.createTreeWalker(folha, NodeFilter.SHOW_TEXT);
    while (nos.nextNode()) {
      const linhas = linhasDoTexto(nos.currentNode);
      const estilo = getComputedStyle(nos.currentNode.parentElement);
      textos.push(...linhas.map(({ texto, caixa }) => ({
        tipo: 'texto', texto, ...medir(folha, caixa), letra: letraDoPdf(estilo), tamanho: parseFloat(estilo.fontSize) * PT_POR_PIXEL
      })));
    }
    return textos;
  }

  function linhasDoTexto(no) {
    const linhas = [];
    const trecho = document.createRange();
    let posicao = 0;
    for (const letra of no.data) {
      trecho.setStart(no, posicao);
      trecho.setEnd(no, posicao += letra.length);
      const { left, right, top, bottom, width } = trecho.getBoundingClientRect();
      const espaco = /\s/.test(letra);
      /* Sem largura: espaço que o HTML ignora. Um acento solto também não tem,
         mas pertence à letra anterior. */
      if (!width && (espaco || !linhas.length)) continue;
      if (width && Math.abs(top - (linhas.at(-1)?.caixa.top ?? Infinity)) > 1) linhas.push({ texto: '', caixa: { left, right, top, bottom } });
      linhas.at(-1).texto += espaco ? ' ' : letra;
      if (width) linhas.at(-1).caixa.right = right;
    }
    return linhas.filter(linha => linha.texto.trim());
  }

  function letraDoPdf({ fontWeight, fontStretch }) {
    if (fontWeight < 600) return 'normal';
    return parseFloat(fontStretch) <= 80 ? 'numero' : 'forte';
  }

  const LADOS = {
    Top: ({ left, right, top }, meio) => ({ left, right, top: top + meio, bottom: top + meio }),
    Bottom: ({ left, right, bottom }, meio) => ({ left, right, top: bottom - meio, bottom: bottom - meio }),
    Left: ({ left, top, bottom }, meio) => ({ left: left + meio, right: left + meio, top, bottom }),
    Right: ({ right, top, bottom }, meio) => ({ left: right - meio, right: right - meio, top, bottom })
  };

  function lerFios(folha) {
    return [...folha.querySelectorAll(':not(svg, svg *)')].flatMap(elemento => {
      const estilo = getComputedStyle(elemento);
      return Object.entries(LADOS).map(([lado, linha]) => {
        const grossura = parseFloat(estilo[`border${lado}Width`]);
        return grossura > 0 && {
          tipo: 'fio', ...medir(folha, linha(elemento.getBoundingClientRect(), grossura / 2)),
          grossura: grossura * MM_POR_PIXEL, cor: estilo[`border${lado}Color`]
        };
      }).filter(Boolean);
    });
  }

  /* A etiqueta do número e os sinais do checklist. O contorno vira uma sequência
     de pontos bem próximos, e assim serve para qualquer forma. */
  function lerDesenhos(folha) {
    return [...folha.querySelectorAll('svg path, svg circle')].map(forma => {
      const naTela = forma.getScreenCTM();
      const passos = Math.ceil(forma.getTotalLength() * naTela.a * MM_POR_PIXEL / .15);
      const pontos = Array.from({ length: passos + 1 }, (_, i) => {
        const { x, y } = forma.getPointAtLength(forma.getTotalLength() * i / passos).matrixTransform(naTela);
        const { esquerda, topo } = medir(folha, { left: x, right: x, top: y, bottom: y });
        return [esquerda, topo];
      });
      return {
        tipo: 'desenho', pontos, ...medir(folha, forma.getBoundingClientRect()),
        grossura: parseFloat(getComputedStyle(forma).strokeWidth) * naTela.a * MM_POR_PIXEL
      };
    });
  }

  /* O logo passa por um canvas para virar PNG: o PDF não aceita todo formato. */
  function lerImagens(folha) {
    return [...folha.querySelectorAll('img')].map(imagem => {
      const { naturalWidth: largura, naturalHeight: altura } = imagem;
      const canvas = Object.assign(document.createElement('canvas'), { width: largura, height: altura });
      canvas.getContext('2d').drawImage(imagem, 0, 0);
      const { esquerda, direita, topo, fim } = medir(folha, imagem.getBoundingClientRect());
      /* O mesmo que object-fit: contain, encostado à esquerda e no meio da altura. */
      const escala = Math.min((direita - esquerda) / largura, (fim - topo) / altura);
      return {
        tipo: 'imagem', dados: canvas.toDataURL('image/png'), esquerda, topo: topo + (fim - topo - altura * escala) / 2, fim,
        largura: largura * escala, altura: altura * escala
      };
    });
  }

  /* ======================================================================
     3. Dividir em páginas
     ====================================================================== */

  /* O que não pode ser cortado: cada linha escrita e o que o CSS da impressão já
     mantém inteiro, como a linha de uma tabela ou o termo de garantia. */
  function lerBlocos(folha, pecas) {
    const inteiros = [...folha.querySelectorAll('*')].flatMap(elemento => {
      const { breakInside, breakAfter } = getComputedStyle(elemento);
      const { left, right, top, bottom } = elemento.getBoundingClientRect();
      const proximo = breakAfter === 'avoid' && elemento.nextElementSibling;
      /* Com "break-after: avoid", o bloco vai até encostar no seguinte. */
      const fim = proximo ? proximo.getBoundingClientRect().top + 1 : bottom;
      return breakInside === 'avoid' || proximo ? [medir(folha, { left, right, top, bottom: fim })] : [];
    });
    return [...inteiros, ...pecas];
  }

  /* Devolve onde cada página começa: [0], quando tudo cabe em uma. */
  function dividir(blocos, altura) {
    const inicios = [0];
    while (altura - inicios.at(-1) > ALTURA_UTIL + .5) {
      const inicio = inicios.at(-1);
      let corte = inicio + ALTURA_UTIL;
      /* Sobe o corte até ele não passar no meio de nada. */
      for (let cortados; (cortados = blocos.filter(b => b.topo > inicio + .1 && b.topo < corte - .1 && b.fim > corte + .1)).length;) {
        corte = Math.min(...cortados.map(b => b.topo));
      }
      inicios.push(corte);
    }
    return inicios;
  }

  /* ======================================================================
     4. Desenhar
     ====================================================================== */
  function desenhar(folha, titulo) {
    const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
    doc.setProperties({ title: titulo });
    doc.setLanguage('pt-BR');
    prepararLetras(doc);

    const pecas = [...lerFios(folha), ...lerDesenhos(folha), ...lerImagens(folha), ...lerTextos(folha)];
    const { fim } = medir(folha, folha.getBoundingClientRect());
    const inicios = dividir(lerBlocos(folha, pecas), fim);
    inicios.forEach((inicio, i) => {
      if (i) doc.addPage();
      /* A primeira página leva também o que passa um fio acima da folha, como a
         letra do nome da loja. */
      const desde = i ? inicio - .1 : -Infinity;
      const ateOnde = (inicios[i + 1] ?? Infinity) - .1;
      pecas.filter(peca => peca.topo >= desde && peca.topo < ateOnde)
        .forEach(peca => DESENHAR[peca.tipo](doc, peca, y => y - inicio + FOLHA.margem));
      if (inicios.length > 1) numerarPagina(doc, `${titulo}: página ${i + 1} de ${inicios.length}`);
    });
    return doc;
  }

  const LETRAS = ['normal', 'forte', 'numero'];
  function prepararLetras(doc) {
    LETRAS.forEach(letra => {
      doc.addFileToVFS(`${letra}.ttf`, FONTES_DO_PDF[letra]);
      doc.addFont(`${letra}.ttf`, letra, 'normal');
    });
  }

  /* A linha de base fica a 82,4% da altura da letra: 2060 de 2060 + 440, as
     medidas da Encode Sans. */
  const LINHA_DE_BASE = 2060 / 2500;
  const noPapel = x => x + FOLHA.margem;

  const DESENHAR = {
    /* A largura vem do navegador, e a letra é esticada ou apertada até ela. */
    texto(doc, { texto, letra, tamanho, esquerda, direita, topo, fim }, altura) {
      const escrito = soComLetrasConhecidas(texto);
      doc.setFont(letra, 'normal');
      doc.setFontSize(tamanho);
      doc.text(escrito, noPapel(esquerda), altura(topo + (fim - topo) * LINHA_DE_BASE), {
        horizontalScale: (direita - esquerda) / doc.getTextWidth(escrito)
      });
    },
    fio(doc, { esquerda, direita, topo, fim, grossura, cor }, altura) {
      doc.setLineWidth(grossura);
      doc.setLineCap('butt');
      doc.setDrawColor(...cor.match(/\d+/g).slice(0, 3).map(Number));
      doc.line(noPapel(esquerda), altura(topo), noPapel(direita), altura(fim));
    },
    desenho(doc, { pontos, grossura }, altura) {
      doc.setLineWidth(grossura);
      doc.setLineCap('round');
      doc.setLineJoin('round');
      doc.setDrawColor(0, 0, 0);
      pontos.forEach(([x, y], i) => doc[i ? 'lineTo' : 'moveTo'](noPapel(x), altura(y)));
      doc.stroke();
    },
    imagem(doc, { dados, esquerda, topo, largura, altura: alta }, altura) {
      doc.addImage(dados, 'PNG', noPapel(esquerda), altura(topo), largura, alta);
    }
  };

  /* Um emoji no nome do cliente não existe na fonte. Sem a troca, sairia em branco. */
  const soComLetrasConhecidas = texto =>
    [...texto.normalize('NFC')].map(letra => (letra === ' ' || FONTES_DO_PDF.letras.includes(letra) ? letra : '?')).join('');

  function numerarPagina(doc, texto) {
    doc.setFont('normal', 'normal');
    doc.setFontSize(8.5);
    doc.text(soComLetrasConhecidas(texto), FOLHA.largura / 2, FOLHA.altura - 7, { align: 'center' });
  }

  return { salvar };
})();
