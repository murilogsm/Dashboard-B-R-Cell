/* ==========================================================================
   Configurações: uma aba para cada assunto, cada uma com o seu endereço.
     #/configuracoes/loja        1. Loja e logo
     #/configuracoes/meta        2. Meta do mês
     #/configuracoes/taxas       3. Taxas da maquininha
     #/configuracoes/equipe      4. Equipe e comissões
     #/configuracoes/mensagens   5. Mensagens do WhatsApp
     #/configuracoes/backup      6. Backup, exemplos e recomeço
   O registro das abas e das ações fica no fim do arquivo.
   ========================================================================== */
(() => {
  const { campo, campoDinheiro, entrada, icone } = Componentes;

  /* O que mudou nesta aba e ainda não foi salvo, quando não basta olhar os
     campos: a logo escolhida, a tabela de taxas e o texto de cada mensagem. */
  const rascunho = {};
  const limparRascunho = () => Object.assign(rascunho, {
    logo: null,       // null = a que está salva, '' = removida
    parcelas: null,   // máximo de parcelas, null = o que está salvo
    taxas: {},        // { debito: 150, 'credito-3': null }, null = em branco ou errada
    textos: {}        // { pronto: 'Olá, {cliente}!…' }
  });

  /* O valor veio de fábrica, e o dono ainda não confirmou? */
  const ehExemplo = nome => Calculos.configuracoes().exemplos.includes(nome);

  /* Grava só o que foi passado: os campos das outras abas continuam marcados
     como exemplo até o dono passar por eles. */
  function salvar(mudancas, aviso) {
    Operacoes.salvarConfiguracoes(mudancas);
    limparRascunho();
    App.tudoSalvo();
    Componentes.aviso(aviso);
  }

  /* Um botão comum no lugar do campo de arquivo do navegador, que aparece em
     inglês em alguns aparelhos. A ação recebe o campo que está escondido. */
  const botaoDeArquivo = ({ texto, acao, aceita = '', classe = '', nomeDoIcone }) => html`
    <button type="button" class="botao ${classe}" data-acao="abrir-arquivo">${icone(nomeDoIcone)}${texto}</button>
    <input type="file" accept="${aceita}" data-ao-mudar="${acao}" hidden>`;

  /* Esvazia o campo depois de ler: sem isso, escolher o mesmo arquivo de novo
     não faria nada, porque para o navegador nada mudou. */
  function pegarArquivo(alvo) {
    const [arquivo] = alvo.files;
    alvo.value = '';
    return arquivo;
  }

  /* Palavras entre chaves, como {cliente}. Pega também a que ficou sem fechar. */
  const ENTRE_CHAVES = /(\{[^{}]*\}|\{[^{}\s]*)/g;
  const palavrasErradas = (texto, certas) =>
    [...new Set(texto.match(ENTRE_CHAVES))].filter(palavra => !certas.includes(palavra.slice(1, -1)));

  /* ======================================================================
     1. Loja e logo
     ====================================================================== */
  const logoAtual = () => rascunho.logo ?? Calculos.configuracoes().logo;
  const logoMudou = () => logoAtual() !== Calculos.configuracoes().logo;

  const CAMPOS_DE_EXEMPLO_DA_LOJA = ['whatsapp', 'endereco', 'garantiaDias', 'termoGarantia'];

  function desenharLoja() {
    const exemplos = CAMPOS_DE_EXEMPLO_DA_LOJA.filter(ehExemplo).length;
    return html`
      <form data-ao-enviar="salvar-loja" data-avisar-ao-sair="${logoMudou() && 'sim'}" novalidate>
        <div class="dois dois--maior">
          ${painelDosDados()}
          ${painelDaLogo()}
          ${painelDaGarantia()}
        </div>
        <div class="barra-fixa">
          <span class="apoio">${exemplos > 0 && Texto.plural(exemplos, 'valor de exemplo', 'valores de exemplo')}</span>
          <button class="botao botao--principal configuracoes-salvar">Salvar dados da loja</button>
        </div>
      </form>`;
  }

  function painelDosDados() {
    const { nomeLoja, whatsapp, endereco, documento } = Calculos.configuracoes();
    return html`
      <section class="painel pilha">
        <h2 class="titulo">Dados da loja</h2>
        <div class="campos configuracoes-dados">
          ${campo({
            nome: 'nomeLoja', rotulo: 'Nome', valor: nomeLoja, obrigatorio: 'Digite o nome da loja.', classe: 'c6', atributos: { maxlength: 40 }
          })}
          ${campo({
            nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'telefone', valor: whatsapp, exemplo: ehExemplo('whatsapp'), classe: 'c6',
            obrigatorio: 'Digite o número com DDD, como (65) 90000-0101.'
          })}
          ${campo({
            nome: 'endereco', rotulo: 'Endereço', valor: endereco, exemplo: ehExemplo('endereco'), obrigatorio: 'Digite o endereço da loja.',
            atributos: { maxlength: 140 }, ajuda: 'Sai nos comprovantes e na mensagem que avisa que o aparelho está pronto.'
          })}
          ${campo({
            nome: 'documento', rotulo: 'CNPJ ou CPF', valor: documento, opcional: true, classe: 'c6', atributos: { maxlength: 20 }
          })}
        </div>
      </section>`;
  }

  function painelDaGarantia() {
    const { garantiaDias, termoGarantia } = Calculos.configuracoes();
    return html`
      <section class="painel pilha">
        <h2 class="titulo">Garantia</h2>
        <div class="campos">
          ${campo({
            nome: 'garantiaDias', rotulo: 'Garantia padrão, em dias', tipo: 'inteiro', valor: garantiaDias, exemplo: ehExemplo('garantiaDias'),
            obrigatorio: 'Digite quantos dias. Sem garantia, digite 0.', classe: 'c6', atributos: { maxlength: 4 }, ajuda: 'Já vem preenchida em cada OS nova.'
          })}
          ${campo({
            nome: 'termoGarantia', rotulo: 'Termo de garantia', tipo: 'texto-longo', valor: termoGarantia, exemplo: ehExemplo('termoGarantia'),
            obrigatorio: 'Escreva o termo de garantia.', atributos: { rows: 6 },
            ajuda: 'Sai impresso na OS. No lugar de {dias} entra o número de dias da garantia.'
          })}
        </div>
      </section>`;
  }

  /* Uma logo escura some no menu do tema escuro, e uma clara some no papel. Por
     isso a prévia mostra os dois fundos antes de salvar. */
  function painelDaLogo() {
    const logo = logoAtual();
    const { nomeLoja } = Calculos.configuracoes();
    const previa = (fundo, texto) => html`
      <figure class="configuracoes-fundo configuracoes-fundo--${fundo}">
        ${logo ? html`<img class="marca__logo" src="${logo}" alt="Logo em ${texto}">` : html`<span class="marca__nome">${nomeLoja}</span>`}
      </figure>`;
    return html`
      <section class="painel pilha configuracoes-logo">
        <h2 class="titulo">Logo</h2>
        <div class="configuracoes-fundos">${previa('escuro', 'fundo escuro')}${previa('claro', 'fundo claro')}</div>
        <p class="apoio">${logo
          ? 'Aparece no menu e nos comprovantes. Se ela sumir em um dos fundos, escolha outra versão.'
          : 'Sem logo, o menu e os comprovantes mostram o nome da loja.'}</p>
        <div class="linha">
          ${botaoDeArquivo({ texto: logo ? 'Trocar logo' : 'Escolher logo', acao: 'escolher-logo', aceita: 'image/png,image/jpeg,image/webp', nomeDoIcone: 'imagem' })}
          ${logo && html`<button type="button" class="botao botao--discreto negativo" data-acao="remover-logo">Remover</button>`}
        </div>
        <p class="campo__erro" data-erro-de="logo" hidden></p>
        ${logoMudou() && Componentes.nota('Salve os dados da loja para a mudança valer.')}
      </section>`;
  }

  function salvarLoja(formulario) {
    const dados = Componentes.lerFormulario(formulario);
    const documento = formatarDocumento(dados.documento);
    const [errada] = palavrasErradas(dados.termoGarantia, ['dias']);
    const erros = {
      ...(![10, 11].includes(dados.whatsapp.length) && { whatsapp: 'Digite o número com DDD, como (65) 90000-0101.' }),
      ...(documento === null && { documento: 'Digite os 14 números do CNPJ ou os 11 do CPF.' }),
      ...(errada && { termoGarantia: `${errada} não funciona aqui. A única palavra entre chaves do termo é {dias}.` })
    };
    if (Object.keys(erros).length) throw new ErroDeFormulario(erros);
    salvar({ ...dados, documento, logo: logoAtual() }, 'Dados da loja salvos');
  }

  /* "12345678000190" → "12.345.678/0001-90". Vazio continua vazio, e null quer
     dizer que falta ou sobra número. Desde 2026 o CNPJ também pode ter letras. */
  function formatarDocumento(texto) {
    const limpo = texto.toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (!limpo) return '';
    if (/^\d{11}$/.test(limpo)) return limpo.replace(/(...)(...)(...)(..)/, '$1.$2.$3-$4');
    if (/^[0-9A-Z]{12}\d{2}$/.test(limpo)) return limpo.replace(/(..)(...)(...)(....)(..)/, '$1.$2.$3/$4-$5');
    return null;
  }

  /* --- Logo: diminuir antes de guardar -----------------------------------
     O navegador guarda pouca coisa, e uma foto do celular ocuparia o lugar de
     milhares de vendas. No menu ela aparece com no máximo 176 px de largura. */
  const LADO_DA_LOGO = 480;
  const TAMANHO_DA_LOGO = 200000;   // caracteres

  async function escolherLogo(alvo) {
    const arquivo = pegarArquivo(alvo);
    if (arquivo) rascunho.logo = diminuir(await abrirImagem(arquivo));
  }

  async function abrirImagem(arquivo) {
    const imagem = new Image();
    imagem.src = URL.createObjectURL(arquivo);
    try {
      await imagem.decode();
      return imagem;
    } catch {
      throw new ErroDeRegra('Este arquivo não abriu como imagem. Escolha uma em PNG, JPG ou WebP.', 'logo');
    } finally {
      URL.revokeObjectURL(imagem.src);
    }
  }

  function diminuir(imagem) {
    const maior = Math.max(imagem.naturalWidth, imagem.naturalHeight);
    let lado = Math.min(LADO_DA_LOGO, maior);
    let texto = redesenhar(imagem, lado / maior);
    while (texto.length > TAMANHO_DA_LOGO) {
      lado *= 0.75;
      texto = redesenhar(imagem, lado / maior);
    }
    return texto;
  }

  /* Devolve a imagem em texto (data:image/…). O PNG guarda a transparência, e o
     JPEG ocupa menos quando ela não existe. */
  function redesenhar(imagem, escala) {
    const quadro = document.createElement('canvas');
    quadro.width = Math.max(1, Math.round(imagem.naturalWidth * escala));
    quadro.height = Math.max(1, Math.round(imagem.naturalHeight * escala));
    const pincel = quadro.getContext('2d');
    pincel.imageSmoothingQuality = 'high';
    pincel.drawImage(imagem, 0, 0, quadro.width, quadro.height);
    return temTransparencia(pincel, quadro) ? quadro.toDataURL('image/png') : quadro.toDataURL('image/jpeg', 0.9);
  }

  /* Cada ponto da imagem são quatro números: vermelho, verde, azul e opacidade. */
  function temTransparencia(pincel, { width, height }) {
    const pontos = pincel.getImageData(0, 0, width, height).data;
    for (let i = 3; i < pontos.length; i += 4) {
      if (pontos[i] < 255) return true;
    }
    return false;
  }

  /* ======================================================================
     2. Meta do mês
     ====================================================================== */
  function desenharMeta() {
    return html`
      <div class="dois">
        <form class="painel pilha" data-ao-enviar="salvar-meta" data-avisar-ao-sair novalidate>
          <h2 class="titulo">Meta do mês</h2>
          ${campoDinheiro({
            nome: 'metaMensal', rotulo: 'Quanto a loja quer vender por mês', valor: Calculos.configuracoes().metaMensal || null, seVazio: 0,
            exemplo: ehExemplo('metaMensal'), ajuda: 'Vale para todos os meses, até você mudar. Deixe em branco para ficar sem meta.'
          })}
          <div class="linha"><button class="botao botao--principal">Salvar meta</button></div>
        </form>
        ${andamentoDaMeta()}
      </div>`;
  }

  function andamentoDaMeta() {
    const meta = Calculos.meta();
    if (!meta.alvo) {
      return html`<section class="painel">${Componentes.vazio({
        icone: 'alvo', titulo: 'Sem meta', texto: 'Digite quanto a loja quer vender. Aqui aparece quanto falta e quanto dá por dia.'
      })}</section>`;
    }
    const item = (rotulo, valor) => html`
      <div class="faixa__item"><span class="faixa__rotulo">${rotulo}</span><span class="faixa__valor">${Dinheiro.formatar(valor)}</span></div>`;
    return html`
      <section class="painel pilha">
        <h2 class="titulo">${Texto.maiuscula(Datas.nomeDoMes(Datas.hoje()))}</h2>
        ${meta.falta > 0 ? porDia(meta) : metaBatida(meta)}
        ${barraDeProgresso(meta.progresso, meta.falta > 0 ? 'neutro' : 'positivo', 'Quanto da meta já foi vendido')}
        <div class="faixa">${item('Vendido', meta.vendido)}${item('Falta', meta.falta)}</div>
      </section>`;
  }

  const porDia = ({ porDia: valor, diasRestantes }) => html`
    <div class="pilha pilha--p">
      <p class="apoio">Para chegar à meta, venda por dia</p>
      <p class="numero-chave">${Dinheiro.formatar(valor)}</p>
      <p class="apoio">${diasRestantes === 1 ? 'Hoje é o último dia do mês.' : `Faltam ${diasRestantes} dias, contando hoje.`}</p>
    </div>`;

  const metaBatida = ({ vendido, alvo }) => html`
    <div class="pilha pilha--p">
      <p class="com-icone positivo">${icone('certo')}<span>Meta batida</span></p>
      <p class="numero-chave">${Numeros.porcentagem(vendido / alvo, 0)}</p>
      <p class="apoio">da meta de ${Dinheiro.formatar(alvo)}</p>
    </div>`;

  /* fracao: 0.74 enche 74% da barra. O texto ao lado repete o número, para
     ninguém depender só do desenho. */
  function barraDeProgresso(fracao, tom, rotulo) {
    const porcento = Math.min(100, Math.round(fracao * 100));
    return html`
      <div class="configuracoes-barra">
        <div class="progresso progresso--${tom}" role="progressbar" aria-label="${rotulo}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${porcento}">
          <div class="progresso__feito" style="width: ${porcento}%"></div>
        </div>
        <span class="valor">${Numeros.porcentagem(fracao, 0)}</span>
      </div>`;
  }

  /* ======================================================================
     3. Taxas da maquininha
     ====================================================================== */
  const LIMITE_DE_PARCELAS = 24;
  const maximoDeParcelas = () => rascunho.parcelas ?? Calculos.configuracoes().taxasCredito.length;

  /* Uma linha da tabela para cada jeito de passar o cartão:
     { nome: 'credito-3', texto: 'Crédito em 3x', salva: 560 } */
  function linhasDeTaxa() {
    const { taxaDebito, taxasCredito } = Calculos.configuracoes();
    const credito = Array.from({ length: maximoDeParcelas() }, (_, i) => ({
      nome: `credito-${i + 1}`, texto: Componentes.nomeDaForma({ forma: 'credito', parcelas: i + 1 }), salva: taxasCredito[i] ?? null
    }));
    return [{ nome: 'debito', texto: Componentes.nomeDaForma({ forma: 'debito' }), salva: taxaDebito }, ...credito];
  }

  const taxaAtual = ({ nome, salva }) => (nome in rascunho.taxas ? rascunho.taxas[nome] : salva);
  const taxasMudaram = () => maximoDeParcelas() !== Calculos.configuracoes().taxasCredito.length ||
    linhasDeTaxa().some(linha => taxaAtual(linha) !== linha.salva);

  function desenharTaxas() {
    return html`
      <form data-ao-enviar="salvar-taxas" data-avisar-ao-sair="${taxasMudaram() && 'sim'}" novalidate>
        <div class="dois dois--maior">
          <section class="painel painel--justo">
            <div class="painel__cabeca">
              <h2 class="titulo">Taxas da maquininha ${ehExemplo('taxas') && html`<span class="exemplo">exemplo</span>`}</h2>
              <div class="linha">
                <span class="apoio" aria-hidden="true">Parcelar em até</span>
                ${Componentes.quantidade({
                  id: 'configuracoes-parcelas', rotulo: 'Parcelar em até quantas vezes', valor: maximoDeParcelas(), maximo: LIMITE_DE_PARCELAS,
                  aoMudar: numero => { rascunho.parcelas = Math.min(numero, LIMITE_DE_PARCELAS); }
                })}
                <span class="apoio" aria-hidden="true">vezes</span>
              </div>
            </div>
            ${tabelaDeTaxas()}
          </section>
          <section class="painel pilha">
            <h2 class="titulo">Como preencher</h2>
            <p>Copie as taxas do aplicativo ou do contrato da maquininha. O sistema desconta a taxa do lucro de cada venda no cartão.</p>
            <p>As vendas já feitas não mudam: cada uma guarda a taxa que valia no dia.</p>
          </section>
        </div>
        <div class="barra-fixa">
          <span class="apoio">${ehExemplo('taxas') && 'Confira cada taxa'}</span>
          <button class="botao botao--principal configuracoes-salvar">Salvar taxas</button>
        </div>
      </form>`;
  }

  const tabelaDeTaxas = () => html`
    <table class="tabela configuracoes-taxas" data-ao-digitar="taxa">
      <caption class="so-leitor">Taxa de cada forma de pagamento no cartão</caption>
      <thead><tr><th scope="col">Pagamento</th><th scope="col">Taxa</th><th scope="col" class="direita">Sobra de ${Dinheiro.formatar(10000)}</th></tr></thead>
      <tbody>${linhasDeTaxa().map(linhaDeTaxa)}</tbody>
    </table>`;

  function linhaDeTaxa(linha) {
    const { nome, texto } = linha;
    const taxa = taxaAtual(linha);
    const serve = taxa !== null && taxa <= 10000;
    return html`
      <tr data-chave="${nome}">
        <th scope="row">${texto}</th>
        <td>
          <div class="campo">
            ${entrada({ nome, tipo: 'taxa', valor: taxa, obrigatorio: 'Digite a taxa. Se não houver, digite 0.', atributos: { 'aria-label': `Taxa: ${texto}` } })}
            <p class="campo__erro" hidden></p>
          </div>
        </td>
        <td class="direita">${serve ? Dinheiro.formatar(10000 - taxa) : '—'}</td>
      </tr>`;
  }

  function salvarTaxas(formulario) {
    const dados = Componentes.lerFormulario(formulario);
    exigirTaxasPossiveis(dados);
    const { debito, ...credito } = dados;
    salvar({ taxaDebito: debito, taxasCredito: Object.values(credito) }, 'Taxas salvas');
  }

  /* Quem esquece a vírgula escreve 350 no lugar de 3,5. */
  function exigirTaxasPossiveis(taxas) {
    const erradas = Object.keys(taxas).filter(nome => taxas[nome] > 10000);
    if (!erradas.length) return;
    throw new ErroDeFormulario(Object.fromEntries(erradas.map(nome => [nome, 'Passou de 100%. Para três e meio por cento, digite 3,5.'])));
  }

  /* ======================================================================
     4. Equipe e comissões
     ====================================================================== */
  const desenharEquipe = () => html`
    <div class="dois dois--maior">
      ${tabelaDePessoas()}
      ${comissaoPadrao()}
    </div>`;

  function tabelaDePessoas() {
    const porNome = Componentes.ordenar(Banco.listar('equipe'), { campo: 'nome', sentido: 'sobe' });
    const pessoas = [...porNome.filter(pessoa => pessoa.ativo), ...porNome.filter(pessoa => !pessoa.ativo)];
    return html`
      <section class="painel painel--justo">
        <div class="painel__cabeca">
          <h2 class="titulo">Pessoas</h2>
          <button type="button" class="botao botao--principal" data-acao="cadastrar-pessoa">${icone('mais')}Cadastrar pessoa</button>
        </div>
        ${Componentes.tabela({
          titulo: 'Pessoas da equipe', linhas: pessoas, classe: 'configuracoes-pessoas',
          colunas: [
            { titulo: 'Nome', principal: true, valor: nomeComMarcas },
            { titulo: 'Função', valor: pessoa => Listas.funcoes[pessoa.funcao] },
            { titulo: 'Comissão', valor: descreverComissao },
            { titulo: 'Ações', acoes: true, valor: botoesDaPessoa }
          ],
          vazio: {
            icone: 'pessoas', titulo: 'Ninguém na equipe',
            texto: 'Cadastre quem vende e quem conserta para saber de quem é cada venda e quanto pagar de comissão.'
          }
        })}
      </section>`;
  }

  const nomeComMarcas = pessoa => html`
    ${pessoa.nome} ${pessoa.exemplo && html`<span class="exemplo">exemplo</span>`}
    ${!pessoa.ativo && Componentes.selo('Desativada', 'neutro', 'desligar')}`;

  /* Cada função só ganha a comissão do que faz. */
  const COMISSOES = {
    comissaoVendedor: { funcoes: ['vendedor', 'ambos'], rotulo: 'Comissão de vendas', sobre: 'das vendas' },
    comissaoTecnico: { funcoes: ['tecnico', 'ambos'], rotulo: 'Comissão de consertos', sobre: 'dos serviços' }
  };
  const comissoesDaFuncao = funcao => Object.keys(COMISSOES).filter(nome => COMISSOES[nome].funcoes.includes(funcao));

  function descreverComissao(pessoa) {
    const nomes = comissoesDaFuncao(pessoa.funcao);
    const partes = nomes.map(nome => `${Numeros.taxa(pessoa[nome] ?? Calculos.configuracoes()[nome])} ${COMISSOES[nome].sobre}`);
    const propria = nomes.some(nome => pessoa[nome] !== null);
    return html`${partes.join(' e ')}${propria && html` <span class="apoio">(própria)</span>`}`;
  }

  const botoesDaPessoa = ({ id, nome, ativo }) => (ativo
    ? html`
      <button type="button" class="botao" data-acao="editar-pessoa" data-id="${id}" aria-label="Editar ${nome}">Editar</button>
      <button type="button" class="botao botao--discreto negativo" data-acao="excluir-pessoa" data-id="${id}" aria-label="Excluir ${nome}">Excluir</button>`
    : html`<button type="button" class="botao" data-acao="reativar-pessoa" data-id="${id}" aria-label="Reativar ${nome}">Reativar</button>`);

  function comissaoPadrao() {
    const config = Calculos.configuracoes();
    const taxa = (nome, rotulo, ajuda) => campo({
      nome, rotulo, ajuda, tipo: 'taxa', valor: config[nome], exemplo: ehExemplo('comissoes'), obrigatorio: 'Digite a comissão. Se não houver, digite 0.'
    });
    return html`
      <form class="painel pilha" data-ao-enviar="salvar-comissoes" data-avisar-ao-sair novalidate>
        <h2 class="titulo">Comissão padrão</h2>
        <p class="apoio">Para quem não tem uma comissão própria no cadastro.</p>
        ${taxa('comissaoVendedor', 'De quem vende', 'Sobre o total de cada venda.')}
        ${taxa('comissaoTecnico', 'De quem conserta', 'Sobre os serviços da OS, sem as peças.')}
        <p class="apoio">Ao mudar, as comissões que ainda não foram pagas também mudam.</p>
        <div class="linha"><button class="botao">Salvar comissões</button></div>
      </form>`;
  }

  function salvarComissoes(formulario) {
    const comissoes = Componentes.lerFormulario(formulario);
    exigirTaxasPossiveis(comissoes);
    salvar(comissoes, 'Comissões salvas');
  }

  function abrirPessoa(id = null) {
    const pessoa = id && Banco.buscar('equipe', id);
    let funcao = pessoa?.funcao || 'vendedor';
    Componentes.janela({
      titulo: pessoa ? 'Editar pessoa' : 'Cadastrar pessoa',
      conteudo: () => html`
        <div class="campos">
          ${campo({ nome: 'nome', rotulo: 'Nome', valor: pessoa?.nome, obrigatorio: 'Digite o nome da pessoa.', atributos: { maxlength: 60 } })}
          ${campo({
            nome: 'funcao', rotulo: 'Função', tipo: 'escolha', valor: funcao, opcoes: Listas.funcoes, atributos: { 'data-ao-mudar': 'trocar-funcao' }
          })}
          ${comissoesDaFuncao(funcao).map(nome => campo({
            nome, rotulo: COMISSOES[nome].rotulo, tipo: 'taxa', valor: pessoa?.[nome], opcional: true, classe: 'c6',
            ajuda: `Se ficar em branco, usa o padrão da loja: ${Numeros.taxa(Calculos.configuracoes()[nome])}.`
          }))}
        </div>`,
      acoes: { 'trocar-funcao': alvo => { funcao = alvo.value; } },
      botao: 'Salvar pessoa',
      aoEnviar: dados => {
        exigirTaxasPossiveis(dados);
        return Operacoes.salvarMembro({ ...dados, ...(id && { id }) });
      },
      sucesso: ({ nome }) => `Cadastro de ${nome} salvo`
    });
  }

  async function excluirPessoa(alvo) {
    const pessoa = Banco.buscar('equipe', alvo.dataset.id);
    const seraApagada = Banco.ensaiar(() => Banco.excluir('equipe', pessoa.id)) === 'excluido';
    const confirmou = await Componentes.confirmar(seraApagada ? {
      titulo: `Excluir ${pessoa.nome}?`, texto: 'O cadastro será apagado.', botao: 'Excluir pessoa'
    } : {
      titulo: `Desativar ${pessoa.nome}?`, botao: 'Desativar pessoa',
      texto: 'Esta pessoa já aparece em vendas ou OS, e por isso o cadastro não pode ser apagado. ' +
        'Ela sai das listas de escolha, o nome continua nas vendas antigas, e você pode reativar quando quiser.'
    });
    if (!confirmou) return;
    Banco.excluir('equipe', pessoa.id);
    Componentes.aviso(seraApagada ? `Cadastro de ${pessoa.nome} excluído` : `${pessoa.nome} saiu das listas de escolha`);
  }

  function reativarPessoa({ dataset: { id } }) {
    const { nome, exemplo } = Banco.buscar('equipe', id);
    Banco.salvar('equipe', { id, ativo: true, exemplo });
    Componentes.aviso(`${nome} voltou para as listas de escolha`);
  }

  /* ======================================================================
     5. Mensagens do WhatsApp
     ====================================================================== */
  const MODELOS = {
    ...Object.fromEntries(Object.entries(Listas.statusOS).map(([status, texto]) => [status, `OS: ${texto}`])),
    comprovante: 'Comprovante de venda', cobranca: 'Cobrança de fiado', aniversario: 'Aniversário'
  };

  /* As palavras que Mensagens.montar consegue preencher em cada tipo. */
  const PALAVRAS = {
    ordem: ['cliente', 'aparelho', 'numero', 'valor', 'prazo', 'loja', 'endereco'],
    entregue: ['cliente', 'aparelho', 'numero', 'garantia', 'loja', 'endereco'],
    comprovante: ['cliente', 'numero', 'data', 'itens', 'valor', 'pagamento', 'loja', 'endereco'],
    cobranca: ['cliente', 'valor', 'vencimento', 'loja', 'endereco'],
    aniversario: ['cliente', 'loja', 'endereco']
  };

  let modelo = 'recebido';   // a mensagem que está aberta
  const palavrasDoModelo = () => PALAVRAS[modelo] || PALAVRAS.ordem;
  const textoOriginal = () => CONFIGURACAO_INICIAL.mensagens[modelo];
  const textoSalvo = tipo => Calculos.configuracoes().mensagens[tipo] ?? CONFIGURACAO_INICIAL.mensagens[tipo];
  const textoAtual = () => rascunho.textos[modelo] ?? textoSalvo(modelo);
  const mensagensMudadas = () => Object.keys(rascunho.textos).filter(tipo => rascunho.textos[tipo] !== textoSalvo(tipo));

  function desenharMensagens() {
    const mudadas = mensagensMudadas().length;
    return html`
      <form data-ao-enviar="salvar-mensagens" data-avisar-ao-sair="${mudadas > 0 && 'sim'}" novalidate>
        <div class="dois">
          ${editorDaMensagem()}
          <section class="painel pilha">
            <h2 class="titulo">Como o cliente recebe</h2>
            <p class="configuracoes-balao">${previaDaMensagem()}</p>
            <p class="apoio">Nome, aparelho e valores são de exemplo. Antes de enviar, você ainda pode mudar o texto.</p>
            ${ehExemplo('endereco') && textoAtual().includes('{endereco}') && Componentes.nota(html`
              O endereço ainda é de exemplo e não vai na mensagem. <a class="link" href="${App.endereco('configuracoes', 'loja')}">Preencher o endereço</a>`, 'atencao')}
          </section>
        </div>
        <div class="barra-fixa">
          <span class="apoio">${mudadas > 0 && Texto.plural(mudadas, 'mensagem mudada', 'mensagens mudadas')}</span>
          <button class="botao botao--principal configuracoes-salvar">Salvar mensagens</button>
        </div>
      </form>`;
  }

  function editorDaMensagem() {
    const erradas = palavrasErradas(textoAtual(), palavrasDoModelo());
    return html`
      <section class="painel pilha">
        <h2 class="titulo">Modelos de mensagem</h2>
        ${campo({
          nome: 'modelo', rotulo: 'Mensagem', tipo: 'escolha', valor: modelo, opcoes: MODELOS, atributos: { 'data-ao-mudar': 'escolher-modelo' }
        })}
        ${campo({
          nome: 'texto', rotulo: 'Texto', tipo: 'texto-longo', valor: textoAtual(), atributos: { rows: 8, maxlength: 1500, 'data-ao-digitar': 'mudar-texto' }
        })}
        ${erradas.length > 0 && Componentes.nota(erradas.length === 1
          ? `${erradas[0]} não funciona nesta mensagem. Apague e toque em uma das palavras abaixo.`
          : `${erradas.join(' e ')} não funcionam nesta mensagem. Apague e toque nas palavras abaixo.`, 'atencao')}
        <div class="pilha pilha--p">
          <p class="apoio" id="configuracoes-palavras">Toque para incluir no texto. Na hora de enviar, cada palavra vira o dado do cliente.</p>
          <div class="linha configuracoes-palavras" role="group" aria-labelledby="configuracoes-palavras">
            ${palavrasDoModelo().map(palavra => html`<button type="button" class="botao" data-acao="incluir-palavra" data-palavra="${palavra}">{${palavra}}</button>`)}
          </div>
        </div>
        ${textoAtual() !== textoOriginal() && html`
          <div class="linha"><button type="button" class="botao botao--discreto" data-acao="voltar-ao-original">${icone('desfazer')}Voltar ao texto original</button></div>`}
      </section>`;
  }

  function previaDaMensagem() {
    const exemplos = dadosDeExemplo();
    return textoAtual().split(ENTRE_CHAVES).map(parte => {
      if (!parte.startsWith('{')) return parte;
      const palavra = parte.slice(1, -1);
      return palavrasDoModelo().includes(palavra) ? exemplos[palavra] : html`<mark class="configuracoes-errada">${parte}</mark>`;
    });
  }

  function dadosDeExemplo() {
    const { nomeLoja, endereco, garantiaDias } = Calculos.configuracoes();
    const daquiA = dias => Datas.formatar(Datas.somarDias(Datas.hoje(), dias));
    return {
      cliente: 'Ana', aparelho: 'iPhone 11', numero: modelo === 'comprovante' ? '548' : '1066', valor: Dinheiro.formatar(18990),
      prazo: daquiA(2), garantia: daquiA(garantiaDias), data: daquiA(0), vencimento: daquiA(-3), itens: '1 × Capinha iPhone 11\n1 × Película 3D',
      pagamento: 'Pix', loja: nomeLoja, endereco
    };
  }

  function escolherModelo({ form, value }) {
    modelo = value;
    Componentes.limparErros(form);   // o erro era do outro texto
  }

  /* No cursor. Quem ainda não tocou no texto recebe a palavra no fim. */
  function incluirPalavra({ form, dataset: { palavra } }) {
    const caixa = form.elements.texto;
    const colada = /[^\s(]$/.test(caixa.value.slice(0, caixa.selectionStart));
    caixa.setRangeText(`${colada ? ' ' : ''}{${palavra}}`, caixa.selectionStart, caixa.selectionEnd, 'end');
    rascunho.textos[modelo] = caixa.value;
  }

  function salvarMensagens() {
    const vazia = Object.keys(rascunho.textos).find(tipo => !rascunho.textos[tipo].trim());
    if (vazia) {
      modelo = vazia;
      throw new ErroDeRegra('Escreva a mensagem ou volte ao texto original.', 'texto');
    }
    salvar({ mensagens: { ...Calculos.configuracoes().mensagens, ...rascunho.textos } }, 'Mensagens salvas');
  }

  /* ======================================================================
     6. Backup, exemplos e recomeço
     ====================================================================== */
  const NOMES = {
    vendas: 'Vendas', itens: 'Itens vendidos', ordens: 'Ordens de serviço', clientes: 'Clientes', produtos: 'Produtos', servicos: 'Serviços',
    equipe: 'Equipe', contas: 'Contas', pagamentos: 'Pagamentos', caixa: 'Caixas', movimentacoes: 'Movimentos do estoque'
  };
  const contar = () => Object.fromEntries(Object.keys(NOMES).map(tipo => [tipo, Banco.listar(tipo).length]));

  const backupAtrasado = () => Calculos.diasSemBackup() > 7;

  function desenharBackup() {
    if (Banco.situacao() === 'danificado') return desenharDanificado();
    if (Banco.situacao() !== 'ok') return desenharSemGravar();
    return html`
      <div class="dois">
        <div class="pilha pilha--g">
          ${painelDoBackup()}
          ${Banco.temExemplos() && painelDosExemplos()}
        </div>
        <div class="pilha pilha--g">
          ${painelDeRestaurar()}
          ${painelDoEspaco()}
          ${painelDeApagarTudo()}
        </div>
      </div>`;
  }

  function painelDoBackup() {
    const { ultimoBackupEm } = Calculos.configuracoes();
    const dias = Calculos.diasSemBackup();
    return html`
      <section class="painel pilha">
        <div class="pilha pilha--p">
          <h2 class="titulo">Último backup</h2>
          <p class="numero-chave">${ultimoBackupEm ? Texto.maiuscula(Datas.relativa(Datas.dia(ultimoBackupEm))) : 'Nenhum'}</p>
          ${ultimoBackupEm && html`<p class="apoio">${Datas.completa(ultimoBackupEm)}</p>`}
        </div>
        ${backupAtrasado() && Componentes.nota(html`
          <p class="forte">${ultimoBackupEm ? `Já faz ${dias} dias` : `${dias} dias de uso sem backup`}</p>
          <p>Se este aparelho quebrar ou o navegador for limpo, tudo o que entrou desde então se perde.</p>`, 'atencao')}
        <div><button type="button" class="botao botao--principal botao--grande configuracoes-baixar" data-acao="baixar-backup">${icone('baixar')}Baixar backup</button></div>
        <p>Os dados da loja estão só neste navegador. Guarde o arquivo em outro lugar: um pendrive ou o Google Drive.</p>
      </section>`;
  }

  function baixarBackup() {
    const { nome, conteudo } = Operacoes.fazerBackup();
    Componentes.baixar(nome, conteudo, 'application/json');
    Componentes.aviso(`Backup baixado: ${nome}. Agora guarde uma cópia fora deste aparelho.`);
  }

  /* --- Restaurar --------------------------------------------------------- */
  const painelDeRestaurar = () => html`
    <section class="painel pilha">
      <h2 class="titulo">Restaurar um backup</h2>
      <p>Troca tudo o que está neste navegador pelo que está no arquivo. Antes de trocar, você vê a comparação e confirma.</p>
      ${escolherBackup()}
    </section>`;

  /* Sem filtro de tipo: alguns celulares não reconhecem o .json e deixariam o
     arquivo certo apagado na lista. Quem confere é Banco.examinarBackup. */
  const escolherBackup = (classe = '') => html`
    <div class="linha">${botaoDeArquivo({ texto: 'Escolher arquivo de backup', acao: 'escolher-backup', nomeDoIcone: 'enviar', classe })}</div>
    <p class="campo__erro" data-erro-de="backup" hidden></p>`;

  const recusarArquivo = motivo => new ErroDeRegra(`${motivo} Nada foi mudado.`, 'backup');

  async function lerBackup(alvo) {
    const arquivo = pegarArquivo(alvo);
    if (!arquivo) return;
    /* O navegador guarda perto de 5 MB. Um arquivo enorme é outra coisa, e
       tentar abrir travaria a tela. */
    if (arquivo.size > 50 * 1024 * 1024) throw recusarArquivo('Este arquivo é grande demais para ser um backup deste sistema.');
    const texto = await arquivo.text().catch(() => {
      throw recusarArquivo('O arquivo não abriu. Copie para este aparelho e escolha de novo.');
    });
    const exame = Banco.examinarBackup(texto);
    if (!exame.valido) throw recusarArquivo(explicarErros(exame.erros));
    abrirRestauracao(texto, exame);
  }

  function explicarErros([primeiro, ...outros]) {
    return outros.length ? `${primeiro} E mais ${Texto.plural(outros.length, 'problema', 'problemas')} no arquivo.` : primeiro;
  }

  function abrirRestauracao(texto, exame) {
    const temAtual = Banco.situacao() === 'ok';
    let guardou = false;
    const aberta = Componentes.janela({
      titulo: 'Restaurar este backup?',
      conteudo: () => html`
        <div class="pilha">
          <div>
            <p class="forte">Backup de ${quandoFoiFeito(exame)}</p>
            <p class="apoio">Loja: ${exame.tabelas.configuracoes.get('loja')?.nomeLoja || 'sem nome'}</p>
          </div>
          ${temAtual && Componentes.nota(html`
            <div class="pilha pilha--p">
              <p>Tudo o que existe agora será substituído pelo arquivo, inclusive as configurações. Não dá para desfazer.</p>
              ${guardou
                ? html`<p class="com-icone">${icone('certo')}<span>Backup de agora baixado</span></p>`
                : html`<div><button type="button" class="botao" data-acao="guardar-atual">${icone('baixar')}Baixar backup de agora</button></div>`}
            </div>`, 'atencao')}
          ${compararComAtual(exame, temAtual)}
        </div>`,
      rodape: html`
        <button type="button" class="botao" data-acao="fechar-janela" autofocus>Voltar</button>
        <button type="button" class="botao botao--perigo" data-acao="restaurar">Restaurar backup</button>`,
      acoes: {
        'guardar-atual': () => { baixarBackup(); guardou = true; },
        'restaurar': () => {
          Banco.importar(texto);
          Operacoes.gerarRecorrentes();
          limparRascunho();
          aberta.fechar();
          Componentes.aviso('Backup restaurado');
        }
      }
    });
  }

  /* A data não passa pela conferência do Banco: pode vir qualquer coisa ali. */
  function quandoFoiFeito({ exportadoEm }) {
    const certa = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(exportadoEm) && Datas.valido(Datas.dia(exportadoEm));
    return certa ? `${Datas.completa(exportadoEm)} (${Datas.relativa(Datas.dia(exportadoEm))})` : 'data desconhecida';
  }

  function compararComAtual({ resumo }, temAtual) {
    const atual = contar();
    const linha = tipo => html`
      <tr>
        <th scope="row">${NOMES[tipo]}</th>
        ${temAtual && html`<td class="direita">${Numeros.inteiro(atual[tipo])}</td>`}
        <td class="direita">${Numeros.inteiro(resumo[tipo])}</td>
        ${temAtual && html`<td class="direita">${diferenca(resumo[tipo] - atual[tipo])}</td>`}
      </tr>`;
    return html`
      <table class="tabela tabela--solta configuracoes-comparacao">
        <caption class="so-leitor">O que existe agora e o que está no arquivo</caption>
        <thead><tr>
          <th scope="col"><span class="so-leitor">Tipo</span></th>
          ${temAtual && html`<th scope="col" class="direita">Agora</th>`}
          <th scope="col" class="direita">No arquivo</th>
          ${temAtual && html`<th scope="col" class="direita">Muda</th>`}
        </tr></thead>
        <tbody>${Object.keys(NOMES).map(linha)}</tbody>
      </table>`;
  }

  function diferenca(quantos) {
    if (!quantos) return html`<span class="apoio">igual</span>`;
    return quantos > 0 ? `+${Numeros.inteiro(quantos)}` : html`<span class="negativo">−${Numeros.inteiro(-quantos)}</span>`;
  }

  /* --- Exemplos ---------------------------------------------------------- */
  const painelDosExemplos = () => html`
    <section class="painel pilha">
      <h2 class="titulo">Dados de exemplo</h2>
      <p>O sistema veio com vendas, OS e clientes inventados para você conhecer as telas. Apague antes de começar a usar. O que você cadastrou fica.</p>
      <div class="linha"><button type="button" class="botao" data-acao="apagar-exemplos">Apagar os exemplos</button></div>
    </section>`;

  async function confirmarApagarExemplos() {
    const antes = contar();
    const { apagados, mantidos, depois } = Banco.ensaiar(() => ({ ...Banco.apagarExemplos(), depois: contar() }));
    const confirmou = await Componentes.confirmar({
      titulo: 'Apagar os exemplos?', botao: 'Apagar os exemplos',
      texto: html`
        <p>Saem ${Numeros.inteiro(apagados)} dados de exemplo. O que você cadastrou e as configurações ficam.</p>
        ${mantidos > 0 && html`<p>${Texto.plural(mantidos, 'exemplo que você já usou também fica', 'exemplos que você já usou também ficam')}.</p>`}
        <dl class="ficha">${Object.keys(NOMES).filter(tipo => antes[tipo] > depois[tipo]).map(tipo => html`
          <div><dt>${NOMES[tipo]}</dt><dd>${Numeros.inteiro(antes[tipo] - depois[tipo])}</dd></div>`)}</dl>`
    });
    if (!confirmou) return;
    Banco.apagarExemplos();
    Componentes.aviso('Exemplos apagados. O sistema está pronto para a sua loja.', {
      acao: ehExemplo('whatsapp') && { texto: 'Preencher dados da loja', fazer: () => App.irPara('configuracoes', 'loja') }
    });
  }

  /* --- Espaço e recomeço ------------------------------------------------- */
  function painelDoEspaco() {
    const usado = Banco.espacoUsado();
    const cheio = usado > 0.8;
    return html`
      <section class="painel pilha pilha--p">
        <h2 class="subtitulo">Espaço usado neste navegador</h2>
        ${barraDeProgresso(usado, cheio ? 'atencao' : 'neutro', 'Espaço usado neste navegador')}
        ${cheio && html`<p>Está quase cheio. Baixe um backup e fale com quem cuida do sistema.</p>`}
      </section>`;
  }

  const painelDeApagarTudo = () => html`
    <section class="painel pilha pilha--p">
      <h2 class="subtitulo">Apagar tudo</h2>
      <p class="apoio">Apaga vendas, OS, clientes, produtos, equipe e contas. As configurações da loja ficam.</p>
      <div class="linha"><button type="button" class="botao botao--discreto negativo configuracoes-apagar" data-acao="apagar-tudo">${icone('lixeira')}Apagar tudo</button></div>
    </section>`;

  const confirmarApagarTudo = () => pedirPalavra({
    titulo: 'Apagar tudo?', botao: 'Apagar tudo', aviso: 'Tudo apagado. As configurações da loja ficaram.', fazer: Banco.apagarTudo,
    texto: html`
      <p>Vendas, OS, clientes, produtos, equipe e contas somem deste navegador. Só as configurações da loja ficam.</p>
      <p>Só um backup traz os dados de volta. Baixe um antes:</p>
      <div><button type="button" class="botao" data-acao="baixar-backup">${icone('baixar')}Baixar backup</button></div>`
  });

  const confirmarRecomeco = () => pedirPalavra({
    titulo: 'Começar do zero?', botao: 'Começar do zero', aviso: 'Pronto. Comece pelos dados da loja.', fazer: Banco.recomecar,
    texto: html`
      <p>Tudo o que está guardado neste navegador será apagado, inclusive as configurações. Se você tem um backup, restaure o backup em vez de começar do zero.</p>
      <p>Antes, guarde uma cópia do que está danificado. Quem entende de sistemas talvez consiga recuperar alguma coisa.</p>
      <div><button type="button" class="botao" data-acao="baixar-danificado">${icone('baixar')}Baixar cópia</button></div>`
  });

  /* Para o que não tem volta: um toque errado, ou um Enter, não pode bastar. */
  function pedirPalavra({ titulo, texto, botao, fazer, aviso }) {
    const aberta = Componentes.janela({
      titulo, largura: 'estreita',
      conteudo: html`
        <div class="pilha">
          ${texto}
          ${campo({ nome: 'palavra', rotulo: 'Para confirmar, escreva APAGAR', atributos: { maxlength: 10, autocapitalize: 'characters' } })}
        </div>`,
      rodape: html`
        <button type="button" class="botao" data-acao="fechar-janela">Voltar</button>
        <button type="button" class="botao botao--perigo" data-acao="confirmar-palavra">${botao}</button>`,
      acoes: {
        'baixar-backup': baixarBackup,
        'baixar-danificado': () => Componentes.baixar(`br-cell-danificado-${Datas.hoje()}.txt`, Banco.textoGravado(), 'text/plain'),
        'confirmar-palavra': ({ form }) => {
          if (form.elements.palavra.value.trim().toUpperCase() !== 'APAGAR') throw new ErroDeRegra('Escreva APAGAR para confirmar.', 'palavra');
          fazer();
          aberta.fechar();
          Componentes.aviso(aviso);
        }
      }
    });
  }

  /* --- Quando os dados não abrem ----------------------------------------- */
  const desenharDanificado = () => html`
    <div class="dois">
      <section class="painel pilha">
        <h2 class="titulo">Os dados deste navegador não abrem</h2>
        <p>O que estava guardado aqui se danificou. O último backup traz a loja de volta, com tudo o que havia até aquele dia.</p>
        ${escolherBackup('botao--principal')}
      </section>
      <section class="painel pilha pilha--p">
        <h2 class="subtitulo">Não tenho backup</h2>
        <p class="apoio">O último recurso é apagar o que está danificado e começar com o sistema vazio.</p>
        <div class="linha"><button type="button" class="botao botao--discreto negativo configuracoes-apagar" data-acao="recomecar">Começar do zero</button></div>
      </section>
    </div>`;

  /* Nestes dois casos o Banco não grava nada, nem um backup restaurado. */
  const SEM_GRAVAR = {
    'versao-nova': {
      titulo: 'Este sistema está desatualizado',
      texto: 'Os dados deste navegador foram gravados por uma versão mais nova do sistema e estão inteiros. Para não estragar nada, esta versão não mexe neles.',
      saida: 'Abra a versão mais nova, ou atualize esta página para buscá-la.'
    },
    bloqueado: {
      titulo: 'O navegador não deixa salvar',
      texto: 'O armazenamento está bloqueado, e nada do que você fizer aqui será guardado. Isso acontece no modo anônimo ou com os cookies desligados.',
      saida: 'Abra o sistema em uma janela comum do navegador e atualize a página.'
    }
  };

  function desenharSemGravar() {
    const { titulo, texto, saida } = SEM_GRAVAR[Banco.situacao()];
    return html`
      <section class="painel pilha configuracoes-estreito">
        <h2 class="titulo">${titulo}</h2>
        <p>${texto}</p>
        <p>${saida}</p>
        <div class="linha"><button type="button" class="botao botao--principal" data-acao="atualizar-pagina">${icone('repetir')}Atualizar a página</button></div>
      </section>`;
  }

  /* ======================================================================
     Abas, ações e registro
     ====================================================================== */
  const PARTES = {
    loja: { texto: 'Loja', desenhar: desenharLoja, pendente: () => CAMPOS_DE_EXEMPLO_DA_LOJA.some(ehExemplo) },
    meta: { texto: 'Meta', desenhar: desenharMeta, pendente: () => ehExemplo('metaMensal') },
    taxas: { texto: 'Taxas', desenhar: desenharTaxas, pendente: () => ehExemplo('taxas') },
    equipe: { texto: 'Equipe', desenhar: desenharEquipe, pendente: () => ehExemplo('comissoes') },
    mensagens: { texto: 'Mensagens', desenhar: desenharMensagens, pendente: () => false },
    backup: { texto: 'Backup', desenhar: desenharBackup, pendente: () => backupAtrasado() || Banco.situacao() !== 'ok' }
  };

  function desenhar(id) {
    const atual = id || 'loja';
    const abas = Object.fromEntries(Object.entries(PARTES).map(([parte, { texto, pendente }]) => [parte, html`${texto}${pendente() && PONTO}`]));
    return html`
      <div class="pilha pilha--g">
        ${Componentes.abas('configuracoes', atual, abas)}
        ${Object.hasOwn(PARTES, atual) ? PARTES[atual].desenhar() : naoEncontrada()}
      </div>`;
  }

  /* Leva o dono, no primeiro dia, às abas que ainda têm valores de exemplo. */
  const PONTO = html`<span class="configuracoes-ponto"></span><span class="so-leitor">, precisa de atenção</span>`;

  const naoEncontrada = () => Componentes.vazio({
    icone: 'engrenagem', titulo: 'Esta parte não existe', texto: 'O endereço pode estar errado. Escolha uma das abas acima.',
    botao: { texto: 'Ver os dados da loja', endereco: App.endereco('configuracoes', 'loja') }
  });

  function depois(tela) {
    const caixa = tela.querySelector('[data-ao-digitar="mudar-texto"]');
    if (!caixa) return;
    if (!tela.dataset.preparada) prepararMensagem(tela, caixa);
    /* Ao pintar de novo, a base não troca o texto de um campo em uso, e aqui ele
       muda também pelos botões das palavras. */
    if (caixa.value !== textoAtual()) caixa.value = textoAtual();
  }

  /* O toque em uma palavra não pode tirar o cursor do texto, nem fechar o
     teclado do celular. */
  function prepararMensagem(tela, caixa) {
    tela.dataset.preparada = 'sim';
    caixa.setSelectionRange(caixa.value.length, caixa.value.length);
    tela.addEventListener('mousedown', evento => {
      if (evento.target.closest('[data-acao="incluir-palavra"]')) evento.preventDefault();
    });
  }

  limparRascunho();
  App.registrarSecao('configuracoes', {
    titulo: 'Configurações',
    entrar: limparRascunho,
    desenhar,
    depois,
    acoes: {
      'abrir-arquivo': alvo => alvo.nextElementSibling.click(),

      'salvar-loja': salvarLoja,
      'escolher-logo': escolherLogo,
      'remover-logo': () => { rascunho.logo = ''; },

      'salvar-meta': formulario => {
        const { metaMensal } = Componentes.lerFormulario(formulario);
        salvar({ metaMensal }, metaMensal ? 'Meta salva' : 'A loja ficou sem meta');
      },

      'taxa': (tabela, { target }) => { rascunho.taxas[target.name] = Numeros.lerTaxa(target.value); },
      'salvar-taxas': salvarTaxas,

      'cadastrar-pessoa': () => abrirPessoa(),
      'editar-pessoa': alvo => abrirPessoa(alvo.dataset.id),
      'excluir-pessoa': excluirPessoa,
      'reativar-pessoa': reativarPessoa,
      'salvar-comissoes': salvarComissoes,

      'escolher-modelo': escolherModelo,
      'mudar-texto': alvo => { rascunho.textos[modelo] = alvo.value; },
      'incluir-palavra': incluirPalavra,
      'voltar-ao-original': () => { rascunho.textos[modelo] = textoOriginal(); },
      'salvar-mensagens': salvarMensagens,

      'baixar-backup': baixarBackup,
      'escolher-backup': lerBackup,
      'apagar-exemplos': confirmarApagarExemplos,
      'apagar-tudo': confirmarApagarTudo,
      'recomecar': confirmarRecomeco,
      'atualizar-pagina': () => location.reload()
    }
  });
})();
