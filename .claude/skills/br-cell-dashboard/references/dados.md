# Formatos de dados

Os campos de cada registro estão declarados em `js/modelos.js`. Dali saem os valores padrão, a conferência de tipos, a checagem do backup e a resposta para "este registro já foi usado?". Um campo que não está lá é recusado.

- [Convenções](#convenções)
- [Entidades](#entidades)
- [Listas de opções](#listas-de-opções)
- [Configurações da loja](#configurações-da-loja)
- [Preferências e rascunhos](#preferências-e-rascunhos)
- [Backup e versão](#backup-e-versão)

## Convenções

| O quê | Como é guardado | Exemplo |
|---|---|---|
| Dinheiro | centavos, número inteiro, nunca negativo | R$ 49,90 → `4990` |
| Taxa e comissão | centésimos de por cento | 3,5% → `350` |
| Dia | texto local | `"2026-12-25"` |
| Momento | texto local, sem `Z` | `"2026-12-25T14:32:10"` |
| Telefone | só números, com DDD e sem o 55 | `"65900000101"` |
| Aniversário | mês e dia, sem o ano | `"12-25"` |
| Ligação | id do outro registro, ou `null` | `clienteId: "cli_…"` |

- Todo registro tem `id`, `criadoEm` e `atualizadoEm`. Quem preenche é `Banco.salvar`.
- Vendas e OS também têm `numero`. A venda começa em 1 e a OS em 1001, para um número não ser confundido com o outro.
- Status, tipo, forma, função e categoria só aceitam as opções conhecidas (`opcao:…` em `modelos.js`). Opção nova entra primeiro lá.
- O tipo de cada campo é conferido ao salvar. Texto vazio é `''`, e não `null`. Número e dinheiro não aceitam `null`: no formulário, use `obrigatorio` ou `seVazio: 0`.
- Os registros vêm **congelados**. Para mudar, use `Banco.salvar('produtos', { id, preco: 5000 })`, que altera só o que foi passado.
- Não existe campo para a senha de desbloqueio do aparelho, e não deve existir.

## Entidades

`→ x` é uma ligação com a entidade x. `?` é um campo que pode ser `null`.

**produtos**: codigo, nome, categoria, custo, preco, fornecedor, estoque, minimo, ativo
`minimo: 0` quer dizer "não me avise". O estoque só muda por `Operacoes`.

**servicos**: nome, preco, custo, ativo

**clientes**: nome, whatsapp, aniversario, observacoes, ativo

**equipe**: nome, funcao, comissaoVendedor?, comissaoTecnico?, ativo
Comissão `null` usa o padrão da loja.

**vendas**: numero, data, status (`concluida` | `cancelada`), vendedorId? → equipe, tecnicoId? → equipe, clienteId? → clientes, ordemId? → ordens, subtotal, desconto (o do total), total, observacao, canceladaEm?, motivoCancelamento, comissaoPaga, comissaoContaId? → contas

**itens** (de uma venda): vendaId → vendas, tipo (`produto` | `servico`), produtoId?, servicoId?, nome, categoria, quantidade, preco, custo, desconto (da linha), descontoRateado (parte do desconto do total), total
Nome, preço e custo são os do momento da venda.

**pagamentos** (todo dinheiro que entra ou sai): tipo, forma, valor, parcelas, taxa, data, vendaId?, ordemId?, contaId?, caixaId?, recebido, troco, motivo, devolvidoEm?
Entram: `venda`, `sinal`, `recebimento`, `estorno`. Saem: `pagamento`, `devolucao`. Para saber o sentido, use `Calculos.entra(pagamento)`. Fiado também aparece aqui, com `forma: 'fiado'`, mas não é dinheiro recebido.

**ordens**: numero, data, status, clienteId → clientes, marca, modelo, imei, defeito, checklist (`{ tela: 'ok' }`), acessorios (texto), tecnicoId?, pecas `[{ produtoId, nome, quantidade, preco, custo }]`, servicos `[{ servicoId?, nome, preco, custo }]`, desconto, prazo, garantiaDias, observacoes, historico `[{ status, data, observacao }]`, prontoEm?, entregueEm?, vendaId?, garantiaDeId? → ordens (a OS original, em um retorno em garantia)

**movimentacoes** (de estoque): produtoId, tipo, quantidade (positivo entra, negativo sai), saldo (logo depois), custo, motivo, data, vendaId?, contaId?

**contas**: tipo (`receber` | `pagar`), descricao, categoria, valor, valorPago, vencimento, status (`aberta` | `paga` | `cancelada`), quitadaEm?, clienteId?, fornecedor, vendaId? (fiado), recorrente, serieId, diaFixo, observacoes
A situação que aparece na tela (vencida, paga em parte) vem de `Calculos.conta`.

**caixa**: status (`aberto` | `fechado`), abertoEm, fechadoEm?, valorInicial, movimentos `[{ tipo: 'sangria' | 'reforco', valor, motivo, data }]`, esperado, contado, diferenca, observacao

## Listas de opções

Use sempre `Listas`, tanto para montar um `<select>` quanto para mostrar o nome. Assim o texto é o mesmo em toda tela.

| Lista | Chaves |
|---|---|
| `Listas.categorias` | capinhas, peliculas, carregadores, fones, pecas, celulares, outros |
| `Listas.categoriasDeVenda` | as de cima e `servicos` |
| `Listas.formas` | pix, dinheiro, debito, credito, fiado |
| `Listas.statusOS` | recebido, em-analise, aguardando-aprovacao, aguardando-peca, em-conserto, pronto, entregue, cancelado |
| `Listas.checklist` | liga, tela, toque, botoes, cameras, som, carga, rede, biometria |
| `Listas.respostasChecklist` | ok, defeito, nao-testado |
| `Listas.funcoes` | vendedor, tecnico, ambos |
| `Listas.despesas` | aluguel, contas-da-loja, salarios, comissoes, impostos, divulgacao, manutencao, compra-estoque, outras |
| `Listas.movimentos` | entrada, saida, ajuste, venda, devolucao |
| `Listas.motivosDeSaida` | lista de textos prontos |
| `Listas.periodos` | hoje, ontem, esta-semana (desde segunda), 7-dias, 30-dias, este-mes, mes-passado, este-semestre, este-ano, personalizado |

## Configurações da loja

Um registro só, com id `loja`. Leia com `Calculos.configuracoes()` e grave com `Operacoes.salvarConfiguracoes({ só o que mudou })`.

nomeLoja, whatsapp, endereco, documento, logo (`data:image/png|jpeg|webp`), metaMensal, taxaDebito, taxasCredito (posição 0 = à vista, 1 = 2x… o tamanho da lista é o máximo de parcelas), comissaoVendedor, comissaoTecnico, garantiaDias, termoGarantia (`{dias}` é trocado), mensagens, ultimoBackupEm, pendentes

- O que só a loja sabe começa em branco. `pendentes` lista o que o dono ainda não preencheu ou conferiu: `whatsapp`, `endereco`, `metaMensal`, `taxas`, `comissoes`, `garantiaDias`, `termoGarantia`. Mostre com `campo({ marca: 'preencher' })`. Salvar um campo tira o nome dele da lista. Endereço e WhatsApp em branco ficam fora dos papéis e das mensagens.
- `mensagens` tem um texto para cada status de OS e mais `comprovante`, `cobranca` e `aniversario`. Palavras trocadas ao abrir: `{cliente} {aparelho} {loja} {numero} {valor} {prazo} {garantia} {endereco} {data} {itens} {pagamento} {vencimento}`.

## Preferências e rascunhos

`Banco.guardarPreferencia(chave, valor)` e `Banco.lerPreferencia(chave, padrao)` guardam o que é do aparelho e não da loja: tema, carrinho aberto, jeito de ver a lista. Não entram no backup. Chaves em uso: `tema`, `carrinho`, `ordens-visao`, `documentos-formato`. Ao criar outra, comece pelo nome da seção.

## Backup e versão

- `Banco.excluir` apaga o que nunca foi usado e **desativa** o que aparece em venda ou OS. Listas para escolher mostram só `ativo: true`. Telas de registros antigos usam `Banco.nome`, que acha também os desativados.
- O backup é `{ aplicativo, versao, exportadoEm, contadores, dados }`. `Banco.examinarBackup(texto)` confere sem mudar nada, e `Banco.importar(texto)` confere de novo e troca tudo de uma vez. A conferência recusa campo ou opção que não existe, valor do tipo errado, registro repetido ou que aponta para outro que falta, arquivo sem configurações e numeração menor que a última venda ou OS.
- Campo novo com valor padrão: basta declarar em `js/modelos.js`. Mudança de formato (campo renomeado, unidade trocada): some 1 em `VERSAO`, no `js/banco.js`, e escreva a conversão em `js/migracoes.js`. Assim, dados e backups antigos continuam abrindo. A versão 1 vinha com 90 dias de dados fictícios, e a conversão para a 2 os retira sem mexer no que a loja cadastrou.
- Os dados ficam no localStorage, e uma segunda cópia vai para o IndexedDB (`js/reserva.js`), porque alguns navegadores entregam um localStorage vazio para arquivos abertos com dois cliques. Vale sempre a cópia de número mais alto.
