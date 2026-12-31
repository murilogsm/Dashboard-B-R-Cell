# Mapa das seções

Cada seção mora em `js/secoes/NOME.js` e `css/secoes/NOME.css`. O endereço é `#/NOME/ID`, e o ID pode ser um registro ou uma parte da tela. Ao criar ou mudar um endereço, atualize esta lista: outras telas dependem dela.

## Endereços

| Seção | Endereço | Mostra |
|---|---|---|
| `inicio` | `inicio` | Visão geral |
| `venda` | `venda` | Nova venda. Opções: `{ clienteId, produtoId }` põe no carrinho aberto |
| `historico` | `historico` | lista de vendas. Opções: `{ clienteId }` filtra |
| | `historico/ID` | uma venda |
| `ordens` | `ordens` | quadro ou lista |
| | `ordens/nova` | formulário vazio. Opções: `{ clienteId }`, `{ garantiaDeId }` (retorno em garantia) |
| | `ordens/atrasadas`, `ordens/paradas`, `ordens/prontas` | lista já filtrada. Paradas são as que esperam aprovação ou peça |
| | `ordens/ID` | uma OS. Opções: `{ entregar: true }` já abre a entrega |
| | `ordens/ID/editar` | o formulário da OS: `` App.irPara('ordens', `${id}/editar`) `` |
| `estoque` | `estoque` | produtos |
| | `estoque/baixo`, `estoque/parados` | lista já filtrada |
| | `estoque/servicos` | cadastro de serviços |
| | `estoque/ID` | um produto |
| `clientes` | `clientes` | lista. Opções: `{ busca }` já procura |
| | `clientes/aniversariantes`, `clientes/devedores`, `clientes/sumidos` | lista já filtrada |
| | `clientes/ID` | um cliente |
| `financeiro` | `financeiro/receber`, `financeiro/pagar` | contas |
| | `financeiro/vencidas` | as vencidas dos dois tipos |
| | `financeiro/caixa` | caixa aberto e anteriores |
| | `financeiro/resultado` | resultado do mês |
| | `financeiro/ID` | uma conta, ou o resumo de um caixa já fechado |
| `relatorios` | `relatorios` | vendas do período |
| | `relatorios` com um dia só | em vez de uma tabela de uma linha, os itens vendidos no dia, com valor e forma de pagamento |
| | `relatorios/produtos`, `relatorios/categorias`, `relatorios/vendedores`, `relatorios/pagamentos`, `relatorios/tecnicos`, `relatorios/comissoes` | um relatório. Em `produtos`, a pessoa escolhe entre "Por horário" (cada item na hora em que saiu, com a forma de pagamento da venda, e o desconto dela em uma linha própria) e "Por produto" (a soma de cada um) |
| `configuracoes` | `configuracoes/loja`, `/meta`, `/taxas`, `/equipe`, `/mensagens`, `/backup` | uma parte |
| `documentos` | sem endereço | troca as versões simples de `Documentos`, `Mensagens`, `Busca` e `Alertas` |

`App.irPara('venda', null, { clienteId })` manda opções, que chegam em `entrar(id, opcoes)`. Um endereço desconhecido deve mostrar a tela "não encontrado" da própria seção, com um botão para a lista.

## Quem faz o quê

Para não haver duas telas para a mesma coisa:

- **Cadastrar ou editar cliente**: `Dialogos.cliente`, de qualquer tela.
- **Receber ou pagar uma conta**: `Dialogos.baixarConta`, de qualquer tela.
- **Abrir o caixa**: `Dialogos.abrirCaixa`. Fechar, sangria e reforço ficam em `financeiro/caixa`.
- **Cancelar venda**: `Dialogos.cancelarVenda`, em `historico/ID` e, para uma OS já entregue, em `ordens/ID`.
- **Entregar OS e receber sinal**: só em `ordens/ID`.
- **Pagar comissão**: só em `relatorios/comissoes`.
- **Imprimir ou mandar mensagem**: sempre por `Documentos` e `Mensagens`.
- **Mudar estoque à mão**: só em `estoque/ID`.
