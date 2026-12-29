/* ==========================================================================
   Migrações: passam para o formato de hoje os dados que uma versão antiga do
   sistema gravou. Quem chama é banco.js, ao abrir o sistema e ao restaurar um
   backup. MIGRACOES[1] leva da versão 1 para a 2, e assim por diante.

     pacote: { versao, contadores, tabelas: { vendas: [registro, …], … } }

   Uma migração não muda depois de publicada, mesmo que o resto do sistema mude:
   ela conhece o passado. Por isso os valores aqui são escritos por extenso.
   ========================================================================== */
const MIGRACOES = (() => {
  /* Da 1 para a 2. O sistema vinha com 90 dias de uma loja inventada, marcados
     com "exemplo", e com meta, taxas e comissões também inventadas. Agora abre
     vazio. O que a loja cadastrou por conta própria continua. */
  function tirarExemplos({ tabelas, contadores }) {
    const daLoja = registrosDaLoja(tabelas);
    for (const [entidade, registros] of Object.entries(tabelas)) {
      tabelas[entidade] = registros
        .filter(registro => entidade === 'configuracoes' || daLoja.has(registro.id))
        .map(({ exemplo, ...registro }) => registro);
    }
    tabelas.configuracoes = (tabelas.configuracoes || []).map(limparConfiguracoes);
    contadores.vendas = proximoNumero(tabelas.vendas, 1);
    contadores.ordens = proximoNumero(tabelas.ordens, 1001);
  }

  const proximoNumero = (registros = [], primeiro) => Math.max(primeiro, ...registros.map(registro => registro.numero + 1));

  /* Os ids do que é real e do que o real usa: uma venda de verdade não pode
     ficar sem o produto, mesmo que ele fosse um exemplo. */
  function registrosDaLoja(tabelas) {
    const porId = new Map(Object.entries(tabelas).flatMap(([entidade, registros]) => registros.map(registro => [registro.id, [entidade, registro]])));
    const manter = new Set();
    const fila = [...porId.values()].filter(([, registro]) => !registro.exemplo).map(([, registro]) => registro.id);
    while (fila.length) {
      const id = fila.pop();
      if (manter.has(id) || !porId.has(id)) continue;
      manter.add(id);
      const [entidade, registro] = porId.get(id);
      fila.push(...Modelos.referencias(entidade, registro).map(referencia => referencia.id));
      /* Uma venda só faz sentido com seus itens e pagamentos. */
      if (entidade === 'vendas') {
        fila.push(...[...(tabelas.itens || []), ...(tabelas.pagamentos || [])].filter(filho => filho.vendaId === id).map(filho => filho.id));
      }
    }
    return manter;
  }

  /* "exemplos" dizia quais campos ainda tinham o valor inventado. */
  const EM_BRANCO = {
    whatsapp: { whatsapp: '' },
    endereco: { endereco: '' },
    metaMensal: { metaMensal: 0 },
    taxas: { taxaDebito: 0, taxasCredito: Array(12).fill(0) },
    comissoes: { comissaoVendedor: 0, comissaoTecnico: 0 }
  };

  function limparConfiguracoes({ exemplos = [], ...configuracoes }) {
    return Object.assign(configuracoes, ...exemplos.map(nome => EM_BRANCO[nome]), { pendentes: exemplos });
  }

  return { 1: tirarExemplos };
})();
