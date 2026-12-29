/* ==========================================================================
   Diálogos: janelas prontas que mais de uma seção usa. Cadastrar um cliente no
   meio da venda ou na tela de Clientes abre a mesma janela, com as mesmas regras.
   Em todas, "depois" recebe o registro salvo.
   ========================================================================== */
const Dialogos = (() => {
  const { campo, campoDinheiro, janela } = Componentes;

  /* ----------------------------------------------------------------------
     Cliente
     ---------------------------------------------------------------------- */

  /* id: para editar · texto: o que a pessoa já tinha digitado na busca */
  function cliente({ id = null, texto = '', depois } = {}) {
    const atual = id ? Banco.buscar('clientes', id) : null;
    const digitouTelefone = Texto.digitos(texto).length >= 8;
    let whatsapp = atual?.whatsapp || (digitouTelefone ? Texto.lerTelefone(texto) : '');
    let repetido = Calculos.clienteComTelefone(whatsapp, id);

    const aberta = janela({
      titulo: atual ? 'Editar cliente' : 'Novo cliente',
      conteudo: () => html`
        <div class="campos">
          ${campo({ nome: 'nome', rotulo: 'Nome', valor: atual?.nome ?? (digitouTelefone ? '' : texto), obrigatorio: 'Digite o nome do cliente.', atributos: { maxlength: 80 } })}
          ${campo({ nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'telefone', valor: whatsapp, opcional: true, classe: 'c6', atributos: { 'data-ao-mudar': 'conferir-telefone' } })}
          ${campo({ nome: 'aniversario', rotulo: 'Aniversário', tipo: 'dia-mes', valor: atual?.aniversario, opcional: true, classe: 'c6' })}
          ${repetido && Componentes.nota(html`
            <p>Este número já é de <b>${repetido.nome}</b>${!repetido.ativo && ', com o cadastro desativado'}.</p>
            ${!id && depois && html`<button type="button" class="link" data-acao="usar-repetido">${repetido.ativo ? 'Usar' : 'Reativar'} o cadastro de ${Texto.primeiroNome(repetido.nome)}</button>`}`, 'atencao')}
          ${campo({ nome: 'observacoes', rotulo: 'Observações', tipo: 'texto-longo', valor: atual?.observacoes, opcional: true, atributos: { maxlength: 500 } })}
        </div>`,
      acoes: {
        'conferir-telefone': alvo => {
          whatsapp = Texto.lerTelefone(alvo.value);
          repetido = Calculos.clienteComTelefone(whatsapp, id);
        },
        'usar-repetido': () => {
          const existente = repetido.ativo ? repetido : Banco.salvar('clientes', { id: repetido.id, ativo: true });
          aberta.fechar();
          depois(existente);
        }
      },
      botao: 'Salvar cliente',
      aoEnviar: dados => Operacoes.salvarCliente({ ...dados, id }),
      sucesso: salvo => `${salvo.nome}: cliente salvo`,
      depois
    });
  }

  /* ----------------------------------------------------------------------
     Caixa
     ---------------------------------------------------------------------- */

  /* Aparece sozinha quando alguém tenta receber dinheiro com o caixa fechado
     (veja Componentes.tentar). */
  function abrirCaixa({ motivo = '', depois } = {}) {
    const ultimo = Banco.listar('caixa', { status: 'fechado' }).sort((a, b) => (a.fechadoEm < b.fechadoEm ? 1 : -1))[0];
    janela({
      titulo: 'Abrir o caixa', largura: 'estreita',
      conteudo: html`
        <div class="pilha">
          ${motivo && Componentes.nota(motivo, 'atencao')}
          ${campoDinheiro({
            nome: 'valorInicial', rotulo: 'Dinheiro que há na gaveta agora', valor: ultimo?.contado ?? 0, seVazio: 0,
            ajuda: ultimo && `O último caixa fechou com ${Dinheiro.formatar(ultimo.contado)}. Confira e corrija se mudou.`
          })}
        </div>`,
      botao: 'Abrir caixa',
      aoEnviar: dados => Operacoes.abrirCaixa(dados),
      sucesso: 'Caixa aberto', depois
    });
  }

  /* ----------------------------------------------------------------------
     Receber ou pagar um valor de uma vez só: fiado, conta, sinal de OS
     ---------------------------------------------------------------------- */

  /* valor({
       titulo, descricao, verbo: 'Receber' ou 'Pagar',
       valor: 12000, rotulo, ajuda,
       aoConfirmar: ({ valor, forma, parcelas, recebido }) => Operacoes.registrarSinal(id, …),
       sucesso, depois
     }) */
  function valor({ titulo, descricao, verbo = 'Receber', valor: inicial = null, rotulo = 'Valor', ajuda, aoConfirmar, sucesso, depois }) {
    const recebendo = verbo !== 'Pagar';
    const estado = { valor: inicial, forma: 'pix', parcelas: 1, recebido: null };
    const { fiado, ...formas } = Listas.formas;

    janela({
      titulo, largura: 'estreita',
      conteudo: () => html`
        <div class="pilha">
          ${descricao && html`<p class="apoio">${descricao}</p>`}
          ${campoDinheiro({ nome: 'valor', rotulo, valor: estado.valor, ajuda, obrigatorio: 'Digite o valor.', atributos: { 'data-ao-digitar': 'valor' } })}
          <div class="campo">
            <span class="campo__rotulo">Forma de pagamento</span>
            ${Componentes.segmentos({ acao: 'forma', atual: estado.forma, opcoes: formas, rotulo: 'Forma de pagamento' })}
          </div>
          ${recebendo && estado.forma === 'credito' && campo({
            nome: 'parcelas', rotulo: 'Parcelas', tipo: 'escolha', valor: estado.parcelas, atributos: { 'data-ao-mudar': 'parcelas' },
            opcoes: Calculos.configuracoes().taxasCredito.map((_, i) => [i + 1, i ? `${i + 1}x` : 'À vista'])
          })}
          ${recebendo && estado.forma === 'dinheiro' && campoDinheiro({
            nome: 'recebido', rotulo: 'Dinheiro recebido', opcional: true, valor: estado.recebido, atributos: { 'data-ao-digitar': 'recebido' }
          })}
          ${estado.forma === 'dinheiro' && estado.recebido > estado.valor && html`
            <p class="linha linha--entre"><span>Troco</span><span class="numero-grande">${Dinheiro.formatar(estado.recebido - estado.valor)}</span></p>`}
          <p class="campo__erro" data-erro-de="pagamentos" hidden></p>
        </div>`,
      acoes: {
        valor: alvo => { estado.valor = Dinheiro.ler(alvo.value); },
        recebido: alvo => { estado.recebido = Dinheiro.ler(alvo.value); },
        parcelas: alvo => { estado.parcelas = Number(alvo.value); },
        forma: alvo => { Object.assign(estado, { forma: alvo.dataset.valor, parcelas: 1, recebido: null }); }
      },
      botao: () => (estado.valor ? `${verbo} ${Dinheiro.formatar(estado.valor)}` : verbo),
      aoEnviar: () => aoConfirmar({ ...estado, recebido: estado.recebido || 0 }),
      sucesso, depois
    });
  }

  /* Baixa total ou parcial de uma conta a receber ou a pagar. */
  function baixarConta(contaId, { depois } = {}) {
    const conta = Banco.buscar('contas', contaId);
    const { aberto } = Calculos.conta(conta);
    const recebendo = conta.tipo === 'receber';
    const quem = recebendo ? Banco.nome('clientes', conta.clienteId, conta.descricao) : conta.descricao;
    valor({
      titulo: recebendo ? `Receber de ${quem}` : `Pagar ${quem}`,
      descricao: `${conta.descricao}. Vencimento em ${Datas.formatar(conta.vencimento)}. Em aberto: ${Dinheiro.formatar(aberto)}.`,
      verbo: recebendo ? 'Receber' : 'Pagar', valor: aberto,
      ajuda: `Para ${recebendo ? 'receber' : 'pagar'} só uma parte, mude o valor.`,
      aoConfirmar: dados => (recebendo ? Operacoes.receberConta : Operacoes.pagarConta)(contaId, dados),
      sucesso: atualizada => (atualizada.status === 'paga'
        ? 'Conta quitada'
        : `Baixa registrada. Ainda faltam ${Dinheiro.formatar(Calculos.conta(atualizada).aberto)}`),
      depois
    });
  }

  /* ----------------------------------------------------------------------
     Backup
     ---------------------------------------------------------------------- */
  function baixarBackup() {
    const { nome, conteudo } = Operacoes.fazerBackup();
    Componentes.baixar(nome, conteudo, 'application/json');
    Componentes.aviso(`Backup baixado: ${nome}. Agora guarde uma cópia fora deste aparelho.`);
  }

  return { cliente, abrirCaixa, valor, baixarConta, baixarBackup };
})();
