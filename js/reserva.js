/* ==========================================================================
   Reserva: uma segunda cópia do que está no localStorage, guardada no
   IndexedDB, que é o outro armazenamento do navegador.

   Por que existe: com o sistema aberto por dois cliques (endereço file://), o
   Chromium às vezes entrega um localStorage vazio ao recarregar a página,
   mesmo com tudo gravado. Sem a reserva, a loja abriria sem as vendas.

   Só banco.js usa este arquivo. Se o IndexedDB não existir ou falhar, nada
   para: o sistema continua só com o localStorage.
   ========================================================================== */
const Reserva = (() => {
  const NOME = 'brcell';
  const GAVETA = 'textos';
  const ESPERA_MAXIMA = 4000;   // milissegundos: a página não pode ficar presa aqui
  let conexao = null;   // a Promise de quem está conectando
  let ligado = null;    // a conexão pronta

  /* O IndexedDB avisa por eventos. Aqui eles viram uma Promise. */
  const resposta = pedido => new Promise((resolver, rejeitar) => {
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rejeitar(pedido.error);
  });

  function conectar() {
    conexao ||= new Promise((resolver, rejeitar) => {
      const pedido = window.indexedDB.open(NOME, 1);
      pedido.onupgradeneeded = () => pedido.result.createObjectStore(GAVETA);
      resposta(pedido).then(pronta => resolver(ligado = pronta), rejeitar);
    });
    return conexao;
  }

  /* Cada cópia fica na chave [nome, revisão]. Assim uma aba esquecida aberta
     nunca apaga o que a outra acabou de guardar: vale a revisão mais alta. */
  const ateARevisao = (chave, revisao, semEla) => IDBKeyRange.bound([chave], [chave, revisao], false, semEla);

  /* Devolve { revisao, texto }, ou null se não houver cópia. */
  function ler(chave) {
    const leitura = conectar().then(async banco => {
      const gaveta = banco.transaction(GAVETA, 'readonly').objectStore(GAVETA);
      const maisNova = await resposta(gaveta.openCursor(ateARevisao(chave, Infinity), 'prev'));
      return maisNova && { revisao: maisNova.key[1], texto: maisNova.value };
    });
    const desistir = new Promise(resolver => { setTimeout(resolver, ESPERA_MAXIMA, null); });
    return Promise.race([leitura, desistir]).then(copia => copia || null, () => null);
  }

  /* Quem chama não precisa esperar. Com a conexão pronta, não há "await" antes
     de gravar: se a página fechar logo em seguida, o pedido já saiu. */
  async function guardar(chave, revisao, texto) {
    try {
      const transacao = (ligado || await conectar()).transaction(GAVETA, 'readwrite');
      const gaveta = transacao.objectStore(GAVETA);
      gaveta.put(texto, [chave, revisao]);
      gaveta.delete(ateARevisao(chave, revisao, true));
      transacao.commit?.();
    } catch {
      /* A gravação principal já deu certo; a próxima mudança tenta de novo. */
    }
  }

  return { ler, guardar };
})();
