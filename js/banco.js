/* ==========================================================================
   Banco: o único arquivo que conversa com o localStorage.
   O resto do sistema só conhece listar, buscar, salvar, excluir e transacao.
   Para usar uma API no futuro, troque este arquivo e mantenha esses nomes.

   Os textos gravados começam com um número que sobe a cada gravação:
   "revisão|{json}". Ele mostra qual cópia é a mais nova quando há duas abas
   abertas, ou quando o localStorage e a reserva não estão iguais.
   ========================================================================== */

/* Falha ao gravar no navegador. É diferente de ErroDeRegra porque o dono não
   digitou nada errado: o problema é o aparelho, e nada foi salvo. */
class ErroDeArmazenamento extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.name = 'ErroDeArmazenamento';
  }
}

const Banco = (() => {
  const CHAVE_DADOS = 'brcell.dados';
  const CHAVE_PREFERENCIAS = 'brcell.preferencias';
  const APLICATIVO = 'br-cell-dashboard';

  /* Versão do formato dos dados. Ao mudar o formato: some 1 aqui e escreva em
     MIGRACOES como transformar o pacote antigo no novo. Exemplo:
       1: pacote => pacote.tabelas.clientes.forEach(c => { c.email = ''; })
     Campos novos com valor padrão não precisam de migração (veja Modelos). */
  const VERSAO = 1;
  const MIGRACOES = {};

  /* A OS começa em 1001 para não ser confundida com o número da venda. */
  const PRIMEIRO_NUMERO = { vendas: 1, ordens: 1001 };
  const PREFIXOS = {
    produtos: 'prd', servicos: 'srv', clientes: 'cli', equipe: 'eqp', vendas: 'vnd', itens: 'itm',
    pagamentos: 'pag', ordens: 'ord', movimentacoes: 'mov', contas: 'cta', caixa: 'cxa', configuracoes: 'cfg'
  };

  const MENSAGENS = {
    cheio: 'Não salvou: o espaço deste navegador acabou. Baixe um backup em Configurações e fale com quem cuida do sistema.',
    bloqueado: 'Não salvou: este navegador bloqueou o armazenamento. Abra o sistema em uma janela comum, fora do modo anônimo.',
    'versao-nova': 'Não salvou: estes dados são de uma versão mais nova do sistema. Abra a versão mais recente.',
    danificado: 'Não salvou: os dados guardados neste navegador estão danificados. Restaure um backup em Configurações.'
  };

  let armazenamento = null;       // o localStorage, ou um substituto nos testes
  let situacao = 'ok';            // 'ok' ou uma das chaves de MENSAGENS
  let tabelas = tabelasVazias();  // { produtos: Map(id → registro), ... }
  let contadores = { ...PRIMEIRO_NUMERO };
  let revisao = 0;                // sobe a cada gravação; revela mudanças de outra aba
  let alteracoes = 0;             // sobe a cada mudança na memória; usado como validade de cálculos
  let profundidade = 0;           // quantas transações estão abertas, uma dentro da outra
  let gravandoExemplos = false;
  let restaurando = false;        // durante a restauração, o que está gravado não importa
  let tamanho = 0;                // caracteres ocupados na última gravação ou leitura
  let textoDasPreferencias = '';  // tema, carrinho aberto... (veja o fim do arquivo)
  let canal = null;               // conversa com as outras abas; os testes não ligam
  const ouvintes = [];

  function tabelasVazias() {
    return Object.fromEntries(Modelos.ENTIDADES.map(nome => [nome, new Map()]));
  }

  /* ----------------------------------------------------------------------
     Abrir
     ---------------------------------------------------------------------- */

  /* Abre os dados da loja. É assíncrono porque a reserva não responde na hora. */
  async function iniciar() {
    try {
      armazenamento = window.localStorage;
      await buscarNaReserva(CHAVE_DADOS);
      await buscarNaReserva(CHAVE_PREFERENCIAS);
    } catch {
      /* Bloqueado ou sem espaço: abrir() descobre e a tela avisa. */
    }
    const abertura = abrir(armazenamento);
    ligarOutrasAbas();
    copiar(CHAVE_DADOS);
    return abertura;
  }

  /* Abre a partir de um armazenamento já escolhido. Os testes passam um de
     mentira, na memória, para nunca encostar nos dados da loja.
     vazio: true quer dizer que o sistema nunca foi usado neste navegador. */
  function abrir(escolhido) {
    armazenamento = escolhido;
    try {
      const texto = armazenamento.getItem(CHAVE_DADOS);
      revisao = revisaoDe(texto);
      if (texto) carregar(texto);
      return { situacao, vazio: !texto };
    } catch (erro) {
      situacao = erro instanceof ErroDeArmazenamento ? erro.situacao : 'bloqueado';
      return { situacao, vazio: situacao === 'bloqueado' };
    }
  }

  const revisaoDe = texto => Number(texto?.slice(0, texto.indexOf('|'))) || 0;
  const semRevisao = texto => texto.slice(texto.indexOf('|') + 1);

  function carregar(texto) {
    const pacote = abrirPacote(texto);
    tabelas = pacote.tabelas;
    contadores = { ...PRIMEIRO_NUMERO, ...pacote.contadores };
    revisao = revisaoDe(texto);
    tamanho = texto.length;
    situacao = 'ok';
    alteracoes += 1;
  }

  function abrirPacote(texto) {
    try {
      const pacote = JSON.parse(semRevisao(texto));
      if (pacote.versao > VERSAO) throw falha('versao-nova');
      pacote.tabelas = desempacotar(pacote.tabelas);
      return { ...pacote, tabelas: montarTabelas(migrar(pacote).tabelas) };
    } catch (erro) {
      throw erro instanceof ErroDeArmazenamento ? erro : falha('danificado');
    }
  }

  function montarTabelas(listas) {
    const prontas = tabelasVazias();
    for (const [entidade, registros] of Object.entries(listas)) {
      registros.forEach(registro => prontas[entidade].set(registro.id, congelar(Modelos.preparar(entidade, registro))));
    }
    return prontas;
  }

  function migrar(pacote) {
    for (let versao = pacote.versao; versao < VERSAO; versao++) MIGRACOES[versao]?.(pacote);
    return pacote;
  }

  function falha(tipo) {
    const erro = new ErroDeArmazenamento(MENSAGENS[tipo]);
    erro.situacao = tipo;
    return erro;
  }

  /* ----------------------------------------------------------------------
     Reserva e outras abas (reserva.js explica por que a segunda cópia existe)
     ---------------------------------------------------------------------- */
  async function buscarNaReserva(chave) {
    const copia = await Reserva.ler(chave);
    if (copia && copia.revisao > revisaoDe(armazenamento.getItem(chave))) armazenamento.setItem(chave, copia.texto);
  }

  function copiar(chave) {
    const texto = situacao === 'ok' && armazenamento.getItem(chave);
    if (texto) Reserva.guardar(chave, revisaoDe(texto), texto);
  }

  /* As abas conversam por um canal, e não pelo evento "storage", porque em
     file:// cada aba pode receber um localStorage diferente. */
  function ligarOutrasAbas() {
    if (!window.BroadcastChannel) return;
    canal = new BroadcastChannel(APLICATIVO);
    canal.onmessage = ({ data: { chave, texto } }) => {
      if (chave === CHAVE_PREFERENCIAS) return lembrarPreferencias(texto);
      if (revisaoDe(texto) <= revisao) return;
      carregar(texto);
      avisar();
    };
  }

  function espalhar(chave, texto) {
    if (!canal) return;
    Reserva.guardar(chave, revisaoDe(texto), texto);
    canal.postMessage({ chave, texto });
  }

  /* ----------------------------------------------------------------------
     Gravar
     Os nomes dos campos são guardados uma vez por tabela, e não em cada
     registro. Isso quase dobra quantas vendas cabem no navegador.
     ---------------------------------------------------------------------- */
  function empacotar() {
    return Object.fromEntries(Object.entries(tabelas).map(([entidade, tabela]) => {
      const registros = [...tabela.values()];
      const campos = registros.length ? Object.keys(registros[0]) : [];
      return [entidade, { campos, linhas: registros.map(registro => campos.map(campo => registro[campo])) }];
    }));
  }

  function desempacotar(pacote) {
    return Object.fromEntries(Object.entries(pacote).map(([entidade, { campos, linhas }]) => [
      entidade,
      linhas.map(linha => Object.fromEntries(campos.map((campo, i) => [campo, linha[i]])))
    ]));
  }

  function textoParaGravar(numeroDaRevisao) {
    return `${numeroDaRevisao}|${JSON.stringify({ versao: VERSAO, contadores, tabelas: empacotar() })}`;
  }

  function gravar() {
    /* Com o armazenamento bloqueado, os exemplos ainda servem para conhecer o
       sistema. Eles ficam só na memória, e a tela avisa que nada é salvo. */
    if (situacao === 'bloqueado' && gravandoExemplos) return;
    if (situacao !== 'ok' && !(restaurando && situacao === 'danificado')) throw falha(situacao);
    const texto = textoParaGravar(revisao + 1);
    try {
      armazenamento.setItem(CHAVE_DADOS, texto);
    } catch (erro) {
      const semEspaco = /quota/i.test(erro.name) || erro.code === 22;
      throw falha(semEspaco ? 'cheio' : 'bloqueado');
    }
    revisao += 1;
    tamanho = texto.length;
    situacao = 'ok';
    espalhar(CHAVE_DADOS, texto);
  }

  /* Se outra aba gravou depois da nossa última leitura, lê de novo antes de
     mudar qualquer coisa. Sem isto, a segunda aba apagaria a venda da primeira. */
  function sincronizar() {
    if (situacao !== 'ok' || restaurando) return;
    const texto = armazenamento.getItem(CHAVE_DADOS);
    if (revisaoDe(texto) > revisao) carregar(texto);
  }

  /* ----------------------------------------------------------------------
     Transação: tudo ou nada.
     Guarda uma fotografia das tabelas, executa a ação e grava no final. Se
     algo falhar no meio, volta para a fotografia. Como os registros são
     congelados e nunca editados, a fotografia só copia as listas, não os dados.
     ---------------------------------------------------------------------- */
  function transacao(acao) {
    if (profundidade > 0) return acao();   // já faz parte de uma transação maior

    sincronizar();
    const mudancasAntes = alteracoes;
    const antes = {
      contadores: { ...contadores },
      tabelas: Object.fromEntries(Object.entries(tabelas).map(([nome, tabela]) => [nome, new Map(tabela)]))
    };
    let resultado;
    profundidade += 1;
    try {
      resultado = acao();
      if (resultado instanceof Promise) throw new Error('A ação de uma transação não pode ser assíncrona.');
      if (alteracoes === mudancasAntes) return resultado;   // nada mudou, nada a gravar
      gravar();
    } catch (erro) {
      ({ contadores, tabelas } = antes);
      alteracoes += 1;   // os cálculos guardados durante a tentativa não valem mais
      throw erro;
    } finally {
      profundidade -= 1;
    }
    avisar();
    return resultado;
  }

  function avisar() {
    ouvintes.forEach(ouvinte => ouvinte());
  }

  /* ----------------------------------------------------------------------
     Ler
     Os registros saem congelados: para mudar um deles, use Banco.salvar.
     ---------------------------------------------------------------------- */
  function tabelaDe(entidade) {
    if (!tabelas[entidade]) throw new Error(`Entidade desconhecida: ${entidade}`);
    return tabelas[entidade];
  }

  /* listar('contas')  listar('contas', { tipo: 'pagar' })  listar('contas', c => c.valor > 0) */
  function listar(entidade, filtro) {
    const registros = [...tabelaDe(entidade).values()];
    if (!filtro) return registros;
    if (typeof filtro === 'function') return registros.filter(filtro);
    const condicoes = Object.entries(filtro);
    return registros.filter(registro => condicoes.every(([campo, valor]) => registro[campo] === valor));
  }

  function buscar(entidade, id) {
    return tabelaDe(entidade).get(id) || null;
  }

  /* nome('clientes', venda.clienteId, 'Cliente não informado') */
  function nome(entidade, id, semNome = '—') {
    return buscar(entidade, id)?.nome || semNome;
  }

  function congelar(valor) {
    if (valor && typeof valor === 'object') Object.values(valor).forEach(congelar);
    return Object.freeze(valor);
  }

  /* ----------------------------------------------------------------------
     Mudar
     ---------------------------------------------------------------------- */

  /* Sem id, cria. Com id, muda só os campos informados:
       Banco.salvar('produtos', { id, preco: 5000 })  */
  function salvar(entidade, mudancas) {
    return transacao(() => {
      const tabela = tabelaDe(entidade);
      const anterior = mudancas.id ? tabela.get(mudancas.id) : null;
      const agora = Datas.agora();
      const registro = Modelos.preparar(entidade, {
        ...anterior,
        ...mudancas,
        id: mudancas.id || novoId(entidade),
        criadoEm: anterior?.criadoEm || agora,
        atualizadoEm: agora,
        /* Um exemplo que o dono alterou passa a ser um registro dele. */
        exemplo: mudancas.exemplo ?? gravandoExemplos
      });
      if (contadores[entidade] && !registro.numero) registro.numero = contadores[entidade]++;
      tabela.set(registro.id, congelar(registro));
      alteracoes += 1;
      return registro;
    });
  }

  /* Público porque o carrinho já nasce com o id da venda que ele vai virar.
     Assim, um clique duplo no botão não cria duas vendas. */
  function novoId(entidade) {
    const sorteio = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
    return `${PREFIXOS[entidade]}_${Datas.relogio().getTime().toString(36)}${sorteio}`;
  }

  /* Registro já usado em outro lugar nunca é apagado: é desativado, para as
     vendas antigas continuarem mostrando o nome certo. Devolve o que fez:
     'excluido' ou 'desativado'. */
  function excluir(entidade, id) {
    return transacao(() => {
      const registro = buscar(entidade, id);
      if (!registro) return 'excluido';
      if (estaEmUso(entidade, id)) {
        if (!('ativo' in registro)) throw new ErroDeRegra('Este registro já foi usado e não pode ser apagado.');
        /* Desativar não transforma um exemplo em registro do dono. */
        salvar(entidade, { id, ativo: false, exemplo: registro.exemplo });
        return 'desativado';
      }
      dependentes(entidade, id).forEach(([outra, dependente]) => tabelas[outra].delete(dependente.id));
      tabelaDe(entidade).delete(id);
      alteracoes += 1;
      return 'excluido';
    });
  }

  function estaEmUso(entidade, id) {
    const juntos = new Set(dependentes(entidade, id).map(([, registro]) => registro.id));
    return Modelos.ENTIDADES.some(outra => listar(outra).some(registro =>
      registro.id !== id && !juntos.has(registro.id) &&
      Modelos.referencias(outra, registro).some(r => r.entidade === entidade && r.id === id)
    ));
  }

  /* Faz a ação, anota o resultado e desfaz tudo. Assim uma pergunta como
     "Excluir?" já diz o que vai acontecer, sem a tela repetir as regras daqui:
       Banco.ensaiar(() => Banco.excluir('produtos', id))   // 'desativado' */
  function ensaiar(acao) {
    const fimDoEnsaio = new Error('ensaio');
    let resultado;
    try {
      transacao(() => {
        resultado = acao();
        throw fimDoEnsaio;
      });
    } catch (erro) {
      if (erro !== fimDoEnsaio) throw erro;
    }
    return resultado;
  }

  /* O estoque inicial de um produto cadastrado por engano não conta como uso:
     sai junto com ele. Movimento gerado por venda conta. */
  function dependentes(entidade, id) {
    if (entidade !== 'produtos') return [];
    return listar('movimentacoes', m => m.produtoId === id && !m.vendaId).map(m => ['movimentacoes', m]);
  }

  /* ----------------------------------------------------------------------
     Dados de exemplo e recomeço
     ---------------------------------------------------------------------- */
  function gravarExemplos(acao) {
    gravandoExemplos = true;
    try {
      return transacao(acao);
    } finally {
      gravandoExemplos = false;
    }
  }

  const temExemplos = () => Modelos.ENTIDADES.some(entidade =>
    entidade !== 'configuracoes' && [...tabelas[entidade].values()].some(registro => registro.exemplo));

  /* Apaga os exemplos, menos os que um registro de verdade ainda usa: vender
     um produto de exemplo não pode deixar a venda sem produto. Esses passam a
     ser da loja, senão o recado "Estes dados são de exemplo" nunca iria embora.
     Devolve quantos saíram e quantos ficaram: { apagados, mantidos }. */
  function apagarExemplos() {
    return transacao(() => {
      const manter = registrosEmUsoReal();
      let apagados = 0;
      let mantidos = 0;
      for (const [entidade, tabela] of Object.entries(tabelas)) {
        if (entidade === 'configuracoes') continue;
        for (const [id, registro] of tabela) {
          if (!registro.exemplo) continue;
          if (manter.has(id)) {
            salvar(entidade, { id, exemplo: false });
            mantidos += 1;
          } else {
            tabela.delete(id);
            apagados += 1;
          }
        }
      }
      reiniciarContadores();
      alteracoes += 1;
      return { apagados, mantidos };
    });
  }

  function registrosEmUsoReal() {
    const manter = new Set();
    const fila = [];
    const incluir = (entidade, registro) => {
      if (!registro || manter.has(registro.id)) return;
      manter.add(registro.id);
      fila.push([entidade, registro]);
    };
    for (const entidade of Modelos.ENTIDADES) {
      listar(entidade, registro => !registro.exemplo).forEach(registro => incluir(entidade, registro));
    }
    while (fila.length) {
      const [entidade, registro] = fila.shift();
      Modelos.referencias(entidade, registro).forEach(r => incluir(r.entidade, buscar(r.entidade, r.id)));
      /* Uma venda só faz sentido com seus itens e pagamentos. */
      if (entidade === 'vendas') {
        ['itens', 'pagamentos'].forEach(filha => listar(filha, { vendaId: registro.id }).forEach(r => incluir(filha, r)));
      }
    }
    return manter;
  }

  function reiniciarContadores() {
    for (const entidade of Object.keys(PRIMEIRO_NUMERO)) {
      const maior = Math.max(PRIMEIRO_NUMERO[entidade] - 1, ...listar(entidade).map(r => r.numero));
      contadores[entidade] = maior + 1;
    }
  }

  /* Apaga todos os registros e mantém só as configurações da loja. */
  function apagarTudo() {
    return transacao(() => {
      const configuracoes = tabelas.configuracoes;
      tabelas = tabelasVazias();
      tabelas.configuracoes = configuracoes;
      reiniciarContadores();
      alteracoes += 1;
    });
  }

  /* Último recurso para dados danificados sem backup: joga fora o que está
     gravado e começa do zero, com as configurações iniciais. */
  function recomecar() {
    porCima(() => {
      tabelas = tabelasVazias();
      contadores = { ...PRIMEIRO_NUMERO };
      salvar('configuracoes', CONFIGURACAO_INICIAL);
    });
  }

  /* Uma transação que ignora o que está gravado, mesmo que esteja danificado. */
  function porCima(acao) {
    restaurando = true;
    try {
      transacao(acao);
    } finally {
      restaurando = false;
    }
  }

  /* ----------------------------------------------------------------------
     Backup
     ---------------------------------------------------------------------- */
  function exportar() {
    const dados = Object.fromEntries(Modelos.ENTIDADES.map(entidade => [entidade, listar(entidade)]));
    return JSON.stringify({ aplicativo: APLICATIVO, versao: VERSAO, exportadoEm: Datas.agora(), contadores, dados });
  }

  /* O texto como está gravado, mesmo que não abra. Serve para guardar uma cópia
     antes de recomecar(), para quem souber consertar. */
  const textoGravado = () => armazenamento?.getItem(CHAVE_DADOS) || '';

  /* Confere o arquivo sem mudar nada. A tela usa isto para mostrar o que será
     substituído antes de o dono confirmar. */
  function examinarBackup(texto) {
    const erros = [];
    let pacote = null;
    try {
      pacote = JSON.parse(texto);
    } catch {
      return { valido: false, erros: ['Este arquivo não é um backup: o conteúdo não pôde ser lido.'] };
    }
    if (pacote?.aplicativo !== APLICATIVO || !pacote.dados) {
      return { valido: false, erros: ['Este arquivo não é um backup deste sistema.'] };
    }
    if (!Number.isSafeInteger(pacote.versao) || pacote.versao < 1) {
      return { valido: false, erros: ['Este backup foi alterado: a versão dele não existe.'] };
    }
    if (pacote.versao > VERSAO) {
      return { valido: false, erros: ['Este backup é de uma versão mais nova do sistema. Atualize antes de restaurar.'] };
    }
    const novas = conferirTabelas(migrar({ ...pacote, tabelas: pacote.dados }).tabelas, erros);
    if (!erros.length) conferirReferencias(novas, erros);
    if (!erros.length && !novas.configuracoes.has('loja')) erros.push('Este backup está sem as configurações da loja.');
    if (!erros.length && !numeracaoCerta(novas, pacote.contadores)) {
      erros.push('Este backup foi alterado: a contagem das vendas ou das OS não bate.');
    }
    return {
      valido: erros.length === 0,
      erros,
      versao: pacote.versao,
      exportadoEm: pacote.exportadoEm,
      resumo: contar(novas),
      resumoAtual: contar(tabelas),
      tabelas: novas,
      contadores: pacote.contadores
    };
  }

  function conferirTabelas(dados, erros) {
    const novas = tabelasVazias();
    for (const entidade of Modelos.ENTIDADES) {
      if (dados[entidade] !== undefined && !Array.isArray(dados[entidade])) {
        erros.push(`A lista de ${entidade} está em um formato que não reconheço.`);
        continue;
      }
      for (const registro of dados[entidade] || []) {
        try {
          const pronto = Modelos.preparar(entidade, registro);
          if (!pronto.id) throw new Error(`Há um registro sem identificação em ${entidade}.`);
          if (novas[entidade].has(pronto.id)) throw new Error(`O registro ${pronto.id} aparece duas vezes em ${entidade}.`);
          novas[entidade].set(pronto.id, congelar(pronto));
        } catch (erro) {
          erros.push(erro.message);
        }
      }
    }
    return novas;
  }

  /* O próximo número precisa ser maior que todos os que já existem. Sem isso, a
     próxima venda sairia com um número repetido, ou sem número. */
  function numeracaoCerta(novas, proximos) {
    return Object.keys(PRIMEIRO_NUMERO).every(entidade => {
      const maior = [...novas[entidade].values()].reduce((ate, { numero }) => Math.max(ate, numero), 0);
      return Number.isSafeInteger(proximos?.[entidade]) && proximos[entidade] > maior;
    });
  }

  function conferirReferencias(novas, erros) {
    for (const entidade of Modelos.ENTIDADES) {
      for (const registro of novas[entidade].values()) {
        const perdida = Modelos.referencias(entidade, registro).find(r => !novas[r.entidade].has(r.id));
        if (perdida) erros.push(`Um registro de ${entidade} aponta para ${perdida.entidade} que não está no arquivo.`);
      }
    }
  }

  const contar = conjunto => Object.fromEntries(Object.entries(conjunto).map(([nome, tabela]) => [nome, tabela.size]));

  /* Troca tudo pelo conteúdo do backup. Confere de novo antes de aceitar.
     É também o caminho para sair de dados danificados. */
  function importar(texto) {
    const exame = examinarBackup(texto);
    if (!exame.valido) throw new ErroDeRegra(exame.erros[0]);
    porCima(() => {
      tabelas = exame.tabelas;
      contadores = { ...PRIMEIRO_NUMERO, ...exame.contadores };
      alteracoes += 1;
    });
    return exame.resumo;
  }

  /* ----------------------------------------------------------------------
     Preferências e rascunhos (tema, carrinho aberto). Ficam em outra chave
     porque mudam o tempo todo e não fazem parte do backup.
     ---------------------------------------------------------------------- */
  function preferencias() {
    try {
      /* O tema é lido antes de iniciar(), para a página já nascer na cor certa. */
      lembrarPreferencias((armazenamento || window.localStorage).getItem(CHAVE_PREFERENCIAS));
      return JSON.parse(semRevisao(textoDasPreferencias));
    } catch {
      return {};
    }
  }

  function lembrarPreferencias(texto) {
    if (revisaoDe(texto) > revisaoDe(textoDasPreferencias)) textoDasPreferencias = texto;
  }

  function lerPreferencia(chave, padrao = null) {
    return preferencias()[chave] ?? padrao;
  }

  /* Devolve false se não conseguiu guardar. Passe null para apagar. */
  function guardarPreferencia(chave, valor) {
    const todas = preferencias();
    if (valor === null) delete todas[chave];
    else todas[chave] = valor;
    const texto = `${revisaoDe(textoDasPreferencias) + 1}|${JSON.stringify(todas)}`;
    lembrarPreferencias(texto);
    try {
      armazenamento.setItem(CHAVE_PREFERENCIAS, texto);
    } catch {
      return false;
    }
    espalhar(CHAVE_PREFERENCIAS, texto);
    return true;
  }

  /* Quanto do espaço do navegador já foi usado (0 a 1). O limite comum dos
     navegadores é de 5 milhões de caracteres por site. */
  const espacoUsado = () => tamanho / (5 * 1024 * 1024);

  return {
    iniciar, abrir, listar, buscar, nome, salvar, excluir, transacao, ensaiar, novoId,
    exportar, importar, examinarBackup, gravarExemplos, temExemplos, apagarExemplos, apagarTudo, recomecar, textoGravado,
    lerPreferencia, guardarPreferencia, espacoUsado,
    aoMudar: ouvinte => ouvintes.push(ouvinte),
    alteracoes: () => alteracoes,
    situacao: () => situacao,
    mensagemDaSituacao: () => MENSAGENS[situacao] || ''
  };
})();
