// Lib compartilhada · prazo de acesso da Biblioteca Premium.
//
// Regra única: cada compra dá 1 ano. Não existe acesso vitalício.
//   - Quem compra antes do primeiro encontro (4/3/2027) entra na hora, mas o
//     ano só começa a contar nesse dia.
//   - Quem compra de novo antes de vencer soma 1 ano ao que ainda tem.
//   - O Plus dura o bastante pra caber 12 encontros (e a gravação do último).
//   - Vencido, a conta continua: ficam abertos só os guias pedidos nos
//     formulários do site.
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

function calcular(atual, tier, agora) {
  const inicio = (vence) => Math.max(vence > agora ? vence : agora, PRIMEIRO_ENCONTRO);
  let biblioteca = fimDoDia(maisUmAno(inicio(atual.biblioteca)));
  let plus = atual.plus;
  if (tier === 'plus') {
    const de = inicio(atual.plus);
    plus = fimDoDia(Math.max(maisUmAno(de), ultimoDosEncontros(de) + FOLGA_DA_GRAVACAO));
    biblioteca = Math.max(biblioteca, plus);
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
export function registrarCompra(atual, tier, agora = Date.now()) {
  return campos(calcular(datas(atual), tier, agora));
}

// A mesma pessoa pode ter vários cadastros: vale a maior data de cada um.
export function juntarAcesso(...registros) {
  const todas = registros.map(datas);
  return campos({
    biblioteca: Math.max(0, ...todas.map((d) => d.biblioteca)),
    plus: Math.max(0, ...todas.map((d) => d.plus)),
  });
}

// O que está valendo agora. É isto que os endpoints devolvem pro membro.
export function acessoAtual(reg, agora = Date.now()) {
  const {biblioteca, plus} = datas(reg);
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
