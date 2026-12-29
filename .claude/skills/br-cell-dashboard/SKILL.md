---
name: br-cell-dashboard
description: Padrão visual, formatos de dados, funções da base, regras de cálculo e modelo de seção do dashboard de vendas da B&R Cell, loja de conserto de celulares e acessórios (HTML, CSS e JavaScript puros, sem build). Use sempre que for criar, mudar, corrigir, revisar ou testar qualquer tela, botão, conta, relatório ou dado desse sistema, como vendas, PDV, OS, estoque, clientes, fiado, caixa, comissões, comprovantes e backup. Use também quando o pedido for só "mais um campo", "outra cor", "um filtro novo" ou "por que este número não bate" no projeto br-cell-dashboard, mesmo sem citar a skill, e antes de trocar o localStorage por uma API.
---

# Dashboard da B&R Cell

Sistema de vendas de uma loja de conserto de celulares em Mato Grosso. Quem usa é o dono, entre um atendimento e outro, no computador do balcão e no celular. Ele precisa ver em segundos quanto vendeu, quanto lucrou e o que exige atenção. Na dúvida entre duas soluções, escolha a mais simples para ele.

É HTML, CSS e JavaScript puros, abertos com dois cliques no `index.html` ou publicados na Vercel. Por isso os scripts são comuns (sem `type="module"` e sem `import`), e não existe etapa de build.

## Onde fica cada coisa

| Arquivo | Responsabilidade |
|---|---|
| `css/base.css` | cores, letra, espaços e componentes |
| `js/formatos.js` | dinheiro, datas, textos e o `` html`…` `` que protege contra código no texto |
| `js/modelos.js` | campos de cada registro, listas de opções e configuração inicial |
| `js/banco.js` | único que acessa o localStorage (com `js/reserva.js`, a segunda cópia) |
| `js/migracoes.js` | traz para o formato de hoje os dados gravados por versões antigas |
| `js/calculos.js` | todas as contas, sem mexer na tela |
| `js/operacoes.js` | ações que mudam mais de uma coisa ao mesmo tempo |
| `js/tela.js` | pinta a tela sem perder foco, texto digitado e rolagem |
| `js/componentes.js`, `js/icones.js` | campos, tabela, janela, aviso, gráfico, buscador, pagamento, etiqueta |
| `js/dialogos.js`, `js/documentos.js` | janelas usadas por várias telas, impressão e mensagens |
| `js/pdf.js` | salva a OS em PDF. Só ele usa `js/bibliotecas/` (jsPDF 4.2.1 e as letras do PDF) |
| `js/app.js` | menu, navegação, tema e período |
| `js/secoes/NOME.js`, `css/secoes/NOME.css` | uma tela cada |
| `sem-internet.js` | guarda uma cópia dos arquivos do site, para abrir sem internet |
| `testes/contas.html` | teste das contas, no navegador |
| `testes/dados-exemplo.js` | loja fictícia de 90 dias, só para os testes. O sistema abre vazio |
| `vercel.json`, `.vercelignore` | cabeçalhos de segurança e o que não vai para o site |

## Como uma seção funciona

Uma seção é **estado + desenho + ações**. O estado guarda só o que a pessoa escolheu na tela. `desenhar` devolve o HTML inteiro a partir do estado e dos dados. As ações mudam o estado ou chamam uma operação.

```js
(() => {
  const estado = { busca: '' };

  App.registrarSecao('exemplo', {
    titulo: 'Exemplo',
    entrar(id, opcoes) {},                 // ao chegar (opcional)
    desenhar: id => html`
      <div class="pilha pilha--g">
        ${Componentes.busca({ rotulo: 'Buscar por nome', valor: estado.busca })}
        <button type="button" class="botao" data-acao="vender" data-id="prd_1">Vender</button>
      </div>`,
    acoes: {
      buscar: alvo => { estado.busca = alvo.value; },
      vender: alvo => App.irPara('venda', null, { produtoId: alvo.dataset.id })
    }
  });
})();
```

Depois de cada ação, e de cada mudança nos dados, a base chama `desenhar` de novo e troca na tela só o que mudou. Não procure elementos para alterar à mão: mude o estado e deixe a base pintar.

`assets/exemplo/equipe.js` é uma seção completa e curta, com período, números, gráfico, busca, filtros, tabela, janela de cadastro, confirmação e detalhe. **Leia antes de escrever a sua e copie a estrutura.** Ela não aparece no menu: serve de modelo.

## Passo a passo

1. Leia `references/secoes.md` para saber os endereços da tela e quem faz o quê.
2. Leia `references/funcoes.md` inteiro. Quase tudo que uma tela precisa já existe, com foco, teclado, celular e erros resolvidos.
3. Leia `references/visual.md` e escolha a receita de tela.
4. Consulte `references/dados.md` ao ler ou gravar um registro, e `references/regras.md` ao mostrar ou mudar um número.
5. Escreva `js/secoes/NOME.js` e `css/secoes/NOME.css`. Os dois já estão ligados no `index.html`.
6. Teste no navegador (veja "Testar") e olhe as fotos.

## Regras que evitam defeitos

**Dados e contas**
- Leia e grave só por `Banco` e `Operacoes`. Se cada tela mexesse no localStorage, uma falha no meio deixaria a venda gravada sem a baixa do estoque.
- Não refaça contas na seção. Se dois lugares calculam o lucro, um dia eles discordam. Se faltar uma conta, ela entra em `Calculos`, com um caso em `testes/contas.js`.
- Dinheiro é inteiro em centavos do começo ao fim. `0.1 + 0.2` não dá `0.3` em JavaScript.
- "Hoje" vem de `Datas.hoje()`. `toISOString()` usa UTC, e em Mato Grosso o dia viraria às 20h.
- Os registros vêm congelados. Para mudar, chame `Banco.salvar` ou uma operação, nunca `registro.campo = valor`.
- Não guarde registros no estado, só ids. O registro pode mudar em outra aba.

**Texto na tela**
- Monte o HTML com `` html`…` ``, que escapa tudo que entra em `${ }`. Não use `innerHTML` nem `htmlConfiavel` com algo digitado ou importado: um cliente chamado `<b>Teste</b>` tem de aparecer assim, como texto.
- Atributos sempre entre aspas: `value="${nome}"`.

**Eventos e estado**
- Prefira `data-acao` e companhia a `addEventListener`. Para o que a base não cobre, como arrastar ou colar, registre em `depois(tela)` uma vez só: `if (tela.ouvindo) return; tela.ouvindo = true;`. O `depois` roda a cada pintura.
- Ids de gráfico, buscador, pagamento e quantidade começam com o nome da seção, porque precisam ser únicos na página inteira.
- Lista que muda de ordem leva `data-chave="${id}"` em cada item, para a base mover em vez de reescrever.
- Se o retorno de uma janela muda só o estado da tela, chame `App.avisarMudanca()`.
- Formulário na própria tela leva `data-avisar-ao-sair`. Depois de salvar, chame `App.tudoSalvo()` antes de `App.irPara`.

**Botões e erros**
- Todo botão faz algo. Se a função não existe, o botão também não.
- Erro de regra é `throw new ErroDeRegra('Digite o motivo.', 'motivo')`. Ele aparece ao lado do campo e diz como corrigir.
- Confirme antes de cancelar, excluir ou restaurar, e diga o que vai acontecer: "O estoque volta e R$ 80,00 são devolvidos".

## Visual em resumo

Preto e grafite. Dourado só no botão principal, no item ativo do menu e no número mais importante, um de cada por tela. Verde, vermelho e amarelo sempre com texto ou ícone. A etiqueta da OS é o único elemento chamativo. Cores e medidas vêm das variáveis de `base.css`, e classes da seção começam com o nome dela. Os detalhes e as receitas de tela estão em `references/visual.md`.

## Código

O projeto é lido por um estudante de ADS. Nomes em português, funções curtas, uma ideia por função. Comentários explicam o motivo, e não repetem o que a linha faz. Entre `(() => {` e `})();`, como no exemplo, para nada vazar para as outras seções.

## Testar

Precisa do Node e do Playwright.

```bash
node .claude/skills/br-cell-dashboard/scripts/navegador.js ordens
```

Abre a seção em 1440 e 360 px, nos dois temas, tira fotos e aponta erros no console, rolagem para o lado, toque menor que 44 px, dourado repetido, texto quebrado e, com `AXE_LOCAL`, problemas de acessibilidade. Aceita um segundo argumento: `ordens nova`. **Olhe as fotos**: o script não percebe um texto espremido ou uma tela confusa.

Para clicar e conferir, use o mesmo arquivo dentro de um teste:

```js
const { abrir, conferir, fotografar } = require('…/scripts/navegador.js');
const { pagina, erros, fechar } = await abrir({ secao: 'venda', largura: 360 });
await pagina.getByRole('button', { name: 'Finalizar venda' }).click();
const vendas = await pagina.evaluate(() => Banco.listar('vendas').length);
```

O sistema abre vazio, mas o script carrega a loja fictícia de `testes/dados-exemplo.js`, com o relógio em 25/12/2026, 16h40, no horário de Cuiabá. Para testar o primeiro dia de uso: `abrir({ vazia: true })`.

Depois de mudar `calculos.js` ou `operacoes.js`, abra `testes/contas.html` no navegador: tudo deve passar.

## Mudar a base

Uma mudança na base chega a todas as telas. Antes, procure quem usa a função. Depois, rode o teste das contas e confira as seções que a usam. Se você está fazendo só uma seção, enquanto outras pessoas fazem as delas, não mexa na base: anote o que falta e entregue junto com a sua parte.

## Site na Vercel

O site são só arquivos estáticos, no endereço gratuito `.vercel.app`. Não há função, segredo, cookie nem banco. Qualquer pessoa lê os arquivos de um site: chave de API, senha ou token nunca entram neles.

- **Nada de script dentro do HTML**: `<script>` com código, `onclick=""` e parecidos são barrados pela CSP do `vercel.json`. Script fica em arquivo, e evento em `data-acao`. `style=""` pode.
- **Endereço de fora** (script, imagem, fonte ou pedido de rede) só funciona se entrar na CSP. A versão do Chart.js está em dois lugares, `index.html` e `vercel.json`, e o `integrity` muda junto.
- **Endereços do projeto são relativos** (`js/app.js`), para o domínio poder mudar sem mexer no código.
- **Os dados pertencem ao endereço.** Outro domínio, ou o link de um Preview, abre vazio. Mudar de domínio pede backup no antigo e restauração no novo.
- **Sem internet**, quem responde é o `sem-internet.js`, com a última cópia dos arquivos. Ele lê a lista no `index.html`, então arquivo novo citado lá já entra. O que a página carrega só depois, como o gerador de PDF, precisa ser citado nele. Com internet, vale sempre a rede. Para testar: `abrir({ semInternet: true })` com `SITE`.
- Cabeçalho se configura só no `vercel.json`. HTTPS e HSTS já vêm da Vercel.

Teste com os mesmos cabeçalhos antes de publicar. Barrado pela CSP aparece como erro no console, e o `navegador.js` acusa:

```bash
node .claude/skills/br-cell-dashboard/scripts/servidor.js 4173
```

```bash
SITE=http://localhost:4173 node .claude/skills/br-cell-dashboard/scripts/navegador.js inicio
```

Se um dia houver servidor: segredo só em variável de ambiente lida no servidor, banco de Preview separado do de produção, front e API no mesmo projeto e sem CORS, cookie de sessão sem `Domain` e com `HttpOnly`, `Secure` e `SameSite=Lax`, e limite de tentativas no firewall da Vercel ou em armazenamento externo, nunca na memória da função.

## Trocar o armazenamento por uma API

Só `js/banco.js` muda. `iniciar()` já é assíncrono: carregue tudo do servidor nele e mantenha a cópia na memória, para `listar` e `buscar` continuarem imediatos. Em `gravar`, mande para o servidor as mudanças da transação em um pedido só, e trate a falha como hoje se trata o armazenamento cheio. `reserva.js` deixa de ser necessário.
