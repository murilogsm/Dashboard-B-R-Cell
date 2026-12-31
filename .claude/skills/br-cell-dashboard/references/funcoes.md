# Funções da base

Tudo que uma seção pode chamar. As assinaturas seguem os arquivos em `js/`, que têm comentários com mais exemplos.

- [Formatos](#formatos-jsformatosjs)
- [Banco](#banco-jsbancojs)
- [Cálculos](#cálculos-jscalculosjs)
- [Operações](#operações-jsoperacoesjs)
- [Erros](#erros)
- [Componentes: HTML](#componentes-que-devolvem-html)
- [Componentes: janelas e avisos](#componentes-que-abrem-algo)
- [Componentes vivos](#componentes-vivos)
- [Diálogos prontos](#diálogos-prontos-jsdialogosjs)
- [Documentos, mensagens, busca e alertas](#documentos-mensagens-busca-e-alertas)
- [App](#app-jsappjs)
- [Ações da seção](#ações-da-seção)

## Formatos (`js/formatos.js`)

| Função | Resultado |
|---|---|
| `Dinheiro.formatar(128450)` | `"R$ 1.284,50"` |
| `Dinheiro.numero(128450)` | `"1.284,50"`, quando o R$ já está no título |
| `Dinheiro.curto(1284500)` | `"R$ 12,8 mil"`, para eixos |
| `Dinheiro.ler("49,90")` | `4990`, ou `null` se não entendeu |
| `Numeros.inteiro(1234)` | `"1.234"` |
| `Numeros.porcentagem(0.572, casas = 1)` | `"57,2%"`, e `"—"` para `null` |
| `Numeros.taxa(350)` · `Numeros.lerTaxa("3,5")` | `"3,5%"` · `350` |
| `Numeros.lerInteiro("12")` | `12`, ou `null` |
| `Datas.hoje()` · `Datas.agora()` | `"2026-12-25"` · `"2026-12-25T14:32:10"` |
| `Datas.formatar(d)` · `Datas.curta(d)` · `Datas.completa(m)` | `25/12/2026` · `25/12` · `25/12/2026 às 14:32` |
| `Datas.relativa(d)` | `hoje`, `amanhã`, `em 3 dias`, `há 5 dias` |
| `Datas.nomeDoMes("2026-12")` · `Datas.mesCurto("2026-12")` | `dezembro de 2026` · `dez/26` |
| `Datas.dia(m)` · `Datas.mes(m)` · `Datas.hora(m)` | os pedaços de um momento |
| `Datas.somarDias(d, n)` · `Datas.somarMeses(d, n)` | outro dia |
| `Datas.inicioDoMes(d)` · `Datas.fimDoMes(d)` | primeiro e último dia |
| `Datas.diferenca(de, ate)` | dias entre os dois |
| `Datas.valido(d)` · `Datas.diaDaSemana(d)` · `Datas.DIAS_DA_SEMANA` | existe? · 0 = domingo · nomes |
| `Texto.plural(2, 'venda', 'vendas')` | `"2 vendas"` |
| `Texto.lista(['capinha', 'cabo'])` | `"capinha e cabo"` |
| `Texto.telefone("65900000101")` · `Texto.lerTelefone(t)` | `(65) 90000-0101` · só números |
| `Texto.contem(nome, busca)` | busca sem acento, palavras em qualquer ordem |
| `Texto.normalizar(t)` · `Texto.digitos(t)` · `Texto.primeiroNome(t)` · `Texto.maiuscula(t)` | |
| `Texto.escapar(t)` | só para texto fora de `` html`…` `` |

`` html`…` `` escapa sozinho tudo que entra em `${ }`, aceita listas e ignora `null`, `undefined` e `false` (o número `0` aparece). `htmlConfiavel(texto)` desliga a proteção: serve só para trechos escritos por nós, nunca para texto digitado ou importado.

## Banco (`js/banco.js`)

| Função | O que faz |
|---|---|
| `Banco.listar(entidade, filtro?)` | lista. Filtro: `{ campo: valor }` ou função. Vem na ordem em que foi criado |
| `Banco.buscar(entidade, id)` | um registro, ou `null` |
| `Banco.nome(entidade, id, semNome = '—')` | o nome, mesmo de quem foi desativado |
| `Banco.salvar(entidade, dados)` | sem `id` cria, com `id` muda só os campos passados |
| `Banco.excluir(entidade, id)` | devolve `'excluido'` ou `'desativado'` (se já foi usado) |
| `Banco.transacao(() => { … })` | tudo ou nada. Para juntar duas operações em uma só |
| `Banco.ensaiar(() => Banco.excluir('produtos', id))` | faz, anota o resultado e desfaz. Assim a pergunta já diz se vai "Excluir" ou "Desativar" |
| `Banco.novoId(entidade)` | id antes de existir o registro (o carrinho usa) |
| `Banco.exportar()` · `Banco.examinarBackup(texto)` · `Banco.importar(texto)` | backup. O exame devolve `{ valido, erros, exportadoEm, resumo, resumoAtual }`, e os resumos contam registros por entidade |
| `Banco.apagarTudo()` · `Banco.recomecar()` | limpeza. `apagarTudo` mantém as configurações. `recomecar` é para dados danificados, e `Banco.textoGravado()` entrega uma cópia deles antes |
| `Banco.lerPreferencia(chave, padrao)` · `Banco.guardarPreferencia(chave, valor)` | rascunhos e escolhas do aparelho. `null` apaga |
| `Banco.situacao()` · `Banco.mensagemDaSituacao()` · `Banco.espacoUsado()` | `'ok'` ou o problema · a frase · de 0 a 1 |

Use `Banco.salvar` direto só em cadastro simples. Se existir uma função em `Operacoes` para o que você vai fazer, use-a: ela confere as regras.

## Cálculos (`js/calculos.js`)

Nada aqui muda dados. `filtros` aceita `{ inicio, fim, vendedorId, tecnicoId, clienteId, categoria, forma, tipo, produtoId, vendaIds, itemIds }`, todos opcionais. Vazio vale "todos", e `vendedorId: 'nenhum'` traz as vendas sem vendedor. `vendaIds` e `itemIds` são `Set`, para somar o resultado de uma busca. Em `itemIds` vão as chaves de `agrupar(filtros, 'produto')`.

**Vendas**

| Função | Devolve |
|---|---|
| `resumo(filtros)` | `{ faturamento, custo, taxas, lucro, margem, vendas, ticket, produtos, servicos, quantidade }` |
| `comparar({ ...App.periodo(), ...filtros })` | `{ atual, anterior, variacao, periodoAnterior }`, cada um com os campos de `resumo` |
| `serie(filtros)` | `[{ chave, rotulo, passo, …resumo }]`. O passo (hora, dia, semana, mês) depende do período |
| `agrupar(filtros, campo)` | `[{ chave, rotulo, …resumo }]`. Campos: produto, categoria, tipo, vendedor, tecnico, cliente, pagamento, diaDaSemana, hora, dia, semana, mes |
| `meta()` | `{ alvo, vendido, falta, diasRestantes, progresso, porDia }` |
| `simularVenda({ itens, desconto, pagamentos })` | `{ itens, subtotal, desconto, total, custo, taxas, lucro, margem, falta }`, antes de vender |
| `completarPagamentos(lista, total)` | troca o valor `null` por "o que falta" |
| `valorDoDesconto(base, { tipo, valor })` | centavos. Tipo `'valor'` (centavos) ou `'porcento'` (centésimos de %) |
| `margem(preco, custo)` | fração, ou `null` sem preço. Para mostrar enquanto a pessoa digita |
| `itensDaVenda(id)` · `pagamentosDaVenda(id)` · `devolucoesDaVenda(id)` | listas |
| `itensVendidos({ inicio, fim })` | `[{ venda, item, valor }]`, na ordem em que saíram. O desconto dado na venda toda vem separado, com `item: null`. A soma é o faturamento |
| `contasDaVenda(id)` | `{ total, custo, taxas, lucro, margem }` |
| `devolucaoPrevista(id, { cancelarOS? })` | `{ total, sinal, pagamentos, fiadoEmAberto }`, para mostrar antes de cancelar. Com `cancelarOS`, o sinal entra na devolução |
| `periodo(tipo, de, ate)` · `periodoAnterior(p)` · `descreverPeriodo(p)` | normalmente basta `App.periodo()` |

**OS**

| Função | Devolve |
|---|---|
| `ordem(osOuIdOuRascunho)` | `{ pecas, maoDeObra, total, sinal, aPagar, custo, aberta, atrasada, diasDeAtraso, diasPronta, garantiaAte, emGarantia, faltaPecas }` |
| `ordemAberta(os)` · `sinaisDaOrdem(id)` · `pecasEmFalta(os)` | verdadeiro ou falso · pagamentos · `[{ produtoId, nome, precisa, tem }]` |

**Estoque**

| Função | Devolve |
|---|---|
| `produto(id)` | `{ reservado, disponivel, baixo, margem, ultimaVenda, diasParado }` |
| `estoqueDisponivel(id)` · `estoqueReservado(id)` | número |
| `estoqueBaixo()` · `estoqueParado(dias = 60)` | listas de produtos |
| `valorEmEstoque()` | `{ custo, venda, unidades }` |
| `procurarItens(texto, { produtos, servicos, limite })` | `[{ tipo, id, nome, codigo, preco, custo, categoria, disponivel }]`, com o código exato primeiro |

**Clientes, contas e caixa**

| Função | Devolve |
|---|---|
| `cliente(id)` | `{ compras, consertos, totalGasto, ultimaCompra, diasSemComprar, emAberto }` |
| `saldoCliente(id)` · `procurarClientes(texto, limite)` | centavos · lista |
| `clienteComTelefone(numero, ignorarId)` · `aniversariantes(mes = atual)` | cliente repetido, mesmo desativado, ou `null` · lista por dia |
| `aniversarioNesteAno(cliente)` | a data da festa. Quem nasceu em 29/02 comemora em 28/02 nos anos comuns |
| `conta(contaOuId)` | `{ aberto, vencida, situacao, diasDeAtraso }`. Situação: aberta, parcial, vencida, paga, cancelada |
| `totalEmAberto('receber' ou 'pagar', filtro?)` | centavos |
| `caixaAberto()` | o registro, ou `null` |
| `caixa(caixaOuId)` | `{ inicial, entradas, saidas, reforcos, sangrias, esperado, movimentos }`. Movimentos: `[{ data, tipo, descricao, valor }]`, negativo quando sai |
| `recebimentos({ inicio, fim })` | `[{ forma, rotulo, entradas, devolucoes, total }]`, sem fiado |
| `entra(pagamento)` · `descreverPagamento(pagamento)` | verdadeiro ou falso · "Venda 123", "Sinal da OS 1042" |
| `resultadoDoMes('2026-12')` | `{ mes, faturamento, lucroBruto, despesas: [{ categoria, rotulo, valor }], taxasDeRecebimento, totalDespesas, resultado }` |
| `comissoes({ inicio, fim })` | `[{ membro, base, valor, pago, aPagar, vendaIds }]` |
| `comissaoDaVenda(venda)` | `{ membro, base, percentual, valor }` ou `null` |

**Situação da loja**: `configuracoes()`, `situacaoAtual()` → `{ ordensAbertas, ordensAtrasadas, valorAReceber, estoqueBaixo }`, `alertas()` → `[{ id, tipo, gravidade, titulo, detalhe, secao, registroId, mensagem? }]` com gravidade `urgente`, `atencao` ou `info`, `diasSemBackup()`.

**Peças menores**: `somar(lista)`, `totalizar(itens, desconto)`, `ratear(valor, pesos)`, `percentualDaTaxa(forma, parcelas)`, `valorDaTaxa(valor, forma, parcelas)`.

## Operações (`js/operacoes.js`)

Cada uma é uma transação e devolve o registro salvo. Se uma regra impedir, lança `ErroDeRegra` com a frase pronta. A coluna "campo" diz ao lado de qual `name` ela aparece.

| Função | Campo do erro |
|---|---|
| `finalizarVenda({ id, vendedorId, clienteId, observacao, itens, desconto, pagamentos })` | itens, desconto, pagamentos, clienteId, vencimento |
| `cancelarVenda(id, { motivo, formaDevolucao?, cancelarOS? })` | motivo, valor |
| `salvarOS({ id?, clienteId, marca, modelo, imei, defeito, checklist, acessorios, tecnicoId, pecas, servicos, desconto, prazo, garantiaDias, observacoes, garantiaDeId? })` | clienteId, modelo, defeito, prazo, pecas, desconto |
| `mudarStatusOS(id, status, { observacao?, formaDevolucao? })` | |
| `registrarSinal(osId, { valor, forma, parcelas, recebido })` | valor, pagamentos |
| `entregarOS(osId, { pagamentos, vendedorId })` | pagamentos, pecas, servicos, vencimento |
| `salvarProduto({ …campos, estoque })` | nome, codigo. `estoque` só vale no cadastro novo |
| `movimentarEstoque({ produtoId, tipo, quantidade, motivo, custo?, fornecedor?, compra? })` | quantidade, motivo |
| `salvarCliente(dados)` | nome, whatsapp, aniversario |
| `salvarServico(dados)` · `salvarMembro(dados)` | nome · nome, funcao |
| `salvarConta({ id?, tipo, descricao, categoria, valor, vencimento, clienteId?, fornecedor?, recorrente?, observacoes? })` | descricao, valor, vencimento |
| `receberConta(id, { valor, forma, parcelas, recebido })` · `pagarConta(id, { valor, forma })` | valor, pagamentos |
| `cancelarConta(id)` · `encerrarRecorrencia(id)` · `gerarRecorrentes()` | |
| `estornarPagamento(pagamentoId, { motivo })` | |
| `abrirCaixa({ valorInicial })` · `movimentarCaixa({ tipo, valor, motivo })` · `fecharCaixa({ contado, observacao })` | valorInicial · valor, motivo · contado |
| `pagarComissao({ equipeId, inicio, fim, forma })` | |
| `salvarConfiguracoes({ só o que mudou })` · `fazerBackup()` | · devolve `{ nome, conteudo }` |

- `itens`: `[{ produtoId ou servicoId, quantidade, preco, desconto }]`, com o desconto da linha em centavos.
- `pagamentos`: `[{ forma, valor, parcelas, recebido, vencimento }]`. O valor precisa estar completo: passe antes por `Calculos.completarPagamentos`.
- `finalizarVenda` com um `id` que já foi vendido devolve a venda existente. `entregarOS` também. É isso que segura o clique duplo.
- `movimentarEstoque`: em `entrada` e `saida`, `quantidade` é quanto entra ou sai. Em `ajuste`, é quanto a pessoa contou. `compra: { fornecedor, vencimento }` cria a conta a pagar, e `compra: { fornecedor, formaPaga: 'pix' }` já paga. O custo e o fornecedor do produto passam a ser os da última entrada.
- `salvarOS` e `salvarConta` com `id` mudam só os campos passados. Um prazo que já passou só é aceito se for o mesmo de antes.
- `salvarConta` acerta o status quando o valor muda: baixar para o que já foi pago quita, e aumentar reabre. Em conta mensal, o dia fixo só muda junto com o vencimento.
- `movimentarCaixa`: tipo `'sangria'` ou `'reforco'`.
- Dinheiro em espécie com o caixa fechado lança erro com campo `caixa`. A base abre a janela do caixa e repete a ação. A seção não precisa tratar.

Para juntar duas operações: `Banco.transacao(() => { const os = Operacoes.salvarOS(dados); Operacoes.registrarSinal(os.id, sinal); return os; })`.

## Erros

- `new ErroDeRegra('Digite o nome.', 'nome')` aparece ao lado do campo `name="nome"`. Sem lugar na tela, vira aviso.
- `new ErroDeFormulario({ nome: '…', preco: '…' })` mostra vários de uma vez.
- Para erros que não são de um campo, deixe o lugar no HTML: `<p class="campo__erro" data-erro-de="itens" hidden></p>`.
- Ações da seção e `aoEnviar` das janelas já rodam protegidas: basta lançar. `Componentes.tentar(acao, { formulario, sucesso, depois })` é para o que roda fora disso, como a leitura de um arquivo.

## Componentes que devolvem HTML

Entram no meio do `` html`…` ``.

| Função | Uso |
|---|---|
| `icone(nome, rotulo?)` | nomes em `js/icones.js`. Sem rótulo, é decorativo |
| `campo({ nome, rotulo, tipo, valor, … })` | rótulo, caixa, ajuda e lugar do erro |
| `campoDinheiro({ nome, rotulo, valor, … })` | o mesmo, com R$ |
| `entrada({ nome, tipo, valor, atributos: { 'aria-label': '…' } })` | só a caixa, para tabela e barra |
| `busca({ rotulo, valor, acao = 'buscar' })` | busca que filtra a lista da tela |
| `filtros({ valores, campos: [{ nome, rotulo, todos, opcoes }] })` | listas de escolha, que no celular ficam atrás de um botão. Ações: `filtrar` e `limpar-filtros` |
| `seletorPeriodo()` | o período do sistema, já ligado |
| `segmentos({ acao, atual, opcoes, rotulo })` | poucas opções lado a lado. A ação lê `alvo.dataset.valor` |
| `abas(secao, atual, { id: 'Texto' })` | cada aba é um endereço |
| `tabela({ colunas, linhas, titulo, endereco ou acao, ordem, vazio, solta })` | vira blocos no celular |
| `paginacao(paginas)` | com `paginar(linhas, pagina, porPagina = 20)`. Ação `pagina`, `alvo.dataset.pagina`. Dentro de um `.painel`, a base volta para o alto da lista |
| `selo(texto, tom, icone)` | tom: neutro, positivo, negativo, atencao |
| `marca(texto)` | etiqueta amarela pequena, para o que falta preencher ou conferir |
| `seloOS(status)` · `seloConta(conta)` · `seloVenda(venda)` | prontos |
| `nomeDaForma(pagamento)` · `formasDaVenda(vendaId, { comValores? })` · `valoresPorForma(pagamentos)` | texto: "Crédito em 3x" · "Pix + Crédito em 3x" · "R$ 57,00 no Pix e R$ 60,00 em dinheiro". Com `comValores`, uma venda paga de duas formas vira "Débito R$ 40,00 + Pix R$ 40,00" |
| `NA_FORMA.pix` | a forma no meio de uma frase: "no Pix", "em dinheiro", "no crédito" |
| `variacao(fracao, { emPontos })` | seta, cor e texto, ou "sem comparação" |
| `nota(conteudo, tom)` | observação dentro da tela |
| `vazio({ icone, titulo, texto, botao: { texto, acao ou endereco } })` | lista ou tela sem nada |
| `voltar(endereco, texto)` | primeira linha de uma tela de detalhe |
| `etiquetaOS(os, { acoes })` · `prazoDaOS(os)` | a etiqueta · `['Prazo 27/12', 'amanhã']` |

**Tipos de `campo`**: texto, busca, texto-longo, escolha, data, telefone, inteiro, dinheiro, taxa, dia-mes, marcar. Outras opções: `ajuda`, `opcional: true`, `obrigatorio: 'Digite o nome.'`, `seVazio: 0`, `opcoes` (objeto ou `[[chave, texto]]`), `semEscolha: 'Escolha'`, `marca: 'preencher'` (etiqueta amarela), `classe: 'c6'`, `atributos: { maxlength: 80 }`.

`Componentes.lerFormulario(form)` devolve `{ nome: valor }` com cada valor no formato guardado (centavos, datas, `true`/`false`) e lança os erros de todos os campos de uma vez. Campo vazio vira `''` em textos e `null` nos outros.

**Colunas de `tabela`**: `{ titulo, valor: linha => …, principal: true (vira o link), direita: true (números), ordenar: 'campo', data: true, some: true (esconde no celular), acoes: true (botões da linha, na última coluna), total: 'R$ 10,00' }`. Cada linha precisa de `id`. Para ordenar: `ordem: estado.ordem` na tabela, `Componentes.ordenar(linhas, estado.ordem, { cliente: v => nomeDe(v) })` nos dados e a ação `ordenar: alvo => { estado.ordem = Componentes.proximaOrdem(estado.ordem, alvo); }`.

## Componentes que abrem algo

- `janela({ titulo, conteudo, largura, acoes, botao, aoEnviar, sucesso, depois, perigo, rodape, aoFechar })`. Com `botao`, é um formulário: `aoEnviar(dados)` recebe os campos já lidos, e a janela fecha se não houver erro. `conteudo` como **função** é pintado de novo após cada ação e cada mudança nos dados. Devolve `{ elemento, fechar(resultado), atualizar() }`.
- `await confirmar({ titulo, texto, botao, cancelar, perigo })` devolve `true` ou `false`. O botão diz a ação: "Cancelar venda", e não "OK".
- `aviso(texto, { tipo, acao: { texto, fazer }, segundos })`. Tipo: positivo, negativo, atencao. Um aviso positivo substitui o anterior e sai quando uma janela abre. Os outros ficam até acabar o tempo.
- `baixar(nome, conteudo, tipo)` entrega um arquivo.

## Componentes vivos

Guardam estado próprio. A seção escreve no HTML, e a base preenche depois de pintar. O `id` precisa ser único na página inteira, contando as janelas: comece pelo nome da seção.

- `grafico({ id, titulo, tipo: 'barras' ou 'deitado', rotulos, series: [{ nome, valores, destaque }], formato: 'dinheiro' ou 'inteiro', nomeDaColuna, semDados })`. No máximo duas séries, e a de destaque é parte da outra (lucro dentro do faturamento). O botão "Ver números" e a tabela sem internet já vêm prontos.
- `buscador({ id, rotulo, nome, buscar, escolhido, aoEscolher, criar, continuo, sugerir })` procura com sugestões. Com `nome`, o id escolhido vai em `lerFormulario`.
- `buscadorDeCliente({ id, clienteId, aoEscolher(cliente ou null), opcional })` já cadastra um cliente novo.
- `buscadorDeItem({ id, rotulo, aoEscolher(item), produtos, servicos, semEstoque })` continua aberto para o próximo item e aceita leitor de código de barras. `semEstoque: true` deixa escolher peça que ainda vai chegar.
- `pagamento({ id, total, pagamentos, formas, temCliente, aoMudar })` divide o pagamento, com troco, parcelas e vencimento. A lista fica no estado da seção.
- `quantidade({ id, rotulo, valor, minimo, maximo, aoMudar })` tem botões de menos e mais.

## Diálogos prontos (`js/dialogos.js`)

- `Dialogos.cliente({ id?, texto?, depois(cliente) })` cadastra ou edita, com aviso de telefone repetido.
- `Dialogos.baixarConta(contaId, { depois })` recebe ou paga, total ou parcial.
- `Dialogos.cancelarVenda(vendaId, { pelaOS?, depois })` mostra a devolução e o que mais muda, e pede o motivo. Com `pelaOS`, pergunta se a OS é cancelada junto ou se volta para Pronto.
- `Dialogos.valor({ titulo, descricao, verbo: 'Receber' ou 'Pagar', valor, rotulo, ajuda, aoConfirmar({ valor, forma, parcelas, recebido }), sucesso, depois })` serve para sinal e para outros valores avulsos.
- `Dialogos.abrirCaixa({ motivo, depois })`.
- `Dialogos.baixarBackup()` entrega o arquivo de backup e avisa.

## Documentos, mensagens, busca e alertas

- `Documentos.comprovante(vendaId)` e `Documentos.ordem(osId)` abrem o documento para conferir e imprimir. O da OS tem também "Salvar em PDF".
- `Documentos.imprimir(html, { formato: 'a4' ou '80mm', nome })` imprime qualquer HTML montado com as regras de `.papel`. `nome` é o que o navegador sugere em "Salvar como PDF".
- `await Pdf.salvar(html, nome)` (`js/pdf.js`) baixa o mesmo HTML como PDF em folha A4, sem internet, e devolve o nome do arquivo. Ele copia as posições que o navegador calculou, e por isso o visual do PDF se muda no CSS do papel, nunca em `pdf.js`. Entende texto, bordas, imagens e SVG com `path` ou `circle` de um traço só. Não entende cor de fundo, cor de letra nem `::before`. `break-inside: avoid` e `break-after: avoid` valem também nele.
- `Mensagens.abrir({ tipo, clienteId, vendaId, ordemId, contaId })` mostra a mensagem para revisar antes de abrir o WhatsApp. Tipo: um status de OS, `comprovante`, `cobranca` ou `aniversario`.
- `Mensagens.montar(…)`, com os mesmos dados, devolve só `{ telefone, texto }`.
- `Busca.abrir()` e `Alertas.abrir()` são os botões do topo.

## App (`js/app.js`)

- `App.registrarSecao(nome, { titulo, entrar, desenhar, acoes, depois, sair })`.
- `App.irPara(secao, id?, opcoes?)` muda de tela. As opções chegam em `entrar(id, opcoes)`.
- `App.endereco(secao, id?)` devolve o `href` de um link: `<a href="${App.endereco('ordens', os.id)}">`.
- `App.periodo()` devolve `{ periodo, inicio, fim }`, e vale para todas as telas. `App.definirPeriodo(tipo, de, ate)` troca.
- `App.avisarMudanca()` pinta a tela de novo. Só é preciso quando algo fora das ações e do Banco mudou o estado, como o `depois` de uma janela.
- `App.tudoSalvo()` antes de sair de um formulário com `data-avisar-ao-sair` que acabou de ser salvo. Vale até o próximo clique ou a próxima letra. A pergunta "Sair sem salvar?" aparece quando um campo com `name` mudou. Se a mudança está no estado (uma peça incluída), escreva `data-avisar-ao-sair="sim"`.
- `App.tema()`, `App.secaoAtual()`.

## Ações da seção

| No HTML | Chama | Quando |
|---|---|---|
| `data-acao="salvar"` | `acoes.salvar(alvo, evento)` | clique |
| `data-ao-digitar="buscar"` | `acoes.buscar(alvo)` | a cada letra |
| `data-ao-mudar="filtrar"` | `acoes.filtrar(alvo)` | valor confirmado |
| `data-ao-enviar="gravar"` | `acoes.gravar(formulario)` | Enter ou botão do `<form>` |

`alvo` é o elemento: leia `alvo.value`, `alvo.name` ou `alvo.dataset.id`. Em uma lista de escolha dentro de janela, as ações vão em `acoes` da própria janela. A tela é pintada de novo depois de cada ação, inclusive das que esperam uma resposta (`async`).

## Desenho da tela (`js/tela.js`)

A seção quase nunca chama a `Tela`: a base pinta depois de cada ação. Três casos pedem ajuda dela:

- **Clique repetido.** Quem clica duas vezes por hábito acertaria, no segundo clique, o que acabou de aparecer naquele lugar. Janela, aviso e troca de tela já ignoram esse segundo clique. Se a seção fizer surgir algo clicável por conta própria, chame `Tela.apareceu()`.
- **Ação que não pode esperar o fim do toque.** `Tela.quandoSoltar(fazer)` espera o dedo ou o mouse soltar antes de trocar o que está embaixo dele.
- **Elemento criado fora do `desenhar`**, como a cópia que segue o mouse ao arrastar: marque com `data-fora-do-desenho`, e a próxima pintura não o apaga.
