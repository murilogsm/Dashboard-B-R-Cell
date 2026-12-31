/* ==========================================================================
   Formatos: como dinheiro, datas e textos são lidos do teclado e mostrados.
   Tudo que aparece na tela passa por aqui, para ficar igual em toda seção.
   ========================================================================== */

/* Erro de regra da loja. A mensagem já vem pronta para o dono ler, e "campo"
   diz ao lado de qual campo do formulário ela deve aparecer. */
class ErroDeRegra extends Error {
  constructor(mensagem, campo = null) {
    super(mensagem);
    this.name = 'ErroDeRegra';
    this.campo = campo;
  }
}

/* --------------------------------------------------------------------------
   Dinheiro: sempre em centavos inteiros. Somar 0.1 + 0.2 em JavaScript dá
   0.30000000000000004; somar 10 + 20 centavos dá 30.
   -------------------------------------------------------------------------- */
const Dinheiro = {
  _comSimbolo: new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }),
  _semSimbolo: new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),

  /* 128450 → "R$ 1.284,50" */
  formatar(centavos) {
    return Dinheiro._comSimbolo.format((centavos || 0) / 100);
  },

  /* 128450 → "1.284,50" (para campos e colunas que já dizem R$ no título) */
  numero(centavos) {
    return Dinheiro._semSimbolo.format((centavos || 0) / 100);
  },

  /* 1284500 → "R$ 12,8 mil" (para eixos de gráfico, onde o espaço é curto) */
  curto(centavos) {
    const reais = (centavos || 0) / 100;
    const casas = valor => valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
    if (Math.abs(reais) >= 1000000) return `R$ ${casas(reais / 1000000)} mi`;
    if (Math.abs(reais) >= 10000) return `R$ ${casas(reais / 1000)} mil`;
    return `R$ ${reais.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
  },

  /* Aceita "50", "49,90", "49.90", "1.284,50" e "R$ 30". Devolve centavos,
     ou null quando não dá para entender o que foi digitado. */
  ler(texto) {
    let limpo = String(texto ?? '').replace(/[R$\s\u00a0]/gi, '');
    if (!limpo) return null;
    if (limpo.includes(',')) limpo = limpo.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(limpo)) limpo = limpo.replace(/\./g, '');
    if (!/^-?\d*\.?\d*$/.test(limpo) || !/\d/.test(limpo)) return null;
    return Math.round(Number(limpo) * 100);
  }
};

/* --------------------------------------------------------------------------
   Números e porcentagens. Taxas são guardadas em centésimos de por cento
   (3,5% = 350) pelo mesmo motivo do dinheiro: sem casas decimais, sem erro.
   -------------------------------------------------------------------------- */
const Numeros = {
  inteiro(numero) {
    return (numero || 0).toLocaleString('pt-BR');
  },

  /* 0.5718 → "57,2%". Sem valor para comparar (null), mostra um traço. */
  porcentagem(fracao, casas = 1) {
    if (fracao === null || fracao === undefined || !Number.isFinite(fracao)) return '—';
    const opcoes = { minimumFractionDigits: casas, maximumFractionDigits: casas };
    return `${(fracao * 100).toLocaleString('pt-BR', opcoes)}%`;
  },

  /* 350 → "3,5%" */
  taxa(centesimos) {
    return `${((centesimos || 0) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
  },

  /* "3,5" → 350 */
  lerTaxa(texto) {
    const limpo = String(texto ?? '').replace(/[%\s]/g, '').replace(',', '.');
    if (!limpo || !/^\d*\.?\d*$/.test(limpo) || !/\d/.test(limpo)) return null;
    return Math.round(Number(limpo) * 100);
  },

  /* "12" → 12. Texto que não é número inteiro vira null. */
  lerInteiro(texto) {
    const limpo = String(texto ?? '').trim();
    return /^-?\d+$/.test(limpo) ? Number(limpo) : null;
  }
};

/* --------------------------------------------------------------------------
   Datas: guardadas como texto local, sem "Z" no fim.
     dia     → "2026-12-25"
     momento → "2026-12-25T14:32:10"
   Mato Grosso está 4 horas atrás do UTC. Se a data fosse gravada com
   toISOString(), uma venda às 21h cairia no dia seguinte.
   -------------------------------------------------------------------------- */
const Datas = {
  /* O relógio pode ser trocado pelos testes, para simular outros dias. No uso
     normal é sempre a hora do aparelho. */
  relogio: () => new Date(),

  hoje() {
    return Datas.deDate(Datas.relogio());
  },

  agora() {
    const data = Datas.relogio();
    const hora = [data.getHours(), data.getMinutes(), data.getSeconds()];
    return `${Datas.deDate(data)}T${hora.map(Datas._doisDigitos).join(':')}`;
  },

  _doisDigitos: numero => String(numero).padStart(2, '0'),

  deDate(data) {
    return [data.getFullYear(), Datas._doisDigitos(data.getMonth() + 1), Datas._doisDigitos(data.getDate())].join('-');
  },

  /* Para contas com dias usamos meio-dia: longe da meia-noite, um horário de
     verão não consegue empurrar a data para o dia vizinho. */
  paraDate(texto) {
    const [ano, mes, dia] = texto.slice(0, 10).split('-').map(Number);
    const [hora, minuto, segundo] = (texto.slice(11) || '12:00:00').split(':').map(Number);
    return new Date(ano, mes - 1, dia, hora, minuto, segundo || 0);
  },

  /* "2026-12-25T14:32:10" → "2026-12-25" */
  dia: texto => (texto || '').slice(0, 10),
  mes: texto => (texto || '').slice(0, 7),
  hora: texto => (texto || '').slice(11, 16),

  /* Confere se o dia existe no calendário ("2026-02-30" não existe). */
  valido(dia) {
    return /^\d{4}-\d{2}-\d{2}$/.test(dia || '') && Datas.deDate(Datas.paraDate(dia)) === dia;
  },

  somarDias(dia, quantidade) {
    const data = Datas.paraDate(Datas.dia(dia));
    data.setDate(data.getDate() + quantidade);
    return Datas.deDate(data);
  },

  /* Soma meses mantendo o dia. Dia 31 em mês de 30 vira o último dia do mês.
     "diaFixo" guarda o vencimento original, para 31/jan → 28/fev → 31/mar. */
  somarMeses(dia, quantidade, diaFixo = Number(dia.slice(8, 10))) {
    const [ano, mes] = dia.split('-').map(Number);
    const primeiro = new Date(ano, mes - 1 + quantidade, 1, 12);
    const ultimoDia = new Date(primeiro.getFullYear(), primeiro.getMonth() + 1, 0, 12).getDate();
    primeiro.setDate(Math.min(diaFixo, ultimoDia));
    return Datas.deDate(primeiro);
  },

  inicioDoMes: dia => `${dia.slice(0, 7)}-01`,
  fimDoMes: dia => Datas.somarDias(Datas.somarMeses(Datas.inicioDoMes(dia), 1), -1),

  /* Quantos dias vão de um dia ao outro (negativo se o segundo vem antes). */
  diferenca(de, ate) {
    const milissegundos = Datas.paraDate(Datas.dia(ate)) - Datas.paraDate(Datas.dia(de));
    return Math.round(milissegundos / 86400000);
  },

  /* 0 = domingo … 6 = sábado */
  diaDaSemana: dia => Datas.paraDate(Datas.dia(dia)).getDay(),
  DIAS_DA_SEMANA: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'],

  /* "25/12/2026" */
  formatar(texto) {
    return texto ? Datas.dia(texto).split('-').reverse().join('/') : '—';
  },

  /* "25/12" */
  curta: texto => (texto ? Datas.formatar(texto).slice(0, 5) : '—'),

  /* "25/12/2026 às 14:32" */
  completa: texto => (texto ? `${Datas.formatar(texto)} às ${Datas.hora(texto)}` : '—'),

  /* "hoje", "amanhã", "ontem", "em 3 dias", "há 5 dias" */
  relativa(dia) {
    const distancia = Datas.diferenca(Datas.hoje(), dia);
    if (distancia === 0) return 'hoje';
    if (distancia === 1) return 'amanhã';
    if (distancia === -1) return 'ontem';
    return distancia > 0 ? `em ${distancia} dias` : `há ${-distancia} dias`;
  },

  /* "2026-12" → "dezembro de 2026" */
  nomeDoMes(mes) {
    return Datas.paraDate(`${mes.slice(0, 7)}-01`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  },

  /* "2026-12" → "dez/26" */
  mesCurto(mes) {
    const nome = Datas.paraDate(`${mes.slice(0, 7)}-01`).toLocaleDateString('pt-BR', { month: 'short' });
    return `${nome.replace('.', '')}/${mes.slice(2, 4)}`;
  }
};

/* -------------------------------------------------------------------------- */
const Texto = {
  /* Troca os caracteres que o navegador entenderia como HTML. É isto que faz
     um cliente chamado "<b>Teste</b>" aparecer como texto. */
  escapar(valor) {
    const trocas = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(valor ?? '').replace(/[&<>"']/g, caractere => trocas[caractere]);
  },

  /* "Película São" → "pelicula sao": quem busca com pressa não digita acento. */
  normalizar(valor) {
    return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  },

  /* Todas as palavras da busca precisam aparecer, em qualquer ordem. */
  contem(valor, busca) {
    const alvo = Texto.normalizar(valor);
    return Texto.normalizar(busca).split(/\s+/).every(palavra => alvo.includes(palavra));
  },

  digitos: valor => String(valor ?? '').replace(/\D/g, ''),

  /* Guarda o telefone só com números e sem o 55, para comparar repetidos. */
  lerTelefone(valor) {
    const numeros = Texto.digitos(valor);
    return numeros.length > 11 && numeros.startsWith('55') ? numeros.slice(2) : numeros;
  },

  /* "65900000101" → "(65) 90000-0101" */
  telefone(numeros) {
    const limpo = Texto.lerTelefone(numeros);
    if (limpo.length < 10) return limpo;
    const meio = limpo.length - 4;
    return `(${limpo.slice(0, 2)}) ${limpo.slice(2, meio)}-${limpo.slice(meio)}`;
  },

  /* plural(1, 'venda', 'vendas') → "1 venda" */
  plural: (quantidade, um, varios) => `${Numeros.inteiro(quantidade)} ${Math.abs(quantidade) === 1 ? um : varios}`,

  /* lista(['capinha', 'película', 'cabo']) → "capinha, película e cabo" */
  lista: partes => Texto._lista.format(partes),
  _lista: new Intl.ListFormat('pt-BR'),

  primeiroNome: nome => String(nome ?? '').trim().split(/\s+/)[0] || '',

  /* "aguardando peça" → "Aguardando peça" */
  maiuscula: texto => (texto ? texto[0].toUpperCase() + texto.slice(1) : '')
};

/* --------------------------------------------------------------------------
   html`...`: monta HTML escapando sozinho tudo que entra em ${ }.
     html`<b>${cliente.nome}</b>`            → o nome vira texto, nunca código
     html`<ul>${lista.map(i => html`<li>${i}</li>`)}</ul>` → listas funcionam
   Sempre use aspas nos atributos: value="${valor}".
   -------------------------------------------------------------------------- */
class HtmlSeguro {
  constructor(texto) { this.texto = texto; }
  toString() { return this.texto; }
}

function html(partes, ...valores) {
  return new HtmlSeguro(partes.reduce((tudo, parte, i) => tudo + paraHtml(valores[i - 1]) + parte));
}

function paraHtml(valor) {
  if (valor instanceof HtmlSeguro) return valor.texto;
  if (Array.isArray(valor)) return valor.map(paraHtml).join('');
  /* null, undefined e false não aparecem, para permitir ${condicao && html`...`} */
  if (valor === null || valor === undefined || valor === false) return '';
  return Texto.escapar(valor);
}

/* Só para trechos escritos por nós (ícones, SVG). Nunca para texto digitado. */
function htmlConfiavel(texto) {
  return new HtmlSeguro(texto);
}
