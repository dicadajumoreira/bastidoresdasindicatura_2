// Lib compartilhada · prazo de acesso da Biblioteca Premium.
//
// Regra única: cada compra dá 1 ano. Não existe acesso vitalício.
//   - Quem compra antes do primeiro encontro (4/3/2027) entra na hora, mas o
//     ano só começa a contar nesse dia.
//   - Quem compra de novo antes de vencer soma 1 ano ao que ainda tem.
//   - O Plus dura o bastante pra caber 12 encontros (e a gravação do último).
//   - No upgrade (Básico valendo que vira Plus pagando a diferença), a
//     biblioteca acompanha o Plus, sem somar outro ano.
//   - A Mentoria inclui o Plus por 1 ano, contado da inscrição.
//   - Livro é venda avulsa (livros.mjs): não entra em nenhuma conta daqui.
//   - Compra devolvida na Stripe sai da conta, como se não tivesse existido.
//   - Vencido, a conta continua: ficam abertos só os guias que a pessoa pediu
//     quando eles ainda saíam por formulário.
//
// No lead e no índice ficam duas datas:
//   premiumExpiresAt  até quando a biblioteca fica aberta
//   plusExpiresAt     até quando valem os encontros e o grupo (só Plus)
// Quem decide se o acesso está valendo é sempre `acessoAtual`, no servidor.

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
const BRT = 3 * HORA; // Brasília é UTC-3 o ano todo

export const PRIMEIRO_ENCONTRO = Date.parse('2027-03-04T00:00:00-03:00');
const ENCONTROS_POR_COMPRA = 12;
const FOLGA_DA_GRAVACAO = 7 * DIA;

// 23h59 do mesmo dia, em Brasília: "até 04/03" inclui o dia 4 inteiro.
const fimDoDia = (ms) => (Math.floor((ms - BRT) / DIA) + 1) * DIA + BRT - 1;

const maisUmAno = (ms) => {
  const d = new Date(ms - BRT);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.getTime() + BRT;
};

// Início (8h de Brasília) do encontro do mês: primeira quinta-feira.
const primeiraQuinta = (ano, mes) => {
  const semana = new Date(Date.UTC(ano, mes, 1)).getUTCDay();
  return Date.UTC(ano, mes, 1 + ((4 - semana + 7) % 7), 8) + BRT;
};

const ultimoDosEncontros = (inicio) => {
  const d = new Date(inicio - BRT);
  let mes = d.getUTCMonth();
  if (primeiraQuinta(d.getUTCFullYear(), mes) < inicio) mes += 1;
  const fim = new Date(Date.UTC(d.getUTCFullYear(), mes + ENCONTROS_POR_COMPRA - 1, 1));
  return primeiraQuinta(fim.getUTCFullYear(), fim.getUTCMonth());
};

const ms = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : 0; };
const iso = (t) => (t ? new Date(t).toISOString() : null);

// Datas gravadas num registro. Registro premium sem data conta 1 ano a
// partir da compra, como qualquer outro.
function datas(reg) {
  if (!reg || !reg.premium) return {biblioteca: 0, plus: 0};
  if (!reg.premiumExpiresAt) return calcular({biblioteca: 0, plus: 0}, reg.premiumTier, ms(reg.premiumAt));
  return {biblioteca: ms(reg.premiumExpiresAt), plus: ms(reg.plusExpiresAt)};
}

// O mesmo, contando o Plus que vem com a Mentoria.
function comMentoria(reg) {
  const d = datas(reg);
  if (!reg || !reg.mentoria) return d;
  const m = calcular({biblioteca: 0, plus: 0}, 'plus', ms(reg.mentoriaAt));
  return {biblioteca: Math.max(d.biblioteca, m.biblioteca), plus: Math.max(d.plus, m.plus)};
}

function calcular(atual, tier, agora, upgrade = false) {
  const inicio = (vence) => Math.max(vence > agora ? vence : agora, PRIMEIRO_ENCONTRO);
  let biblioteca = fimDoDia(maisUmAno(inicio(atual.biblioteca)));
  let plus = atual.plus;
  if (tier === 'plus') {
    const de = inicio(atual.plus);
    plus = fimDoDia(Math.max(maisUmAno(de), ultimoDosEncontros(de) + FOLGA_DA_GRAVACAO));
    biblioteca = Math.max(upgrade ? atual.biblioteca : biblioteca, plus);
  }
  return {biblioteca, plus};
}

const campos = ({biblioteca, plus}) => ({
  premium: biblioteca > 0,
  premiumTier: biblioteca ? (plus ? 'plus' : 'basico') : null,
  premiumExpiresAt: iso(biblioteca),
  plusExpiresAt: iso(plus),
});

// Campos pra gravar depois de uma compra. `atual` é o que a pessoa já tem.
export function registrarCompra(atual, tier, {agora = Date.now(), upgrade = false} = {}) {
  return campos(calcular(comMentoria(atual), tier, agora, upgrade));
}

// Acesso definido à mão no painel: o plano e o último dia que vale.
export function definirAcesso(tier, dia) {
  const ate = fimDoDia(Date.parse(`${dia}T12:00:00-03:00`));
  return campos({biblioteca: ate, plus: tier === 'plus' ? ate : 0});
}

// A mesma pessoa pode ter vários cadastros: vale a maior data de cada um.
// Só junta o que foi comprado. O Plus da Mentoria não entra aqui, pra sumir
// junto se a Mentoria for desmarcada no painel.
export function juntarAcesso(...registros) {
  const todas = registros.map(datas);
  return campos({
    biblioteca: Math.max(0, ...todas.map((d) => d.biblioteca)),
    plus: Math.max(0, ...todas.map((d) => d.plus)),
  });
}

// Pagamento da Mentoria é gravado só com a modalidade, sem `produto`.
export const daMentoria = (p) => !p.produto;

// A conta refeita sem o que foi devolvido. `atual` é o que a pessoa tem hoje,
// somando os cadastros. As compras somam prazo umas nas outras, por isso o
// caminho é repetir tudo na ordem em que aconteceu, pulando as devolvidas.
//
// O que foi liberado no painel continua, a não ser que tenha sido feito
// enquanto a compra devolvida valia: aí era ajuste dela, e cai junto.
export function refazerAcesso(atual, todosOsPagamentos, historico) {
  const pagamentos = todosOsPagamentos.filter((p) => p.produto !== 'livro');
  // Marcada à mão no painel: a data não é a de nenhum pagamento.
  const marcada = !!atual.mentoria && !pagamentos.some((p) => daMentoria(p) && p.paidAt === atual.mentoriaAt);
  const eraAjuste = (h) => h.acao === 'liberado'
    && pagamentos.some((p) => p.refunded && p.paidAt < h.em && h.em < p.refundedAt);

  const valem = pagamentos.filter((p) => !p.refunded);
  const passos = [
    ...(marcada ? [{em: atual.mentoriaAt || '', marcada}] : []),
    ...valem.map((pago) => ({em: pago.paidAt, pago})),
    ...historico.filter((h) => !eraAjuste(h)).map((painel) => ({em: painel.em, painel})),
  ].sort((a, b) => a.em.localeCompare(b.em));

  let reg = {};
  for (const {em, pago, painel} of passos) {
    const agora = ms(em);
    if (painel) {
      const {acao, tier, ate, soma} = painel;
      reg = {...reg, ...(acao === 'tirado' ? campos({biblioteca: 0, plus: 0})
        : soma ? registrarCompra(reg, tier, {agora})
          : campos({biblioteca: ms(ate), plus: tier === 'plus' ? ms(ate) : 0}))};
    } else if (pago && !daMentoria(pago)) {
      reg = {...reg, ...registrarCompra(reg, pago.tier, {agora, upgrade: !!pago.upgrade})};
    } else {
      if (pago && !pago.upgrade && (reg.premium || reg.mentoria)) reg = {...reg, ...registrarCompra(reg, 'plus', {agora})};
      reg.mentoriaAt = reg.mentoria ? reg.mentoriaAt : (pago && !pago.upgrade ? em : atual.mentoriaAt || null);
      reg.mentoria = true;
    }
  }

  // Devolver dinheiro nunca aumenta o prazo de ninguém.
  const [tem, fica] = [datas(atual), datas(reg)];
  const mentoria = !!atual.mentoria && (marcada || valem.some(daMentoria));
  return {
    ...campos({biblioteca: Math.min(tem.biblioteca, fica.biblioteca), plus: Math.min(tem.plus, fica.plus)}),
    mentoria,
    mentoriaAt: mentoria ? reg.mentoriaAt : null,
  };
}

// O que está valendo agora. É isto que os endpoints devolvem pro membro.
export function acessoAtual(reg, agora = Date.now()) {
  const {biblioteca, plus} = comMentoria(reg);
  const premium = biblioteca >= agora;
  return {
    premium,
    premiumTier: premium ? (plus >= agora ? 'plus' : 'basico') : null,
    premiumExpiresAt: iso(biblioteca),
    plusExpiresAt: iso(plus),
    premiumExpired: biblioteca > 0 && !premium,
  };
}

export const dataBR = (isoDate) => new Date(isoDate).toLocaleDateString('pt-BR', {timeZone: 'America/Sao_Paulo'});
