# Regras de negócio e de cálculo

Todas estão prontas em `js/calculos.js` (contas) e `js/operacoes.js` (ações). Leia aqui o porquê antes de mudar uma delas ou de explicar um número na tela. Depois de mexer em qualquer conta, rode `testes/contas.html`.

- [Venda e lucro](#venda-e-lucro)
- [Comparação e meta](#comparação-e-meta)
- [Fiado, sinal e caixa](#fiado-sinal-e-caixa)
- [Ordem de serviço](#ordem-de-serviço)
- [Estoque](#estoque)
- [Cancelamentos e estornos](#cancelamentos-e-estornos)
- [Despesas, resultado e comissão](#despesas-resultado-e-comissão)
- [Alertas](#alertas)
- [Teste das contas](#teste-das-contas)

## Venda e lucro

- **Faturamento** = vendas concluídas, já com desconto, sem as canceladas.
- **Lucro bruto** = faturamento − custo dos itens − taxas de cartão.
- **Margem** = lucro bruto ÷ faturamento. Sem faturamento, é `null` e aparece como "—".
- **Ticket médio** = faturamento ÷ número de vendas.
- O desconto do total é dividido entre os itens na proporção do valor de cada um. O arredondamento é para baixo, e a sobra de centavos vai para o último item que ainda tenha valor.
- A taxa do cartão é calculada sobre cada pagamento e guardada nele. Mudar a taxa em Configurações não altera vendas antigas.
- Filtros e grupos somam os mesmos pedaços ("item × forma de pagamento"). Por isso a soma das partes é sempre igual ao total, em qualquer tela. Filtrar por Pix conta só a parte paga no Pix.
- Vender abaixo do custo é permitido, com aviso. Vender acima do disponível é bloqueado.

## Comparação e meta

- A comparação usa a mesma quantidade de dias. "Este mês" até o dia 10 compara com os dias 1 a 10 do mês passado. Se o mês anterior é mais curto, vai até o último dia dele.
- Sem valor no período anterior, a tela mostra "sem comparação" (variação `null`).
- A margem varia em pontos percentuais: `Componentes.variacao(valor, { emPontos: true })`.
- Meta: `porDia` divide o que falta pelos dias que restam no mês, contando hoje.

## Fiado, sinal e caixa

- O fiado entra no faturamento no dia da venda. Receber depois baixa a conta e não gera faturamento novo.
- Fiado exige cliente e vencimento, e o vencimento não pode estar no passado.
- O sinal da OS é um recebimento. Só vira faturamento na entrega, quando é abatido do valor a pagar.
- O **caixa** controla só o dinheiro em espécie. Pix e cartão aparecem em `Calculos.recebimentos`, fora da contagem da gaveta.
- Dinheiro em espécie só entra ou sai com o caixa aberto, e a gaveta nunca fica negativa. Se o caixa estiver fechado, a base abre a janela "Abrir o caixa" e repete a ação sozinha.
- Caixa fechado não muda mais. Correções entram no caixa atual.

## Ordem de serviço

- Status: recebido → em-analise → aguardando-aprovacao → aguardando-peca → em-conserto → pronto → entregue, ou cancelado. Dá para pular e voltar etapas, e uma OS cancelada pode ser reaberta. Só não se sai de entregue: para isso, cancela-se a venda dela.
- `mudarStatusOS` não aceita `entregue`: a entrega passa por `entregarOS`, que recebe o que falta pagar e gera **uma** venda. Chamar de novo devolve a mesma venda.
- Total = peças + mão de obra − desconto. A pagar = total − sinal.
- Atrasada = aberta, não pronta e com prazo antes de hoje.
- Na entrega, o preço é o combinado na OS e o custo é o do dia.
- A garantia conta da entrega. O retorno é uma OS nova, com `garantiaDeId` apontando para a original. Pode ter valor zero: a venda sai R$ 0,00 e o custo da peça reduz o lucro.

## Estoque

- Disponível = estoque atual − reservado. Reservado é a soma das peças das OS abertas, calculada na hora, e nunca fica desatualizada.
- A OS pode reservar uma peça que ainda não chegou. O disponível fica negativo ("falta comprar"), e a entrega fica bloqueada até a entrada da peça.
- Estoque baixo = disponível menor ou igual ao mínimo, ou negativo.
- Parado = tem estoque e não vende há 60 dias (quem nunca vendeu conta desde o cadastro).
- O custo do produto passa a ser o da última compra.
- Toda mudança de estoque deixa uma movimentação com motivo.

## Cancelamentos e estornos

- **Cancelar venda**: exige motivo, mantém o registro, devolve o estoque, cancela o fiado e registra hoje a devolução do que foi recebido. O padrão é devolver na mesma forma do pagamento. `Calculos.devolucaoPrevista` mostra tudo antes de confirmar.
- **Cancelar a venda de uma OS**: a OS volta para Pronto, com as peças reservadas de novo. O sinal continua na OS, e só volta para o cliente o que foi pago na entrega.
- **Cancelar uma OS já entregue**: a pessoa escolhe como a OS fica. "Cancelada" (o cliente desistiu) cancela a venda e a OS de uma vez, e devolve também o sinal. "Volta para Pronto" (entrega registrada por engano) é igual a cancelar a venda da OS. É a mesma operação, `cancelarVenda`, com `cancelarOS`.
- **Cancelar uma OS**: libera as peças e devolve o sinal.
- **Estornar um lançamento** (sinal, recebimento ou pagamento de conta): o original fica no histórico e o contrário entra hoje, no caixa atual. Estornar uma comissão cancela a conta dela, e as vendas voltam a ter comissão a pagar.

## Despesas, resultado e comissão

- **Resultado do mês** = lucro bruto − despesas do mês − taxas de fiado recebido no cartão.
- A despesa conta no mês do vencimento, paga ou não.
- Compra de estoque aparece em contas a pagar, mas não no resultado, porque o custo já é descontado em cada venda.
- Conta recorrente deixa sempre criada a próxima. Rodar `gerarRecorrentes` várias vezes não repete, e uma cancelada não volta.
- **Quem vendeu**: com mais de uma pessoa que vende, a tela pede o vendedor em cada venda e não finaliza sem ele. A escolha não passa para a venda seguinte, porque a loja usa um computador só, e a comissão iria para o nome errado. Com uma pessoa só, ela já vem marcada.
- **Comissão**: vendedor ganha sobre o total das vendas de balcão, e técnico sobre a mão de obra das OS entregues. Só vira despesa quando é paga, em `pagarComissao`, que marca as vendas para não pagar duas vezes.

## Alertas

`Calculos.alertas()` alimenta o sino, a Visão geral e a central de alertas: OS atrasada, aparelho pronto há mais de 7 dias, conta vencida ou que vence hoje, estoque baixo, caixa aberto desde outro dia, backup com mais de 7 dias, navegador quase cheio e aniversário do dia. Para criar um alerta novo, acrescente ali. As três telas mudam juntas.

## Teste das contas

Com 3,5% no crédito à vista: 2 capinhas de R$ 50,00 (custo R$ 20,00) e 1 película de R$ 30,00 (custo R$ 8,00), desconto total de R$ 13,00, R$ 57,00 no Pix e R$ 60,00 no crédito.

Resultado: faturamento R$ 117,00, custo R$ 48,00, taxa R$ 2,10, lucro R$ 66,90 e margem 57,2%. O desconto fica em R$ 10,00 nas capinhas e R$ 3,00 na película.
