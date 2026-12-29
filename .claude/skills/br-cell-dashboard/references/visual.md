# Padrão visual

A ideia é a bancada de conserto: preto fosco, e dourado só onde há contato, como nos conectores de uma placa. O elemento que marca o sistema é a **etiqueta da OS**, em papel claro. Todo o resto fica discreto para ela aparecer.

- [Onde o dourado entra](#onde-o-dourado-entra)
- [Cores, medidas e letra](#cores-medidas-e-letra)
- [Receitas de tela](#receitas-de-tela)
- [Classes prontas](#classes-prontas)
- [Etiqueta da OS](#etiqueta-da-os)
- [Gráficos](#gráficos)
- [Celular](#celular)
- [Textos](#textos)
- [O que evitar](#o-que-evitar)

## Onde o dourado entra

Só em três lugares, para continuar significando "olhe aqui":

1. O botão principal da tela: `.botao--principal`, um por tela. A janela aberta pode ter o seu.
2. O item ativo do menu (a base cuida).
3. O número mais importante da tela: `.numero-chave`, um por tela.

Se a tela tem dois candidatos, escolha o que o dono procura primeiro. O outro usa `.numero-grande` ou `.faixa__valor`.

Verde é positivo, vermelho é negativo ou urgente, amarelo é atenção. A cor vem sempre com texto ou ícone, porque há quem não a distinga e a tela do balcão pega sol.

## Cores, medidas e letra

Use as variáveis de `css/base.css`, nunca um código de cor. É assim que o tema claro funciona sozinho.

| Variáveis | Para |
|---|---|
| `--fundo` `--superficie` `--elevado` `--realce` | página, painel, algo por cima, item sob o mouse |
| `--linha` `--linha-campo` | fio que separa, contorno de campo |
| `--tinta` `--tinta-2` `--tinta-3` | texto, rótulo e apoio, detalhe |
| `--positivo` `--negativo` `--atencao`, e com `-fundo` | estado, e o fundo claro dele |
| `--ouro` `--sobre-ouro` `--numero-chave` | dourado (veja acima) |
| `--papel` `--papel-tinta` `--papel-tinta-2` `--papel-linha` `--papel-negativo` `--papel-positivo` | dentro da etiqueta |
| `--e1` a `--e7` | espaços: 4, 8, 12, 16, 24, 32, 48 px |
| `--texto-p` `--texto` `--texto-g` `--texto-xg` | 13, 15, 17, 22 px |
| `--raio` `--toque` `--barra-inferior` | cantos, 44 px, altura do menu do celular |

A letra é uma só, Encode Sans, com largura ajustável: normal no texto e estreita (`font-stretch: 85%`) em títulos e números grandes. Números alinhados usam `.valor` ou uma coluna `direita: true`.

Larguras de quebra: **720** (tabela vira bloco, janela sobe de baixo), **960** (menu lateral), **1040** (`.dois` fica lado a lado). Entre 720 e 1199, a base aproxima as colunas das tabelas. Uma tabela ainda mais larga rola dentro do próprio quadro, e a página não.

## Receitas de tela

Telas parecidas têm a mesma arrumação, para o dono achar as coisas no mesmo lugar.

**Lista**
```
.pilha.pilha--g
├─ Componentes.abas(…)                     se a seção tiver partes
├─ .barra                                  busca, filtros ou período … .barra__fim com a ação principal
├─ .numero-chave ou .faixa                 os totais do que está na lista
└─ .painel.painel--justo                   tabela e paginação
```

**Detalhe** (`#/secao/ID`)
```
.pilha.pilha--g
├─ Componentes.voltar(…)
├─ .painel                                 .painel__cabeca: título, selo e botões … depois .faixa ou .ficha
└─ .dois ou .dois--maior                   painéis com o que está ligado ao registro
```

**Formulário curto**: em `Componentes.janela`, com `.campos` e as classes `c3` a `c8` (de 12 colunas).

**Formulário longo**: direto na tela.
```
form[data-avisar-ao-sair][data-ao-enviar="salvar"][novalidate]
├─ .pilha.pilha--g                         um .painel por assunto, cada um com .subtitulo e .campos
└─ .barra-fixa                             total à esquerda, botão principal à direita
```
A `.barra-fixa` fica depois da `.pilha`, e não dentro. Dentro de uma grade, `position: sticky` só anda na própria linha. Com ela na tela, os avisos sobem para não cobrir o botão.

Botões em ordem: principal, comuns, e os que apagam ou cancelam por último, com `.botao--discreto.negativo`. Dentro de janelas, a base já põe o principal à direita.

## Classes prontas

| Classe | Uso |
|---|---|
| `.pilha` `.pilha--p` `.pilha--g` | empilha com espaço de 16, 8 ou 24 px |
| `.linha` `.linha--entre` `.linha--fim` `.cresce` | lado a lado |
| `.com-icone` | ícone e frase que pode quebrar em duas linhas |
| `.barra` `.barra__fim` | busca e filtros à esquerda, ação à direita |
| `.barra-fixa` | total e botão presos embaixo |
| `.dois` `.dois--maior` | duas colunas iguais, ou a primeira maior |
| `.painel` `.painel--justo` `.painel__cabeca` | caixa, caixa sem margem (tabela), cabeçalho dela |
| `.faixa` `.faixa__item` `.faixa__rotulo` `.faixa__valor` `.faixa__nota` | de 2 a 5 números separados por um fio. O item pode ser `<a>` ou `<button>` |
| `.numero-chave` `.numero-grande` | número em destaque, dourado ou neutro |
| `.ficha` `.ficha__total` | pares de rótulo e valor: `<dl class="ficha"><div><dt>…</dt><dd>…</dd></div></dl>` |
| `.lista` `.lista__item` `.lista__texto` `.lista__fim` | linhas com texto e algo no fim |
| `.titulo` `.subtitulo` `.apoio` `.forte` `.valor` `.riscado` | texto |
| `.positivo` `.negativo` `.atencao` | cor do estado |
| `.progresso` `.progresso__feito` | barra, com `--positivo`, `--negativo`, `--atencao`. Dê `role="progressbar"` e os `aria-value…` |
| `.botao` | e `--principal`, `--perigo`, `--discreto`, `--grande`, `--largo`, `--icone` (este pede `aria-label`) |
| `.link` | botão ou link com cara de texto |
| `.campos` e `c3` `c4` `c5` `c6` `c7` `c8` | grade de 12 colunas. No celular, cada campo ocupa a linha inteira |
| `.tabela` `.tabela--solta` | sai de `Componentes.tabela` |
| `.so-computador` `.so-celular` `.so-leitor` | mostra só em um lugar |
| `.papel` `.papel--80mm` | impressão. Quem põe é `Documentos.imprimir` |

No CSS da seção escreva só o que falta, com o nome da seção na frente: `.ordens-quadro`, `.venda-resumo`. O prefixo evita que uma tela mude a outra.

## Etiqueta da OS

`Componentes.etiquetaOS(os, { acoes })` desenha tudo: furo, número grande, status, modelo, defeito, prazo e a faixa vermelha quando está atrasada. Não refaça nem crie variações. Ela aparece onde uma OS é o assunto: quadro, detalhe, lista do celular. Em tabelas e buscas, basta o número.

## Gráficos

- Barras, com no máximo duas séries. Faturamento é a barra cinza, e o lucro, em azul, fica dentro dela, porque é parte dela. Nunca dourado, nunca dois eixos.
- Nomes compridos ou ranking: `tipo: 'deitado'`. Tempo, dias e horários: `tipo: 'barras'`.
- Sem pizza: comparar fatias é mais difícil do que comparar barras.
- Todo gráfico já traz "Ver números", e vira tabela sem internet.
- Um gráfico por `.painel`. Dois lado a lado com `.dois`.

## Celular

O dono usa de pé, com uma mão.

- Alvo de toque de 44 px ou mais. A base já cuida de botões e campos: confira os seus.
- A página nunca rola para o lado. Um quadro largo rola dentro da própria caixa, com `overflow-x: auto`.
- O mais importante primeiro. Reordene com `order` se precisar, mas mantenha a ordem do teclado coerente.
- Use `100dvh`, e não `100vh`, por causa da barra do navegador.

## Textos

- Português do Brasil, frases curtas, sem ponto de exclamação e sem emoji.
- O botão diz o que faz, e a mensagem usa a mesma palavra: "Finalizar venda" → "Venda 123 finalizada".
- Erro diz como corrigir: "Digite o número com DDD", e não "Telefone inválido".
- Tela vazia explica o próximo passo e oferece o botão dele.
- Só a primeira letra maiúscula: "Ordens de serviço". Sem CAIXA ALTA.
- Palavras do balcão: "vendido", "a receber", "gaveta", "peça". Nada de "registro", "entidade" ou "submeter".
- Conte certo: `Texto.plural(1, 'venda', 'vendas')`.
- Dinheiro com `Dinheiro.formatar`, datas com `Datas`. Prazo perto pede `Datas.relativa`.

## O que evitar

Gradiente, brilho, sombra decorativa, emoji como ícone, grade de cartões todos iguais, ícone sem função, borda colorida na lateral de caixas, rótulo miúdo em maiúsculas acima de título, animação sem motivo. Cada um deles tira força da etiqueta e do dourado.
